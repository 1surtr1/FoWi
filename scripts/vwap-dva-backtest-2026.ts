import fs from "node:fs";
import path from "node:path";
import type { Candle, FormationEvent, StructureSnapshot } from "../src/types";
import { DEFAULT_VWAP_DVA_OPTIONS, detectVwapDvaFormation } from "../src/lib/vwapDva";

const ROOT = path.resolve("data/historical/formation-breakout-1m-2026");
const OUTPUT_JSON = path.resolve("docs/research/vwap-dva-backtest-2026-12-17.json");
const OUTPUT_MD = path.resolve("docs/research/vwap-dva-backtest-2026-12-17.md");
const SYMBOLS = ["1000PEPEUSDT", "ARBUSDT", "HYPEUSDT", "INJUSDT", "STRKUSDT", "ZECUSDT"];
const INTERVAL_SECONDS = 300;
const COMMISSION_PER_SIDE = 0.0005;
const SLIPPAGE_PER_SIDE = 0.0002;
const ROUND_TRIP_COST = 2 * (COMMISSION_PER_SIDE + SLIPPAGE_PER_SIDE);
const MAX_HOLD_BARS = 180;

type VariantKey =
  | "price-only"
  | "delta-aligned"
  | "delta-flip"
  | "value-rejection-only"
  | "breakout-retest-only"
  | "reacceptance-only";
const VARIANTS: Array<{
  key: VariantKey;
  title: string;
  description: string;
  accepts: (event: FormationEvent) => boolean;
}> = [
  {
    key: "price-only",
    title: "Price only",
    description: "All price-based DVA events; Delta/OI are recorded but are not a gate.",
    accepts: () => true,
  },
  {
    key: "delta-aligned",
    title: "Delta aligned",
    description: "Require candle taker Delta to be in the direction of the setup (flowQuality partial or confirmed).",
    accepts: (event) => event.vwapDva?.flowQuality !== "waiting",
  },
  {
    key: "delta-flip",
    title: "Delta flip",
    description: "Require candle taker Delta to flip from the prior candle against the setup to with the setup (flowQuality confirmed). Historical OI is unavailable.",
    accepts: (event) => event.vwapDva?.flowQuality === "confirmed",
  },
  {
    key: "value-rejection-only",
    title: "Value rejection only",
    description: "Price-only events from rotational edge rejection; no Delta gate.",
    accepts: (event) => event.vwapDva?.setup === "value-rejection",
  },
  {
    key: "breakout-retest-only",
    title: "Breakout retest only",
    description: "Price-only events from accepted ±1σ breakout and successful edge retest; no Delta gate.",
    accepts: (event) => event.vwapDva?.setup === "breakout-retest",
  },
  {
    key: "reacceptance-only",
    title: "Reacceptance only",
    description: "Price-only events from a return inside value after accepted imbalance; no Delta gate.",
    accepts: (event) => event.vwapDva?.setup === "reacceptance",
  },
];

interface Aggregator {
  bucket: number; count: number; open: number; high: number; low: number; close: number;
  volume: number; quoteVolume: number; trades: number; takerBuyVolume: number; takerBuyQuoteVolume: number;
}
interface ClosedTrade {
  symbol: string; session: string; setup: string; direction: "long" | "short";
  triggerTime: number; entry: number; stop: number; target: number; holdBars: number;
  outcome: "target" | "stop" | "unresolved"; grossR: number; costR: number; netR: number;
  flowQuality: string; flowContext: string;
}
interface Counters {
  sessions: number;
  candidates: number;
  acceptedEntries: number;
  skippedEntries: number;
  unresolved: number;
  trades: ClosedTrade[];
  setupCounts: Record<string, number>;
}
interface VariantSplits {
  train: Counters;
  holdout: Counters;
}
interface ActiveTrade {
  event: FormationEvent;
  entryIndex: number;
  entry: number;
  stop: number;
  target: number;
  risk: number;
  reward: number;
  costR: number;
  flowQuality: string;
  flowContext: string;
}

function pushAggregate(rows: Candle[], bucket: Aggregator) {
  if (bucket.count !== 5) return;
  rows.push({
    time: bucket.bucket, open: bucket.open, high: bucket.high, low: bucket.low, close: bucket.close,
    volume: bucket.volume, quoteVolume: bucket.quoteVolume, trades: bucket.trades,
    takerBuyVolume: bucket.takerBuyVolume, takerBuyQuoteVolume: bucket.takerBuyQuoteVolume, closed: true,
  });
}

function loadFiveMinuteCandles(symbol: string): Candle[] {
  const directory = path.join(ROOT, symbol, "1m");
  if (!fs.existsSync(directory)) throw new Error("Missing historical folder: " + directory);
  const files = fs.readdirSync(directory).filter((name) => name.endsWith(".csv")).sort();
  const output: Candle[] = [];
  let aggregate: Aggregator | null = null;
  for (const file of files) {
    const content = fs.readFileSync(path.join(directory, file), "utf8");
    const lines = content.split(/\r?\n/);
    for (let index = 1; index < lines.length; index += 1) {
      const line = lines[index];
      if (!line) continue;
      const c = line.split(",");
      if (c.length < 11) continue;
      const openTime = Number(c[0]);
      const open = Number(c[1]);
      const high = Number(c[2]);
      const low = Number(c[3]);
      const close = Number(c[4]);
      const volume = Number(c[5]);
      const quoteVolume = Number(c[7]);
      const trades = Number(c[8]);
      const takerBuyVolume = Number(c[9]);
      const takerBuyQuoteVolume = Number(c[10]);
      if (![openTime, open, high, low, close, volume, quoteVolume, trades, takerBuyVolume, takerBuyQuoteVolume].every(Number.isFinite)) continue;
      const time = Math.floor(openTime / 1000);
      const bucket = Math.floor(time / INTERVAL_SECONDS) * INTERVAL_SECONDS;
      if (!aggregate || aggregate.bucket !== bucket) {
        if (aggregate) pushAggregate(output, aggregate);
        aggregate = {
          bucket, count: 1, open, high, low, close, volume, quoteVolume, trades,
          takerBuyVolume, takerBuyQuoteVolume,
        };
      } else {
        aggregate.count += 1;
        aggregate.high = Math.max(aggregate.high, high);
        aggregate.low = Math.min(aggregate.low, low);
        aggregate.close = close;
        aggregate.volume += volume;
        aggregate.quoteVolume += quoteVolume;
        aggregate.trades += trades;
        aggregate.takerBuyVolume += takerBuyVolume;
        aggregate.takerBuyQuoteVolume += takerBuyQuoteVolume;
      }
    }
  }
  if (aggregate) pushAggregate(output, aggregate);
  return output.sort((a, b) => a.time - b.time);
}

function getSessionDate(time: number): string {
  return new Date(time * 1000).toISOString().slice(0, 10);
}
function getPeriod(time: number): "train" | "holdout" | null {
  const month = new Date(time * 1000).toISOString().slice(0, 7);
  if (month >= "2026-01" && month <= "2026-08") return "train";
  if (month >= "2026-09" && month <= "2026-11") return "holdout";
  return null;
}
function getAtr(candles: Candle[], index: number, period = 14): number {
  const first = Math.max(1, index - period + 1);
  let sum = 0; let count = 0;
  for (let i = first; i <= index; i += 1) {
    const current = candles[i]; const previousClose = candles[i - 1].close;
    sum += Math.max(current.high - current.low, Math.abs(current.high - previousClose), Math.abs(current.low - previousClose));
    count += 1;
  }
  return count ? sum / count : Math.max(candles[index].high - candles[index].low, 1e-8);
}
function makeStructure(candles: Candle[], index: number): StructureSnapshot {
  const candle = candles[index];
  return { atr: getAtr(candles, index), support: [], resistance: [], trendlines: [], updatedAt: candle.time, lastPrice: candle.close };
}
function evaluateEntry(event: FormationEvent, candles: Candle[], entryIndex: number) {
  const entry = candles[entryIndex]?.open;
  const stop = event.invalidationPrice;
  const target = event.targetPrice;
  if (!Number.isFinite(entry) || stop === undefined || target === undefined) return null;
  const long = event.direction === "long";
  if (long ? (stop >= entry || target <= entry) : (stop <= entry || target >= entry)) return null;
  const risk = Math.abs(entry - stop);
  const reward = Math.abs(target - entry);
  if (!(risk > 0) || !(reward > 0)) return null;
  return { entry, risk, reward, costR: ROUND_TRIP_COST * entry / risk };
}
function summarize(counters: Counters) {
  const trades = counters.trades;
  const resolved = trades.filter((trade) => trade.outcome !== "unresolved");
  const wins = resolved.filter((trade) => trade.outcome === "target");
  const losses = resolved.filter((trade) => trade.outcome === "stop");
  const netValues = resolved.map((trade) => trade.netR);
  const positive = netValues.filter((value) => value > 0).reduce((sum, value) => sum + value, 0);
  const negative = Math.abs(netValues.filter((value) => value < 0).reduce((sum, value) => sum + value, 0));
  return {
    sessions: counters.sessions,
    candidates: counters.candidates,
    entries: counters.acceptedEntries,
    skippedInvalidGeometry: counters.skippedEntries,
    resolved: resolved.length,
    wins: wins.length,
    losses: losses.length,
    unresolved: trades.length - resolved.length,
    winRatePercent: resolved.length ? wins.length / resolved.length * 100 : null,
    grossExpectancyR: resolved.length ? resolved.reduce((sum, trade) => sum + trade.grossR, 0) / resolved.length : null,
    netExpectancyR: resolved.length ? resolved.reduce((sum, trade) => sum + trade.netR, 0) / resolved.length : null,
    profitFactor: negative > 0 ? positive / negative : null,
    netR: netValues.reduce((sum, value) => sum + value, 0),
    averageHoldBars: resolved.length ? resolved.reduce((sum, trade) => sum + trade.holdBars, 0) / resolved.length : null,
    setupCounts: counters.setupCounts,
  };
}
function createCounters(): Counters {
  return { sessions: 0, candidates: 0, acceptedEntries: 0, skippedEntries: 0, unresolved: 0, trades: [], setupCounts: {} };
}

function addClosedTrade(
  counters: Counters,
  symbol: string,
  session: string,
  active: ActiveTrade,
  index: number,
  outcome: "target" | "stop" | "unresolved",
) {
  const holdBars = index - active.entryIndex + 1;
  const grossR = outcome === "target" ? active.reward / active.risk : outcome === "stop" ? -1 : 0;
  counters.trades.push({
    symbol,
    session,
    setup: active.event.vwapDva?.setup ?? "unknown",
    direction: active.event.direction,
    triggerTime: active.event.triggerTime,
    entry: active.entry,
    stop: active.stop,
    target: active.target,
    holdBars,
    outcome,
    grossR,
    costR: active.costR,
    netR: grossR - active.costR,
    flowQuality: active.flowQuality,
    flowContext: active.flowContext,
  });
  if (outcome === "unresolved") counters.unresolved += 1;
}

function mergeCounters(target: Counters, source: Counters) {
  target.sessions += source.sessions;
  target.candidates += source.candidates;
  target.acceptedEntries += source.acceptedEntries;
  target.skippedEntries += source.skippedEntries;
  target.unresolved += source.unresolved;
  target.trades.push(...source.trades);
  for (const [setup, count] of Object.entries(source.setupCounts)) {
    target.setupCounts[setup] = (target.setupCounts[setup] ?? 0) + count;
  }
}

function simulateSymbol(symbol: string, candles: Candle[]): Record<VariantKey, VariantSplits> {
  const counters = Object.fromEntries(VARIANTS.map((variant) => [
    variant.key,
    { train: createCounters(), holdout: createCounters() },
  ])) as Record<VariantKey, VariantSplits>;
  const sessions = new Map<string, Candle[]>();
  for (const candle of candles) {
    const key = getSessionDate(candle.time);
    const group = sessions.get(key) ?? [];
    group.push(candle);
    sessions.set(key, group);
  }

  for (const [session, rows] of sessions) {
    if (rows.length < 20) continue;
    const split = getPeriod(rows[0].time);
    if (!split) continue;
    for (const variant of VARIANTS) counters[variant.key][split].sessions += 1;
    const active = Object.fromEntries(VARIANTS.map((variant) => [variant.key, null])) as Record<VariantKey, ActiveTrade | null>;

    for (let index = 14; index < rows.length; index += 1) {
      const candle = rows[index];
      const closedThisBar = new Set<VariantKey>();

      // Resolve each variant independently. A closed position cannot re-enter
      // on the same OHLC candle because the intrabar event order is unknown.
      for (const variant of VARIANTS) {
        const position = active[variant.key];
        if (!position || index < position.entryIndex) continue;
        const long = position.event.direction === "long";
        const stopHit = long ? candle.low <= position.stop : candle.high >= position.stop;
        const targetHit = long ? candle.high >= position.target : candle.low <= position.target;
        const holdBars = index - position.entryIndex + 1;
        if (stopHit || targetHit || holdBars >= MAX_HOLD_BARS) {
          const outcome = stopHit ? "stop" : targetHit ? "target" : "unresolved";
          addClosedTrade(counters[variant.key][split], symbol, session, position, index, outcome);
          active[variant.key] = null;
          closedThisBar.add(variant.key);
        }
      }

      const canEvaluate = VARIANTS.some((variant) => !active[variant.key] && !closedThisBar.has(variant.key));
      if (!canEvaluate || index >= rows.length - 1) continue;
      const event = detectVwapDvaFormation(rows.slice(0, index + 1), makeStructure(rows, index), symbol, "5m", null);
      if (!event || !event.vwapDva) continue;

      for (const variant of VARIANTS) {
        const variantCounters = counters[variant.key][split];
        if (active[variant.key] || closedThisBar.has(variant.key) || !variant.accepts(event)) continue;

        variantCounters.candidates += 1;
        variantCounters.setupCounts[event.vwapDva.setup] = (variantCounters.setupCounts[event.vwapDva.setup] ?? 0) + 1;
        const entry = evaluateEntry(event, rows, index + 1);
        if (!entry) {
          variantCounters.skippedEntries += 1;
          continue;
        }
        variantCounters.acceptedEntries += 1;
        active[variant.key] = {
          event,
          entryIndex: index + 1,
          entry: entry.entry,
          stop: event.invalidationPrice!,
          target: event.targetPrice!,
          risk: entry.risk,
          reward: entry.reward,
          costR: entry.costR,
          flowQuality: event.vwapDva.flowQuality,
          flowContext: event.vwapDva.flowContext,
        };
      }
    }

    for (const variant of VARIANTS) {
      const position = active[variant.key];
      if (!position) continue;
      addClosedTrade(counters[variant.key][split], symbol, session, position, rows.length - 1, "unresolved");
    }
  }
  return counters;
}

async function main() {
  const perVariant = Object.fromEntries(VARIANTS.map((variant) => [
    variant.key,
    {
      train: createCounters(),
      holdout: createCounters(),
      perSymbol: {} as Record<string, { train: ReturnType<typeof summarize>; holdout: ReturnType<typeof summarize> }>,
    },
  ])) as Record<VariantKey, {
    train: Counters;
    holdout: Counters;
    perSymbol: Record<string, { train: ReturnType<typeof summarize>; holdout: ReturnType<typeof summarize> }>;
  }>;

  for (const symbol of SYMBOLS) {
    console.log("Loading", symbol);
    const candles = loadFiveMinuteCandles(symbol);
    console.log("  bars:", candles.length, "from", new Date(candles[0].time * 1000).toISOString(),
      "to", new Date(candles.at(-1)!.time * 1000).toISOString());
    const results = simulateSymbol(symbol, candles);

    for (const variant of VARIANTS) {
      const symbolSplits = results[variant.key];
      mergeCounters(perVariant[variant.key].train, symbolSplits.train);
      mergeCounters(perVariant[variant.key].holdout, symbolSplits.holdout);
      perVariant[variant.key].perSymbol[symbol] = {
        train: summarize(symbolSplits.train),
        holdout: summarize(symbolSplits.holdout),
      };
      console.log(" ", variant.key,
        "train", JSON.stringify(summarize(symbolSplits.train)),
        "holdout", JSON.stringify(summarize(symbolSplits.holdout)));
    }
  }

  const aggregate = Object.fromEntries(VARIANTS.map((variant) => [
    variant.key,
    {
      train: summarize(perVariant[variant.key].train),
      holdout: summarize(perVariant[variant.key].holdout),
      perSymbol: perVariant[variant.key].perSymbol,
    },
  ])) as Record<VariantKey, {
    train: ReturnType<typeof summarize>;
    holdout: ReturnType<typeof summarize>;
    perSymbol: Record<string, { train: ReturnType<typeof summarize>; holdout: ReturnType<typeof summarize> }>;
  }>;

  const result = {
    source: "Local Binance Vision USD-M 1m CSV archives aggregated into 5m candles",
    symbols: SYMBOLS,
    interval: "5m",
    period: { train: "2026-01 through 2026-08", holdout: "2026-09 through 2026-11" },
    parameters: DEFAULT_VWAP_DVA_OPTIONS,
    execution: {
      entry: "next 5m candle open after closed-candle setup",
      stop: "detector invalidation price; if stop and target touched in same candle, stop wins",
      target: "detector VWAP mean or ±2σ target",
      maxHoldBars: MAX_HOLD_BARS,
      commissionPerSide: COMMISSION_PER_SIDE,
      slippagePerSide: SLIPPAGE_PER_SIDE,
      roundTripCost: ROUND_TRIP_COST,
      oi: "not available in historical kline archives; only candle taker-delta variants can be evaluated",
      assumption: "one active trade per symbol/session/variant at a time",
      variants: VARIANTS.map(({ key, description }) => ({ key, description })),
    },
    aggregate,
  };
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(result, null, 2));

  const lines = [
    "# VWAP DVA replay — six Binance USD-M contracts, 2026",
    "",
    "## Method",
    "",
    "- Source: local Binance Vision USD-M 1m CSV archives, aggregated into 5m candles.",
    "- Train: January–August 2026; holdout: September–November 2026.",
    "- Same fixed DVA parameters in all variants; no parameter search or holdout tuning.",
    "- Entry: next 5m candle open after a closed-candle event.",
    "- One active trade per symbol/session/variant; first target or invalidation wins, and stop wins if both touched in the same candle.",
    "- Maximum holding period: 180 bars (15 hours); unresolved trades are excluded from expectancy.",
    "- Costs: 5 bps commission + 2 bps slippage each side (14 bps round-trip), approximated as a fraction of entry notional divided by initial price risk.",
    "- OI and true per-price Footprint are absent from historical archives; the two flow filters use only candle-level taker Delta.",
    "",
    "## Aggregate results",
    "",
    "| Variant | Split | Events / resolved | Win rate | Gross exp. | Net exp. | PF | Net R | Unresolved |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|",
  ];
  for (const variant of VARIANTS) {
    for (const split of ["train", "holdout"] as const) {
      const s = aggregate[variant.key][split];
      lines.push("| " + variant.key + " | " + split + " | " + s.candidates + " / " + s.resolved
        + " | " + (s.winRatePercent === null ? "—" : s.winRatePercent.toFixed(1) + "%")
        + " | " + (s.grossExpectancyR === null ? "—" : s.grossExpectancyR.toFixed(3) + "R")
        + " | " + (s.netExpectancyR === null ? "—" : s.netExpectancyR.toFixed(3) + "R")
        + " | " + (s.profitFactor === null ? "—" : s.profitFactor.toFixed(2))
        + " | " + s.netR.toFixed(2) + "R | " + s.unresolved + " |");
    }
  }
  lines.push("", "## Per symbol: holdout net expectancy", "", "| Symbol | Price only | Delta aligned | Delta flip |", "|---|---:|---:|---:|");
  for (const symbol of SYMBOLS) {
    const getValue = (key: VariantKey) => {
      const value = aggregate[key].perSymbol[symbol].holdout.netExpectancyR;
      return value === null ? "—" : value.toFixed(3) + "R";
    };
    lines.push("| " + symbol + " | " + getValue("price-only") + " | " + getValue("delta-aligned") + " | " + getValue("delta-flip") + " |");
  }
  lines.push("", "## Variant definitions", "");
  for (const variant of VARIANTS) lines.push("- " + variant.key + ": " + variant.description);
  lines.push("", "## Limitations", "",
    "- DVA uses HLC3 and volume-weighted standard deviation, with a 00:00 UTC session anchor.",
    "- Session maturity (60 minutes, 4 bars, 0.05% width) and acceptance (2 closes spanning 10 minutes) are initial hypotheses from the spec, not universal constants from the videos.",
    "- OI is not present in the archives, therefore no historical OI confirmation can be assessed.",
    "- Candle taker Delta is an aggregate buy/sell-volume proxy, not a per-price Footprint reconstruction.",
    "- No intrabar path reconstruction; ambiguous same-candle stop/target touches are conservatively treated as stop.",
    "- Results cover six contracts and one calendar year; this does not demonstrate a profitable edge or validate live trading.",
  );
  fs.writeFileSync(OUTPUT_MD, lines.join("\n") + "\n");
  console.log("VWAP_DVA_VARIANT_BACKTEST_OK", JSON.stringify(Object.fromEntries(VARIANTS.map((variant) => [
    variant.key,
    { train: aggregate[variant.key].train.netExpectancyR, holdout: aggregate[variant.key].holdout.netExpectancyR },
  ]))));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
