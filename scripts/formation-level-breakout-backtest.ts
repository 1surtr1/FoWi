import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Candle, Interval } from "../src/types";
import { calculateStructure } from "../src/lib/structure";
import { DEFAULT_STRUCTURE_SETTINGS } from "../src/lib/structureSettings";
import { detectLevelBreakout } from "../src/lib/formationDetectors";
import {
  DIGASH_BREAKOUT_WATCH_TTL_BARS,
  evaluateDigashBreakoutLifecycle,
  getDigashBreakoutWatchExpiry,
} from "../src/lib/digashLevelBreakoutLifecycle";

type Candidate = {
  symbol: string;
  interval: Interval;
  direction: "long" | "short";
  setupTime: number;
  triggerTime: number;
  entryTime: number;
  entryIndex: number;
  entry: number;
  trigger: number;
  nextLevel: number;
  atr: number;
  entryMode: "touch" | "close-confirmed";
  pairKey: string;
};

type Trade = Candidate & {
  exitTime: number;
  exitPrice: number;
  stop: number;
  target: number;
  targetMode: string;
  stopAtr: number;
  targetR: number | null;
  grossR: number;
  costR: number;
  netR: number;
  stressNetR: number;
  outcome: "target" | "stop" | "time";
  barsHeld: number;
  split: "train" | "holdout";
  rewardRiskAtEntry: number;
};

const ROOT = process.cwd();
const CHART_DATA_DIR = process.env.CHART_DATA_DIR ?? "data/historical/formation-benchmark-2026";
const MINUTE_DATA_DIR = process.env.MINUTE_DATA_DIR ?? "data/historical/formation-breakout-1m-2026";
const OUTPUT = process.env.OUTPUT ?? "docs/research/level-breakout-backtest-2026-12-14.md";
const JSON_OUTPUT = process.env.JSON_OUTPUT ?? OUTPUT.replace(/\.md$/i, ".json");
const CANDIDATES_OUTPUT = process.env.CANDIDATES_OUTPUT;
const OUTPUT_PATH = path.isAbsolute(OUTPUT) ? OUTPUT : path.join(ROOT, OUTPUT);
const JSON_OUTPUT_PATH = path.isAbsolute(JSON_OUTPUT) ? JSON_OUTPUT : path.join(ROOT, JSON_OUTPUT);
const SYMBOLS = (process.env.SYMBOLS ?? "1000PEPEUSDT,ARBUSDT,HYPEUSDT,INJUSDT,STRKUSDT,ZECUSDT").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
const TIMEFRAMES: Interval[] = ["5m", "15m"];
const MINUTES: Record<Interval, number> = { "1m": 1, "3m": 3, "5m": 5, "15m": 15, "30m": 30, "1h": 60, "2h": 120, "4h": 240, "1d": 1440 };
const HOLDOUT_FROM = Math.floor(Date.parse(process.env.HOLDOUT_FROM ?? "2026-09-01T00:00:00Z") / 1000);
const FEE_BPS = Number(process.env.FEE_BPS ?? 5);
const SLIPPAGE_BPS = Number(process.env.SLIPPAGE_BPS ?? 2);
const HORIZON_CHART_BARS = Number(process.env.HORIZON_CHART_BARS ?? 72);
const STOP_ATR_VALUES = [0.5, 1.0];
const TARGETS: Array<{ key: string; r: number | null }> = [
  { key: "next-level", r: null },
  { key: "1.0R", r: 1.0 },
  { key: "1.5R", r: 1.5 },
  { key: "2.0R", r: 2.0 },
  { key: "3.0R", r: 3.0 },
];
const HOLDOUT_DATE = new Date(HOLDOUT_FROM * 1000).toISOString();
const fmt = (value: number | null | undefined, digits = 3) =>
  value === null || value === undefined || !Number.isFinite(value) ? "—" : value.toFixed(digits);

function parseCsv(content: string): Candle[] {
  const result: Candle[] = [];
  for (const raw of content.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const c = raw.split(",");
    const openMs = Number(c[0]);
    if (!Number.isFinite(openMs) || !Number.isFinite(Number(c[4]))) continue;
    const candle: Candle = {
      time: Math.floor(openMs > 1e12 ? openMs / 1000 : openMs),
      open: Number(c[1]), high: Number(c[2]), low: Number(c[3]), close: Number(c[4]),
      volume: Number(c[5]) || 0, quoteVolume: Number(c[7]) || 0, trades: Number(c[8]) || 0,
      takerBuyVolume: Number(c[9]) || 0, takerBuyQuoteVolume: Number(c[10]) || 0, closed: true,
    };
    if (candle.time > 0 && candle.open > 0 && candle.high >= Math.max(candle.open, candle.close)
      && candle.low <= Math.min(candle.open, candle.close) && candle.low > 0 && candle.close > 0) {
      result.push(candle);
    }
  }
  return result;
}

async function loadBars(directory: string, symbol: string, interval: Interval): Promise<{ candles: Candle[]; files: string[] }> {
  const folder = path.join(ROOT, directory, symbol, interval);
  const names = (await readdir(folder)).filter((name) => name.toLowerCase().endsWith(".csv")).sort();
  const files = names.map((name) => path.join(folder, name));
  const candles: Candle[] = [];
  for (const file of files) candles.push(...parseCsv(await readFile(file, "utf8")));
  candles.sort((a, b) => a.time - b.time);
  const unique = candles.filter((candle, index) => index === 0 || candle.time !== candles[index - 1].time);
  return { candles: unique, files };
}

function lowerBound(candles: Candle[], time: number): number {
  let low = 0;
  let high = candles.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (candles[mid].time < time) low = mid + 1;
    else high = mid;
  }
  return low;
}

function makeCandidate(
  event: NonNullable<ReturnType<typeof detectLevelBreakout>>,
  symbol: string,
  interval: Interval,
  setupTime: number,
  atr: number,
  minuteIndex: number,
  entryIndex: number,
  entryTime: number,
  entry: number,
  mode: Candidate["entryMode"],
  pairKey: string,
): Candidate | null {
  const nextLevel = event.direction === "long"
    ? Math.max(...(event.levelPrices ?? []).filter((price) => price > event.levelPrice + Number.EPSILON))
    : Math.min(...(event.levelPrices ?? []).filter((price) => price < event.levelPrice - Number.EPSILON));
  if (!Number.isFinite(nextLevel) || !(atr > 0) || entryIndex < minuteIndex) return null;
  return {
    symbol, interval, direction: event.direction, setupTime, triggerTime: entryTime,
    entryTime, entryIndex, entry, trigger: event.levelPrice, nextLevel, atr,
    entryMode: mode, pairKey,
  };
}

function findTouchCandidate(
  event: NonNullable<ReturnType<typeof detectLevelBreakout>>,
  symbol: string,
  interval: Interval,
  setupIndex: number,
  setupObservationTime: number,
  minute: Candle[],
  atr: number,
  pairKey: string,
  entryDeadline: number,
): Candidate | null {
  const setupTime = setupObservationTime;
  const start = lowerBound(minute, setupTime);
  for (let index = start; index < minute.length && minute[index].time < entryDeadline; index += 1) {
    const bar = minute[index];
    const crossed = event.direction === "long" ? bar.high >= event.levelPrice : bar.low <= event.levelPrice;
    if (!crossed) continue;
    // A gap through the trigger is filled at the worse opening price, not at the missed level.
    const entry = event.direction === "long"
      ? (bar.open >= event.levelPrice ? bar.open : event.levelPrice)
      : (bar.open <= event.levelPrice ? bar.open : event.levelPrice);
    return makeCandidate(event, symbol, interval, setupTime, atr, start, index, bar.time, entry, "touch", pairKey);
  }
  return null;
}

function findCloseCandidate(
  event: NonNullable<ReturnType<typeof detectLevelBreakout>>,
  symbol: string,
  interval: Interval,
  setupIndex: number,
  chart: Candle[],
  minute: Candle[],
  atr: number,
  pairKey: string,
  setupObservationTime: number,
  lastAllowedIndex = chart.length - 1,
): Candidate | null {
  const setupTime = setupObservationTime;
  const seconds = MINUTES[interval] * 60;
  for (let index = setupIndex; index <= Math.min(chart.length - 1, lastAllowedIndex); index += 1) {
    const bar = chart[index];
    if (bar.time + seconds <= setupObservationTime) continue;
    const previousClose = index === 0 ? bar.open : chart[index - 1].close;
    const crossedAndHeld = event.direction === "long"
      ? previousClose <= event.levelPrice && bar.close > event.levelPrice
      : previousClose >= event.levelPrice && bar.close < event.levelPrice;
    if (!crossedAndHeld) continue;
    const nextMinuteTime = bar.time + seconds;
    const minuteIndex = lowerBound(minute, nextMinuteTime);
    const fillBar = minute[minuteIndex];
    if (!fillBar || fillBar.time > nextMinuteTime + 60) continue;
    // Do not chase a close-confirmed breakout if the next 1m open has already reclaimed the level.
    const stillBeyond = event.direction === "long"
      ? fillBar.open > event.levelPrice
      : fillBar.open < event.levelPrice;
    if (!stillBeyond) continue;
    return makeCandidate(
      event, symbol, interval, setupTime, atr, minuteIndex, minuteIndex,
      fillBar.time, fillBar.open, "close-confirmed", pairKey,
    );
  }
  return null;
}

function findExit(
  candidate: Candidate,
  minute: Candle[],
  stopAtr: number,
  target: { key: string; r: number | null },
): Trade | null {
  const risk = candidate.atr * stopAtr;
  if (!(risk > 0)) return null;
  const long = candidate.direction === "long";
  const stop = long ? candidate.entry - risk : candidate.entry + risk;
  const targetPrice = target.r === null
    ? candidate.nextLevel
    : long ? candidate.entry + risk * target.r : candidate.entry - risk * target.r;
  const correctTargetSide = long ? targetPrice > candidate.entry : targetPrice < candidate.entry;
  if (!correctTargetSide) return null;
  const actualRewardRisk = Math.abs(targetPrice - candidate.entry) / risk;
  const horizonMinutes = HORIZON_CHART_BARS * MINUTES[candidate.interval];
  const endIndex = Math.min(minute.length - 1, candidate.entryIndex + horizonMinutes);
  let exitPrice = minute[endIndex].close;
  let exitIndex = endIndex;
  let outcome: Trade["outcome"] = "time";

  for (let index = candidate.entryIndex; index <= endIndex; index += 1) {
    const bar = minute[index];
    const stopHit = long ? bar.low <= stop : bar.high >= stop;
    const targetHit = long ? bar.high >= targetPrice : bar.low <= targetPrice;
    // Unknown 1m path: stop wins whenever stop and target both appear inside the same minute.
    if (stopHit) {
      exitPrice = long ? Math.min(stop, bar.open) : Math.max(stop, bar.open);
      exitIndex = index;
      outcome = "stop";
      break;
    }
    if (targetHit) {
      exitPrice = long ? Math.max(targetPrice, bar.open) : Math.min(targetPrice, bar.open);
      exitIndex = index;
      outcome = "target";
      break;
    }
  }

  const grossR = (long ? exitPrice - candidate.entry : candidate.entry - exitPrice) / risk;
  const feeAndSlip = (FEE_BPS + SLIPPAGE_BPS) / 10000;
  const costR = feeAndSlip * (candidate.entry + exitPrice) / risk;
  const netR = grossR - costR;
  const stressCostR = (FEE_BPS * 2 + SLIPPAGE_BPS * 2) / 10000 * (candidate.entry + exitPrice) / risk;
  const exitTime = minute[exitIndex].time;
  return {
    ...candidate, exitTime, exitPrice, stop, target: targetPrice,
    targetMode: target.key, stopAtr, targetR: target.r,
    grossR, costR, netR, stressNetR: grossR - stressCostR,
    outcome, barsHeld: exitIndex - candidate.entryIndex,
    split: candidate.entryTime < HOLDOUT_FROM ? "train" : "holdout",
    rewardRiskAtEntry: actualRewardRisk,
  };
}

function summarize(rows: Trade[]) {
  const ordered = [...rows].sort((a, b) => a.entryTime - b.entryTime);
  const winners = ordered.filter((row) => row.netR > 0);
  const losers = ordered.filter((row) => row.netR <= 0);
  const winSum = winners.reduce((sum, row) => sum + row.netR, 0);
  const lossSum = Math.abs(losers.reduce((sum, row) => sum + row.netR, 0));
  const lanes = new Map<string, Trade[]>();
  for (const row of ordered) {
    const key = row.symbol + "|" + row.interval;
    const lane = lanes.get(key) ?? [];
    lane.push(row);
    lanes.set(key, lane);
  }
  let worstLaneDrawdownR = 0;
  for (const lane of lanes.values()) {
    let equity = 0;
    let peak = 0;
    let drawdown = 0;
    for (const row of lane.sort((a, b) => a.entryTime - b.entryTime)) {
      equity += row.netR;
      peak = Math.max(peak, equity);
      drawdown = Math.max(drawdown, peak - equity);
    }
    worstLaneDrawdownR = Math.max(worstLaneDrawdownR, drawdown);
  }
  return {
    trades: ordered.length,
    winRate: ordered.length ? winners.length / ordered.length * 100 : null,
    grossExpectancyR: ordered.length ? ordered.reduce((sum, row) => sum + row.grossR, 0) / ordered.length : null,
    netExpectancyR: ordered.length ? ordered.reduce((sum, row) => sum + row.netR, 0) / ordered.length : null,
    stressExpectancyR: ordered.length ? ordered.reduce((sum, row) => sum + row.stressNetR, 0) / ordered.length : null,
    averageCostR: ordered.length ? ordered.reduce((sum, row) => sum + row.costR, 0) / ordered.length : null,
    profitFactor: lossSum > 0 ? winSum / lossSum : null,
    netR: ordered.reduce((sum, row) => sum + row.netR, 0),
    worstLaneDrawdownR,
    target: ordered.filter((row) => row.outcome === "target").length,
    stop: ordered.filter((row) => row.outcome === "stop").length,
    time: ordered.filter((row) => row.outcome === "time").length,
    averageRewardRisk: ordered.length ? ordered.reduce((sum, row) => sum + row.rewardRiskAtEntry, 0) / ordered.length : null,
    lanes: lanes.size,
  };
}

async function generateCandidates(
  symbol: string,
  interval: Interval,
  chart: Candle[],
  minute: Candle[],
): Promise<{ candidates: Candidate[]; setups: number; noTouch: number; activeAtEnd: number; failed: number; expired: number; completedAtEnd: number; invalidLevelPairs: number; activeDetails: Array<Record<string, unknown>>; lifecycleValidated: number }> {
  type Watch = {
    event: NonNullable<ReturnType<typeof detectLevelBreakout>>;
    setupIndex: number;
    atr: number;
    stage: "watch" | "triggered" | "progressing" | "completed" | "retesting" | "failed" | "expired";
    terminal: boolean;
    terminalIndex?: number;
    observationTime: number;
    levels: number[];
    crossedLevels: number[];
  };
  const watches: Watch[] = [];
  const invalidPairIds = new Set<string>();
  let invalidLevelPairs = 0;
  const warmup = Math.max(DEFAULT_STRUCTURE_SETTINGS.lookbackBars, 80);
  const activeStages = new Set(["watch", "triggered", "progressing", "retesting"]);

  const advanceWatch = (watch: Watch, candle: Candle, index: number) => {
    if (watch.terminal) return;
    const expiresAt = getDigashBreakoutWatchExpiry(watch.event.triggerTime, interval);
    // Completed releases the one-active-watch gate, but the stored lifecycle
    // is still updated and can later become a retest or failure. TTL only
    // expires incomplete stages, matching evaluateDigashBreakoutLifecycle().
    if (watch.stage !== "completed" && candle.time >= expiresAt) {
      watch.stage = "expired";
      watch.terminal = true;
      watch.terminalIndex = index;
      return;
    }
    const long = watch.event.direction === "long";
    const crosses = (price: number, level: number) => long ? price >= level : price <= level;
    const nearLevel = watch.levels[0];
    const farLevel = watch.levels[watch.levels.length - 1];
    const extreme = long ? candle.high : candle.low;

    for (const level of watch.levels) {
      if (!watch.crossedLevels.includes(level) && crosses(extreme, level)) {
        watch.crossedLevels.push(level);
      }
    }

    if (!watch.crossedLevels.length) return;
    if (watch.crossedLevels.length === 1) {
      if (watch.stage === "watch") watch.stage = "triggered";
    } else if (watch.crossedLevels.length < watch.levels.length) {
      if (watch.stage !== "retesting") watch.stage = "progressing";
    } else if (watch.stage !== "retesting") {
      watch.stage = "completed";
    }

    // Match evaluateDigashBreakoutLifecycle.updateClose(): wick crossings are
    // observed first; the completed candle close then accepts, retests or fails them.
    const closesBeyondFar = long ? candle.close > farLevel : candle.close < farLevel;
    const originalSide = long ? candle.close < nearLevel : candle.close > nearLevel;
    const insideBand = long
      ? candle.close > nearLevel && candle.close < farLevel
      : candle.close < nearLevel && candle.close > farLevel;

    if (closesBeyondFar) {
      if (watch.crossedLevels.length === watch.levels.length) watch.stage = "completed";
      return;
    }
    if (originalSide) {
      watch.stage = "failed";
      watch.terminal = true;
      watch.terminalIndex = index;
      return;
    }
    if (insideBand && watch.crossedLevels.length > 1) {
      watch.stage = "retesting";
      return;
    }
    if (watch.crossedLevels.length === 1) watch.stage = "triggered";
    else if (watch.crossedLevels.length < watch.levels.length) watch.stage = "progressing";
    else watch.stage = "completed";
  };

  for (let index = warmup; index < chart.length - 1; index += 1) {
    // Same gate as addFormationEvent(): one active watch per symbol/timeframe.
    const hasActiveWatch = watches.some((watch) => !watch.terminal && activeStages.has(watch.stage));
    if (!hasActiveWatch) {
      const current = chart[index];
      const seconds = MINUTES[interval] * 60;
      const history = chart.slice(Math.max(0, index - DEFAULT_STRUCTURE_SETTINGS.lookbackBars), index);
      const structure = calculateStructure(history, DEFAULT_STRUCTURE_SETTINGS);
      if (structure.atr > 0) {
        // Live code evaluates the incomplete chart candle on incoming updates.
        // Reconstruct that candle at each 1m close, using only the partial OHLC known so far.
        const firstMinute = lowerBound(minute, current.time);
        const endOfChartBar = current.time + seconds;
        let partialHigh = current.open;
        let partialLow = current.open;
        let partialVolume = 0;
        let partialQuoteVolume = 0;
        let partialTrades = 0;
        for (let minuteIndex = firstMinute; minuteIndex < minute.length && minute[minuteIndex].time < endOfChartBar; minuteIndex += 1) {
          const sample = minute[minuteIndex];
          partialHigh = Math.max(partialHigh, sample.high);
          partialLow = Math.min(partialLow, sample.low);
          partialVolume += sample.volume;
          partialQuoteVolume += sample.quoteVolume;
          partialTrades += sample.trades;
          const forming: Candle = {
            ...current, high: partialHigh, low: partialLow, close: sample.close,
            volume: partialVolume, quoteVolume: partialQuoteVolume, trades: partialTrades, closed: false,
          };
          const window = [...history, forming];
          const event = detectLevelBreakout(window, structure, symbol, interval, {}, window);
          if (!event || !event.levelPrices || event.levelPrices.length < 2) continue;
          const levels = [...new Set(event.levelPrices.filter((price) => Number.isFinite(price) && price > 0))]
            .sort((a, b) => event.direction === "long" ? a - b : b - a);
          if (levels.length < 2) {
            invalidPairIds.add(event.id);
            continue;
          }
          watches.push({
            event, setupIndex: index, observationTime: sample.time + 60,
            atr: structure.atr, stage: "watch", terminal: false, levels, crossedLevels: [],
          });
          break;
        }
      }
    }

    // Live event storage advances existing watches after each chart candle closes.
    for (const watch of watches) advanceWatch(watch, chart[index], index);
  }

  // Cross-check every incremental state against the production lifecycle evaluator.
  // Replaying once per event is linear in total event lifetimes; unlike reevaluating
  // the full history on every bar, this remains tractable over the full archive.
  for (const watch of watches) {
    const endIndex = watch.terminalIndex ?? chart.length - 1;
    const reference = evaluateDigashBreakoutLifecycle({
      direction: watch.event.direction,
      levels: watch.levels,
      issuedAt: watch.event.triggerTime,
      expiresAt: getDigashBreakoutWatchExpiry(watch.event.triggerTime, interval),
      candles: chart.slice(watch.setupIndex, endIndex + 1),
      intervalSeconds: MINUTES[interval] * 60,
      asOf: chart[endIndex].time + MINUTES[interval] * 60,
    });
    if (reference.stage !== watch.stage) {
      throw new Error("Incremental lifecycle mismatch " + symbol + " " + interval + " " + watch.event.id
        + ": replay=" + watch.stage + " reference=" + reference.stage);
    }
  }

  const candidates: Candidate[] = [];
  let noTouch = 0;
  for (const watch of watches) {
    const pairKey = watch.event.id;
    const expiresAt = getDigashBreakoutWatchExpiry(watch.event.triggerTime, interval);
    const entryDeadline = watch.stage === "expired"
      ? expiresAt
      : watch.terminalIndex !== undefined
        ? chart[watch.terminalIndex].time + MINUTES[interval] * 60
        : expiresAt;
    const touch = findTouchCandidate(
      watch.event, symbol, interval, watch.setupIndex, watch.observationTime,
      minute, watch.atr, pairKey, entryDeadline,
    );
    const lastAllowedCloseIndex = watch.stage === "expired" && watch.terminalIndex !== undefined
      ? watch.terminalIndex - 1
      : watch.terminalIndex;
    const close = findCloseCandidate(
      watch.event, symbol, interval, watch.setupIndex, chart, minute, watch.atr,
      pairKey, watch.observationTime, lastAllowedCloseIndex,
    );
    if (!touch && !close) noTouch += 1;
    if (touch) candidates.push(touch);
    if (close) candidates.push(close);
  }
  return {
    candidates,
    setups: watches.length,
    noTouch,
    activeAtEnd: watches.filter((watch) => !watch.terminal && activeStages.has(watch.stage)).length,
    failed: watches.filter((watch) => watch.terminal && watch.stage === "failed").length,
    expired: watches.filter((watch) => watch.terminal && watch.stage === "expired").length,
    completedAtEnd: watches.filter((watch) => !watch.terminal && watch.stage === "completed").length,
    invalidLevelPairs: invalidPairIds.size,
    activeDetails: watches
      .filter((watch) => !watch.terminal && activeStages.has(watch.stage))
      .map((watch) => ({
        symbol, interval, stage: watch.stage,
        observationTime: watch.observationTime,
        ageDaysAtDatasetEnd: (chart.at(-1)!.time + MINUTES[interval] * 60 - watch.observationTime) / 86400,
        triggerLevel: watch.event.levelPrice,
        pairedLevels: watch.levels,
      })),
    lifecycleValidated: watches.length,
  };
}

function runVariant(
  candidates: Candidate[],
  minuteBySymbol: Map<string, Candle[]>,
  stopAtr: number,
  target: { key: string; r: number | null },
  mode: Candidate["entryMode"],
): { trades: Trade[]; blocked: number; skipped: number } {
  const selected = candidates.filter((row) => row.entryMode === mode).sort((a, b) =>
    a.entryTime - b.entryTime || a.setupTime - b.setupTime,
  );
  const trades: Trade[] = [];
  const nextAllowed = new Map<string, number>();
  let blocked = 0;
  let skipped = 0;
  for (const candidate of selected) {
    const lane = candidate.symbol + "|" + candidate.interval;
    if (candidate.entryTime <= (nextAllowed.get(lane) ?? -1)) {
      blocked += 1;
      continue;
    }
    const minute = minuteBySymbol.get(candidate.symbol);
    if (!minute) continue;
    const trade = findExit(candidate, minute, stopAtr, target);
    if (!trade) {
      skipped += 1;
      continue;
    }
    trades.push(trade);
    nextAllowed.set(lane, trade.exitTime);
  }
  return { trades, blocked, skipped };
}

function laneSummary(rows: Trade[]) {
  const keys = [...new Set(rows.map((row) => row.symbol + "|" + row.interval))].sort();
  return keys.map((key) => {
    const [symbol, interval] = key.split("|");
    const selected = rows.filter((row) => row.symbol === symbol && row.interval === interval);
    return { symbol, interval, ...summarize(selected) };
  });
}

async function main() {
  const minuteBySymbol = new Map<string, Candle[]>();
  const allCandidates: Candidate[] = [];
  const coverage: Array<Record<string, unknown>> = [];
  let setups = 0;
  let noTouch = 0;
  let activeAtEnd = 0;
  let failedWatches = 0;
  let expiredWatches = 0;
  let completedWatchesAtEnd = 0;
  let invalidLevelPairs = 0;
  let lifecycleValidated = 0;
  const activeWatchDetails: Array<Record<string, unknown>> = [];

  for (const symbol of SYMBOLS) {
    const minuteData = await loadBars(MINUTE_DATA_DIR, symbol, "1m");
    if (minuteData.candles.length < 1000) throw new Error("Missing/incomplete 1m archive for " + symbol);
    minuteBySymbol.set(symbol, minuteData.candles);
    coverage.push({
      symbol, interval: "1m", bars: minuteData.candles.length,
      from: new Date(minuteData.candles[0].time * 1000).toISOString(),
      to: new Date(minuteData.candles.at(-1)!.time * 1000).toISOString(),
      files: minuteData.files.length,
    });

    for (const interval of TIMEFRAMES) {
      const chartData = await loadBars(CHART_DATA_DIR, symbol, interval);
      if (chartData.candles.length < 1000) throw new Error("Missing chart candles for " + symbol + " " + interval);
      const generated = await generateCandidates(symbol, interval, chartData.candles, minuteData.candles);
      allCandidates.push(...generated.candidates);
      setups += generated.setups;
      noTouch += generated.noTouch;
      activeAtEnd += generated.activeAtEnd;
      failedWatches += generated.failed;
      expiredWatches += generated.expired;
      completedWatchesAtEnd += generated.completedAtEnd;
      invalidLevelPairs += generated.invalidLevelPairs;
      lifecycleValidated += generated.lifecycleValidated;
      activeWatchDetails.push(...generated.activeDetails);
      coverage.push({
        symbol, interval, bars: chartData.candles.length,
        from: new Date(chartData.candles[0].time * 1000).toISOString(),
        to: new Date(chartData.candles.at(-1)!.time * 1000).toISOString(),
        files: chartData.files.length,
      });
      process.stdout.write("REPLAYED " + symbol + " " + interval + " bars=" + chartData.candles.length
        + " setups=" + generated.setups + " entries=" + generated.candidates.length + "\n");
    }
  }

  if (CANDIDATES_OUTPUT) {
    const candidatePath = path.isAbsolute(CANDIDATES_OUTPUT) ? CANDIDATES_OUTPUT : path.join(ROOT, CANDIDATES_OUTPUT);
    const closeConfirmedCandidates = allCandidates.filter((candidate) => candidate.entryMode === "close-confirmed");
    await mkdir(path.dirname(candidatePath), { recursive: true });
    await writeFile(candidatePath, JSON.stringify({
      createdAt: new Date().toISOString(), symbols: SYMBOLS, timeframes: TIMEFRAMES,
      holdoutFrom: HOLDOUT_DATE, count: closeConfirmedCandidates.length,
      candidates: closeConfirmedCandidates,
    }), "utf8");
    process.stdout.write("EXPORTED_CLOSE_CONFIRMED_CANDIDATES " + closeConfirmedCandidates.length + " -> " + candidatePath + "\n");
  }

  const variants: Array<Record<string, unknown>> = [];
  const outputs: Array<{ id: string; trades: Trade[]; train: ReturnType<typeof summarize>; holdout: ReturnType<typeof summarize>; all: ReturnType<typeof summarize>; blocked: number; skipped: number; stopAtr: number; target: string; mode: Candidate["entryMode"] }> = [];
  for (const mode of ["touch", "close-confirmed"] as const) {
    for (const stopAtr of STOP_ATR_VALUES) {
      for (const target of TARGETS) {
        const run = runVariant(allCandidates, minuteBySymbol, stopAtr, target, mode);
        const boundary = run.trades.filter((row) => row.split === "train" && row.exitTime >= HOLDOUT_FROM);
        const train = run.trades.filter((row) => row.split === "train" && row.exitTime < HOLDOUT_FROM);
        const holdout = run.trades.filter((row) => row.split === "holdout");
        const all = [...train, ...holdout];
        const id = mode + "|stop-" + stopAtr + "ATR|target-" + target.key;
        const output = {
          id, trades: run.trades, train: summarize(train), holdout: summarize(holdout),
          all: summarize(all), blocked: run.blocked, skipped: run.skipped,
          boundaryTradesExcluded: boundary.length, stopAtr, target: target.key, mode,
        };
        outputs.push(output);
        variants.push({
          id, mode, stopAtr, target: target.key, train: output.train,
          holdout: output.holdout, all: output.all,
          blockedByOpenPosition: run.blocked, invalidTargetOrRiskSkipped: run.skipped,
          boundaryTradesExcluded: boundary.length,
        });
      }
    }
  }

  const eligible = outputs.filter((row) => row.train.trades >= 100 && row.train.lanes >= 4);
  const ranked = [...eligible].sort((a, b) =>
    (b.train.netExpectancyR ?? -Infinity) - (a.train.netExpectancyR ?? -Infinity),
  );
  const selected = ranked[0] ?? [...outputs].sort((a, b) =>
    (b.train.netExpectancyR ?? -Infinity) - (a.train.netExpectancyR ?? -Infinity),
  )[0];
  const selectedTrain = selected.trades.filter((row) => row.split === "train" && row.exitTime < HOLDOUT_FROM);
  const selectedHoldout = selected.trades.filter((row) => row.split === "holdout");
  const selectedAll = [...selectedTrain, ...selectedHoldout];

  const bestHoldoutDiagnostic = [...outputs]
    .filter((row) => row.holdout.trades >= 30 && row.holdout.lanes >= 3)
    .sort((a, b) => (b.holdout.netExpectancyR ?? -Infinity) - (a.holdout.netExpectancyR ?? -Infinity))[0] ?? null;
  const allHoldoutVariantsNegative = outputs.every((row) =>
    row.holdout.trades === 0 || (row.holdout.netExpectancyR !== null && row.holdout.netExpectancyR < 0),
  );

  const byTimeframe = TIMEFRAMES.map((interval) => ({
    interval,
    all: summarize(selectedAll.filter((row) => row.interval === interval)),
    train: summarize(selectedTrain.filter((row) => row.interval === interval)),
    holdout: summarize(selectedHoldout.filter((row) => row.interval === interval)),
  }));
  const bySymbol = SYMBOLS.map((symbol) => ({
    symbol,
    all: summarize(selectedAll.filter((row) => row.symbol === symbol)),
    train: summarize(selectedTrain.filter((row) => row.symbol === symbol)),
    holdout: summarize(selectedHoldout.filter((row) => row.symbol === symbol)),
  }));
  const byLane = SYMBOLS.flatMap((symbol) => TIMEFRAMES.map((interval) => ({
    symbol,
    interval,
    train: summarize(selectedTrain.filter((row) => row.symbol === symbol && row.interval === interval)),
    holdout: summarize(selectedHoldout.filter((row) => row.symbol === symbol && row.interval === interval)),
  })));

  const report = {
    createdAt: new Date().toISOString(),
    source: "Binance Vision historical monthly USD-M futures 1m, 5m and 15m klines",
    symbols: SYMBOLS,
    coverage,
    settings: {
      holdoutFrom: HOLDOUT_DATE, holdingHorizonChartBars: HORIZON_CHART_BARS,
      feeBpsPerSide: FEE_BPS, slippageBpsPerSide: SLIPPAGE_BPS,
      stopAtrValues: STOP_ATR_VALUES, targetPolicies: TARGETS,
    },
    method: [
      "Level setups are generated by the current FoWi detectLevelBreakout() implementation (level-breakout-pair/0.5.0), not by a substitute generic breakout detector.",
      "The live pre-breakout detector is sampled at every 1m close inside each unfinished 5m/15m chart candle. The partial chart candle is rebuilt from minute OHLC known up to that sample; only fully closed prior chart candles are used for pivot/level selection.",
      "The detector's nearest of its two same-side swing levels is the breakout trigger; the farther level is separately tested as a natural next-level target.",
      "Touch entry is filled at the trigger level on the first 1m OHLC bar that crosses it; a gap through the trigger is filled at the worse 1m open.",
      "Close-confirmed entry requires a 5m/15m close across the trigger and a next-1m open that remains beyond the level.",
      "Stop distance is 0.5 or 1.0 ATR measured before the setup; fixed targets are 1R, 1.5R, 2R and 3R, plus the farther paired level.",
      "Trade exits are replayed on 1m bars for 72 chart bars (6h on 5m, 18h on 15m). If stop and target both occur in one 1m candle, stop wins.",
      "The replay mirrors the current FormationEventStore rule: only one active Level breakout watch per symbol/timeframe while lifecycle is watch, triggered, progressing or retesting. New setups are suppressed until the prior watch leaves those stages.",
      "Incomplete Level breakout watches expire after " + DIGASH_BREAKOUT_WATCH_TTL_BARS + " chart bars. On 5m this is six hours; on 15m this is eighteen hours. This is a FoWi operational policy, not a claim about Digash's private TTL.",
      "Detector candidates with equal, non-finite, non-positive or inconsistent nearest levels are rejected before event creation; malformed persisted events are invalidated during hydration/update.",
      "Every incremental replay lifecycle state was cross-checked against the production evaluateDigashBreakoutLifecycle() reference with the same 72-bar TTL and closed candles; a mismatch aborts the run.",
      "Costs: 5 bps commission + 2 bps slippage each side; stress doubles both. Funding, order-book queue, spread dynamics and market impact are not modeled.",
      "Training period is 2026-01-01 through 2026-08-31 UTC. Holdout is 2026-09-01 onward; the best variant is chosen using train expectancy only.",
      "Train trades that cross into the holdout window are excluded from both split summaries.",
      "One-minute OHLC samples are not tick data: exact signal time inside the minute is unknown, and any stop/target ambiguity inside a minute is treated pessimistically.",
    ],
    counts: { distinctSetups: setups, watchesWithoutAnyEntry: noTouch, activeWatchesAtEnd: activeAtEnd, completedWatchesAtEnd: completedWatchesAtEnd, failedWatches: failedWatches, expiredWatches: expiredWatches, invalidLevelPairs: invalidLevelPairs, entryCandidates: allCandidates.length, activeWatchDetails, lifecycleStatesCrossChecked: lifecycleValidated },
    variants,
    diagnostics: {
      allHoldoutVariantsNegative,
      bestHoldoutVariantNotForSelection: bestHoldoutDiagnostic ? {
        id: bestHoldoutDiagnostic.id,
        holdout: bestHoldoutDiagnostic.holdout,
        note: "Selected after viewing holdout results; descriptive only and not a valid out-of-sample model selection.",
      } : null,
      selectedHoldoutActiveLanes: summarize(selectedHoldout).lanes,
      totalLanes: SYMBOLS.length * TIMEFRAMES.length,
    },
    selected: {
      id: selected.id, mode: selected.mode, stopAtr: selected.stopAtr, target: selected.target,
      chosenBy: "Highest train net expectancy among variants with at least 100 train trades and four active symbol/timeframe lanes; holdout not used for selection.",
      train: summarize(selectedTrain), holdout: summarize(selectedHoldout), all: summarize(selectedAll),
      holdoutStressExpectancyR: summarize(selectedHoldout.map((row) => ({ ...row, netR: row.stressNetR }))).netExpectancyR,
      byTimeframe, bySymbol, byLane, lanes: laneSummary(selectedAll),
      boundaryTradesExcluded: selected.boundaryTradesExcluded,
      trades: selectedAll,
    },
    caveats: [
      "This is a deterministic historical replay of FoWi's public detector and specified execution rules, not a reconstruction of Digash's private signal engine.",
      "A 1m OHLC bar cannot reveal the exact trade sequence inside that minute; stop-first treatment is conservative but still an approximation.",
      "The six-symbol universe and 2026 date range are limited. Results do not establish a universal trading edge or include all market regimes.",
      "The variant selected on training is still subject to selection bias; a future untouched period is needed for independent validation.",
    ],
  };

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await mkdir(path.dirname(JSON_OUTPUT_PATH), { recursive: true });
  await writeFile(JSON_OUTPUT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");

  const lines = [
    "# FoWi classic level-breakout backtest — 14 December 2026",
    "",
    "## Result at a glance",
    "",
    "- Distinct pre-breakout setups: " + setups.toLocaleString("en-US") + ".",
    "- Candidate entries: " + allCandidates.length.toLocaleString("en-US") + ".",
    "- Lifecycle outcomes: " + failedWatches + " failed, " + expiredWatches + " expired, "
      + completedWatchesAtEnd + " completed at archive end, " + activeAtEnd + " still active.",
    "- Malformed level pairs reaching replay (must be zero after production validation): " + invalidLevelPairs + ".",
    "- Chosen on train only: **" + selected.id + "**.",
    "- Train: " + selected.train.trades + " trades; expectancy " + fmt(selected.train.netExpectancyR) + "R; PF " + fmt(selected.train.profitFactor, 2) + ".",
    "- Holdout: " + selected.holdout.trades + " trades; expectancy " + fmt(selected.holdout.netExpectancyR) + "R; PF " + fmt(selected.holdout.profitFactor, 2) + ".",
    "- Holdout stress expectancy (double fees/slippage): " + fmt(report.selected.holdoutStressExpectancyR) + "R.",
    "- Holdout coverage: " + report.diagnostics.selectedHoldoutActiveLanes + "/" + report.diagnostics.totalLanes + " symbol/timeframe lanes.",
    "- Best holdout-only diagnostic (not a selection): " + (bestHoldoutDiagnostic
      ? bestHoldoutDiagnostic.id + "; n=" + bestHoldoutDiagnostic.holdout.trades
        + "; net " + fmt(bestHoldoutDiagnostic.holdout.netExpectancyR) + "R; gross "
        + fmt(bestHoldoutDiagnostic.holdout.grossExpectancyR) + "R; PF " + fmt(bestHoldoutDiagnostic.holdout.profitFactor, 2)
      : "insufficient trades" ) + ".",
    "- All tested holdout variants net-negative: " + (allHoldoutVariantsNegative ? "yes" : "no") + ".",
    "",
    "## Method",
    "",
    ...report.method.map((line) => "- " + line),
    "",
    "## Parameter sweep",
    "",
    "| Entry | Stop | Target | Train n | Train exp. | Train PF | Holdout n | Holdout exp. | Holdout PF | Holdout stress |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|",
    ...outputs.map((row) => "| " + row.mode + " | " + row.stopAtr + " ATR | " + row.target + " | " + row.train.trades
      + " | " + fmt(row.train.netExpectancyR) + "R | " + fmt(row.train.profitFactor, 2)
      + " | " + row.holdout.trades + " | " + fmt(row.holdout.netExpectancyR) + "R | " + fmt(row.holdout.profitFactor, 2)
      + " | " + fmt(row.holdout.stressExpectancyR) + "R |"),
    "",
    "## Selected strategy — by timeframe",
    "",
    "| TF | Train n | Train exp. | Train PF | Holdout n | Holdout exp. | Holdout PF |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...byTimeframe.map((row) => "| " + row.interval + " | " + row.train.trades + " | " + fmt(row.train.netExpectancyR) + "R | "
      + fmt(row.train.profitFactor, 2) + " | " + row.holdout.trades + " | " + fmt(row.holdout.netExpectancyR) + "R | "
      + fmt(row.holdout.profitFactor, 2) + " |"),
    "",
    "## Selected strategy — by symbol",
    "",
    "| Symbol | Train n | Train exp. | Holdout n | Holdout exp. | Holdout PF |",
    "|---|---:|---:|---:|---:|---:|",
    ...bySymbol.map((row) => "| " + row.symbol + " | " + row.train.trades + " | " + fmt(row.train.netExpectancyR) + "R | "
      + row.holdout.trades + " | " + fmt(row.holdout.netExpectancyR) + "R | " + fmt(row.holdout.profitFactor, 2) + " |"),
    "",
    "## Active watches at dataset end",
    "",
    "| Symbol | TF | Stage | Age (days) | Trigger | Pair |",
    "|---|---|---|---:|---:|---|",
    ...activeWatchDetails.map((row) => "| " + row.symbol + " | " + row.interval + " | " + row.stage + " | " + fmt(Number(row.ageDaysAtDatasetEnd), 1)
      + " | " + fmt(Number(row.triggerLevel), 6) + " | " + (row.pairedLevels as number[]).map((price) => fmt(price, 6)).join(" / ") + " |"),
    "",
    "## Selected strategy — all 12 symbol/timeframe lanes",
    "",
    "| Symbol | TF | Train n | Train exp. | Holdout n | Holdout exp. | Holdout PF |",
    "|---|---|---:|---:|---:|---:|---:|",
    ...byLane.map((row) => "| " + row.symbol + " | " + row.interval + " | " + row.train.trades + " | "
      + fmt(row.train.netExpectancyR) + "R | " + row.holdout.trades + " | "
      + fmt(row.holdout.netExpectancyR) + "R | " + fmt(row.holdout.profitFactor, 2) + " |"),
    "",
    "## Dataset coverage",
    "",
    "| Symbol | TF | Bars | From | To | Monthly CSVs |",
    "|---|---|---:|---|---|---:|",
    ...coverage.map((row) => "| " + row.symbol + " | " + row.interval + " | " + row.bars + " | "
      + String(row.from).slice(0, 10) + " | " + String(row.to).slice(0, 10) + " | " + row.files + " |"),
    "",
    "## Limitations",
    "",
    ...report.caveats.map((line) => "- " + line),
    "",
  ];
  await writeFile(OUTPUT_PATH, lines.join("\n"), "utf8");
  process.stdout.write("LEVEL_BREAKOUT_BACKTEST_COMPLETE " + JSON.stringify({
    output: OUTPUT, json: JSON_OUTPUT, selected: report.selected.id,
    train: report.selected.train, holdout: report.selected.holdout,
    holdoutStressExpectancyR: report.selected.holdoutStressExpectancyR,
    counts: report.counts, variants: report.variants,
  }, null, 2) + "\n");
}

main().catch((error) => {
  process.stderr.write("LEVEL_BREAKOUT_BACKTEST_FAILED " + (error instanceof Error ? error.stack ?? error.message : String(error)) + "\n");
  process.exitCode = 1;
});
