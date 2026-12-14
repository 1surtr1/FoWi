import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Candle, FormationEvent, FormationKind, Interval } from "../src/types";
import type { FormationMarketContext } from "../src/lib/formationDetectors";
import { calculateStructure } from "../src/lib/structure";
import { DEFAULT_STRUCTURE_SETTINGS } from "../src/lib/structureSettings";
import {
  detectConsolidationBreakout,
  detectLevelBounce,
  detectLevelFakeout,
  detectRetest,
  detectStructureBreak,
  detectTrendlineReaction,
  detectTrendlineBreak,
  detectMarketStructure,
  detectImpulseContext,
  detectVolumeSplash,
} from "../src/lib/formationDetectors";
import { addFormationEvent, clearFormationEvents, getFormationEvents, updateFormationOutcome } from "../src/lib/formations";

type Detector = {
  label: string;
  detect: (candles: Candle[], structure: ReturnType<typeof calculateStructure>, symbol: string, interval: Interval, context: FormationMarketContext) => FormationEvent | null;
};
type Dataset = { symbol: string; interval: Interval; candles: Candle[]; files: string[] };
type Trade = {
  kind: FormationKind; symbol: string; interval: Interval; triggerTime: number; exitTime: number;
  direction: "long" | "short"; entry: number; stop: number; target: number;
  grossR: number; netR: number; costR: number; outcome: "target" | "stop" | "time";
  barsHeld: number; qualityGrade: string; split: "train" | "holdout";
};

const DATA_DIR = process.env.DATA_DIR ?? "data/historical/formation-benchmark-2026";
const OUTPUT = process.env.OUTPUT ?? "docs/research/formation-backtest-v2-2026-12-14.md";
const JSON_OUTPUT = process.env.JSON_OUTPUT ?? OUTPUT.replace(/\.md$/i, ".json");
const MAX_BARS = Math.max(100, Number(process.env.MAX_BARS ?? 400));
const HORIZON = Math.max(1, Number(process.env.HORIZON ?? 72));
const FEE_BPS = Math.max(0, Number(process.env.FEE_BPS ?? 5));
const SLIPPAGE_BPS = Math.max(0, Number(process.env.SLIPPAGE_BPS ?? 2));
const HOLDOUT_FROM = Math.floor(Date.parse(process.env.HOLDOUT_FROM ?? "2026-09-01T00:00:00Z") / 1000);
const SYMBOL_FILTER = new Set((process.env.SYMBOLS ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean));
const INTERVAL_FILTER = new Set((process.env.INTERVALS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const SECONDS: Record<Interval, number> = {
  "1m": 60, "3m": 180, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "2h": 7200, "4h": 14400, "1d": 86400,
};
const INTERVALS = new Set(Object.keys(SECONDS));
const detectors: Detector[] = [
  { label: "Level bounce", detect: detectLevelBounce },
  { label: "Level fakeout", detect: detectLevelFakeout },
  { label: "Retest", detect: detectRetest },
  { label: "MSS/BOS", detect: detectStructureBreak },
  { label: "Trendline bounce", detect: detectTrendlineReaction },
  { label: "Trendline break", detect: detectTrendlineBreak },
  { label: "Consolidation", detect: detectConsolidationBreakout },
];
const contextDetectors: Detector[] = [
  { label: "Market structure", detect: detectMarketStructure },
  { label: "Impulse", detect: detectImpulseContext },
  { label: "Volume splash", detect: detectVolumeSplash },
];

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
      && candle.low <= Math.min(candle.open, candle.close) && candle.low > 0 && candle.close > 0) result.push(candle);
  }
  return result;
}

async function walk(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const result: string[] = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await walk(full));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".csv")) result.push(full);
  }
  return result;
}

async function loadDatasets(): Promise<Dataset[]> {
  const files = await walk(DATA_DIR);
  const groups = new Map<string, { symbol: string; interval: Interval; files: string[]; candles: Candle[] }>();
  for (const file of files.sort()) {
    const match = path.basename(file).match(/^([A-Z0-9]+)-(1m|3m|5m|15m|30m|1h|2h|4h|1d)-[0-9-]+\.csv$/i);
    if (!match) continue;
    const symbol = match[1].toUpperCase();
    const interval = match[2] as Interval;
    if (SYMBOL_FILTER.size && !SYMBOL_FILTER.has(symbol)) continue;
    if (INTERVAL_FILTER.size && !INTERVAL_FILTER.has(interval)) continue;
    const rows = parseCsv(await readFile(file, "utf8"));
    if (!rows.length) continue;
    const key = symbol + "|" + interval;
    const group = groups.get(key) ?? { symbol, interval, files: [], candles: [] };
    group.files.push(file);
    group.candles.push(...rows);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const sorted = group.candles.sort((a, b) => a.time - b.time);
    const candles = sorted.filter((candle, index) => index === 0 || candle.time !== sorted[index - 1].time);
    return { ...group, candles };
  }).sort((a, b) => a.symbol.localeCompare(b.symbol) || SECONDS[a.interval] - SECONDS[b.interval]);
}

function marketContext(candles: Candle[], index: number, interval: Interval): FormationMarketContext | undefined {
  const barsPerDay = 86400 / SECONDS[interval];
  if (!Number.isInteger(barsPerDay) || index + 1 < barsPerDay) return undefined;
  const window = candles.slice(index - barsPerDay + 1, index + 1);
  if (window.length !== barsPerDay) return undefined;
  for (let i = 1; i < window.length; i += 1) {
    if (window[i].time - window[i - 1].time !== SECONDS[interval]) return undefined;
  }
  const quoteVolume = window.reduce((sum, item) => sum + item.quoteVolume, 0);
  const trades24h = window.reduce((sum, item) => sum + item.trades, 0);
  const firstOpen = window[0].open;
  const lastClose = window[window.length - 1].close;
  return {
    activity: { quoteVolume, trades24h, changePercent: firstOpen > 0 ? (lastClose / firstOpen - 1) * 100 : 0 },
    trendlinePeriod: DEFAULT_STRUCTURE_SETTINGS.trendlinePeriod,
    trendlineHistoryBars: DEFAULT_STRUCTURE_SETTINGS.trendlineHistoryBars,
    trendlineAnchorSource: "high-low",
    pivotRightBars: DEFAULT_STRUCTURE_SETTINGS.pivotRightBars,
  };
}

function simulate(event: FormationEvent, candles: Candle[], signalIndex: number): { trade: Trade | null; exitIndex: number; skipped?: string } {
  const stop = event.invalidationPrice;
  const target = event.targetPrice;
  if (stop === undefined || target === undefined) return { trade: null, exitIndex: signalIndex, skipped: "missing stop/target" };
  const entryBar = candles[signalIndex + 1];
  if (!entryBar) return { trade: null, exitIndex: signalIndex, skipped: "no next bar" };
  const entry = entryBar.open;
  if (!(entry > 0)) return { trade: null, exitIndex: signalIndex, skipped: "invalid next open" };
  const valid = event.direction === "long" ? stop < entry && target > entry : target < entry && stop > entry;
  if (!valid) return { trade: null, exitIndex: signalIndex, skipped: "gap invalidated entry" };
  const risk = Math.abs(entry - stop);
  if (!(risk > 0)) return { trade: null, exitIndex: signalIndex, skipped: "zero risk" };
  const executableRiskReward = Math.abs(target - entry) / risk;
  if (executableRiskReward < 1.35) {
    return { trade: null, exitIndex: signalIndex, skipped: "next open reduced executable R/R below 1.35" };
  }

  const slip = SLIPPAGE_BPS / 10000;
  const fee = FEE_BPS / 10000;
  const entryExec = event.direction === "long" ? entry * (1 + slip) : entry * (1 - slip);
  const endIndex = Math.min(candles.length - 1, signalIndex + HORIZON);
  let exitPrice = candles[endIndex].close;
  let exitIndex = endIndex;
  let outcome: Trade["outcome"] = "time";

  for (let i = signalIndex + 1; i <= endIndex; i += 1) {
    const bar = candles[i];
    const stopHit = event.direction === "long" ? bar.low <= stop : bar.high >= stop;
    const targetHit = event.direction === "long" ? bar.high >= target : bar.low <= target;
    if (stopHit) {
      exitPrice = event.direction === "long" ? Math.min(stop, bar.open) : Math.max(stop, bar.open);
      exitIndex = i;
      outcome = "stop";
      break;
    }
    if (targetHit) {
      exitPrice = event.direction === "long" ? Math.max(target, bar.open) : Math.min(target, bar.open);
      exitIndex = i;
      outcome = "target";
      break;
    }
  }

  const exitExec = event.direction === "long" ? exitPrice * (1 - slip) : exitPrice * (1 + slip);
  const gross = event.direction === "long" ? exitPrice - entry : entry - exitPrice;
  const execution = event.direction === "long" ? exitExec - entryExec : entryExec - exitExec;
  const commission = (Math.abs(entryExec) + Math.abs(exitExec)) * fee;
  const grossR = gross / risk;
  const netR = (execution - commission) / risk;
  return {
    exitIndex,
    trade: {
      kind: event.kind, symbol: event.symbol, interval: event.interval, triggerTime: event.triggerTime,
      exitTime: candles[exitIndex].time, direction: event.direction, entry, stop, target,
      grossR, netR, costR: grossR - netR, outcome, barsHeld: exitIndex - signalIndex,
      qualityGrade: event.qualityGrade ?? "—",
      split: event.triggerTime < HOLDOUT_FROM ? "train" : "holdout",
    },
  };
}

function summarize(rows: Trade[]) {
  const ordered = [...rows].sort((a, b) => a.triggerTime - b.triggerTime);
  const wins = ordered.filter((row) => row.netR > 0);
  const losses = ordered.filter((row) => row.netR <= 0);
  const winSum = wins.reduce((sum, row) => sum + row.netR, 0);
  const lossSum = Math.abs(losses.reduce((sum, row) => sum + row.netR, 0));
  const laneGroups = new Map<string, Trade[]>();
  for (const row of ordered) {
    const key = row.symbol + "|" + row.interval;
    const lane = laneGroups.get(key) ?? [];
    lane.push(row);
    laneGroups.set(key, lane);
  }
  let worstLaneDrawdownR = 0;
  let worstLosingStreak = 0;
  for (const lane of laneGroups.values()) {
    let equity = 0, peak = 0, drawdown = 0, streak = 0, maxStreak = 0;
    for (const row of lane.sort((a, b) => a.triggerTime - b.triggerTime)) {
      equity += row.netR;
      peak = Math.max(peak, equity);
      drawdown = Math.max(drawdown, peak - equity);
      streak = row.netR <= 0 ? streak + 1 : 0;
      maxStreak = Math.max(maxStreak, streak);
    }
    worstLaneDrawdownR = Math.max(worstLaneDrawdownR, drawdown);
    worstLosingStreak = Math.max(worstLosingStreak, maxStreak);
  }
  return {
    trades: ordered.length,
    target: ordered.filter((row) => row.outcome === "target").length,
    stop: ordered.filter((row) => row.outcome === "stop").length,
    time: ordered.filter((row) => row.outcome === "time").length,
    winRate: ordered.length ? wins.length / ordered.length * 100 : null,
    grossExpectancyR: ordered.length ? ordered.reduce((sum, row) => sum + row.grossR, 0) / ordered.length : null,
    netExpectancyR: ordered.length ? ordered.reduce((sum, row) => sum + row.netR, 0) / ordered.length : null,
    averageCostR: ordered.length ? ordered.reduce((sum, row) => sum + row.costR, 0) / ordered.length : null,
    profitFactor: lossSum > 0 ? winSum / lossSum : null,
    netR: ordered.reduce((sum, row) => sum + row.netR, 0),
    worstLaneDrawdownR,
    worstLosingStreak,
    averageBarsHeld: ordered.length ? ordered.reduce((sum, row) => sum + row.barsHeld, 0) / ordered.length : null,
  };
}

const fmt = (value: number | null, digits = 2) => value === null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
const TRAIN_TEST: Array<"train" | "holdout"> = ["train", "holdout"];
const TRADE_KINDS: FormationKind[] = [
  "Level bounce", "Level fakeout", "Retest", "MSS", "BOS", "Trendline", "Trendline break", "Consolidation",
];

async function main() {
  const datasets = await loadDatasets();
  if (!datasets.length) throw new Error("No usable CSV datasets in " + DATA_DIR);
  const trades: Trade[] = [];
  const coverage: Array<{ symbol: string; interval: Interval; bars: number; from: number; to: number; files: string[] }> = [];
  const contextCounts = new Map<string, number>();
  const contextSeen = new Set<string>();
  const mssDetected = new Set<string>();
  const mssCandidates = new Set<string>();
  const mssFailed = new Set<string>();
  const mssRetestRejectedByRr = new Set<string>();
  const trendlineBreakConfirmed = new Set<string>();
  const trendlineWickRejected = new Set<string>();
  const trendlineRetested = new Set<string>();
  const trendlineFailed = new Set<string>();
  let skippedGapEntries = 0;
  let overlapBlockedMss = 0;
  let warmupSkipped = 0;

  for (const dataset of datasets) {
    clearFormationEvents();
    const { candles, symbol, interval } = dataset;
    coverage.push({ symbol, interval, bars: candles.length, from: candles[0]?.time ?? 0, to: candles.at(-1)?.time ?? 0, files: dataset.files });
    const minimumBars = Math.max(MAX_BARS + 2, 86400 / SECONDS[interval] + 2);
    if (candles.length < minimumBars + 50) continue;
    const nextAllowed = new Map<FormationKind, number>();
    const capturedMss = new Set<string>();

    for (let index = minimumBars; index < candles.length - 1; index += 1) {
      const current = candles[index];

      // Advance previously published context events with this newly closed bar.
      updateFormationOutcome(symbol, interval, current);
      for (const event of getFormationEvents()) {
        if (event.symbol !== symbol || event.interval !== interval) continue;
        if (event.kind === "MSS") {
          if (event.lifecycleStage === "failed" && event.status === "invalidated") mssFailed.add(event.id);
          if (event.kind === "MSS" && event.lifecycleDetail?.includes("R/R FILTER")) mssRetestRejectedByRr.add(event.id);
          if (event.status === "confirmed" && !event.isContextOnly && !capturedMss.has(event.id)) {
            capturedMss.add(event.id);
            mssCandidates.add(event.id);
            if (index <= (nextAllowed.get("MSS") ?? -1)) {
              overlapBlockedMss += 1;
              continue;
            }
            const result = simulate(event, candles, index);
            if (result.trade) {
              trades.push(result.trade);
              nextAllowed.set("MSS", result.exitIndex);
            } else skippedGapEntries += 1;
          }
        }
        if (event.kind === "Trendline break") {
          if (event.lifecycleStage === "retesting") trendlineRetested.add(event.id);
          if (event.lifecycleStage === "failed" && event.status === "invalidated") trendlineFailed.add(event.id);
        }
      }

      const context = marketContext(candles, index, interval);
      if (!context) { warmupSkipped += 1; continue; }
      const first = Math.max(0, index - MAX_BARS + 1);
      const window = candles.slice(first, index + 1);
      const structure = calculateStructure(window.slice(0, -1), DEFAULT_STRUCTURE_SETTINGS);

      for (const detector of detectors) {
        const event = detector.detect(window, structure, symbol, interval, context);
        if (!event) continue;

        if (event.kind === "MSS") {
          const pending = getFormationEvents().some((item) => item.symbol === symbol && item.interval === interval
            && item.kind === "MSS" && item.status === "forming");
          if (!pending && addFormationEvent(event)) mssDetected.add(event.id);
          continue;
        }

        if (event.kind === "Trendline break") {
          if (event.lifecycleStage === "wick-pierce") {
            if (addFormationEvent(event)) trendlineWickRejected.add(event.id);
            continue;
          }
          if (event.status === "confirmed" && addFormationEvent(event)) trendlineBreakConfirmed.add(event.id);
        }

        if (event.isContextOnly || event.targetPrice === undefined || event.invalidationPrice === undefined) continue;
        if (index <= (nextAllowed.get(event.kind) ?? -1)) continue;
        const result = simulate(event, candles, index);
        if (result.trade) {
          trades.push(result.trade);
          nextAllowed.set(event.kind, result.exitIndex);
        } else skippedGapEntries += 1;
      }

      for (const detector of contextDetectors) {
        const event = detector.detect(window, structure, symbol, interval, context);
        if (event && !contextSeen.has(event.id)) {
          contextSeen.add(event.id);
          contextCounts.set(event.kind, (contextCounts.get(event.kind) ?? 0) + 1);
        }
      }
    }
    process.stdout.write("REPLAYED " + symbol + " " + interval + " bars=" + candles.length + "\n");
  }

  const formations = TRADE_KINDS.map((kind) => {
    const selected = trades.filter((row) => row.kind === kind);
    return {
      kind,
      all: summarize(selected),
      train: summarize(selected.filter((row) => row.split === "train")),
      holdout: summarize(selected.filter((row) => row.split === "holdout")),
    };
  });
  const byTimeframe = [...new Set(datasets.map((item) => item.interval))].map((interval) => ({
    interval,
    all: summarize(trades.filter((row) => row.interval === interval)),
    train: summarize(trades.filter((row) => row.interval === interval && row.split === "train")),
    holdout: summarize(trades.filter((row) => row.interval === interval && row.split === "holdout")),
  }));
  const lanes = datasets.map((dataset) => ({
    symbol: dataset.symbol, interval: dataset.interval, bars: dataset.candles.length,
    all: summarize(trades.filter((row) => row.symbol === dataset.symbol && row.interval === dataset.interval)),
  }));
  const mssPending = Math.max(0, mssDetected.size - mssCandidates.size - mssFailed.size - mssRetestRejectedByRr.size);
  const contextSummary = {
    "Market structure": contextCounts.get("Market structure") ?? 0,
    "Impulse": contextCounts.get("Impulse") ?? 0,
    "Volume splash": contextCounts.get("Volume splash") ?? 0,
    mssDetected: mssDetected.size,
    mssFirstRetestCandidates: mssCandidates.size,
    mssFirstRetestFailed: mssFailed.size,
    mssRetestHeldButRejectedByRr: mssRetestRejectedByRr.size,
    mssStillWaitingAtEnd: mssPending,
    trendlineBreakConfirmed: trendlineBreakConfirmed.size,
    trendlineWickRejected: trendlineWickRejected.size,
    trendlineRetestedFromNewSide: trendlineRetested.size,
    trendlineBreakFailed: trendlineFailed.size,
  };
  const report = {
    createdAt: new Date().toISOString(),
    source: "Binance Vision historical monthly USD-M futures klines; closed candles only",
    dataDirectory: DATA_DIR,
    settings: { maxBars: MAX_BARS, horizonBars: HORIZON, feeBpsPerSide: FEE_BPS, slippageBpsPerSide: SLIPPAGE_BPS, holdoutFrom: new Date(HOLDOUT_FROM * 1000).toISOString() },
    method: [
      "Structure snapshot is calculated from bars strictly before the signal bar.",
      "Signal is detected after the signal candle has closed; simulated market entry is the next candle open.",
      "Stops/targets are checked from the entry candle onward; if stop and target touch in one candle, stop wins.",
      "Gaps are filled at the worse open for stops and the better open for targets; a gap that invalidates the entry before fill is skipped.",
      "Each formation kind is blocked for a symbol/timeframe until its simulated trade exits; different formation types are evaluated as independent strategies.",
      "Costs are fixed stress assumptions: commission and slippage each side; funding, queue position and market impact are not modeled.",
      "Chronological holdout begins on 2026-09-01 UTC; no parameters were optimized on either split.",
      "MSS is context-only until its first retest confirms; the trade is simulated only from the retest confirmation candle.",
      "BOS is a separate continuation candidate. Trendline break retests are counted separately from the breakout trade outcome.",
      "Level breakout is not replayed because it requires a live, unfinished candle; historical OHLC close-only archives cannot reconstruct its intrabar alert timestamp.",
      "Depth-dependent Density reaction, Falling knife and Limit order bounce are excluded because historical L2/order-book wall snapshots are unavailable.",
      "Market structure, Impulse and Volume splash are context labels, not independent entry strategies; their unique event counts are reported separately.",
      "This is a research replay of FoWi's current detector rules, not a Digash parity test or a deployable portfolio simulation.",
    ],
    warmupSkipped,
    skippedGapEntries,
    overlapBlockedMss,
    coverage: coverage.map((row) => ({ ...row, from: new Date(row.from * 1000).toISOString(), to: new Date(row.to * 1000).toISOString() })),
    formations,
    byTimeframe,
    lanes,
    contextSummary,
    trades,
  };
  await mkdir(path.dirname(OUTPUT), { recursive: true });
  await mkdir(path.dirname(JSON_OUTPUT), { recursive: true });
  await writeFile(JSON_OUTPUT, JSON.stringify(report, null, 2) + "\n", "utf8");

  const lines = [
    "# FoWi formation backtest v2 — 14 December 2026",
    "",
    "## Method",
    "",
    ...report.method.map((line) => "- " + line),
    "- Historical window: " + coverage.length + " symbol/timeframe lanes; " + coverage.reduce((sum, row) => sum + row.bars, 0).toLocaleString("en-US") + " candles.",
    "- Data split: train through 2026-08-31; holdout from 2026-09-01 UTC.",
    "- Costs per side: " + FEE_BPS + " bps commission + " + SLIPPAGE_BPS + " bps slippage.",
    "- Holding horizon: " + HORIZON + " bars (" + (HORIZON * SECONDS["5m"] / 3600).toFixed(1) + "h on 5m; " + (HORIZON * SECONDS["15m"] / 3600).toFixed(1) + "h on 15m).",
    "- Warmup bars skipped for missing 24h market context: " + warmupSkipped.toLocaleString("en-US") + ".",
    "- Signals skipped because next open invalidated entry or reduced executable R/R below 1.35: " + skippedGapEntries.toLocaleString("en-US") + ".",
    "",
    "## By formation — net R expectancy",
    "",
    "| Formation | Train trades | Train WR | Train exp. | Train PF | Holdout trades | Holdout WR | Holdout exp. | Holdout PF |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...formations.map((row) => "| " + row.kind + " | " + row.train.trades + " | " + fmt(row.train.winRate, 1) + "% | " + fmt(row.train.netExpectancyR, 3) + "R | " + fmt(row.train.profitFactor) + " | " + row.holdout.trades + " | " + fmt(row.holdout.winRate, 1) + "% | " + fmt(row.holdout.netExpectancyR, 3) + "R | " + fmt(row.holdout.profitFactor) + " |"),
    "",
    "## Whole sample — cost-aware",
    "",
    "| Formation | Trades | Win rate | Gross exp. | Net exp. | Avg cost | PF | Net R | Target | Stop | Time |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...formations.map((row) => "| " + row.kind + " | " + row.all.trades + " | " + fmt(row.all.winRate, 1) + "% | " + fmt(row.all.grossExpectancyR, 3) + "R | " + fmt(row.all.netExpectancyR, 3) + "R | " + fmt(row.all.averageCostR, 3) + "R | " + fmt(row.all.profitFactor) + " | " + fmt(row.all.netR) + "R | " + row.all.target + " | " + row.all.stop + " | " + row.all.time + " |"),
    "",
    "## By timeframe",
    "",
    "| TF | Trades | Win rate | Gross exp. | Net exp. | PF | Train exp. | Holdout exp. |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...byTimeframe.map((row) => "| " + row.interval + " | " + row.all.trades + " | " + fmt(row.all.winRate, 1) + "% | " + fmt(row.all.grossExpectancyR, 3) + "R | " + fmt(row.all.netExpectancyR, 3) + "R | " + fmt(row.all.profitFactor) + " | " + fmt(row.train.netExpectancyR, 3) + "R | " + fmt(row.holdout.netExpectancyR, 3) + "R |"),
    "",
    "## Context/lifecycle checks",
    "",
    "| Metric | Count |",
    "|---|---:|",
    ...Object.entries(contextSummary).map(([key, value]) => "| " + key + " | " + value + " |"),
    "",
    "## Per symbol/timeframe",
    "",
    "| Symbol | TF | Bars | Trades | Net exp. | PF |",
    "|---|---|---:|---:|---:|---:|",
    ...lanes.map((row) => "| " + row.symbol + " | " + row.interval + " | " + row.bars + " | " + row.all.trades + " | " + fmt(row.all.netExpectancyR, 3) + "R | " + fmt(row.all.profitFactor) + " |"),
    "",
    "## Data coverage",
    "",
    "| Symbol | TF | Bars | From | To | Source files |",
    "|---|---|---:|---|---|---:|",
    ...coverage.map((row) => "| " + row.symbol + " | " + row.interval + " | " + row.bars + " | " + new Date(row.from * 1000).toISOString().slice(0, 10) + " | " + new Date(row.to * 1000).toISOString().slice(0, 10) + " | " + row.files.length + " |"),
    "",
    "## Limitations",
    "",
    "OHLCV cannot reproduce historical DOM walls, intrabar level-breakout alerts, funding payments, spread changes, queue priority or market impact. The sample contains only symbols with downloaded data and excludes BTC/ETH/SOL by FoWi formation policy. The train/holdout split is chronological, but one year of six symbols is still not enough to establish a universal edge. Do not select or optimize a formula on the holdout results; any follow-up hypotheses require a fresh untouched period.",
    "",
  ];
  await writeFile(OUTPUT, lines.join("\n"), "utf8");
  process.stdout.write("FORMATION_BACKTEST_V2_COMPLETE " + JSON.stringify({
    output: OUTPUT, json: JSON_OUTPUT,
    overlapBlockedMss,
    coverage: coverage.map(({ symbol, interval, bars }) => ({ symbol, interval, bars })),
    byFormation: formations, contextSummary, skippedGapEntries,
  }, null, 2) + "\n");
}

main().catch((error) => {
  process.stderr.write("FORMATION_BACKTEST_V2_FAILED " + (error instanceof Error ? error.stack ?? error.message : String(error)) + "\n");
  process.exitCode = 1;
});
