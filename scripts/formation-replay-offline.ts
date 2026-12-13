import { createHash } from "node:crypto";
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
} from "../src/lib/formationDetectors";

type Detector = {
  kind: FormationKind;
  detect: (
    candles: Candle[],
    structure: ReturnType<typeof calculateStructure>,
    symbol: string,
    interval: Interval,
    context?: FormationMarketContext,
  ) => FormationEvent | null;
};

type ReplayTrade = {
  kind: FormationKind;
  symbol: string;
  interval: Interval;
  triggerTime: number;
  exitTime: number;
  direction: "long" | "short";
  entry: number;
  stop: number;
  target: number;
  r: number;
  grossR: number;
  costR: number;
  outcome: "target" | "stop" | "time";
  barsHeld: number;
  qualityGrade: string;
};

type SourceFile = { path: string; sha256: string; bytes: number };
type Dataset = { symbol: string; interval: Interval; candles: Candle[]; files: SourceFile[] };

const DATA_DIR = process.env.DATA_DIR ?? "data/historical/binance-um";
const OUTPUT = process.env.OUTPUT ?? "docs/research/formation-replay-offline-latest.md";
const JSON_OUTPUT = process.env.JSON_OUTPUT ?? OUTPUT.replace(/\.md$/i, ".json");
const MAX_BARS = Math.max(80, Number(process.env.MAX_BARS ?? 240));
const HORIZON = Math.max(1, Number(process.env.HORIZON ?? 72));
const FEE_BPS = Math.max(0, Number(process.env.FEE_BPS ?? 5));
const SLIPPAGE_BPS = Math.max(0, Number(process.env.SLIPPAGE_BPS ?? 2));
const INTERVAL_MS: Record<Interval, number> = {
  "1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000,
  "30m": 1_800_000, "1h": 3_600_000, "2h": 7_200_000,
  "4h": 14_400_000, "1d": 86_400_000,
};

const detectors: Detector[] = [
  { kind: "Level bounce", detect: detectLevelBounce },
  { kind: "Level fakeout", detect: detectLevelFakeout },
  { kind: "Retest", detect: detectRetest },
  { kind: "Structure break", detect: detectStructureBreak },
  { kind: "Trendline", detect: detectTrendlineReaction },
  { kind: "Consolidation", detect: detectConsolidationBreakout },
];

function parseCsv(content: string): Candle[] {
  const rows = content.split(/\r?\n/);
  const candles: Candle[] = [];
  for (const raw of rows) {
    if (!raw.trim()) continue;
    const c = raw.split(",");
    const openTime = Number(c[0]);
    if (!Number.isFinite(openTime) || !Number.isFinite(Number(c[4]))) continue;
    const time = Math.floor(openTime > 1e12 ? openTime / 1000 : openTime);
    const candle: Candle = {
      time,
      open: Number(c[1]),
      high: Number(c[2]),
      low: Number(c[3]),
      close: Number(c[4]),
      volume: Number(c[5]) || 0,
      quoteVolume: Number(c[7]) || 0,
      trades: Number(c[8]) || 0,
      takerBuyVolume: Number(c[9]) || 0,
      takerBuyQuoteVolume: Number(c[10]) || 0,
      closed: true,
    };
    if (
      candle.time > 0 &&
      candle.open > 0 && candle.high > 0 && candle.low > 0 && candle.close > 0 &&
      candle.high >= Math.max(candle.open, candle.close) &&
      candle.low <= Math.min(candle.open, candle.close)
    ) candles.push(candle);
  }
  return candles;
}

async function walkCsv(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const result: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await walkCsv(fullPath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".csv")) result.push(fullPath);
  }
  return result;
}

async function loadDatasets(): Promise<Dataset[]> {
  const paths = await walkCsv(DATA_DIR);
  const groups = new Map<string, { symbol: string; interval: Interval; parts: Array<{ candles: Candle[]; file: SourceFile }> }>();
  const symbolFilter = new Set((process.env.SYMBOLS ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean));
  const intervalFilter = new Set((process.env.INTERVALS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
  for (const filePath of paths.sort()) {
    const match = path.basename(filePath).match(/^([A-Z0-9]+)-(1m|3m|5m|15m|30m|1h|2h|4h|1d)(?:-[0-9-]+)?\.csv$/i);
    if (!match) continue;
    const symbol = match[1].toUpperCase();
    const interval = match[2] as Interval;
    if (symbolFilter.size && !symbolFilter.has(symbol)) continue;
    if (intervalFilter.size && !intervalFilter.has(interval)) continue;
    const bytes = await readFile(filePath);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const candles = parseCsv(bytes.toString("utf8"));
    if (!candles.length) continue;
    const key = symbol + "|" + interval;
    const group = groups.get(key) ?? { symbol, interval, parts: [] };
    group.parts.push({ candles, file: { path: filePath, sha256: hash, bytes: bytes.byteLength } });
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const all = group.parts.flatMap((part) => part.candles).sort((a, b) => a.time - b.time);
    const candles = all.filter((candle, index) => index === 0 || candle.time !== all[index - 1].time);
    return { symbol: group.symbol, interval: group.interval, candles, files: group.parts.map((part) => part.file) };
  }).sort((a, b) => a.symbol.localeCompare(b.symbol) || INTERVAL_MS[a.interval] - INTERVAL_MS[b.interval]);
}

function marketContext(candles: Candle[], index: number, interval: Interval): FormationMarketContext | undefined {
  const barsPerDay = Math.ceil(86_400_000 / INTERVAL_MS[interval]);
  if (index + 1 < barsPerDay) return undefined;
  const window = candles.slice(index - barsPerDay + 1, index + 1);
  if (window.length !== barsPerDay) return undefined;
  const quoteVolume = window.reduce((sum, candle) => sum + candle.quoteVolume, 0);
  const trades24h = window.reduce((sum, candle) => sum + candle.trades, 0);
  const firstOpen = window[0]?.open ?? 0;
  const lastClose = window.at(-1)?.close ?? 0;
  return {
    activity: {
      quoteVolume,
      trades24h,
      changePercent: firstOpen > 0 ? (lastClose / firstOpen - 1) * 100 : 0,
    },
  };
}

function simulate(event: FormationEvent, candles: Candle[], signalIndex: number): ReplayTrade {
  const stop = event.invalidationPrice!;
  const target = event.targetPrice!;
  const risk = Math.abs(event.entryPrice - stop);
  const slip = SLIPPAGE_BPS / 10_000;
  const fee = FEE_BPS / 10_000;
  const entryExec = event.direction === "long" ? event.entryPrice * (1 + slip) : event.entryPrice * (1 - slip);
  const endIndex = Math.min(candles.length - 1, signalIndex + HORIZON);
  let exitPrice = candles[endIndex].close;
  let exitIndex = endIndex;
  let outcome: ReplayTrade["outcome"] = "time";
  for (let i = signalIndex + 1; i <= endIndex; i += 1) {
    const candle = candles[i];
    const stopHit = event.direction === "long" ? candle.low <= stop : candle.high >= stop;
    const targetHit = event.direction === "long" ? candle.high >= target : candle.low <= target;
    // Conservative same-candle convention: assume stop is touched before target.
    if (stopHit) {
      exitPrice = event.direction === "long" ? Math.min(stop, candle.open) : Math.max(stop, candle.open);
      exitIndex = i;
      outcome = "stop";
      break;
    }
    if (targetHit) {
      exitPrice = event.direction === "long" ? Math.max(target, candle.open) : Math.min(target, candle.open);
      exitIndex = i;
      outcome = "target";
      break;
    }
  }
  const exitExec = event.direction === "long" ? exitPrice * (1 - slip) : exitPrice * (1 + slip);
  const gross = event.direction === "long" ? exitPrice - event.entryPrice : event.entryPrice - exitPrice;
  const execution = event.direction === "long" ? exitExec - entryExec : entryExec - exitExec;
  const commission = (Math.abs(entryExec) + Math.abs(exitExec)) * fee;
  const grossR = gross / risk;
  const netR = (execution - commission) / risk;
  return {
    kind: event.kind, symbol: event.symbol, interval: event.interval,
    triggerTime: event.triggerTime, exitTime: candles[exitIndex].time, direction: event.direction,
    entry: event.entryPrice, stop, target,
    r: netR,
    grossR,
    costR: grossR - netR,
    outcome, barsHeld: exitIndex - signalIndex,
    qualityGrade: event.qualityGrade ?? "—",
  };
}

function summarize(rows: ReplayTrade[]) {
  const wins = rows.filter((row) => row.r > 0);
  const losses = rows.filter((row) => row.r <= 0);
  const winSum = wins.reduce((sum, row) => sum + row.r, 0);
  const lossSum = Math.abs(losses.reduce((sum, row) => sum + row.r, 0));
  return {
    trades: rows.length,
    target: rows.filter((row) => row.outcome === "target").length,
    stop: rows.filter((row) => row.outcome === "stop").length,
    time: rows.filter((row) => row.outcome === "time").length,
    winRate: rows.length ? wins.length / rows.length * 100 : null,
    expectancyR: rows.length ? rows.reduce((sum, row) => sum + row.r, 0) / rows.length : null,
    grossExpectancyR: rows.length ? rows.reduce((sum, row) => sum + row.grossR, 0) / rows.length : null,
    averageCostR: rows.length ? rows.reduce((sum, row) => sum + row.costR, 0) / rows.length : null,
    profitFactor: lossSum > 0 ? winSum / lossSum : null,
    netR: rows.reduce((sum, row) => sum + row.r, 0),
    averageBarsHeld: rows.length ? rows.reduce((sum, row) => sum + row.barsHeld, 0) / rows.length : null,
  };
}

function fmt(value: number | null, digits = 2): string {
  return value === null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
}

async function main() {
  const datasets = await loadDatasets();
  if (!datasets.length) {
    throw new Error("No usable Binance Vision CSV files found in " + DATA_DIR + ". Run scripts/fetch-binance-vision.py first.");
  }
  const trades: ReplayTrade[] = [];
  const coverage: Array<{ symbol: string; interval: Interval; bars: number; from: number; to: number; files: SourceFile[] }> = [];
  let warmupSkipped = 0;
  for (const dataset of datasets) {
    const { candles, symbol, interval } = dataset;
    coverage.push({
      symbol, interval, bars: candles.length,
      from: candles[0]?.time ?? 0, to: candles.at(-1)?.time ?? 0, files: dataset.files,
    });
    if (candles.length < Math.max(MAX_BARS + 20, Math.ceil(86_400_000 / INTERVAL_MS[interval]) + 20)) continue;
    const cooldown = new Map<FormationKind, number>();
    for (let index = MAX_BARS; index < candles.length - 1; index += 1) {
      const first = Math.max(0, index - MAX_BARS + 1);
      const window = candles.slice(first, index + 1);
      const context = marketContext(candles, index, interval);
      if (!context) { warmupSkipped += 1; continue; }
      // Structural snapshot deliberately excludes the candle being evaluated.
      const structure = calculateStructure(window.slice(0, -1), DEFAULT_STRUCTURE_SETTINGS);
      for (const detector of detectors) {
        if (index <= (cooldown.get(detector.kind) ?? -1)) continue;
        const event = detector.detect(window, structure, symbol, interval, context);
        if (!event || event.isContextOnly || event.targetPrice === undefined || event.invalidationPrice === undefined) continue;
        if (!Number.isFinite(event.entryPrice) || Math.abs(event.entryPrice - event.invalidationPrice) <= 0) continue;
        const trade = simulate(event, candles, index);
        trades.push(trade);
        cooldown.set(detector.kind, index + Math.max(1, trade.barsHeld));
      }
    }
    process.stdout.write("REPLAYED " + symbol + " " + interval + " bars=" + candles.length + "\n");
  }

  const formationSummary = detectors.map((detector) => {
    const selected = trades.filter((trade) => trade.kind === detector.kind);
    return { kind: detector.kind, ...summarize(selected) };
  });
  const laneSummary = datasets.map((dataset) => {
    const selected = trades.filter((trade) => trade.symbol === dataset.symbol && trade.interval === dataset.interval);
    return { symbol: dataset.symbol, interval: dataset.interval, ...summarize(selected) };
  });
  const dates = coverage.filter((row) => row.bars).map((item) => ({
    symbol: item.symbol, interval: item.interval,
    from: new Date(item.from * 1000).toISOString(),
    to: new Date(item.to * 1000).toISOString(),
  }));
  const report = {
    createdAt: new Date().toISOString(),
    source: "Binance Vision historical archives only; no live exchange API",
    dataDirectory: DATA_DIR,
    settings: { maxBars: MAX_BARS, horizonBars: HORIZON, feeBpsPerSide: FEE_BPS, slippageBpsPerSide: SLIPPAGE_BPS },
    limitation: "This measures FoWi rule behaviour on historical OHLCV, not parity with Digash. No labelled timestamped Digash event payloads are currently available. Depth-dependent detectors are excluded.",
    warmupSkipped,
    coverage: coverage.map((row) => ({ ...row, from: new Date(row.from * 1000).toISOString(), to: new Date(row.to * 1000).toISOString() })),
    formations: formationSummary,
    lanes: laneSummary,
    trades,
  };
  await mkdir(path.dirname(OUTPUT), { recursive: true });
  await mkdir(path.dirname(JSON_OUTPUT), { recursive: true });
  await writeFile(JSON_OUTPUT, JSON.stringify(report, null, 2) + "\n", "utf8");

  const lines = [
    "# FoWi offline formation replay",
    "",
    "- Source: Binance Vision historical archives only. No live Binance API requests were made.",
    "- Data: " + dates.map((item) => item.symbol + " " + item.interval + " (" + item.from + " to " + item.to + ")").join("; "),
    "- Closed candles only; no future candles used to build the structure snapshot for the evaluated candle.",
    "- One position per formation/symbol/timeframe lane; the lane is blocked until the simulated position exits.",
    "- Entry: signal candle close; stop/target checked on following candles. If both hit within one candle, stop wins.",
    "- Costs: " + FEE_BPS + " bps fee and " + SLIPPAGE_BPS + " bps slippage per side. These are assumptions, not exchange-specific fee facts.",
    "- Holding horizon: " + HORIZON + " bars; structure window: " + MAX_BARS + " candles.",
    "- Initial complete-24h warmup bars skipped: " + warmupSkipped + ".",
    "- This is a detector-behaviour study, not a Digash parity test, not a deployed portfolio simulation and not evidence of future profitability.",
    "",
    "## By formation",
    "",
    "| Formation | Trades | Targets | Stops | Time exits | Win rate | Gross exp. R | Avg costs R | Net exp. R | PF | Net R |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...formationSummary.map((row) => "| " + row.kind + " | " + row.trades + " | " + row.target + " | " + row.stop + " | " + row.time + " | " + fmt(row.winRate, 1) + "% | " + fmt(row.grossExpectancyR, 3) + " | " + fmt(row.averageCostR, 3) + " | " + fmt(row.expectancyR, 3) + " | " + fmt(row.profitFactor, 2) + " | " + fmt(row.netR, 2) + " |"),
    "",
    "## By symbol and interval",
    "",
    "| Symbol | TF | Bars | Trades | Win rate | Net expectancy R | PF |",
    "|---|---|---:|---:|---:|---:|---:|",
    ...laneSummary.map((row) => "| " + row.symbol + " | " + row.interval + " | " + (coverage.find((item) => item.symbol === row.symbol && item.interval === row.interval)?.bars ?? 0) + " | " + row.trades + " | " + fmt(row.winRate, 1) + "% | " + fmt(row.expectancyR, 3) + " | " + fmt(row.profitFactor, 2) + " |"),
    "",
    "## Reproducibility",
    "",
    "Raw candle files and SHA-256 checksums are listed in the JSON report. Re-run using npm run replay:formations:offline with the same CSV files and environment settings.",
    "",
  ];
  await writeFile(OUTPUT, lines.join("\n"), "utf8");
  process.stdout.write("OFFLINE_REPLAY_COMPLETE " + JSON.stringify({
    output: OUTPUT, json: JSON_OUTPUT,
    datasets: coverage.map(({ symbol, interval, bars }) => ({ symbol, interval, bars })),
    skippedWarmupBars: warmupSkipped,
    byFormation: formationSummary,
  }, null, 2) + "\n");
}

main().catch((error) => {
  process.stderr.write("OFFLINE_REPLAY_FAILED " + (error instanceof Error ? error.stack ?? error.message : String(error)) + "\n");
  process.exitCode = 1;
});
