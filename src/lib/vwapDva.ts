import type {
  Candle,
  FormationEvent,
  Interval,
  OpenInterestMetric,
  StructureSnapshot,
  VwapDvaSnapshot,
} from "../types";
import { isFormationSymbolAllowed } from "./formationPolicy";

export interface VwapDvaOptions {
  anchorHourUtc?: number;
  minimumSessionAgeMinutes?: number;
  minimumSessionBars?: number;
  minimumBandWidthPercent?: number;
  acceptanceBars?: number;
  acceptanceMinutes?: number;
}

export interface VwapDvaPoint {
  time: number;
  sessionStartTime: number;
  sourcePrice: number;
  volume: number;
  vwap: number;
  stdev: number;
  upper1: number;
  lower1: number;
  upper15: number;
  lower15: number;
  upper2: number;
  lower2: number;
  deltaPercent: number | null;
  sessionBars: number;
  sessionAgeMinutes: number;
  bandWidthPercent: number;
  ready: boolean;
}

export type VwapDvaState = "compressed" | "rotational" | "imbalance-up" | "imbalance-down";
export type VwapDvaSetup = "value-rejection" | "breakout-retest" | "reacceptance";

export const DEFAULT_VWAP_DVA_OPTIONS: Required<VwapDvaOptions> = {
  anchorHourUtc: 0,
  minimumSessionAgeMinutes: 60,
  minimumSessionBars: 4,
  minimumBandWidthPercent: 0.05,
  acceptanceBars: 2,
  acceptanceMinutes: 10,
};

const DAY_SECONDS = 86_400;
const MIN_FLOW_DELTA_PERCENT = 0.05;
const OI_FRESHNESS_MS = 10 * 60_000;

export function getVwapDvaSessionStart(timeSeconds: number, anchorHourUtc = 0): number {
  const anchorSeconds = Math.max(0, Math.min(23, Math.floor(anchorHourUtc))) * 3_600;
  return Math.floor((timeSeconds - anchorSeconds) / DAY_SECONDS) * DAY_SECONDS + anchorSeconds;
}

export function isVwapDvaIntervalAllowed(interval: Interval): boolean {
  return ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h"].includes(interval);
}

/**
 * Session VWAP with HLC3 source and volume-weighted standard-deviation bands.
 * Binance kline volume is base quantity. The crypto session defaults to 00:00 UTC.
 */
export function calculateVwapDvaSeries(
  candles: Candle[],
  options: VwapDvaOptions = {},
): VwapDvaPoint[] {
  const config = { ...DEFAULT_VWAP_DVA_OPTIONS, ...options };
  const ordered = [...candles].sort((a, b) => a.time - b.time);
  const output: VwapDvaPoint[] = [];

  let currentSession = -1;
  let sumPriceVolume = 0;
  let sumPriceSquaredVolume = 0;
  let sumVolume = 0;
  let sessionBars = 0;

  for (const candle of ordered) {
    const sessionStartTime = getVwapDvaSessionStart(candle.time, config.anchorHourUtc);
    if (sessionStartTime !== currentSession) {
      currentSession = sessionStartTime;
      sumPriceVolume = 0;
      sumPriceSquaredVolume = 0;
      sumVolume = 0;
      sessionBars = 0;
    }

    sessionBars += 1;
    const sourcePrice = (candle.high + candle.low + candle.close) / 3;
    const volume = Number.isFinite(candle.volume) && candle.volume > 0 ? candle.volume : 0;
    if (volume > 0 && Number.isFinite(sourcePrice)) {
      sumPriceVolume += sourcePrice * volume;
      sumPriceSquaredVolume += sourcePrice * sourcePrice * volume;
      sumVolume += volume;
    }

    if (sumVolume <= 0) continue;
    const vwap = sumPriceVolume / sumVolume;
    const variance = Math.max(0, sumPriceSquaredVolume / sumVolume - vwap * vwap);
    const stdev = Math.sqrt(variance);
    const upper1 = vwap + stdev;
    const lower1 = vwap - stdev;
    const upper15 = vwap + stdev * 1.5;
    const lower15 = vwap - stdev * 1.5;
    const upper2 = vwap + stdev * 2;
    const lower2 = vwap - stdev * 2;
    const deltaPercent = candle.quoteVolume > 0 && candle.takerBuyQuoteVolume !== undefined
      ? ((2 * candle.takerBuyQuoteVolume - candle.quoteVolume) / candle.quoteVolume) * 100
      : null;
    const sessionAgeMinutes = Math.max(0, (candle.time - sessionStartTime) / 60);
    const bandWidthPercent = vwap > 0 ? ((upper1 - lower1) / vwap) * 100 : 0;
    const ready = sessionAgeMinutes >= config.minimumSessionAgeMinutes
      && sessionBars >= config.minimumSessionBars
      && bandWidthPercent >= config.minimumBandWidthPercent;

    output.push({
      time: candle.time,
      sessionStartTime,
      sourcePrice,
      volume,
      vwap,
      stdev,
      upper1,
      lower1,
      upper15,
      lower15,
      upper2,
      lower2,
      deltaPercent,
      sessionBars,
      sessionAgeMinutes,
      bandWidthPercent,
      ready,
    });
  }

  return output;
}

function hasAcceptedOutside(
  candles: Candle[],
  points: VwapDvaPoint[],
  side: "up" | "down",
  options: Required<VwapDvaOptions>,
): boolean {
  if (candles.length !== points.length || !candles.length) return false;
  const last = candles.length - 1;
  let count = 0;
  let oldestTime = candles[last].time;

  for (let index = last; index >= 0; index -= 1) {
    const beyond = side === "up"
      ? candles[index].close > points[index].upper1
      : candles[index].close < points[index].lower1;
    if (!beyond) break;
    count += 1;
    oldestTime = candles[index].time;
  }

  return count >= options.acceptanceBars
    && candles[last].time - oldestTime >= options.acceptanceMinutes * 60;
}

function deriveFlow(
  direction: "long" | "short",
  deltaPercent: number | null,
  previousDeltaPercent: number | null,
  openInterest: OpenInterestMetric | null,
  candleTimeSeconds: number,
): {
  quality: VwapDvaSnapshot["flowQuality"];
  context: VwapDvaSnapshot["flowContext"];
  oiChange5m: number | null;
  reasons: string[];
} {
  const reasons: string[] = [];
  const deltaAligned = deltaPercent !== null
    && (direction === "long" ? deltaPercent >= MIN_FLOW_DELTA_PERCENT : deltaPercent <= -MIN_FLOW_DELTA_PERCENT);
  const deltaFlip = deltaAligned && previousDeltaPercent !== null
    && (direction === "long"
      ? previousDeltaPercent <= -MIN_FLOW_DELTA_PERCENT
      : previousDeltaPercent >= MIN_FLOW_DELTA_PERCENT);
  const oiFresh = !!openInterest
    && Math.abs(candleTimeSeconds * 1000 - openInterest.timestamp) <= OI_FRESHNESS_MS;
  const oiChange5m = oiFresh && openInterest?.change5m !== undefined && openInterest.change5m !== null
    && Number.isFinite(openInterest.change5m)
    ? openInterest.change5m
    : null;

  let flowContext: VwapDvaSnapshot["flowContext"] = "unavailable";
  if (deltaPercent !== null && oiChange5m !== null) {
    if (oiChange5m > 0 && deltaPercent > 0) flowContext = "new-longs";
    else if (oiChange5m > 0 && deltaPercent < 0) flowContext = "new-shorts";
    else if (oiChange5m < 0 && deltaPercent > 0) flowContext = "shorts-closing";
    else if (oiChange5m < 0 && deltaPercent < 0) flowContext = "longs-closing";
    else flowContext = "mixed";
  } else if (deltaPercent !== null) {
    flowContext = deltaPercent > 0 ? "positive-delta" : deltaPercent < 0 ? "negative-delta" : "flat-delta";
  }

  if (deltaFlip) reasons.push("Taker delta flipped in the setup direction");
  else if (deltaAligned) reasons.push("Taker delta agrees with the setup direction");
  else if (deltaPercent !== null) reasons.push("Taker delta does not yet confirm the setup");

  if (oiChange5m !== null) {
    reasons.push("OI 5m " + (oiChange5m >= 0 ? "+" : "") + oiChange5m.toFixed(3) + "% · " + flowContext);
  } else {
    reasons.push("OI 5m unavailable or stale; not used as a gate");
  }

  const quality = deltaFlip || (deltaAligned && oiChange5m !== null)
    ? "confirmed"
    : deltaAligned
      ? "partial"
      : "waiting";

  return { quality, context: flowContext, oiChange5m, reasons };
}

function qualityGrade(score: number): "A" | "B" | "C" | "D" {
  return score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : "D";
}

export function detectVwapDvaFormation(
  candlesInput: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  openInterest: OpenInterestMetric | null = null,
  options: VwapDvaOptions = {},
): FormationEvent | null {
  if (!isFormationSymbolAllowed(symbol) || !isVwapDvaIntervalAllowed(interval)) return null;
  const config = { ...DEFAULT_VWAP_DVA_OPTIONS, ...options };
  const candles = candlesInput.filter((candle) => candle.closed).sort((a, b) => a.time - b.time);
  if (candles.length < config.minimumSessionBars) return null;

  const latestSessionStart = getVwapDvaSessionStart(candles.at(-1)!.time, config.anchorHourUtc);
  const sessionCandles = candles.filter((candle) => getVwapDvaSessionStart(candle.time, config.anchorHourUtc) === latestSessionStart);
  if (sessionCandles.length < config.minimumSessionBars) return null;

  const points = calculateVwapDvaSeries(sessionCandles, config);
  if (points.length !== sessionCandles.length || points.length < 3) return null;
  const lastIndex = points.length - 1;
  const last = sessionCandles[lastIndex];
  const previous = sessionCandles[lastIndex - 1];
  const latest = points[lastIndex];
  const prior = points[lastIndex - 1];
  if (!latest.ready || !prior) return null;

  const priorCandles = sessionCandles.slice(0, -1);
  const priorPoints = points.slice(0, -1);
  const acceptedUp = hasAcceptedOutside(priorCandles, priorPoints, "up", config);
  const acceptedDown = hasAcceptedOutside(priorCandles, priorPoints, "down", config);
  const insideValue = last.close <= latest.upper1 && last.close >= latest.lower1;
  const tolerance = Math.max(latest.stdev * 0.12, last.close * 0.00015);

  let setup: VwapDvaSetup | null = null;
  let direction: "long" | "short" | null = null;
  let state: VwapDvaState = acceptedUp ? "imbalance-up"
    : acceptedDown ? "imbalance-down" : "rotational";
  let referenceBand = latest.vwap;
  let targetPrice = latest.vwap;
  let invalidationPrice = 0;
  let targetReason = "VWAP first target";

  // First: a previously accepted imbalance is re-accepted into value.
  if (acceptedUp && insideValue && last.close < prior.upper1
    && (last.close < last.open || (latest.deltaPercent ?? 0) < 0)) {
    setup = "reacceptance";
    direction = "short";
    referenceBand = prior.upper1;
    targetPrice = latest.vwap;
    state = "rotational";
    invalidationPrice = Math.max(last.high, previous.high) + Math.max(structure.atr * 0.12, last.close * 0.0003);
    targetReason = "Reacceptance · VWAP mean";
  } else if (acceptedDown && insideValue && last.close > prior.lower1
    && (last.close > last.open || (latest.deltaPercent ?? 0) > 0)) {
    setup = "reacceptance";
    direction = "long";
    referenceBand = prior.lower1;
    targetPrice = latest.vwap;
    state = "rotational";
    invalidationPrice = Math.min(last.low, previous.low) - Math.max(structure.atr * 0.12, last.close * 0.0003);
    targetReason = "Reacceptance · VWAP mean";
  }

  // Second: after acceptance, enter only on a retest that holds the broken edge.
  if (!setup && acceptedUp && last.low <= latest.upper1 + tolerance
    && last.close > latest.upper1 && (last.close > last.open || (latest.deltaPercent ?? 0) > 0)
    && last.close < latest.upper2) {
    setup = "breakout-retest";
    direction = "long";
    referenceBand = latest.upper1;
    targetPrice = latest.upper2;
    invalidationPrice = latest.upper1 - Math.max(structure.atr * 0.12, last.close * 0.0003);
    state = "imbalance-up";
    targetReason = "Continuation · +2σ";
  } else if (!setup && acceptedDown && last.high >= latest.lower1 - tolerance
    && last.close < latest.lower1 && (last.close < last.open || (latest.deltaPercent ?? 0) < 0)
    && last.close > latest.lower2) {
    setup = "breakout-retest";
    direction = "short";
    referenceBand = latest.lower1;
    targetPrice = latest.lower2;
    invalidationPrice = latest.lower1 + Math.max(structure.atr * 0.12, last.close * 0.0003);
    state = "imbalance-down";
    targetReason = "Continuation · -2σ";
  }

  // Third: rotational edge rejection. The central VWAP is intentionally not an entry.
  if (!setup && !acceptedUp && !acceptedDown) {
    if (last.high >= latest.upper1 - tolerance && insideValue && last.close < last.open) {
      setup = "value-rejection";
      direction = "short";
      referenceBand = last.high >= latest.upper2 ? latest.upper2
        : last.high >= latest.upper15 ? latest.upper15 : latest.upper1;
      targetPrice = latest.vwap;
      invalidationPrice = last.high + Math.max(structure.atr * 0.12, last.close * 0.0003);
      targetReason = "Rotation · VWAP mean";
    } else if (last.low <= latest.lower1 + tolerance && insideValue && last.close > last.open) {
      setup = "value-rejection";
      direction = "long";
      referenceBand = last.low <= latest.lower2 ? latest.lower2
        : last.low <= latest.lower15 ? latest.lower15 : latest.lower1;
      targetPrice = latest.vwap;
      invalidationPrice = last.low - Math.max(structure.atr * 0.12, last.close * 0.0003);
      targetReason = "Rotation · VWAP mean";
    }
  }

  if (!setup || !direction || !Number.isFinite(invalidationPrice) || invalidationPrice <= 0) return null;
  if (direction === "long" && (targetPrice <= last.close || invalidationPrice >= last.close)) return null;
  if (direction === "short" && (targetPrice >= last.close || invalidationPrice <= last.close)) return null;

  const flow = deriveFlow(direction, latest.deltaPercent, prior.deltaPercent, openInterest, last.time);
  const risk = Math.abs(last.close - invalidationPrice);
  const reward = Math.abs(targetPrice - last.close);
  const riskReward = risk > 0 ? reward / risk : undefined;
  const touchedOuterBand = direction === "long"
    ? last.low <= latest.lower15
    : last.high >= latest.upper15;

  let qualityScore = 45;
  if (flow.quality === "confirmed") qualityScore += 25;
  else if (flow.quality === "partial") qualityScore += 12;
  if (touchedOuterBand) qualityScore += 10;
  if (setup === "breakout-retest") qualityScore += 10;
  if (setup === "reacceptance") qualityScore += 8;
  qualityScore = Math.min(100, qualityScore);

  const snapshot: VwapDvaSnapshot = {
    sessionStartTime: latest.sessionStartTime,
    state,
    setup,
    vwap: latest.vwap,
    upper1: latest.upper1,
    lower1: latest.lower1,
    upper15: latest.upper15,
    lower15: latest.lower15,
    upper2: latest.upper2,
    lower2: latest.lower2,
    deltaPercent: latest.deltaPercent,
    previousDeltaPercent: prior.deltaPercent,
    oiChange5m: flow.oiChange5m,
    flowQuality: flow.quality,
    flowContext: flow.context,
  };

  const status = flow.quality === "confirmed" ? "confirmed" : "forming";
  const setupLabel = setup === "value-rejection" ? "VALUE EDGE REJECTION"
    : setup === "breakout-retest" ? "ACCEPTED BREAKOUT · RETEST HOLD"
      : "REACCEPTANCE · MEAN REVERSION";
  const flowLabel = flow.quality === "confirmed" ? "FLOW CONFIRMED"
    : flow.quality === "partial" ? "DELTA ALIGNED · OI INCOMPLETE"
      : "PRICE SETUP · WAIT FOR FLOW";

  return {
    id: symbol + ":" + interval + ":vwap-dva:" + setup + ":" + last.time,
    kind: "VWAP DVA",
    symbol,
    interval,
    exchange: "Binance USD-M",
    direction,
    detectedAt: Date.now(),
    triggerTime: last.time,
    levelPrice: referenceBand,
    entryPrice: last.close,
    invalidationPrice,
    targetPrice,
    riskReward: riskReward !== undefined && Number.isFinite(riskReward) ? riskReward : undefined,
    isContextOnly: true,
    qualityScore,
    qualityGrade: qualityGrade(qualityScore),
    qualityReasons: [
      setupLabel,
      ...flow.reasons,
      "DVA bracket width " + latest.bandWidthPercent.toFixed(3) + "%",
      touchedOuterBand ? "Outer 1.5σ band reached" : "Inner 1σ value edge",
    ],
    targetReason,
    status,
    lifecycleStage: status === "confirmed" ? "triggered" : "watch",
    lifecycleDetail: setupLabel + " · " + flowLabel,
    vwapDva: snapshot,
    detectorVersion: "vwap-dva/0.1.0",
    description: setupLabel + ": " + direction.toUpperCase() + " at " + referenceBand.toPrecision(8)
      + ". DVA state " + state + "; target " + targetPrice.toPrecision(8)
      + " (" + targetReason + "). " + flowLabel
      + ". Candle taker delta is an aggregate proxy, not a per-price footprint.",
    structureSnapshot: {
      ...structure,
      support: structure.support.map((item) => ({ ...item })),
      resistance: structure.resistance.map((item) => ({ ...item })),
      trendlines: structure.trendlines.map((item) => ({
        ...item,
        anchors: item.anchors?.map((anchor) => ({ ...anchor })),
      })),
    },
    sourceCandles: sessionCandles.slice(-240).map((candle) => ({ ...candle })),
  };
}
