import type {
  Candle,
  FormationEvent,
  FormationKind,
  Interval,
  StructureLevel,
  StructureSnapshot,
} from "../types";
import type { DensityWall } from "./depthRadar";
import { isFormationSymbolAllowed } from "./formationPolicy";
import { evaluateDigashLevelBounceLifecycle } from "./digashLevelBounceLifecycle";
import { evaluateDigashFakeoutLifecycle, evaluateDigashRetestLifecycle } from "./digashRetestFakeoutLifecycle";
import { evaluateDigashTrendlineBounce } from "./digashTrendlineBounceLifecycle";
import { evaluateDigashTrendlineBreak } from "./digashTrendlineBreakLifecycle";
import { DIGASH_TRENDLINE_TOLERANCE_PERCENT } from "./digashVisualStructure";
import { isValidDigashBreakoutLevelPair } from "./digashLevelBreakoutLifecycle";

export interface FormationMarketContext {
  activity?: { quoteVolume: number; trades24h?: number; changePercent?: number };
  trendlinePeriod?: number;
  trendlineHistoryBars?: number;
  trendlineAnchorSource?: "high-low" | "close";
  pivotRightBars?: number;
}

interface QualityResult {
  score: number;
  grade: "A" | "B" | "C" | "D";
  reasons: string[];
  volumeRatio: number;
  tradesRatio: number;
  takerDelta: number | null;
  bodyRatio: number;
}

const VERSION = "fowi-formation-v2.1";
const MIN_RR = 1.35;

const finite = (value: number) => Number.isFinite(value) && value > 0;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function avg(values: number[]): number {
  const valid = values.filter((value) => Number.isFinite(value) && value >= 0);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
}

function candleRange(candle: Candle): number {
  return Math.max(candle.high - candle.low, candle.close * 0.000001, 1e-12);
}

function bodyRatio(candle: Candle): number {
  return clamp(Math.abs(candle.close - candle.open) / candleRange(candle), 0, 1);
}

function closeLocation(candle: Candle): number {
  return clamp((candle.close - candle.low) / candleRange(candle), 0, 1);
}

function directionSign(direction: "long" | "short"): 1 | -1 {
  return direction === "long" ? 1 : -1;
}

function intervalSeconds(interval: Interval): number {
  const values: Record<Interval, number> = {
    "1m": 60, "3m": 180, "5m": 300, "15m": 900, "30m": 1800,
    "1h": 3600, "2h": 7200, "4h": 14400, "1d": 86400,
  };
  return values[interval];
}

function quoteVolumeRatio(candles: Candle[], baselineBars = 20): number {
  if (candles.length < baselineBars + 1) return 1;
  const previous = candles.slice(-(baselineBars + 1), -1).map((item) => item.quoteVolume || 0);
  const baseline = avg(previous);
  return baseline > 0 ? (candles.at(-1)?.quoteVolume ?? 0) / baseline : 1;
}

function tradeCountRatio(candles: Candle[], baselineBars = 20): number {
  if (candles.length < baselineBars + 1) return 1;
  const previous = candles.slice(-(baselineBars + 1), -1).map((item) => item.trades || 0);
  const baseline = avg(previous);
  return baseline > 0 ? (candles.at(-1)?.trades ?? 0) / baseline : 1;
}

function takerDelta(candle: Candle): number | null {
  const quote = candle.quoteVolume;
  const buyQuote = candle.takerBuyQuoteVolume;
  if (!(quote > 0) || buyQuote === undefined || !Number.isFinite(buyQuote)) return null;
  return clamp((2 * buyQuote - quote) / quote, -1, 1);
}

function trendAgreement(candles: Candle[], direction: "long" | "short", bars = 24): boolean | null {
  if (candles.length < bars + 1) return null;
  const segment = candles.slice(-(bars + 1), -1);
  if (segment.length < 2) return null;
  const move = segment.at(-1)!.close - segment[0].close;
  if (Math.abs(move) <= segment[0].close * 0.0005) return null;
  return direction === "long" ? move > 0 : move < 0;
}

function qualityFor(
  candles: Candle[],
  structure: StructureSnapshot,
  direction: "long" | "short",
  touches: number,
  context: FormationMarketContext = {},
  extraConfluence = 0,
  riskReward?: number,
): QualityResult {
  const last = candles.at(-1)!;
  const sign = directionSign(direction);
  const atrPercent = structure.atr > 0 && last.close > 0 ? (structure.atr / last.close) * 100 : 0;
  const volRatio = quoteVolumeRatio(candles);
  const countRatio = tradeCountRatio(candles);
  const delta = takerDelta(last);
  const body = bodyRatio(last);
  const location = closeLocation(last);
  let score = 34;
  const reasons: string[] = [];

  if (atrPercent >= 0.2 && atrPercent <= 4) { score += 3; reasons.push(`Волатильность ${atrPercent.toFixed(2)}% ATR: пригодна для выбранного ТФ`); }
  else if (atrPercent > 6) { score -= 3; reasons.push("Чрезмерная локальная волатильность повышает риск исполнения"); }

  if (touches >= 3) { score += 9; reasons.push(`Уровень подтверждён ${touches} касаниями`); }
  else if (touches >= 2) { score += 6; reasons.push("Есть два подтверждённых касания"); }
  else if (touches === 1) { score += 2; reasons.push("Одиночный swing-уровень"); }

  if (volRatio >= 2.5) { score += 11; reasons.push(`Объём ${volRatio.toFixed(1)}× к средней базе`); }
  else if (volRatio >= 1.7) { score += 8; reasons.push(`Объём ${volRatio.toFixed(1)}× к средней базе`); }
  else if (volRatio >= 1.3) { score += 5; reasons.push(`Объём ${volRatio.toFixed(1)}× к средней базе`); }
  else if (volRatio < 0.75) { score -= 5; reasons.push("Объём ниже недавней нормы"); }

  if (countRatio >= 1.8) { score += 8; reasons.push(`Число сделок ${countRatio.toFixed(1)}× к среднему`); }
  else if (countRatio >= 1.3) { score += 5; reasons.push(`Число сделок ${countRatio.toFixed(1)}× к среднему`); }
  else if (countRatio < 0.75) { score -= 4; reasons.push("Активность сделок ослабевает"); }

  if (body >= 0.7) { score += 8; reasons.push("Сильное тело подтверждающей свечи"); }
  else if (body >= 0.5) { score += 5; reasons.push("Тело свечи подтверждает направление"); }
  else if (body < 0.3) { score -= 5; reasons.push("Слабое тело свечи"); }

  const closeAligned = direction === "long" ? location >= 0.72 : location <= 0.28;
  if (closeAligned) { score += 5; reasons.push("Закрытие у направленного края диапазона"); }
  else if ((direction === "long" && location < 0.45) || (direction === "short" && location > 0.55)) {
    score -= 5;
    reasons.push("Свеча закрылась против ожидаемого направления");
  }

  if (delta !== null) {
    const alignedDelta = delta * sign;
    if (alignedDelta >= 0.22) { score += 10; reasons.push(`Taker delta ${(delta * 100).toFixed(0)}% в сторону сигнала`); }
    else if (alignedDelta >= 0.1) { score += 6; reasons.push(`Taker delta ${(delta * 100).toFixed(0)}% поддерживает направление`); }
    else if (alignedDelta <= -0.2) { score -= 9; reasons.push("Агрессивный поток сделок направлен против сигнала"); }
    else if (alignedDelta <= -0.1) { score -= 5; reasons.push("Taker delta не подтверждает направление"); }
  }

  const trend = trendAgreement(candles, direction);
  if (trend === true) { score += 6; reasons.push("Локальная динамика совпадает с направлением"); }
  else if (trend === false) { score -= 5; reasons.push("Сигнал идёт против локального импульса"); }

  const activity = context.activity;
  if (activity) {
    if (activity.quoteVolume >= 70_000_000) { score += 6; reasons.push("Высокий оборот за 24 часа"); }
    else if (activity.quoteVolume >= 20_000_000) { score += 4; reasons.push("Достаточный оборот за 24 часа"); }
    else if (activity.quoteVolume >= 5_000_000) { score += 2; reasons.push("Монета прошла минимальный фильтр оборота"); }
    else { score -= 5; reasons.push("Низкий оборот за 24 часа"); }

    const dailyMove = Math.abs(activity.changePercent ?? 0);
    if (dailyMove >= 20) { score += 5; reasons.push(`Сильная активность цены: ${dailyMove.toFixed(1)}% за 24ч`); }
    else if (dailyMove >= 8) { score += 3; reasons.push(`Цена изменилась на ${dailyMove.toFixed(1)}% за 24ч`); }
    if ((activity.trades24h ?? 0) >= 1_000_000) { score += 6; reasons.push("Более 1 млн сделок за 24 часа"); }
    else if ((activity.trades24h ?? 0) >= 500_000) { score += 4; reasons.push("Высокая частота сделок за 24 часа"); }
    else if ((activity.trades24h ?? 0) >= 100_000) { score += 2; reasons.push("Есть заметная активность за 24 часа"); }
    else if ((activity.trades24h ?? 0) > 0) { score -= 3; reasons.push("Низкая частота сделок за 24 часа"); }
  }

  if (extraConfluence > 0) {
    score += Math.min(10, extraConfluence * 3);
    reasons.push(`Дополнительные подтверждения: ${extraConfluence}`);
  }
  if (riskReward !== undefined) {
    if (riskReward >= 2.5) { score += 7; reasons.push(`Свободное пространство до цели: ${riskReward.toFixed(1)}R`); }
    else if (riskReward >= 1.8) { score += 5; reasons.push(`До цели ${riskReward.toFixed(1)}R`); }
    else if (riskReward >= MIN_RR) { score += 2; reasons.push(`До цели ${riskReward.toFixed(1)}R`); }
  }

  score = Math.round(clamp(score, 0, 100));
  const grade = score >= 82 ? "A" : score >= 72 ? "B" : score >= 60 ? "C" : "D";
  return { score, grade, reasons, volumeRatio: volRatio, tradesRatio: countRatio, takerDelta: delta, bodyRatio: body };
}

function nearestTarget(
  structure: StructureSnapshot,
  direction: "long" | "short",
  entry: number,
  stop: number,
): { price: number; reason: string; rr: number } | null {
  const risk = Math.abs(entry - stop);
  if (!finite(risk)) return null;
  const levels = direction === "long" ? structure.resistance : structure.support;
  const candidates = levels
    .filter((level) => direction === "long" ? level.price > entry : level.price < entry)
    .sort((a, b) => Math.abs(a.price - entry) - Math.abs(b.price - entry));
  const nearest = candidates[0];
  if (nearest) {
    const reward = Math.abs(nearest.price - entry);
    const rr = reward / risk;
    if (rr < MIN_RR) return null;
    return { price: nearest.price, reason: `ближайший встречный уровень (${nearest.touches} кас.)`, rr };
  }
  const fallbackR = 2;
  const price = direction === "long" ? entry + risk * fallbackR : entry - risk * fallbackR;
  return { price, reason: "расчётная цель 2R: выше/ниже нет подтверждённого уровня", rr: fallbackR };
}

function buildTradeEvent(args: {
  kind: FormationKind;
  candles: Candle[];
  structure: StructureSnapshot;
  symbol: string;
  interval: Interval;
  direction: "long" | "short";
  levelPrice: number;
  stopPrice: number;
  context?: FormationMarketContext;
  touches?: number;
  extraConfluence?: number;
  description: string;
  targetPrice?: number;
  targetReason?: string;
}): FormationEvent | null {
  const last = args.candles.at(-1);
  if (!isFormationSymbolAllowed(args.symbol)) return null;
  if (!last || !last.closed || !finite(args.levelPrice) || !finite(args.stopPrice)) return null;
  if (args.context?.activity && args.context.activity.quoteVolume < 5_000_000) return null;
  const entryPrice = last.close;
  const validStop = args.direction === "long" ? args.stopPrice < entryPrice : args.stopPrice > entryPrice;
  if (!validStop) return null;
  const target = args.targetPrice
    ? {
      price: args.targetPrice,
      reason: args.targetReason ?? "цель по уровню",
      rr: Math.abs(args.targetPrice - entryPrice) / Math.abs(entryPrice - args.stopPrice),
    }
    : nearestTarget(args.structure, args.direction, entryPrice, args.stopPrice);
  if (!target || target.rr < MIN_RR) return null;

  const quality = qualityFor(
    args.candles,
    args.structure,
    args.direction,
    args.touches ?? 1,
    args.context,
    args.extraConfluence ?? 0,
    target.rr,
  );
  const riskReward = target.rr;
  const id = [
    args.symbol,
    args.interval,
    args.kind.replaceAll(" ", "-"),
    last.time,
    Math.round(args.levelPrice / Math.max(args.structure.atr * 0.05, args.levelPrice * 0.000001)),
  ].join(":");
  const description = [
    args.description,
    `Качество ${quality.score}/100 (${quality.grade})`,
    `Объём ${quality.volumeRatio.toFixed(1)}×, сделки ${quality.tradesRatio.toFixed(1)}×`,
    quality.takerDelta === null ? "" : `Taker delta ${(quality.takerDelta * 100).toFixed(0)}%`,
    `Цель: ${target.reason}`,
  ].filter(Boolean).join(" · ");

  return {
    id,
    kind: args.kind,
    symbol: args.symbol,
    interval: args.interval,
    exchange: "Binance USD-M",
    direction: args.direction,
    detectedAt: Date.now(),
    triggerTime: last.time,
    levelPrice: args.levelPrice,
    entryPrice,
    invalidationPrice: args.stopPrice,
    targetPrice: target.price,
    riskReward,
    status: "confirmed",
    lifecycleStage: "confirmed",
    detectorVersion: VERSION,
    description,
    structureSnapshot: args.structure,
    sourceCandles: args.candles.slice(-240),
    qualityScore: quality.score,
    qualityGrade: quality.grade,
    qualityReasons: quality.reasons,
    targetReason: target.reason,
  };
}

function buildContextEvent(args: {
  kind: "Volume splash" | "Market structure" | "Limit order bounce" | "Impulse" | "MSS" | "Trendline break";
  candles: Candle[];
  structure: StructureSnapshot;
  symbol: string;
  interval: Interval;
  direction: "long" | "short";
  levelPrice: number;
  bias?: "bullish" | "bearish" | "range";
  description: string;
  context?: FormationMarketContext;
  idSuffix: string;
  score?: number;
  reasons?: string[];
}): FormationEvent | null {
  const last = args.candles.at(-1);
  if (!isFormationSymbolAllowed(args.symbol)) return null;
  if (!last || !last.closed) return null;
  const quality = args.score === undefined
    ? qualityFor(args.candles, args.structure, args.direction, 1, args.context)
    : null;
  const score = args.score ?? quality!.score;
  const reasons = args.reasons ?? quality!.reasons;
  const id = [
    args.symbol, args.interval, args.kind.replaceAll(" ", "-"), args.idSuffix,
  ].join(":");
  return {
    id,
    kind: args.kind,
    symbol: args.symbol,
    interval: args.interval,
    exchange: "Binance USD-M",
    direction: args.direction,
    detectedAt: Date.now(),
    triggerTime: last.time,
    levelPrice: args.levelPrice,
    entryPrice: last.close,
    status: "forming",
    lifecycleStage: "candidate",
    isContextOnly: true,
    marketStructureBias: args.bias,
    detectorVersion: VERSION,
    description: args.description,
    structureSnapshot: args.structure,
    sourceCandles: args.candles.slice(-240),
    qualityScore: score,
    qualityGrade: score >= 82 ? "A" : score >= 72 ? "B" : score >= 60 ? "C" : "D",
    qualityReasons: reasons,
  };
}

function levelsForSide(structure: StructureSnapshot, side: "support" | "resistance"): StructureLevel[] {
  const clustered = side === "support" ? structure.support : structure.resistance;
  const standalone = (structure.rays ?? []).filter((level) => level.side === side);
  const byPrice = new Map<number, StructureLevel>();
  for (const level of [...clustered, ...standalone]) {
    const key = Number((level.price / Math.max(structure.atr * 0.08, level.price * 0.000001)).toFixed(0));
    const existing = byPrice.get(key);
    if (!existing || level.touches > existing.touches) byPrice.set(key, level);
  }
  return [...byPrice.values()];
}

function stopBuffer(price: number, atr: number): number {
  return Math.max(atr * 0.12, price * 0.00035);
}

function lastClosed(candles: Candle[]): Candle | null {
  const last = candles.at(-1);
  return last?.closed ? last : null;
}

function marketStructureBias(structure: StructureSnapshot): {
  bias: "bullish" | "bearish" | "range";
  highs: Array<{ time: number; price: number }>;
  lows: Array<{ time: number; price: number }>;
} {
  const pivots = (structure.pivots ?? []).slice().sort((a, b) => a.time - b.time);
  const highs = pivots.filter((pivot) => pivot.side === "resistance").slice(-3);
  const lows = pivots.filter((pivot) => pivot.side === "support").slice(-3);
  if (highs.length < 2 || lows.length < 2) return { bias: "range", highs, lows };
  const lastHigh = highs.at(-1)!.price;
  const prevHigh = highs.at(-2)!.price;
  const lastLow = lows.at(-1)!.price;
  const prevLow = lows.at(-2)!.price;
  const tolerance = Math.max(structure.atr * 0.08, structure.lastPrice * 0.0004);
  if (lastHigh > prevHigh + tolerance && lastLow > prevLow + tolerance) return { bias: "bullish", highs, lows };
  if (lastHigh < prevHigh - tolerance && lastLow < prevLow - tolerance) return { bias: "bearish", highs, lows };
  return { bias: "range", highs, lows };
}

export function detectMarketStructure(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  const state = marketStructureBias(structure);
  if (!last || state.bias === "range") return null;
  const highs = state.highs;
  const lows = state.lows;
  const pivotTimes = [
    highs.at(-2)!.time, highs.at(-1)!.time,
    lows.at(-2)!.time, lows.at(-1)!.time,
  ].join("-");
  const direction = state.bias === "bullish" ? "long" : "short";
  const level = direction === "long" ? highs.at(-1)!.price : lows.at(-1)!.price;
  return buildContextEvent({
    kind: "Market structure",
    candles,
    structure,
    symbol,
    interval,
    direction,
    levelPrice: level,
    bias: state.bias,
    description: state.bias === "bullish"
      ? "Контекст HH/HL: последние подтверждённые swing high и swing low повышаются. Это фильтр направления, а не самостоятельный вход."
      : "Контекст LH/LL: последние подтверждённые swing high и swing low понижаются. Это фильтр направления, а не самостоятельный вход.",
    context,
    idSuffix: `${state.bias}-${pivotTimes}`,
  });
}

export function getLevelStructureInterval(interval: Interval): Interval {
  // The archive gives the chart timeframe but does not prove a separate HTF source.
  // Use the stated timeframe for the first pass, avoiding an extra HTF close delay.
  return interval;
}

export function detectLevelBreakout(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  _context: FormationMarketContext = {},
  levelCandles: Candle[] = candles,
): FormationEvent | null {
  // The Telegram channel publishes a pre-breakout setup: the two levels are
  // still ahead of price. Do not wait for a close beyond either level.
  // Use only completed candles to confirm swing points; the current chart
  // candle is used only for live distance / approach direction.
  if (!isFormationSymbolAllowed(symbol)) return null;
  if (candles.length < 40 || !(structure.atr > 0)) return null;

  const last = candles.at(-1)!;
  // A setup belongs to the live, forming chart candle. A close-only update
  // must not create a delayed alert that Digash would already have sent intrabar.
  if (last.closed) return null;
  const price = last.close;
  if (!finite(price)) return null;

  const closed = levelCandles.filter((candle) => candle.closed && candle.time < last.time);
  if (closed.length < 32) return null;

  // Digash screenshots show nearby wick-anchored levels. Our previous generic
  // structure engine required 3 right-hand candles, which delayed a 1m alert.
  // This detector confirms pivots after only ONE completed candle to the right.
  const history = closed.slice(-60);
  const pivotLeft = 2;
  const pivotRight = 1;
  const firstIndex = pivotLeft;
  const lastIndex = history.length - pivotRight;
  type Pivot = {
    index: number;
    time: number;
    price: number;
    side: "support" | "resistance";
  };
  const pivots: Pivot[] = [];

  for (let index = firstIndex; index < lastIndex; index += 1) {
    const current = history[index];
    const left = history.slice(index - pivotLeft, index);
    const right = history.slice(index + 1, index + 1 + pivotRight);
    const barSeconds = intervalSeconds(interval);
    const leftIsContiguous = left.every((item, offset) =>
      current.time - item.time === barSeconds * (pivotLeft - offset),
    );
    const rightIsContiguous = right.every((item, offset) =>
      item.time - current.time === barSeconds * (offset + 1),
    );
    if (!leftIsContiguous || !rightIsContiguous) continue;
    const isHigh = left.every((item) => item.high < current.high)
      && right.every((item) => item.high <= current.high);
    const isLow = left.every((item) => item.low > current.low)
      && right.every((item) => item.low >= current.low);

    if (isHigh) {
      const wasTaken = history.slice(index + 1).some((item) => item.high > current.high);
      if (!wasTaken && current.high > price) {
        pivots.push({ index, time: current.time, price: current.high, side: "resistance" });
      }
    }
    if (isLow) {
      const wasTaken = history.slice(index + 1).some((item) => item.low < current.low);
      if (!wasTaken && current.low < price) {
        pivots.push({ index, time: current.time, price: current.low, side: "support" });
      }
    }
  }

  if (pivots.length < 2) return null;

  // The post archive contains two-level setups with very different spreads
  // per timeframe. Caps below are calibrated to the observed 95th percentile
  // of the published two-level distance (not claimed as Digash's private rule).
  const maxWidthByInterval: Record<Interval, number> = {
    "1m": 0.009, "3m": 0.0095, "5m": 0.011,
    "15m": 0.045, "30m": 0.06, "1h": 0.075,
    "2h": 0.12, "4h": 0.18, "1d": 0.25,
  };
  const maxPairWidthPct = maxWidthByInterval[interval];
  const minPairGapBars = 5;
  const minSwingDepthAtr = 0.8;
  const maxApproachDistance = Math.max(structure.atr * 3.2, price * 0.001);
  type PairCandidate = {
    side: "support" | "resistance";
    levels: number[];
    nearest: number;
    nearestDistance: number;
    widthPct: number;
    swingDepthAtr: number;
    gapBars: number;
    latestPivotTime: number;
  };
  const pairs: PairCandidate[] = [];

  for (let i = 0; i < pivots.length; i += 1) {
    for (let j = i + 1; j < pivots.length; j += 1) {
      const first = pivots[i];
      const second = pivots[j];
      if (first.side !== second.side) continue;
      const gapBars = Math.abs(first.index - second.index);
      if (gapBars < minPairGapBars) continue;

      const onApproachSide = first.side === "resistance"
        ? first.price > price && second.price > price
        : first.price < price && second.price < price;
      if (!onApproachSide) continue;

      const meanPrice = (first.price + second.price) / 2;
      if (!(meanPrice > 0)) continue;
      const widthPct = Math.abs(first.price - second.price) / meanPrice;
      if (widthPct > maxPairWidthPct) continue;

      const from = Math.min(first.index, second.index);
      const to = Math.max(first.index, second.index);
      const between = history.slice(from + 1, to);
      if (between.length < 2) continue;
      const edge = first.side === "resistance"
        ? Math.min(first.price, second.price)
        : Math.max(first.price, second.price);
      const oppositeSwing = first.side === "resistance"
        ? Math.min(...between.map((item) => item.low))
        : Math.max(...between.map((item) => item.high));
      const swingDepthAtr = first.side === "resistance"
        ? (edge - oppositeSwing) / structure.atr
        : (oppositeSwing - edge) / structure.atr;
      if (!finite(swingDepthAtr) || swingDepthAtr < minSwingDepthAtr) continue;

      // Keep Digash's publication order: older pivot first, newer pivot second.
      // The reference/confirmation boundary is tracked separately as `nearest`.
      const levels = [first.price, second.price];
      const nearest = Math.abs(first.price - price) <= Math.abs(second.price - price)
        ? first.price
        : second.price;
      const nearestDistance = Math.abs(nearest - price);
      if (nearestDistance > maxApproachDistance) continue;

      // It must still be a pre-touch alert. If the live candle has already
      // wicked through the near boundary, this is no longer an approach setup.
      const stillAhead = first.side === "resistance"
        ? last.high < nearest
        : last.low > nearest;
      if (!stillAhead) continue;

      pairs.push({
        side: first.side,
        levels,
        nearest,
        nearestDistance,
        widthPct,
        swingDepthAtr,
        gapBars,
        latestPivotTime: Math.max(first.time, second.time),
      });
    }
  }

  if (!pairs.length) return null;

  // Directional movement helps choose which side is being approached. A
  // small threshold avoids waiting for a large impulse before publishing.
  const momentumStart = candles[Math.max(0, candles.length - 6)]?.close ?? price;
  const momentum = price - momentumStart;
  const momentumThreshold = Math.max(structure.atr * 0.03, price * 0.00002);
  const preferredSide = momentum > momentumThreshold
    ? "resistance"
    : momentum < -momentumThreshold
      ? "support"
      : null;

  const matchingPairs = pairs
    .filter((pair) => !preferredSide || pair.side === preferredSide)
    .sort((a, b) =>
      a.nearestDistance - b.nearestDistance ||
      a.widthPct - b.widthPct ||
      b.swingDepthAtr - a.swingDepthAtr ||
      b.gapBars - a.gapBars ||
      b.latestPivotTime - a.latestPivotTime
    );
  const selected = matchingPairs[0];
  if (!selected) return null;

  const direction = selected.side === "resistance" ? "long" : "short";
  // Duplicate / malformed pivot prices must never become a lifecycle event.
  // Validate before event creation so an invalid pair cannot occupy the active slot.
  if (!isValidDigashBreakoutLevelPair(selected.levels, direction, selected.nearest)) return null;
  const distanceAtr = selected.nearestDistance / structure.atr;
  const safeSymbol = symbol.toUpperCase();
  const levelKey = selected.levels.map((value) => value.toPrecision(12)).join("-");
  const id = safeSymbol + ":" + interval + ":level-breakout-setup:" +
    selected.side + ":" + levelKey + ":" + String(last.time);

  return {
    id,
    kind: "Level breakout",
    symbol: safeSymbol,
    interval,
    exchange: "Binance USD-M",
    direction,
    detectedAt: Date.now(),
    triggerTime: last.time,
    levelPrice: selected.nearest,
    levelPrices: selected.levels,
    entryPrice: price,
    status: "forming",
    lifecycleStage: "watch",
    isContextOnly: true,
    detectorVersion: "level-breakout-pair/0.5.0",
    description: "Раннее предупреждение до касания уровня: цена подходит к паре swing-" +
      (selected.side === "resistance" ? "сопротивления" : "поддержки") + ": " +
      selected.levels.map((value) => value.toPrecision(8)).join(" / ") +
      ". Ближайшая граница в " + distanceAtr.toFixed(2) + " ATR; pivot подтверждён одной закрытой свечой справа. " +
      "Это кандидат на пробой, а не подтверждённый вход.",
    structureSnapshot: structure,
    sourceCandles: candles.slice(-240).map((candle) => ({ ...candle })),
  };
}

export function detectLevelBounce(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 24 || structure.atr <= 0) return null;
  const seconds = intervalSeconds(interval);
  const latestCloseTime = last.time + seconds;
  const tolerance = Math.max(structure.atr * 0.22, last.close * 0.00045);
  const candidates = [
    ...levelsForSide(structure, "support").map((level) => ({ level, direction: "long" as const })),
    ...levelsForSide(structure, "resistance").map((level) => ({ level, direction: "short" as const })),
  ].sort((a, b) => Math.abs(a.level.price - last.close) - Math.abs(b.level.price - last.close));

  for (const { level, direction } of candidates) {
    const issuedAt = level.lastTouchTime + seconds;
    if (issuedAt >= latestCloseTime) continue;
    const targetCandidates = direction === "long"
      ? structure.resistance.filter((item) => item.price > level.price)
      : structure.support.filter((item) => item.price < level.price);
    const targetLevel = targetCandidates.sort((a, b) =>
      Math.abs(a.price - level.price) - Math.abs(b.price - level.price),
    )[0]?.price;
    const lifecycle = evaluateDigashLevelBounceLifecycle({
      direction,
      level: level.price,
      levelKind: level.touches >= 2 ? "horizontal-cluster" : "swing-extreme",
      touchCount: Math.max(1, level.touches),
      issuedAt,
      zoneLow: level.price - tolerance,
      zoneHigh: level.price + tolerance,
      approachDistance: Math.max(tolerance * 2, structure.atr * 0.8),
      targetLevel,
      candles,
      intervalSeconds: seconds,
      asOf: latestCloseTime,
    });
    if (lifecycle.stage !== "confirmed" || lifecycle.reactionConfirmedAt !== latestCloseTime) continue;
    const stopPrice = direction === "long"
      ? Math.min(last.low, level.price - tolerance * 0.2) - stopBuffer(level.price, structure.atr)
      : Math.max(last.high, level.price + tolerance * 0.2) + stopBuffer(level.price, structure.atr);
    const event = buildTradeEvent({
      kind: "Level bounce",
      candles,
      structure,
      symbol,
      interval,
      direction,
      levelPrice: level.price,
      stopPrice,
      context,
      touches: lifecycle.touchCount,
      description: `Отскок от ${lifecycle.levelInterpretation === "multi-touch-level-check-liquidity-build-up" ? "многократно тестируемого горизонтального уровня" : "одиночного swing-экстремума"}: зафиксированы подход, первое касание и закрытая свеча реакции. ${lifecycle.densityInterpretation === "no-density-context" ? "Данные о плотности не подменяются предположениями." : lifecycle.densityInterpretation}.`,
    });
    if (event) return event;
  }
  return null;
}

export function detectLevelFakeout(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 24 || structure.atr <= 0) return null;
  const seconds = intervalSeconds(interval);
  const closeTime = last.time + seconds;
  const sweepBuffer = Math.max(structure.atr * 0.12, last.close * 0.0003);
  const reclaimBuffer = Math.max(structure.atr * 0.04, last.close * 0.0001);
  const candidates = [
    ...levelsForSide(structure, "support").map((level) => ({ level, direction: "long" as const })),
    ...levelsForSide(structure, "resistance").map((level) => ({ level, direction: "short" as const })),
  ].sort((a, b) => b.level.touches - a.level.touches);

  for (const { level, direction } of candidates) {
    // Search recent pre-sweep closes, then let the lifecycle distinguish a
    // same-bar wick rejection from a reclaim on a later completed candle.
    const firstApproach = Math.max(0, candles.length - 9);
    for (let approachIndex = candles.length - 2; approachIndex >= firstApproach; approachIndex -= 1) {
      const approach = candles[approachIndex];
      if (!approach.closed) continue;
      if (direction === "long" ? approach.close < level.price : approach.close > level.price) continue;
      const issuedAt = approach.time + seconds;
      const lifecycle = evaluateDigashFakeoutLifecycle({
        direction,
        level: level.price,
        approachClose: approach.close,
        issuedAt,
        sweepBuffer,
        reclaimBuffer,
        candles: candles.filter((item) => item.time >= issuedAt),
        intervalSeconds: seconds,
        asOf: closeTime,
      });
      if (lifecycle.stage !== "reclaimed" || lifecycle.reclaimedAt !== closeTime || lifecycle.sweepAt === undefined) continue;
      const sweep = candles.find((item) => item.time === lifecycle.sweepAt);
      if (!sweep) continue;
      const stopPrice = direction === "long"
        ? sweep.low - stopBuffer(level.price, structure.atr)
        : sweep.high + stopBuffer(level.price, structure.atr);
      const delayBars = Math.max(0, candles.findIndex((item) => item.time === last.time) - candles.findIndex((item) => item.time === sweep.time));
      const event = buildTradeEvent({
        kind: "Level fakeout",
        candles,
        structure,
        symbol,
        interval,
        direction,
        levelPrice: level.price,
        stopPrice,
        context,
        touches: level.touches,
        description: lifecycle.reclaimMode === "same-candle"
          ? `Закол ${level.price.toPrecision(7)}: тень сняла ликвидность за уровнем, а та же свеча закрылась обратно через него.`
          : `Отложенный ложный пробой ${level.price.toPrecision(7)}: после снятия ликвидности цена вернулась и закрылась обратно через уровень через ${delayBars} свеч(и).`,
      });
      if (event) return event;
    }
  }
  return null;
}

export function detectStructureBreak(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  const previous = candles.at(-2);
  if (!last || !previous?.closed || candles.length < 50 || structure.atr <= 0) return null;
  // Historical structure must include previously taken swings as well as still-active levels.
  // Active flags describe whether a level is currently intact, not whether the pivot existed.
  const pivots = (structure.pivots ?? []).slice().sort((a, b) => a.time - b.time);
  const highs = pivots.filter((pivot) => pivot.side === "resistance");
  const lows = pivots.filter((pivot) => pivot.side === "support");
  if (highs.length < 3 || lows.length < 3) return null;
  const [h0, h1, h2] = highs.slice(-3);
  const [l0, l1, l2] = lows.slice(-3);
  const tolerance = Math.max(structure.atr * 0.08, last.close * 0.00025);
  const bullishBias = h1.price > h0.price + tolerance && l1.price > l0.price + tolerance;
  const bearishBias = h1.price < h0.price - tolerance && l1.price < l0.price - tolerance;
  if (!bullishBias && !bearishBias) return null;
  const priorWindow = candles.slice(-49, -1);
  const trendMove = priorWindow.length >= 24 ? priorWindow.at(-1)!.close - priorWindow[0].close : 0;
  const seconds = intervalSeconds(interval);
  const closeTime = last.time + seconds;

  // Digash's public MSS setup: a clear primary trend, a countertrend swing
  // sequence, a break of the last corrective pivot, then an entry on its
  // first retest. This is not a trade entry at the breakout candle.
  const bullishCorrection = bullishBias && trendMove > 0
    && h2.time > h1.time && l2.time > l1.time
    && h2.price < h1.price - tolerance && l2.price < l1.price - tolerance;
  const bearishCorrection = bearishBias && trendMove < 0
    && h2.time > h1.time && l2.time > l1.time
    && h2.price > h1.price + tolerance && l2.price > l1.price + tolerance;

  if (bullishCorrection && previous.close <= h2.price + tolerance && last.close > h2.price + tolerance) {
    const zone = Math.max(structure.atr * 0.24, last.close * 0.0004);
    const event = buildContextEvent({
      kind: "MSS", candles, structure, symbol, interval, direction: "long",
      levelPrice: h2.price, bias: "bullish", context,
      idSuffix: `bullish-${h0.time}-${h1.time}-${h2.time}-${l0.time}-${l1.time}-${l2.time}-${last.time}`,
      description: "MSS вверх после коррекции в bullish-тренде: локальная последовательность lower high / lower low сломана закрытием выше последнего lower high. По модели Digash вход ищется на первом ретесте зоны слома, а не на самой свече пробоя.",
    });
    return event ? {
      ...event,
      lifecycleStage: "waiting-for-retest",
      lifecycleDetail: "MSS · WAITING FOR FIRST RETEST",
      structureBreakMode: "mss",
      retestZoneLow: h2.price - zone,
      retestZoneHigh: h2.price + zone,
      breakoutCloseTime: closeTime,
    } : null;
  }

  if (bearishCorrection && previous.close >= l2.price - tolerance && last.close < l2.price - tolerance) {
    const zone = Math.max(structure.atr * 0.24, last.close * 0.0004);
    const event = buildContextEvent({
      kind: "MSS", candles, structure, symbol, interval, direction: "short",
      levelPrice: l2.price, bias: "bearish", context,
      idSuffix: `bearish-${h0.time}-${h1.time}-${h2.time}-${l0.time}-${l1.time}-${l2.time}-${last.time}`,
      description: "MSS вниз после коррекции в bearish-тренде: локальная последовательность higher high / higher low сломана закрытием ниже последнего higher low. По модели Digash вход ищется на первом ретесте зоны слома, а не на самой свече пробоя.",
    });
    return event ? {
      ...event,
      lifecycleStage: "waiting-for-retest",
      lifecycleDetail: "MSS · WAITING FOR FIRST RETEST",
      structureBreakMode: "mss",
      retestZoneLow: l2.price - zone,
      retestZoneHigh: l2.price + zone,
      breakoutCloseTime: closeTime,
    } : null;
  }

  // BOS is a separate continuation event: the break agrees with established
  // HH/HL or LH/LL structure and does not require the corrective MSS pattern.
  if (bullishBias && trendMove > 0 && previous.close <= h2.price + tolerance && last.close > h2.price + tolerance) {
    const stopPrice = l2.price - stopBuffer(l2.price, structure.atr);
    return buildTradeEvent({
      kind: "BOS", candles, structure, symbol, interval, direction: "long",
      levelPrice: h2.price, stopPrice, context, touches: 1,
      description: "Bullish BOS: закрытие выше последнего подтверждённого swing high в согласии с последовательностью HH/HL. Это структурное продолжение, а не раннее предупреждение о подходе к горизонтальным уровням.",
    });
  }
  if (bearishBias && trendMove < 0 && previous.close >= l2.price - tolerance && last.close < l2.price - tolerance) {
    const stopPrice = h2.price + stopBuffer(h2.price, structure.atr);
    return buildTradeEvent({
      kind: "BOS", candles, structure, symbol, interval, direction: "short",
      levelPrice: l2.price, stopPrice, context, touches: 1,
      description: "Bearish BOS: закрытие ниже последнего подтверждённого swing low в согласии с последовательностью LH/LL. Это структурное продолжение, а не раннее предупреждение о подходе к горизонтальным уровням.",
    });
  }
  return null;
}

export function detectRetest(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 30 || structure.atr <= 0) return null;
  const atr = structure.atr;
  const tolerance = Math.max(atr * 0.24, last.close * 0.0004);
  const seconds = intervalSeconds(interval);
  const latestCloseTime = last.time + seconds;
  const candidates = (structure.pivots ?? [])
    .slice()
    .sort((a, b) => b.time - a.time)
    .slice(0, 18);

  for (const pivot of candidates) {
    const pivotIndex = candles.findIndex((candle) => candle.time >= pivot.time);
    if (pivotIndex < 0 || pivotIndex >= candles.length - 3) continue;
    const direction = pivot.side === "resistance" ? "long" as const : "short" as const;
    const level = pivot.price;
    const firstSearch = Math.max(pivotIndex + 1, candles.length - 24);
    let breakIndex = -1;
    for (let index = firstSearch; index < candles.length - 1; index += 1) {
      const prior = candles[index - 1];
      const current = candles[index];
      const broke = direction === "long"
        ? prior.close <= level + tolerance * 0.15 && current.close > level + tolerance * 0.15
        : prior.close >= level - tolerance * 0.15 && current.close < level - tolerance * 0.15;
      if (broke) breakIndex = index;
    }
    if (breakIndex < 0) continue;
    const breakoutBar = candles[breakIndex];
    const breakoutHistory = candles.slice(0, breakIndex + 1);
    const breakoutDelta = takerDelta(breakoutBar);
    const breakoutFlowAligned = breakoutDelta !== null && breakoutDelta * directionSign(direction) >= 0.1;
    if (bodyRatio(breakoutBar) < 0.48
      || (direction === "long" ? closeLocation(breakoutBar) < 0.62 : closeLocation(breakoutBar) > 0.38)
      || (quoteVolumeRatio(breakoutHistory) < 1.15 && !breakoutFlowAligned)) continue;

    const breakoutCloseTime = breakoutBar.time + seconds;
    if (latestCloseTime <= breakoutCloseTime) continue;
    const lifecycle = evaluateDigashRetestLifecycle({
      direction,
      level,
      breakoutAt: breakoutCloseTime,
      breakoutClose: breakoutBar.close,
      zoneLow: level - tolerance,
      zoneHigh: level + tolerance,
      candles: candles.filter((item) => item.time >= breakoutCloseTime),
      intervalSeconds: seconds,
      asOf: latestCloseTime,
    });
    if (lifecycle.stage !== "confirmed" || lifecycle.confirmedAt !== latestCloseTime) continue;

    const stopPrice = direction === "long"
      ? Math.min(last.low, level - atr * 0.12) - stopBuffer(level, atr)
      : Math.max(last.high, level + atr * 0.12) + stopBuffer(level, atr);
    const event = buildTradeEvent({
      kind: "Retest",
      candles,
      structure,
      symbol,
      interval,
      direction,
      levelPrice: level,
      stopPrice,
      context,
      touches: 1,
      description: `Первый ретест после закрытого пробоя: возврат в зону ${level.toPrecision(7)}, удержание уровня в новой роли и закрытая свеча реакции. Лимитный вход — только кандидат; факт исполнения не предполагается.`,
    });
    if (event) return event;
  }
  return null;
}

interface SourcedTrendPivot {
  index: number;
  time: number;
  price: number;
  confirmedAt: number;
}

function sourcedTrendPivots(
  candlesInput: Candle[],
  interval: Interval,
  periodInput: number,
  source: "high-low" | "close",
): { candles: Candle[]; highs: SourcedTrendPivot[]; lows: SourcedTrendPivot[]; period: number } {
  const candles = candlesInput.filter((item) => item.closed);
  const period = Math.max(2, Math.round(periodInput));
  const seconds = intervalSeconds(interval);
  const highs: SourcedTrendPivot[] = [];
  const lows: SourcedTrendPivot[] = [];
  for (let index = period; index < candles.length - period; index += 1) {
    const current = candles[index];
    const high = source === "close" ? current.close : current.high;
    const low = source === "close" ? current.close : current.low;
    const left = candles.slice(index - period, index);
    const right = candles.slice(index + 1, index + period + 1);
    const highValues = [...left, ...right].map((item) => source === "close" ? item.close : item.high);
    const lowValues = [...left, ...right].map((item) => source === "close" ? item.close : item.low);
    const confirmedAt = candles[index + period].time + seconds;
    if (highValues.every((value) => value < high)) highs.push({ index, time: current.time, price: high, confirmedAt });
    if (lowValues.every((value) => value > low)) lows.push({ index, time: current.time, price: low, confirmedAt });
  }
  return { candles, highs, lows, period };
}

function linePathValidBetweenAnchors(
  candles: Candle[],
  first: SourcedTrendPivot,
  second: SourcedTrendPivot,
  side: "lower" | "upper",
  source: "high-low" | "close",
  tolerancePercent: number,
): boolean {
  const slope = (second.price - first.price) / (second.time - first.time);
  if (!Number.isFinite(slope) || slope === 0) return false;
  for (let index = first.index + 1; index <= second.index; index += 1) {
    const candle = candles[index];
    const projected = first.price + slope * (candle.time - first.time);
    const reference = source === "close" ? candle.close : side === "lower" ? candle.low : candle.high;
    const tolerance = Math.max(reference * tolerancePercent / 100, Math.abs(reference) * 1e-8);
    if (side === "lower" ? reference < projected - tolerance : reference > projected + tolerance) return false;
  }
  return true;
}

export function detectTrendlineReaction(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 60 || structure.atr <= 0) return null;
  const period = context.trendlinePeriod ?? 20;
  const historyBars = context.trendlineHistoryBars ?? 400;
  const source = context.trendlineAnchorSource ?? "high-low";
  const parsed = sourcedTrendPivots(candles.slice(-historyBars), interval, period, source);
  if (parsed.candles.length < parsed.period * 2 + 12) return null;
  const seconds = intervalSeconds(interval);
  const closeTime = last.time + seconds;
  const tolerance = Math.max(structure.atr * 0.12, last.close * 0.0003);
  const tolerancePercent = DIGASH_TRENDLINE_TOLERANCE_PERCENT[interval] ?? 0.1;
  const candidates: Array<{ side: "lower" | "upper"; first: SourcedTrendPivot; second: SourcedTrendPivot }> = [];

  for (const side of ["lower", "upper"] as const) {
    const pivots = (side === "lower" ? parsed.lows : parsed.highs).slice(-10);
    for (let firstIndex = 0; firstIndex < pivots.length - 1; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < pivots.length; secondIndex += 1) {
        const first = pivots[firstIndex];
        const second = pivots[secondIndex];
        const rising = second.price > first.price + tolerance * 0.1;
        const falling = second.price < first.price - tolerance * 0.1;
        if (side === "lower" ? !rising : !falling) continue;
        if (!linePathValidBetweenAnchors(parsed.candles, first, second, side, source, tolerancePercent)) continue;
        if (second.confirmedAt >= closeTime) continue;
        candidates.push({ side, first, second });
      }
    }
  }
  candidates.sort((a, b) => b.second.confirmedAt - a.second.confirmedAt);

  for (const candidate of candidates) {
    const direction = candidate.side === "lower" ? "long" as const : "short" as const;
    const lifecycle = evaluateDigashTrendlineBounce({
      direction,
      side: candidate.side,
      firstAnchor: { time: candidate.first.time, price: candidate.first.price, confirmedAt: candidate.first.confirmedAt },
      secondAnchor: { time: candidate.second.time, price: candidate.second.price, confirmedAt: candidate.second.confirmedAt },
      anchorSource: source,
      period: parsed.period,
      touchTolerance: tolerance,
      issuedAt: candidate.second.confirmedAt,
      minimumTouchesToConfirm: 3,
      entryPlan: "direct-trendline-bounce",
      candles: parsed.candles.filter((item) => item.time >= candidate.second.confirmedAt),
      intervalSeconds: seconds,
      asOf: closeTime,
    });
    if (lifecycle.stage !== "confirmed" || lifecycle.confirmedAt !== closeTime) continue;
    const linePrice = lifecycle.projectedLinePrice ?? last.close;
    const relevantLevels = direction === "long"
      ? levelsForSide(structure, "support")
      : levelsForSide(structure, "resistance");
    const horizontalConfluence = relevantLevels.some((level) =>
      Math.abs(level.price - linePrice) <= Math.max(structure.atr * 0.45, linePrice * 0.001),
    );
    const stopPrice = direction === "long"
      ? Math.min(last.low, linePrice - tolerance * 0.2) - stopBuffer(linePrice, structure.atr)
      : Math.max(last.high, linePrice + tolerance * 0.2) + stopBuffer(linePrice, structure.atr);
    const event = buildTradeEvent({
      kind: "Trendline", candles, structure, symbol, interval, direction,
      levelPrice: linePrice, stopPrice, context, touches: lifecycle.touchCount,
      extraConfluence: horizontalConfluence ? 1 : 0,
      description: `Отскок от наклонной ${candidate.side === "lower" ? "восходящей поддержки" : "нисходящего сопротивления"}: две подтверждённые точки задают линию, третье касание и направленная реакция свечи подтверждают формацию (${source === "close" ? "Close" : "High/Low"}, period ${parsed.period}). ${horizontalConfluence ? "Есть совпадение с горизонтальным уровнем." : "Горизонтальное совпадение не обязательно."}`,
    });
    if (event) return {
      ...event,
      trendlineBounceModel: {
        side: candidate.side,
        anchors: [
          { time: candidate.first.time, price: candidate.first.price, confirmedAt: candidate.first.confirmedAt },
          { time: candidate.second.time, price: candidate.second.price, confirmedAt: candidate.second.confirmedAt },
        ],
        anchorSource: source,
        period: parsed.period,
        touchTolerance: tolerance,
      },
    };
  }
  return null;
}

export function detectTrendlineBreak(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 80 || structure.atr <= 0) return null;
  const period = context.trendlinePeriod ?? 20;
  const historyBars = context.trendlineHistoryBars ?? 400;
  const source = context.trendlineAnchorSource ?? "high-low";
  const parsed = sourcedTrendPivots(candles.slice(-historyBars), interval, period, source);
  if (parsed.candles.length < parsed.period * 2 + 12) return null;
  const seconds = intervalSeconds(interval);
  const closeTime = last.time + seconds;
  const tolerancePercent = DIGASH_TRENDLINE_TOLERANCE_PERCENT[interval] ?? 0.1;
  const breakTolerance = Math.max(structure.atr * 0.08, last.close * 0.00025);

  for (const side of ["lower", "upper"] as const) {
    const pivots = (side === "lower" ? parsed.lows : parsed.highs).slice(-14);
    for (let firstIndex = 0; firstIndex < pivots.length - 2; firstIndex += 1) {
      for (let lastIndex = firstIndex + 2; lastIndex < pivots.length; lastIndex += 1) {
        for (let middleIndex = firstIndex + 1; middleIndex < lastIndex; middleIndex += 1) {
          const first = pivots[firstIndex];
          const middle = pivots[middleIndex];
          const final = pivots[lastIndex];
          if (side === "lower"
            ? !(first.price <= middle.price && middle.price <= final.price)
            : !(first.price >= middle.price && middle.price >= final.price)) continue;
          const slope = (final.price - first.price) / (final.time - first.time);
          if (side === "lower" ? slope <= 0 : slope >= 0) continue;
          const projectedMiddle = first.price + slope * (middle.time - first.time);
          const anchorTolerance = middle.price * tolerancePercent / 100;
          if (Math.abs(middle.price - projectedMiddle) > anchorTolerance) continue;
          const issuedAt = final.confirmedAt;
          if (issuedAt >= closeTime) continue;

          // A candidate line must have held before this bar. The current bar is
          // deliberately excluded here so the lifecycle can label its wick
          // probe or close-confirmed break without look-ahead.
          let held = true;
          for (let index = first.index + 1; index < parsed.candles.length - 1; index += 1) {
            const item = parsed.candles[index];
            const projected = first.price + slope * (item.time - first.time);
            const reference = source === "close" ? item.close : side === "lower" ? item.low : item.high;
            const pathTolerance = Math.max(reference * tolerancePercent / 100, Math.abs(reference) * 1e-8);
            if (side === "lower" ? reference < projected - pathTolerance : reference > projected + pathTolerance) {
              held = false;
              break;
            }
          }
          if (!held) continue;

          const lifecycle = evaluateDigashTrendlineBreak({
            side,
            anchors: [
              { time: first.time, price: first.price, confirmedAt: first.confirmedAt },
              { time: middle.time, price: middle.price, confirmedAt: middle.confirmedAt },
              { time: final.time, price: final.price, confirmedAt: final.confirmedAt },
            ],
            anchorSource: source,
            period: parsed.period,
            anchorTolerance,
            breakTolerance,
            issuedAt,
            confirmationMode: "first-close",
            candles: parsed.candles.filter((item) => item.time >= issuedAt),
            intervalSeconds: seconds,
            asOf: closeTime,
          });

          if (lifecycle.linePriceAtAsOf === null) continue;
          if (lifecycle.stage === "confirmed" && lifecycle.confirmedAt === closeTime) {
            const base = candles.slice(-7, -1);
            const stopPrice = lifecycle.direction === "long"
              ? Math.min(...base.map((item) => item.low), lifecycle.linePriceAtAsOf - breakTolerance) - stopBuffer(lifecycle.linePriceAtAsOf, structure.atr)
              : Math.max(...base.map((item) => item.high), lifecycle.linePriceAtAsOf + breakTolerance) + stopBuffer(lifecycle.linePriceAtAsOf, structure.atr);
            const event = buildTradeEvent({
              kind: "Trendline break", candles, structure, symbol, interval,
              direction: lifecycle.direction, levelPrice: lifecycle.linePriceAtAsOf,
              stopPrice, context, touches: 3,
              description: `${side === "lower" ? "Пробой восходящей поддержки вниз" : "Пробой нисходящего сопротивления вверх"}: закрытие свечи прошло за подтверждённую трёхточечную линию (${source === "close" ? "Close" : "High/Low"}, period ${period}). Использовано подтверждение одним закрытием; двухсвечное подтверждение не навязывается. Ретест сломанной линии отслеживается отдельно.`,
            });
            return event ? {
              ...event,
              lifecycleStage: "confirmed",
              lifecycleDetail: "TRENDLINE BREAK · CONFIRMED",
              trendlineBreakModel: {
                side,
                anchors: [
                  { time: first.time, price: first.price, confirmedAt: first.confirmedAt },
                  { time: middle.time, price: middle.price, confirmedAt: middle.confirmedAt },
                  { time: final.time, price: final.price, confirmedAt: final.confirmedAt },
                ],
                anchorSource: source,
                period: parsed.period,
                anchorTolerance,
                breakTolerance,
                issuedAt,
              },
            } : null;
          }

          if (lifecycle.stage === "wick-pierce" && lifecycle.wickRejectedAt === closeTime) {
            const event = buildContextEvent({
              kind: "Trendline break", candles, structure, symbol, interval,
              direction: lifecycle.direction,
              levelPrice: lifecycle.linePriceAtAsOf,
              context,
              idSuffix: `wick-${side}-${first.time}-${middle.time}-${final.time}-${last.time}`,
              description: `Ложный прокол ${side === "lower" ? "восходящей поддержки" : "нисходящего сопротивления"}: тень прошла линию, но свеча закрылась на исходной стороне. Это не подтверждённый пробой.`,
            });
            if (event) return {
              ...event,
              lifecycleStage: "wick-pierce",
              lifecycleDetail: "WICK PIERCE · REJECTED",
              trendlineBreakModel: {
                side,
                anchors: [
                  { time: first.time, price: first.price, confirmedAt: first.confirmedAt },
                  { time: middle.time, price: middle.price, confirmedAt: middle.confirmedAt },
                  { time: final.time, price: final.price, confirmedAt: final.confirmedAt },
                ],
                anchorSource: source,
                period: parsed.period,
                anchorTolerance,
                breakTolerance,
                issuedAt,
              },
            };
          }
        }
      }
    }
  }
  return null;
}

export function detectConsolidationBreakout(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 40 || structure.atr <= 0) return null;
  const box = candles.slice(-25, -1);
  const high = Math.max(...box.map((item) => item.high));
  const low = Math.min(...box.map((item) => item.low));
  const height = high - low;
  if (!(height > 0) || height > structure.atr * 3.6) return null;

  const recentAvg = avg(box.slice(-6).map((item) => item.quoteVolume));
  const baseAvg = avg(box.slice(0, -6).map((item) => item.quoteVolume));
  const volumeContracted = baseAvg > 0 && recentAvg <= baseAvg * 1.05;
  const volRatio = quoteVolumeRatio(candles);
  const countRatio = tradeCountRatio(candles);
  const delta = takerDelta(last);
  const expandingParticipation = volRatio >= 1.45 || countRatio >= 1.35
    || (delta !== null && Math.abs(delta) >= 0.12);
  if (!volumeContracted || !expandingParticipation || bodyRatio(last) < 0.52) return null;

  const buffer = Math.max(structure.atr * 0.08, last.close * 0.00025);
  if (last.close > high + buffer && closeLocation(last) >= 0.67) {
    const stopPrice = high - Math.max(height * 0.18, structure.atr * 0.15);
    return buildTradeEvent({
      kind: "Consolidation",
      candles,
      structure,
      symbol,
      interval,
      direction: "long",
      levelPrice: high,
      stopPrice,
      context,
      touches: 2,
      description: `Выход вверх из 24-свечной проторговки: диапазон ${(height / structure.atr).toFixed(1)} ATR, объём в базе сжался, на пробой пришло участие ${volRatio.toFixed(1)}×.`,
    });
  }
  if (last.close < low - buffer && closeLocation(last) <= 0.33) {
    const stopPrice = low + Math.max(height * 0.18, structure.atr * 0.15);
    return buildTradeEvent({
      kind: "Consolidation",
      candles,
      structure,
      symbol,
      interval,
      direction: "short",
      levelPrice: low,
      stopPrice,
      context,
      touches: 2,
      description: `Выход вниз из 24-свечной проторговки: диапазон ${(height / structure.atr).toFixed(1)} ATR, объём в базе сжался, на пробой пришло участие ${volRatio.toFixed(1)}×.`,
    });
  }
  return null;
}

export function detectDensityReaction(
  candles: Candle[],
  structure: StructureSnapshot,
  walls: DensityWall[],
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 24 || structure.atr <= 0) return null;
  const atr = structure.atr;
  const averageCandleNotional = avg(candles.slice(-21, -1).map((item) => item.quoteVolume));
  const turnover24h = context.activity?.quoteVolume ?? 0;
  // Digash's public client scales "big/medium" wall size by the coin's own
  // 24h turnover. These are conservative local approximations of those tiers.
  const turnoverWallFloor = turnover24h >= 5_000_000_000 ? 5_000_000
    : turnover24h >= 1_000_000_000 ? 2_000_000
      : turnover24h >= 500_000_000 ? 1_000_000
        : turnover24h >= 100_000_000 ? 500_000 : 200_000;
  const minWallUsd = Math.max(turnoverWallFloor, averageCandleNotional * 1.5);
  const maxDistancePct = clamp((atr / last.close) * 100 * 0.55, 0.12, 0.6);
  const candidates = walls
    .filter((wall) => wall.symbol === symbol && wall.notionalUsd >= minWallUsd)
    .filter((wall) => wall.observedForMs >= 3 * 60_000)
    .filter((wall) => wall.distancePct <= maxDistancePct)
    .sort((a, b) => b.notionalUsd - a.notionalUsd);

  for (const wall of candidates) {
    const direction = wall.side === "buy" ? "long" : "short";
    const supportOrResistance = wall.side === "buy"
      ? [...structure.support, ...(structure.rays ?? []).filter((ray) => ray.side === "support")]
      : [...structure.resistance, ...(structure.rays ?? []).filter((ray) => ray.side === "resistance")];
    const confluence = supportOrResistance.some((level) =>
      Math.abs(level.price - wall.price) <= Math.max(atr * 0.25, wall.price * 0.001),
    );
    if (!confluence) continue;

    const reactionTolerance = Math.max(atr * 0.16, wall.price * 0.0003);
    const reacted = wall.side === "buy"
      ? last.low <= wall.price + reactionTolerance
        && last.close > wall.price + atr * 0.08
        && last.close > last.open && closeLocation(last) >= 0.58
      : last.high >= wall.price - reactionTolerance
        && last.close < wall.price - atr * 0.08
        && last.close < last.open && closeLocation(last) <= 0.42;
    if (!reacted) continue;

    const stopPrice = wall.side === "buy"
      ? Math.min(last.low, wall.price - reactionTolerance * 0.5) - stopBuffer(wall.price, atr)
      : Math.max(last.high, wall.price + reactionTolerance * 0.5) + stopBuffer(wall.price, atr);
    const event = buildTradeEvent({
      kind: "Density reaction",
      candles,
      structure,
      symbol,
      interval,
      direction,
      levelPrice: wall.price,
      stopPrice,
      context,
      touches: Math.max(1, supportOrResistance.find((level) =>
        Math.abs(level.price - wall.price) <= Math.max(atr * 0.25, wall.price * 0.001),
      )?.touches ?? 1),
      extraConfluence: 1 + (wall.observedForMs >= 30 * 60_000 ? 1 : 0),
      description: `Отскок от наблюдаемой ${wall.side === "buy" ? "bid" : "ask"}-плотности $ ${Math.round(wall.notionalUsd).toLocaleString("en-US")} (${Math.round(wall.observedForMs / 60_000)} мин. наблюдения), совмещённой со структурным уровнем. Стакан Binance частичный: плотность может быть снята.`,
    });
    if (event) return event;
  }
  return null;
}

export function detectFallingKnife(
  candles: Candle[],
  structure: StructureSnapshot,
  walls: DensityWall[],
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || !["1m", "3m", "5m"].includes(interval) || candles.length < 24 || structure.atr <= 0) return null;

  // This is a reversal-after-impulse play, not a blind countertrend entry.
  // Digash's public 13-label taxonomy calls it "FallingKnife"; its tutorial
  // uses Volume Splash to find active coins, then waits for a real turn and DOM.
  const activity = context.activity;
  if (!activity || activity.quoteVolume < 70_000_000) return null;

  const impulseWindow = candles.filter((candle) =>
    candle.time >= last.time - 10 * 60 && candle.time < last.time,
  );
  if (impulseWindow.length < 2) return null;
  const impulseStart = impulseWindow[0].open;
  const impulseEnd = impulseWindow.at(-1)!.close;
  if (!(impulseStart > 0)) return null;
  const impulsePct = ((impulseEnd - impulseStart) / impulseStart) * 100;
  const direction = impulsePct <= -4 ? "long" : impulsePct >= 4 ? "short" : null;
  if (!direction) return null;

  const atr = structure.atr;
  const expectedWallSide = direction === "long" ? "buy" : "sell";
  const wallDistanceLimit = clamp((atr / last.close) * 100 * 0.45, 0.12, 0.5);
  const averageCandleNotional = avg(candles.slice(-21, -1).map((item) => item.quoteVolume));
  const minWallNotional = Math.max(500_000, averageCandleNotional * 2);
  const recentLow = Math.min(...impulseWindow.map((candle) => candle.low));
  const recentHigh = Math.max(...impulseWindow.map((candle) => candle.high));
  const wallProximity = Math.max(atr * 0.22, last.close * 0.0007);

  const candidates = walls
    .filter((wall) => wall.symbol === symbol && wall.side === expectedWallSide)
    .filter((wall) => wall.notionalUsd >= minWallNotional)
    .filter((wall) => wall.observedForMs >= 60_000)
    .filter((wall) => wall.distancePct <= wallDistanceLimit)
    .filter((wall) => direction === "long"
      ? Math.abs(wall.price - recentLow) <= wallProximity
      : Math.abs(wall.price - recentHigh) <= wallProximity)
    .sort((a, b) => b.notionalUsd - a.notionalUsd);

  const delta = takerDelta(last);
  const alignedFlow = delta !== null && delta * directionSign(direction) >= 0.1;
  const candleConfirmed = direction === "long"
    ? last.close > last.open && closeLocation(last) >= 0.62 && bodyRatio(last) >= 0.35
    : last.close < last.open && closeLocation(last) <= 0.38 && bodyRatio(last) >= 0.35;
  if (!candleConfirmed || !alignedFlow) return null;

  for (const wall of candidates) {
    const stopPrice = direction === "long"
      ? Math.min(last.low, wall.price) - stopBuffer(wall.price, atr)
      : Math.max(last.high, wall.price) + stopBuffer(wall.price, atr);
    const event = buildTradeEvent({
      kind: "Falling knife",
      candles,
      structure,
      symbol,
      interval,
      direction,
      levelPrice: wall.price,
      stopPrice,
      context,
      touches: 1,
      extraConfluence: 2,
      description: direction === "long"
        ? `Нож LONG после импульсного слива ${Math.abs(impulsePct).toFixed(1)}% за ~10 минут: 24ч оборот ${(activity.quoteVolume / 1e6).toFixed(0)} млн $, bid-плотность ${Math.round(wall.notionalUsd).toLocaleString("en-US")} $ удерживалась ${Math.round(wall.observedForMs / 60_000)} мин., закрытая свеча показывает откуп и taker-перевес. Стоп за реакцией/плотностью; цель — ближайшая структура. Не входить в падающую свечу.`
        : `Нож SHORT после импульсного пампа ${impulsePct.toFixed(1)}% за ~10 минут: 24ч оборот ${(activity.quoteVolume / 1e6).toFixed(0)} млн $, ask-плотность ${Math.round(wall.notionalUsd).toLocaleString("en-US")} $ удерживалась ${Math.round(wall.observedForMs / 60_000)} мин., закрытая свеча показывает продажи и taker-перевес. Стоп за реакцией/плотностью; цель — ближайшая структура. Не шортить растущую свечу вслепую.`,
    });
    if (event) return event;
  }
  return null;
}

export function detectLimitOrderBounce(
  candles: Candle[],
  structure: StructureSnapshot,
  walls: DensityWall[],
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  const turnover = context.activity?.quoteVolume ?? 0;
  if (!last || !finite(turnover) || turnover < 5_000_000 || structure.atr <= 0) return null;

  // This is a pre-touch watch alert, not a confirmed bounce or a filled order.
  // Digash describes a limit entry just in front of a meaningful wall, with
  // invalidation beyond the wall and the next opposing level as the exit area.
  const mediumWallFloor = turnover >= 5_000_000_000 ? 3_000_000
    : turnover >= 1_000_000_000 ? 1_000_000
      : turnover >= 500_000_000 ? 500_000
        : turnover >= 100_000_000 ? 200_000 : 150_000;
  const maxDistancePct = clamp((structure.atr / last.close) * 100 * 0.5, 0.12, 0.55);
  const confluenceTolerance = Math.max(structure.atr * 0.4, last.close * 0.001);
  const candidates = walls
    .filter((wall) => wall.symbol === symbol && wall.notionalUsd >= mediumWallFloor)
    .filter((wall) => wall.observedForMs >= 2 * 60_000)
    .filter((wall) => wall.distancePct > 0 && wall.distancePct <= maxDistancePct)
    .map((wall) => ({
      wall,
      direction: wall.side === "buy" ? "long" as const : "short" as const,
    }))
    .filter(({ wall, direction }) => direction === "long" ? wall.price < last.close : wall.price > last.close)
    .filter(({ wall, direction }) => {
      const levels = direction === "long" ? levelsForSide(structure, "support") : levelsForSide(structure, "resistance");
      return levels.some((level) => Math.abs(level.price - wall.price) <= confluenceTolerance);
    })
    .sort((a, b) => b.wall.notionalUsd - a.wall.notionalUsd);

  for (const { wall, direction } of candidates) {
    // Don't label a wall as a pre-entry opportunity once the latest candle
    // has already traded through the wall price.
    const stillAhead = direction === "long" ? last.low > wall.price : last.high < wall.price;
    if (!stillAhead) continue;
    const sign = directionSign(direction);
    const delta = takerDelta(last);
    const earlyFlow = delta !== null && delta * sign >= 0.05;
    const idPrice = Math.round(wall.price / Math.max(structure.atr * 0.05, wall.price * 0.000001));
    return buildContextEvent({
      kind: "Limit order bounce",
      candles,
      structure,
      symbol,
      interval,
      direction,
      levelPrice: wall.price,
      context,
      idSuffix: `${wall.side}-${idPrice}-${Math.floor(last.time / 300)}`,
      score: Math.round(clamp(48 + (wall.notionalUsd / mediumWallFloor >= 3 ? 15 : 8)
        + (wall.observedForMs >= 10 * 60_000 ? 7 : 0)
        + (earlyFlow ? 5 : 0), 0, 100)),
      reasons: [
        `Видимая ${wall.side === "buy" ? "bid" : "ask"}-плотность ${Math.round(wall.notionalUsd).toLocaleString("en-US")} $`,
        `Плотность наблюдается ${Math.round(wall.observedForMs / 60_000)} мин.`,
        `Дистанция до стены ${wall.distancePct.toFixed(2)}%`,
        "Совпадает с горизонтальной структурой",
        "Цена ещё не коснулась стены: это зона для наблюдения, а не подтверждённый отскок",
      ],
      description: direction === "long"
        ? `PRE-TOUCH LONG: bid-стена ${Math.round(wall.notionalUsd).toLocaleString("en-US")} $ находится ниже цены на ${wall.distancePct.toFixed(2)}% и совпадает с поддержкой. Это ранняя зона возможного лимитного входа перед стеной по подходу Digash; стоп за стеной, цель — ближайшее сопротивление. FoWi не выставляет ордер и не гарантирует, что стена останется или исполнит лимит.`
        : `PRE-TOUCH SHORT: ask-стена ${Math.round(wall.notionalUsd).toLocaleString("en-US")} $ находится выше цены на ${wall.distancePct.toFixed(2)}% и совпадает с сопротивлением. Это ранняя зона возможного лимитного входа перед стеной по подходу Digash; стоп за стеной, цель — ближайшая поддержка. FoWi не выставляет ордер и не гарантирует, что стена останется или исполнит лимит.`,
    });
  }
  return null;
}

export function detectImpulseContext(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  const activity = context.activity;
  if (!last || !["1m", "3m", "5m"].includes(interval) || candles.length < 24 || !activity) return null;
  const trades24h = activity.trades24h ?? 0;
  if (activity.quoteVolume < 5_000_000 || trades24h < 1_000_000) return null;
  const dailyChange = activity.changePercent ?? 0;
  if (Math.abs(dailyChange) < 2) return null;

  const shortWindow = candles.slice(-3);
  const firstOpen = shortWindow[0]?.open ?? 0;
  if (!(firstOpen > 0)) return null;
  const shortMove = ((last.close - firstOpen) / firstOpen) * 100;
  const dailyDirection = dailyChange > 0 ? "long" : "short";
  if (Math.abs(shortMove) < 0.8 || Math.sign(shortMove) !== Math.sign(dailyChange)) return null;
  const score = Math.round(clamp(48
    + Math.min(15, (Math.abs(dailyChange) - 2) * 0.8)
    + Math.min(15, (trades24h / 1_000_000) * 5)
    + Math.min(10, Math.abs(shortMove) * 2), 0, 100));
  return buildContextEvent({
    kind: "Impulse",
    candles,
    structure,
    symbol,
    interval,
    direction: dailyDirection,
    levelPrice: last.close,
    context,
    idSuffix: String(last.time),
    score,
    reasons: [
      `Изменение за 24ч: ${dailyChange.toFixed(1)}%`,
      `Сделки за 24ч: ${Math.round(trades24h).toLocaleString("en-US")}`,
      `Последние 3 свечи: ${shortMove.toFixed(2)}%`,
      "Импульсный контекст для поиска пробоя наклонной, ретеста или каскада уровней",
      "Сам по себе импульс не является командой на вход",
    ],
    description: `IMPULSE WATCH: активный контракт (${Math.round(trades24h).toLocaleString("en-US")} сделок/24ч, изменение ${dailyChange.toFixed(1)}%) ускорился ещё на ${shortMove.toFixed(2)}% за последние 3 свечи. Ищи фактический пробой наклонной/локального уровня или первый ретест; не догоняй уже прошедшее движение.`,
  });
}

export function detectVolumeSplash(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
  context: FormationMarketContext = {},
): FormationEvent | null {
  const last = lastClosed(candles);
  if (!last || candles.length < 30 || last.quoteVolume <= 0) return null;
  const baseline = avg(candles.slice(-25, -1).map((item) => item.quoteVolume));
  if (!(baseline > 0)) return null;
  const ratio = last.quoteVolume / baseline;
  if (ratio < 2) return null;
  const activity = context.activity;
  if (activity && activity.quoteVolume < 5_000_000) return null;
  const delta = takerDelta(last);
  const priceChangePct = Math.abs((last.close - last.open) / last.open) * 100;
  const flowDirection = delta !== null && Math.abs(delta) >= 0.08
    ? delta > 0 ? "long" : "short"
    : last.close >= last.open ? "long" : "short";
  const state = priceChangePct >= 1
    ? "объёмный импульс с движением цены"
    : delta !== null && Math.abs(delta) < 0.06
      ? "высокий объём без направленного taker-перевеса: возможное поглощение/борьба"
      : "всплеск активности без достаточного ценового расширения";
  return buildContextEvent({
    kind: "Volume splash",
    candles,
    structure,
    symbol,
    interval,
    direction: flowDirection,
    levelPrice: last.close,
    description: `Всплеск объёма ${ratio.toFixed(1)}× относительно средней из 24 предыдущих свечей (${(intervalSeconds(interval) / 60).toFixed(0)}-минутный ТФ). Это сигнал активизации рынка для поиска другой формации, не команда входить в ${flowDirection.toUpperCase()}. Состояние: ${state}.`,
    context,
    idSuffix: String(last.time),
    score: Math.round(clamp(45 + Math.min(35, (ratio - 2) * 8) + (priceChangePct >= 1 ? 8 : 0), 0, 100)),
    reasons: [
      `Объём ${ratio.toFixed(1)}× к средней за 24 свечи`,
      `Изменение свечи ${priceChangePct.toFixed(2)}%`,
      delta === null ? "Taker flow недоступен" : `Taker delta ${(delta * 100).toFixed(0)}%`,
      "Только контекст активности; не торговый вход",
    ],
  });
}
