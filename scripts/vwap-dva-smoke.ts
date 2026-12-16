import assert from "node:assert/strict";
import type { Candle, StructureSnapshot } from "../src/types";
import {
  addFormationEvent,
  clearFormationEvents,
  getFormationEvents,
  updateFormationOutcome,
} from "../src/lib/formations";
import {
  calculateVwapDvaSeries,
  detectVwapDvaFormation,
  getVwapDvaSessionStart,
  isVwapDvaIntervalAllowed,
} from "../src/lib/vwapDva";

const MINUTE = 60;
const DAY = 86_400;
const sessionStart = Math.floor(1_798_560_000 / DAY) * DAY; // deterministic UTC day boundary

function candle(
  time: number,
  price: number,
  options: { open?: number; high?: number; low?: number; delta?: number; volume?: number } = {},
): Candle {
  const volume = options.volume ?? 100;
  const quoteVolume = price * volume;
  const delta = options.delta ?? 0;
  return {
    time,
    open: options.open ?? price,
    high: options.high ?? price,
    low: options.low ?? price,
    close: price,
    volume,
    quoteVolume,
    trades: 100,
    takerBuyVolume: volume * (0.5 + delta / 200),
    takerBuyQuoteVolume: quoteVolume * (0.5 + delta / 200),
    closed: true,
  };
}

function baseSession(count = 100): Candle[] {
  const rows: Candle[] = [];
  let previous = 99.5;
  for (let index = 0; index < count; index += 1) {
    const price = 99.5 + Math.sin(index * 0.39) * 0.55 + Math.cos(index * 0.17) * 0.12;
    rows.push(candle(sessionStart + index * MINUTE, price, {
      open: previous,
      high: price + 0.14,
      low: price - 0.14,
      delta: index % 2 === 0 ? 8 : -8,
    }));
    previous = price;
  }
  return rows;
}

function structure(at: number): StructureSnapshot {
  return {
    atr: 0.45,
    support: [],
    resistance: [],
    trendlines: [],
    updatedAt: at,
    lastPrice: 99.5,
  };
}

// The active DVA intervals cover execution and context horizons, but not 1d.
assert.equal(isVwapDvaIntervalAllowed("1m"), true);
assert.equal(isVwapDvaIntervalAllowed("4h"), true);
assert.equal(isVwapDvaIntervalAllowed("1d"), false);

// UTC Session reset.
assert.equal(getVwapDvaSessionStart(sessionStart + 23 * 3600, 0), sessionStart);
assert.equal(getVwapDvaSessionStart(sessionStart + DAY + 60, 0), sessionStart + DAY);

// HLC3 volume weighting and standard-deviation bands.
const mathCandles = [
  candle(sessionStart + 60, 10, { volume: 1 }),
  candle(sessionStart + 120, 20, { volume: 3 }),
];
const weighted = calculateVwapDvaSeries(mathCandles);
assert.equal(weighted.length, 2);
assert.ok(Math.abs(weighted[1].vwap - 17.5) < 1e-10);
assert.ok(Math.abs(weighted[1].stdev - Math.sqrt(18.75)) < 1e-10);
assert.ok(Math.abs(weighted[1].upper1 - (17.5 + Math.sqrt(18.75))) < 1e-10);
assert.ok(Math.abs(weighted[1].lower2 - (17.5 - Math.sqrt(18.75) * 2)) < 1e-10);

// Session maturity guard and taker-delta calculation.
const early = calculateVwapDvaSeries(baseSession(20));
assert.equal(early.at(-1)?.ready, false);
const mature = calculateVwapDvaSeries(baseSession(100));
assert.equal(mature.at(-1)?.ready, true);
assert.ok(Math.abs((mature.at(-1)?.deltaPercent ?? 0)) <= 8.001);

// Rotational edge rejection: upper value edge is rejected back inside, short to VWAP.
const rotation = baseSession(100);
const lastBase = rotation.at(-1)!;
const shortRejection = candle(lastBase.time + MINUTE, 99.6, {
  open: 99.85,
  high: 101,
  low: 99.0,
  delta: 0,
  volume: 100,
});
rotation.push(shortRejection);
const rotationPoints = calculateVwapDvaSeries(rotation);
const rotationLatest = rotationPoints.at(-1)!;
assert.ok(shortRejection.high >= rotationLatest.upper1, "upper band should be swept");
assert.ok(shortRejection.close < rotationLatest.upper1 && shortRejection.close > rotationLatest.lower1,
  "rejection candle should close back inside value");
const rotationEvent = detectVwapDvaFormation(
  rotation, structure(shortRejection.time), "TESTUSDT", "1m",
);
assert.ok(rotationEvent, "rotational edge rejection should be detected");
assert.equal(rotationEvent?.vwapDva?.setup, "value-rejection");
assert.equal(rotationEvent?.direction, "short");
assert.equal(rotationEvent?.isContextOnly, true);
assert.equal(rotationEvent?.vwapDva?.flowQuality, "waiting",
  "price-only DVA setup must remain visible when candle delta is neutral");
assert.equal(rotationEvent?.targetPrice, rotationLatest.vwap);

// Flow/OI mapping: OI decrease + negative delta indicates long closures, not new shorts.
const oiAt = shortRejection.time * 1000;
const shortWithDelta = candle(shortRejection.time, 99.6, {
  open: 99.85, high: 101, low: 99.0, delta: -35, volume: 100,
});
const flowEvent = detectVwapDvaFormation(
  [...rotation.slice(0, -1), shortWithDelta],
  structure(shortRejection.time),
  "TESTUSDT",
  "1m",
  {
    symbol: "TESTUSDT",
    openInterest: 1000,
    openInterestValue: 99_000,
    change5m: -0.8,
    change15m: -0.5,
    change1h: -1,
    change4h: -1,
    change24h: -1,
    timestamp: oiAt,
  },
);
assert.ok(flowEvent, "flow-enriched rejection should remain available");
assert.equal(flowEvent?.vwapDva?.flowContext, "longs-closing");

// Accepted imbalance followed by a retest of +1σ becomes a continuation candidate.
const accepted = baseSession(100);
let previousPrice = accepted.at(-1)!.close;
for (let index = 100; index < 122; index += 1) {
  const nextPrice = previousPrice + 0.08;
  accepted.push(candle(sessionStart + index * MINUTE, nextPrice, {
    open: previousPrice,
    high: nextPrice + 0.10,
    low: previousPrice - 0.10,
    delta: 40,
  }));
  previousPrice = nextPrice;
}
const acceptedPoints = calculateVwapDvaSeries(accepted);
const preRetest = acceptedPoints.at(-1)!;
const retestClose = preRetest.upper1 + 0.10;
const retest = candle(sessionStart + 122 * MINUTE, retestClose, {
  open: retestClose - 0.02,
  high: retestClose + 0.20,
  low: preRetest.upper1 - 0.03,
  delta: 40,
});
const breakoutRetestEvent = detectVwapDvaFormation(
  [...accepted.slice(0, -1), retest],
  structure(retest.time),
  "TESTUSDT",
  "1m",
);
assert.ok(breakoutRetestEvent, "accepted +1σ breakout and retest should be detected");
assert.equal(breakoutRetestEvent?.vwapDva?.setup, "breakout-retest");
assert.equal(breakoutRetestEvent?.direction, "long");

// The same accepted up-auction, followed by a close back inside value, is reacceptance.
const reacceptClose = preRetest.upper1 - 0.10;
const reacceptanceCandle = candle(sessionStart + 122 * MINUTE, reacceptClose, {
  open: previousPrice,
  high: previousPrice + 0.05,
  low: reacceptClose - 0.20,
  delta: -40,
});
const reacceptanceEvent = detectVwapDvaFormation(
  [...accepted, reacceptanceCandle],
  structure(reacceptanceCandle.time),
  "TESTUSDT",
  "1m",
);
assert.ok(reacceptanceEvent, "accepted imbalance returning inside value should be detected");
assert.equal(reacceptanceEvent?.vwapDva?.setup, "reacceptance");
assert.equal(reacceptanceEvent?.direction, "short");

// Reacceptance is not a continuation: first objective returns to the VWAP mean.
assert.equal(reacceptanceEvent?.targetPrice, calculateVwapDvaSeries([...accepted, reacceptanceCandle]).at(-1)?.vwap);

// Event lifecycle: a context-only DVA alert expires into a resolved outcome when its
// reference target is touched; the feature never creates an executable order.
clearFormationEvents();
assert.ok(rotationEvent);
assert.equal(addFormationEvent(rotationEvent!), true);
const targetPrice = rotationEvent!.targetPrice!;
const targetCandle = candle(shortRejection.time + MINUTE, targetPrice - 0.02, {
  open: targetPrice + 0.08,
  high: targetPrice + 0.12,
  low: targetPrice - 0.10,
  delta: -20,
});
updateFormationOutcome("TESTUSDT", "1m", targetCandle);
const lifecycleEvent = getFormationEvents().find((event) => event.id === rotationEvent!.id);
assert.equal(lifecycleEvent?.status, "target_reached");
assert.equal(lifecycleEvent?.lifecycleStage, "completed");
assert.equal(lifecycleEvent?.isContextOnly, true);

console.log("VWAP_DVA_SMOKE_OK", JSON.stringify({
  weightedVwap: weighted[1].vwap,
  weightedStdev: weighted[1].stdev,
  bandWidthPercent: rotationLatest.bandWidthPercent,
  setup: rotationEvent?.vwapDva?.setup,
  flowContext: flowEvent?.vwapDva?.flowContext,
}));
