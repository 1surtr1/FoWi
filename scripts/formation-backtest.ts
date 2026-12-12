import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Candle, FormationEvent, FormationKind, Interval } from "../src/types";
import type { FormationMarketContext } from "../src/lib/formationDetectors";
import { isFormationSymbolAllowed } from "../src/lib/formationPolicy";
import { calculateStructure } from "../src/lib/structure";
import { DEFAULT_STRUCTURE_SETTINGS } from "../src/lib/structureSettings";
import {
  detectConsolidationBreakout,
  detectLevelBounce,
  detectLevelBreakout,
  detectLevelFakeout,
  detectRetest,
  detectStructureBreak,
  detectTrendlineReaction,
} from "../src/lib/formationDetectors";

type Detector = (candles: Candle[], structure: ReturnType<typeof calculateStructure>, symbol: string, interval: Interval, context?: FormationMarketContext) => FormationEvent | null;
type TradeResult = {
  kind: FormationKind;
  symbol: string;
  interval: Interval;
  triggerTime: number;
  exitTime: number;
  r: number;
  grossR: number;
  slippageR: number;
  commissionR: number;
  costR: number;
  grade: string;
  outcome: "target" | "stop" | "time";
  barsHeld: number;
};

const universePath = process.env.UNIVERSE_FILE ?? "docs/research/hashhedge-eligible-universe-2026-12-12.json";
const universeSnapshot = JSON.parse(await readFile(universePath, "utf8")) as {
  eligible?: Array<{ symbol?: string }>;
};
const allowedUniverse = new Set((universeSnapshot.eligible ?? [])
  .map((row) => row.symbol?.toUpperCase())
  .filter((symbol): symbol is string => Boolean(symbol) && isFormationSymbolAllowed(symbol!)));
const requestedSymbols = (process.env.SYMBOLS ?? [...allowedUniverse].join(",")).split(",")
  .map((s) => s.trim().toUpperCase()).filter(Boolean);
const rejectedSymbols = requestedSymbols.filter((symbol) => !allowedUniverse.has(symbol) || !isFormationSymbolAllowed(symbol));
const symbols = [...new Set(requestedSymbols.filter((symbol) => allowedUniverse.has(symbol) && isFormationSymbolAllowed(symbol)))];
if (rejectedSymbols.length) process.stdout.write("REJECTED_SYMBOLS " + rejectedSymbols.join(",") + " (not in the saved Hash Hedge activity/correlation universe or hard-excluded)\n");
if (!symbols.length) throw new Error("No eligible symbols remain after applying the saved Hash Hedge correlation/activity universe and BTC/ETH/SOL exclusions.");
const configs: Array<{ interval: Interval; days: number; horizon: number }> = [
  { interval: "5m", days: Number(process.env.DAYS_5M ?? 7), horizon: Number(process.env.HORIZON_5M ?? 72) },
  { interval: "15m", days: Number(process.env.DAYS_15M ?? 30), horizon: Number(process.env.HORIZON_15M ?? 48) },
];
const feeBps = Number(process.env.FEE_BPS ?? 5);
const slippageBps = Number(process.env.SLIPPAGE_BPS ?? 2);
const minTrades24h = Number(process.env.MIN_TRADES_24H ?? 1_000_000);
let skippedForActivity = 0;
const maxBars = Number(process.env.MAX_BARS ?? 240);
const minWarmup = Math.max(80, Math.min(240, maxBars));
const outputPath = process.env.OUTPUT ?? "docs/research/backtest-baseline-2026-12-12.md";
const INTERVAL_MS: Record<Interval, number> = {
  "1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000,
  "30m": 1_800_000, "1h": 3_600_000, "2h": 7_200_000,
  "4h": 14_400_000, "1d": 86_400_000,
};

const detectors: Array<{ kind: FormationKind; detect: Detector }> = [
  { kind: "Level breakout", detect: detectLevelBreakout },
  { kind: "Level bounce", detect: detectLevelBounce },
  { kind: "Level fakeout", detect: detectLevelFakeout },
  { kind: "Retest", detect: detectRetest },
  { kind: "Structure break", detect: detectStructureBreak },
  { kind: "Trendline", detect: detectTrendlineReaction },
  { kind: "Consolidation", detect: detectConsolidationBreakout },
];

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchKlines(symbol: string, interval: Interval, days: number): Promise<Candle[]> {
  const endTime = Date.now() - 1;
  const startTime = endTime - Math.max(1, days) * 86_400_000;
  const duration = INTERVAL_MS[interval];
  let cursor = startTime;
  const rows: unknown[][] = [];
  let pages = 0;

  while (cursor < endTime) {
    const query = new URLSearchParams({
      symbol,
      interval,
      startTime: String(cursor),
      endTime: String(endTime),
      limit: "1500",
    });
    let response: Response | null = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        response = await fetch("https://fapi.binance.com/fapi/v1/klines?" + query.toString(), {
          signal: AbortSignal.timeout(20_000),
          headers: { "User-Agent": "FoWi-Historical-Research/1.0" },
        });
        if (response.ok) break;
        if (response.status !== 429 && response.status < 500) {
          throw new Error("Binance HTTP " + response.status + " for " + symbol + " " + interval);
        }
      } catch (error) {
        if (attempt === 3) throw error;
      }
      await sleep(500 * (attempt + 1));
    }
    if (!response?.ok) throw new Error("Unable to retrieve klines for " + symbol + " " + interval);
    const page = await response.json() as unknown[][];
    if (!Array.isArray(page) || !page.length) break;
    rows.push(...page);
    pages += 1;
    const lastOpen = Number(page[page.length - 1][0]);
    if (!Number.isFinite(lastOpen) || page.length < 2) break;
    cursor = lastOpen + duration;
    if (cursor >= endTime) break;
    await sleep(120);
  }

  const candles = rows
    .map((row): Candle => ({
      time: Math.floor(Number(row[0]) / 1000),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
      quoteVolume: Number(row[7]),
      trades: Number(row[8]),
      takerBuyVolume: Number(row[9]),
      takerBuyQuoteVolume: Number(row[10]),
      closed: Number(row[6]) < Date.now(),
    }))
    .filter((candle) => candle.closed && Number.isFinite(candle.close) && candle.close > 0)
    .sort((a, b) => a.time - b.time);
  const unique = candles.filter((candle, index) => index === 0 || candle.time !== candles[index - 1].time);
  process.stdout.write("FETCHED " + symbol + " " + interval + " bars=" + unique.length + " pages=" + pages + "\n");
  return unique;
}

function simulate(
  event: FormationEvent,
  candles: Candle[],
  signalIndex: number,
  horizon: number,
  fee: number,
  slip: number,
): TradeResult {
  const stop = event.invalidationPrice!;
  const target = event.targetPrice!;
  const risk = Math.abs(event.entryPrice - stop);
  const entrySlip = event.direction === "long" ? 1 + slip : 1 - slip;
  const entryExec = event.entryPrice * entrySlip;
  let exitPrice = candles[Math.min(candles.length - 1, signalIndex + horizon)].close;
  let exitIndex = Math.min(candles.length - 1, signalIndex + horizon);
  let outcome: TradeResult["outcome"] = "time";

  for (let index = signalIndex + 1; index <= Math.min(candles.length - 1, signalIndex + horizon); index += 1) {
    const candle = candles[index];
    const stopHit = event.direction === "long" ? candle.low <= stop : candle.high >= stop;
    const targetHit = event.direction === "long" ? candle.high >= target : candle.low <= target;

    if (stopHit) {
      exitPrice = event.direction === "long" ? Math.min(stop, candle.open) : Math.max(stop, candle.open);
      exitIndex = index;
      outcome = "stop";
      break;
    }
    if (targetHit) {
      exitPrice = event.direction === "long" ? Math.max(target, candle.open) : Math.min(target, candle.open);
      exitIndex = index;
      outcome = "target";
      break;
    }
  }

  const exitExec = event.direction === "long"
    ? exitPrice * (1 - slip)
    : exitPrice * (1 + slip);
  const rawGross = event.direction === "long" ? exitPrice - event.entryPrice : event.entryPrice - exitPrice;
  const executionGross = event.direction === "long" ? exitExec - entryExec : entryExec - exitExec;
  const slippageCost = rawGross - executionGross;
  const commission = (Math.abs(entryExec) + Math.abs(exitExec)) * fee;
  const net = executionGross - commission;
  return {
    kind: event.kind,
    symbol: event.symbol,
    interval: event.interval,
    triggerTime: event.triggerTime,
    exitTime: candles[exitIndex].time,
    r: net / risk,
    grossR: rawGross / risk,
    slippageR: slippageCost / risk,
    commissionR: commission / risk,
    costR: (slippageCost + commission) / risk,
    grade: event.qualityGrade ?? "—",
    outcome,
    barsHeld: exitIndex - signalIndex,
  };
}

function summarize(rows: TradeResult[]) {
  const ordered = [...rows].sort((a, b) => a.triggerTime - b.triggerTime);
  const wins = ordered.filter((row) => row.r > 0);
  const losses = ordered.filter((row) => row.r <= 0);
  const netWins = wins.reduce((sum, row) => sum + row.r, 0);
  const netLosses = Math.abs(losses.reduce((sum, row) => sum + row.r, 0));
  const expectancy = ordered.length ? ordered.reduce((sum, row) => sum + row.r, 0) / ordered.length : null;
  const grossExpectancy = ordered.length ? ordered.reduce((sum, row) => sum + row.grossR, 0) / ordered.length : null;
  const averageCostR = ordered.length ? ordered.reduce((sum, row) => sum + row.costR, 0) / ordered.length : null;
  const averageSlippageR = ordered.length ? ordered.reduce((sum, row) => sum + row.slippageR, 0) / ordered.length : null;
  const averageCommissionR = ordered.length ? ordered.reduce((sum, row) => sum + row.commissionR, 0) / ordered.length : null;
  const independentLanes = new Map<string, TradeResult[]>();
  for (const row of ordered) {
    const key = [row.kind, row.symbol, row.interval].join("|");
    const lane = independentLanes.get(key) ?? [];
    lane.push(row);
    independentLanes.set(key, lane);
  }
  let worstLaneDrawdownR = 0;
  let worstLaneLosingStreak = 0;
  for (const laneRows of independentLanes.values()) {
    let laneEquity = 0;
    let lanePeak = 0;
    let laneDrawdown = 0;
    let laneLosingStreak = 0;
    let laneMaxLosingStreak = 0;
    for (const row of laneRows.sort((a, b) => a.triggerTime - b.triggerTime)) {
      laneEquity += row.r;
      lanePeak = Math.max(lanePeak, laneEquity);
      laneDrawdown = Math.max(laneDrawdown, lanePeak - laneEquity);
      laneLosingStreak = row.r <= 0 ? laneLosingStreak + 1 : 0;
      laneMaxLosingStreak = Math.max(laneMaxLosingStreak, laneLosingStreak);
    }
    worstLaneDrawdownR = Math.max(worstLaneDrawdownR, laneDrawdown);
    worstLaneLosingStreak = Math.max(worstLaneLosingStreak, laneMaxLosingStreak);
  }
  const byGrade = ["A", "B", "C", "D"].map((grade) => {
    const selected = ordered.filter((row) => row.grade === grade);
    return {
      grade,
      trades: selected.length,
      expectancyR: selected.length ? selected.reduce((sum, row) => sum + row.r, 0) / selected.length : null,
      winRate: selected.length ? selected.filter((row) => row.r > 0).length / selected.length * 100 : null,
    };
  });
  return {
    trades: ordered.length,
    positiveNet: wins.length,
    negativeNet: losses.length,
    winRate: ordered.length ? wins.length / ordered.length * 100 : null,
    expectancyR: expectancy,
    grossExpectancyR: grossExpectancy,
    averageCostR,
    averageSlippageR,
    averageCommissionR,
    profitFactor: netLosses > 0 ? netWins / netLosses : null,
    sumNetR: ordered.reduce((sum, row) => sum + row.r, 0),
    independentLaneCount: independentLanes.size,
    worstLaneDrawdownR,
    worstLaneLosingStreak,
    averageBarsHeld: ordered.length ? ordered.reduce((sum, row) => sum + row.barsHeld, 0) / ordered.length : null,
    byGrade,
  };
}

function formatNumber(value: number | null, digits = 2): string {
  return value === null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
}

function pointInTimeMarketContext(candles: Candle[], signalIndex: number, interval: Interval): FormationMarketContext | undefined {
  const barsPerDay = Math.round(86_400 / INTERVAL_MS[interval] * 1000);
  const first = Math.max(0, signalIndex - barsPerDay + 1);
  const window = candles.slice(first, signalIndex + 1);
  // Avoid using partial 24h aggregates as if they were a full-day ticker.
  if (window.length < barsPerDay) return undefined;
  const quoteVolume = window.reduce((sum, candle) => sum + candle.quoteVolume, 0);
  const trades24h = window.reduce((sum, candle) => sum + candle.trades, 0);
  const referenceOpen = window[0]?.open ?? 0;
  const lastClose = window.at(-1)?.close ?? 0;
  const changePercent = referenceOpen > 0 ? ((lastClose - referenceOpen) / referenceOpen) * 100 : 0;
  return { activity: { quoteVolume, trades24h, changePercent } };
}

async function main() {
  const allTrades: TradeResult[] = [];
  const coverage: Array<{ symbol: string; interval: Interval; days: number; candles: number }> = [];

  for (const config of configs) {
    for (const symbol of symbols) {
      const candles = await fetchKlines(symbol, config.interval, config.days);
      coverage.push({ symbol, interval: config.interval, days: config.days, candles: candles.length });
      if (candles.length < minWarmup + 50) continue;

      const nextAllowed = new Map<FormationKind, number>();
      for (let index = minWarmup; index < candles.length - 1; index += 1) {
        const first = Math.max(0, index - maxBars + 1);
        const window = candles.slice(first, index + 1);
        const structure = calculateStructure(window.slice(0, -1), DEFAULT_STRUCTURE_SETTINGS);
        const context = pointInTimeMarketContext(candles, index, config.interval);
        if (!context?.activity || (context.activity.trades24h ?? 0) <= minTrades24h) {
          skippedForActivity += 1;
          continue;
        }

        for (const detector of detectors) {
          if (index <= (nextAllowed.get(detector.kind) ?? -1)) continue;
          const event = detector.detect(window, structure, symbol, config.interval, context);
          if (!event || event.isContextOnly || event.targetPrice === undefined || event.invalidationPrice === undefined) continue;
          const trade = simulate(event, candles, index, config.horizon, feeBps / 10_000, slippageBps / 10_000);
          allTrades.push(trade);
          const heldBars = Math.max(1, trade.barsHeld);
          nextAllowed.set(detector.kind, index + heldBars);
        }
      }
      process.stdout.write("REPLAYED " + symbol + " " + config.interval + "\n");
    }
  }

  const kinds = detectors.map((detector) => detector.kind);
  const grouped = kinds.map((kind) => {
    const selected = allTrades.filter((trade) => trade.kind === kind);
    return { kind, ...summarize(selected) };
  });
  const groupedBySymbol = symbols.map((symbol) => {
    const selected = allTrades.filter((trade) => trade.symbol === symbol);
    return { symbol, ...summarize(selected) };
  });
  const groupedByTimeframe = configs.map((config) => {
    const selected = allTrades.filter((trade) => trade.interval === config.interval);
    return { interval: config.interval, ...summarize(selected) };
  });
  const groupedByLane = symbols.flatMap((symbol) => configs.flatMap((config) => detectors.flatMap((detector) => {
    const selected = allTrades.filter((trade) =>
      trade.symbol === symbol && trade.interval === config.interval && trade.kind === detector.kind,
    );
    return selected.length ? [{ symbol, interval: config.interval, kind: detector.kind, ...summarize(selected) }] : [];
  })));
  const overall = summarize(allTrades);

  const lines = [
    "# FoWi formation backtest baseline — 12 December 2026",
    "",
    "## Method",
    "",
    "- Source: Binance USDⓈ-M public historical klines; closed candles only.",
    "- Contracts: " + symbols.join(", ") + " (intersection with Hash Hedge's official Crypto instrument list; BTC/ETH/SOL excluded).",
    "- Universe snapshot: " + universePath + "; symbols not in its saved eligible list are rejected before data retrieval.",
    "- Universe pre-filter: current 24h trade count >1m and 30d Pearson correlation with BTC below |0.40| using 1h log returns.",
    "- Activity gate: rolling preceding-24h trade count strictly > " + minTrades24h.toLocaleString("en-US") + " at each historical signal time; bars without a complete 24h history are skipped.",
    "- Historical bars skipped because the activity gate failed: " + skippedForActivity.toLocaleString("en-US") + ".",
    "- Windows: " + configs.map((item) => item.interval + " " + item.days + "d (max holding " + item.horizon + " bars)").join("; ") + ".",
    "- Structure snapshot uses only candles before the signal candle; pivots must have right-side confirmation.",
    "- Entry: signal candle close; exit on structural target/stop or time stop.",
    "- If target and stop are both touched in one candle, stop wins. Gaps through a stop are filled at the worse candle open.",
    "- Costs: " + feeBps + " bps commission each side + " + slippageBps + " bps slippage each side; funding is not included.",
    "- A single strategy/symbol/timeframe cannot open another test position until its prior simulated trade exits.",
    "- Density reaction and Falling knife excluded: historical L2 wall snapshots are not available in this candle dataset. Market Structure and Volume splash are context-only.",
    "- 24h turnover, trade count and change filters are reconstructed point-in-time from the preceding 24h of klines; they are not taken from today's ticker.",
    "- Summary R values pool independent strategy-symbol-timeframe lanes; cross-formation positions can overlap, so pooled results are not a single portfolio or account-equity curve.",
    "",
    "## Overall",
    "",
    "| Trades | Net-positive | Win rate | Gross exp. | Net exp. | Slip/trade | Fees/trade | Total costs | Net PF | Σ Net R* | Worst lane DD | Worst lane streak |",
    "|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    "| " + overall.trades + " | " + overall.positiveNet + " | " + formatNumber(overall.winRate, 1) + "% | " + formatNumber(overall.grossExpectancyR, 3) + "R | " + formatNumber(overall.expectancyR, 3) + "R | " + formatNumber(overall.averageSlippageR, 3) + "R | " + formatNumber(overall.averageCommissionR, 3) + "R | " + formatNumber(overall.averageCostR, 3) + "R | " + formatNumber(overall.profitFactor, 2) + " | " + formatNumber(overall.sumNetR, 2) + "R | " + formatNumber(overall.worstLaneDrawdownR, 2) + "R | " + overall.worstLaneLosingStreak + " |",
    "",
    "## By formation",
    "",
    "| Formation | Trades | Win rate | Gross exp. (R) | Net exp. (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD | Worst lane streak |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...grouped.map((row) => "| " + row.kind + " | " + row.trades + " | " + formatNumber(row.winRate, 1) + "% | " + formatNumber(row.grossExpectancyR, 3) + " | " + formatNumber(row.expectancyR, 3) + " | " + formatNumber(row.averageSlippageR, 3) + " | " + formatNumber(row.averageCommissionR, 3) + " | " + formatNumber(row.averageCostR, 3) + " | " + formatNumber(row.profitFactor, 2) + " | " + formatNumber(row.sumNetR, 2) + " | " + formatNumber(row.worstLaneDrawdownR, 2) + " | " + row.worstLaneLosingStreak + " |"),
    "",
    "## By coin",
    "",
    "| Contract | Trades | Win rate | Expectancy (R) | Net PF | Σ Net R* | Worst lane DD |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...groupedBySymbol.map((row) => "| " + row.symbol + " | " + row.trades + " | " + formatNumber(row.winRate, 1) + "% | " + formatNumber(row.expectancyR, 3) + " | " + formatNumber(row.profitFactor, 2) + " | " + formatNumber(row.sumNetR, 2) + " | " + formatNumber(row.worstLaneDrawdownR, 2) + " |"),
    "",
    "## By timeframe",
    "",
    "| Timeframe | Trades | Win rate | Gross expectancy (R) | Net expectancy (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...groupedByTimeframe.map((row) => "| " + row.interval + " | " + row.trades + " | " + formatNumber(row.winRate, 1) + "% | " + formatNumber(row.grossExpectancyR, 3) + " | " + formatNumber(row.expectancyR, 3) + " | " + formatNumber(row.averageSlippageR, 3) + " | " + formatNumber(row.averageCommissionR, 3) + " | " + formatNumber(row.averageCostR, 3) + " | " + formatNumber(row.profitFactor, 2) + " | " + formatNumber(row.sumNetR, 2) + " | " + formatNumber(row.worstLaneDrawdownR, 2) + " |"),
    "",
    "## Coin × timeframe × formation",
    "",
    "| Contract | TF | Formation | Trades | Win rate | Gross exp. (R) | Net exp. (R) | Net PF | Lane DD (R) |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|",
    ...groupedByLane.sort((a, b) => b.trades - a.trades).map((row) => "| " + row.symbol + " | " + row.interval + " | " + row.kind + " | " + row.trades + " | " + formatNumber(row.winRate, 1) + "% | " + formatNumber(row.grossExpectancyR, 3) + " | " + formatNumber(row.expectancyR, 3) + " | " + formatNumber(row.profitFactor, 2) + " | " + formatNumber(row.worstLaneDrawdownR, 2) + " |"),
    "",
    "* Σ Net R is the sum of individual trade R units across the reported sample, not the return of a deployable combined portfolio.",
    "",
    "## Quality grade breakdown",
    "",
    "| Grade | Trades | Win rate | Expectancy (R) |",
    "|---|---:|---:|---:|",
    ...overall.byGrade.map((row) => "| " + row.grade + " | " + row.trades + " | " + formatNumber(row.winRate, 1) + "% | " + formatNumber(row.expectancyR, 3) + " |"),
    "",
    "## Data coverage",
    "",
    "| Contract | Timeframe | Requested days | Candles |",
    "|---|---|---:|---:|",
    ...coverage.map((row) => "| " + row.symbol + " | " + row.interval + " | " + row.days + " | " + row.candles + " |"),
    "",
    "## Limitations",
    "",
    "This is a first-pass historical replay, not an execution-grade backtest and not a prediction of future performance. Taker fees and slippage are stress assumptions rather than the user's negotiated fee tier. Funding, exchange outages, liquidation constraints, queue position, tick/lot rounding, and market impact are not modeled. A closing-price signal is assumed to fill, which may be optimistic in fast moves. Summed R values pool independent lanes and are not the return of a deployable portfolio; worst-lane drawdown is reported separately. These results must be repeated on longer regimes and genuinely held-out data before any detector is used as a prop-challenge rule.",
    "",
  ];

  const report = lines.join("\n");
  await mkdir("docs/research", { recursive: true });
  await writeFile(outputPath, report, "utf8");
  process.stdout.write("BACKTEST_COMPLETE " + JSON.stringify({
    outputPath,
    coverage,
    overall,
    byLane: groupedByLane.map((row) => ({
      symbol: row.symbol, interval: row.interval, kind: row.kind, trades: row.trades,
      winRate: row.winRate, grossExpectancyR: row.grossExpectancyR,
      expectancyR: row.expectancyR, profitFactor: row.profitFactor,
      worstLaneDrawdownR: row.worstLaneDrawdownR,
    })),
    byFormation: grouped.map((row) => ({
      kind: row.kind, trades: row.trades, winRate: row.winRate,
      grossExpectancyR: row.grossExpectancyR, expectancyR: row.expectancyR,
      averageSlippageR: row.averageSlippageR, averageCommissionR: row.averageCommissionR,
      averageCostR: row.averageCostR, profitFactor: row.profitFactor, sumNetR: row.sumNetR,
      worstLaneDrawdownR: row.worstLaneDrawdownR, worstLaneLosingStreak: row.worstLaneLosingStreak,
    })),
  }, null, 2) + "\n");
}

main().catch((error) => {
  process.stderr.write("BACKTEST_FAILED " + (error instanceof Error ? error.stack ?? error.message : String(error)) + "\n");
  process.exitCode = 1;
});
