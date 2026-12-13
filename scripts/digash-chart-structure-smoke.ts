import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import { calculateStructure } from "../src/lib/structure";
import {
  DIGASH_FORMATION_MIN_PIVOT_AGE_MINUTES,
  selectDigashFormationLevelPair,
} from "../src/lib/digashFormationLevelSelector";
import {
  calculateDigashTrendLines,
  calculateDigashVisualLevels,
  DIGASH_TRENDLINE_TOLERANCE_PERCENT,
} from "../src/lib/digashVisualStructure";
import { DEFAULT_STRUCTURE_SETTINGS } from "../src/lib/structureSettings";

const now = Math.floor(Date.now() / 1000);

function makeCandle(
  index: number,
  count: number,
  values: Partial<Pick<Candle, "open" | "high" | "low" | "close" | "closed">> = {},
): Candle {
  const close = values.close ?? 100;
  return {
    time: now - (count - index) * 60,
    open: values.open ?? close,
    high: values.high ?? close + 1,
    low: values.low ?? close - 1,
    close,
    volume: 100,
    quoteVolume: 10_000,
    trades: 50,
    closed: values.closed ?? true,
  };
}

// ---------------------------------------------------------------------------
// Digash local horizontal levels: 20/20 confirmed swing highs, exact wick
// prices, pairwise touch counts, invalidation and age/live-candle boundaries.
// ---------------------------------------------------------------------------
const levelHistory = Array.from({ length: 160 }, (_, index) => makeCandle(index, 160, {
  open: 100,
  close: 100,
  high: 100 + index * 0.001,
  low: 100 - index * 0.001,
}));
const swingHighs = [
  { index: 30, price: 111 },
  { index: 70, price: 110.85 },
  { index: 110, price: 110.7 },
];
for (const pivot of swingHighs) {
  levelHistory[pivot.index] = {
    ...levelHistory[pivot.index],
    high: pivot.price,
  };
}
const digashSettings = {
  ...DEFAULT_STRUCTURE_SETTINGS,
  digashLevelPeriod: 20,
  digashLevelTolerancePercent: 0.5,
  digashLevelMinimumTouches: 2,
  digashLevelMinimumAgeHours: 0,
};
const digashLevels = calculateDigashVisualLevels(levelHistory, digashSettings);
assert.equal(digashLevels.length, 3, "Three nearby surviving highs should form visible Digash-style levels");
assert.deepEqual(
  digashLevels.map((level) => level.price).sort((a, b) => b - a),
  [111, 110.85, 110.7],
  "Levels must preserve exact wick extremes, not average clustered prices",
);
assert.ok(digashLevels.every((level) => level.side === "resistance" && level.touches === 2));
assert.ok(digashLevels.every((level) => level.rayStartPrice === level.price));
assert.ok(digashLevels.every((level) => level.rayEndTime === levelHistory.at(-1)!.time));

const asymmetricHistory = levelHistory.map((candle) => ({ ...candle }));
asymmetricHistory[110] = { ...asymmetricHistory[110], high: 109.5 };
const asymmetricLevels = calculateDigashVisualLevels(asymmetricHistory, {
  ...digashSettings,
  digashLevelMinimumTouches: 1,
});
assert.equal(asymmetricLevels.length, 2, "Only the two close pivots should qualify for one neighbouring touch");
assert.ok(asymmetricLevels.every((level) => level.touches === 1), "Each pivot's touch count must be incremented independently");

const unclusteredSettings = {
  ...digashSettings,
  digashLevelTolerancePercent: 0.05,
  digashLevelMinimumTouches: 1,
};
assert.equal(
  calculateDigashVisualLevels(levelHistory, unclusteredSettings).length,
  0,
  "Tight proximity tolerance should remove isolated high pivots when a touch is required",
);

const invalidatedHistory = levelHistory.map((candle) => ({ ...candle }));
invalidatedHistory[130] = { ...invalidatedHistory[130], high: 112 };
const afterHigherHigh = calculateDigashVisualLevels(invalidatedHistory, {
  ...digashSettings,
  digashLevelMinimumTouches: 0,
});
assert.equal(afterHigherHigh.length, 1, "A later higher high must invalidate the previous resistance pivots");
assert.equal(afterHigherHigh[0].price, 112);
assert.equal(afterHigherHigh[0].rayStartTime, invalidatedHistory[130].time);

const tooYoung = calculateDigashVisualLevels(levelHistory, {
  ...digashSettings,
  digashLevelMinimumAgeHours: 10,
});
assert.equal(tooYoung.length, 0, "The configured minimum age must filter young chart levels");

// ---------------------------------------------------------------------------
// Experimental formation-level selector: independent 60-minute pivot-age
// filter for 1m/5m public breakout alerts. The base chart renderer is intact.
// ---------------------------------------------------------------------------
assert.deepEqual(DIGASH_FORMATION_MIN_PIVOT_AGE_MINUTES, { "1m": 60, "5m": 60 });
const selectorHistory: Candle[] = [
  ...Array.from({ length: 400 - levelHistory.length }, (_, index) => {
    const close = 80 + index * 0.08;
    return makeCandle(index, 400, { open: close, close, high: close + 0.01, low: close - 0.01, volume: 1 });
  }),
  ...levelHistory,
];
const formationResistance = selectDigashFormationLevelPair(
  selectorHistory,
  digashSettings,
  "1m",
  "resistance",
  now * 1000,
);
assert.equal(formationResistance.status, "selected");
assert.equal(formationResistance.minimumPivotAgeMinutes, 60);
assert.equal(formationResistance.availableLevels, 2, "The 50-minute pivot must be filtered while the 90- and 130-minute pivots remain");
assert.deepEqual(
  formationResistance.levels.map((level) => level.price),
  [110.85, 111],
  "The selector must return the two nearest surviving same-side pivots in price-distance order",
);
const unsupportedFormationTf = selectDigashFormationLevelPair(
  selectorHistory,
  digashSettings,
  "15m",
  "resistance",
  now * 1000,
);
assert.equal(unsupportedFormationTf.status, "unvalidated-timeframe", "Do not extend the 1m/5m age hypothesis to unsupported timeframes");
const formationResistance5m = selectDigashFormationLevelPair(
  selectorHistory,
  digashSettings,
  "5m",
  "resistance",
  now * 1000,
);
assert.equal(formationResistance5m.status, "selected", "The research selector is currently validated for both 1m and 5m");
assert.deepEqual(formationResistance5m.levels.map((level) => level.price), [110.85, 111]);
assert.equal(
  selectDigashFormationLevelPair(levelHistory, digashSettings, "1m", "resistance", now * 1000).status,
  "insufficient-history",
  "Do not use the 60-minute selector without the validated 400 completed-bar window",
);
assert.deepEqual(calculateDigashVisualLevels(levelHistory, digashSettings).map((level) => level.price), digashLevels.map((level) => level.price), "The experiment must not mutate the chart-level generator");

const withLiveCandle = [
  ...levelHistory,
  { ...makeCandle(160, 160, { open: 100, close: 100, high: 150, low: 90 }), time: levelHistory.at(-1)!.time + 60, closed: false },
];
const liveSafe = calculateDigashVisualLevels(withLiveCandle, digashSettings);
assert.deepEqual(
  liveSafe.map((level) => level.price).sort((a, b) => a - b),
  digashLevels.map((level) => level.price).sort((a, b) => a - b),
  "An unfinished candle must not invalidate or create confirmed visual levels",
);

// ---------------------------------------------------------------------------
// Digash local trendlines: three ordered pivots, timeframe tolerance and
// full path wick validation. These are also the lines stored in FoWi's
// shared StructureSnapshot for the trendline reaction detector.
// ---------------------------------------------------------------------------
function makeRisingSupportHistory(): Candle[] {
  const count = 180;
  const history = Array.from({ length: count }, (_, index) => {
    const low = 106 + index * 0.001;
    return makeCandle(index, count, {
      open: low + 1,
      close: low + 1.2,
      high: low + 2,
      low,
    });
  });
  const points = [
    { index: 30, price: 100 },
    { index: 70, price: 101 },
    { index: 110, price: 102 },
  ];
  for (const point of points) {
    history[point.index] = {
      ...history[point.index],
      low: point.price,
      open: point.price + 1,
      close: point.price + 1.2,
      high: point.price + 2,
    };
  }
  return history;
}

const supportHistory = makeRisingSupportHistory();
const supportLines = calculateDigashTrendLines(supportHistory, "1m", 20);
assert.equal(supportLines.length, 1, "Three rising lows with a clear path should create one support trendline");
assert.equal(supportLines[0].side, "lower");
assert.equal(supportLines[0].touches, 3);
assert.equal(supportLines[0].startTime, supportHistory[30].time);
assert.equal(supportLines[0].endTime, supportHistory.at(-1)!.time);
assert.ok(Math.abs(supportLines[0].startPrice - 100) < 1e-9);
assert.ok(Math.abs(supportLines[0].endPrice - 103.725) < 1e-9);

const twoPivotHistory = supportHistory.filter((_, index) => index !== 110);
assert.equal(
  calculateDigashTrendLines(twoPivotHistory, "1m", 20).length,
  0,
  "Two pivots are not sufficient for a Digash-style trendline",
);

const piercedHistory = supportHistory.map((candle) => ({ ...candle }));
piercedHistory[145] = {
  ...piercedHistory[145],
  low: 98,
  open: 99,
  close: 99.5,
  high: 101,
};
assert.equal(
  calculateDigashTrendLines(piercedHistory, "1m", 20).length,
  0,
  "A later wick piercing the candidate support path must invalidate that trendline",
);

function makeFallingResistanceHistory(): Candle[] {
  const count = 180;
  const history = Array.from({ length: count }, (_, index) => {
    const high = 105 - index * 0.001;
    return makeCandle(index, count, {
      open: high - 1,
      close: high - 0.8,
      high,
      low: high - 2,
    });
  });
  const points = [
    { index: 30, price: 110 },
    { index: 70, price: 109 },
    { index: 110, price: 108 },
  ];
  for (const point of points) {
    history[point.index] = {
      ...history[point.index],
      high: point.price,
      open: point.price - 1,
      close: point.price - 0.8,
      low: point.price - 2,
    };
  }
  return history;
}
const resistanceHistory = makeFallingResistanceHistory();
const resistanceLines = calculateDigashTrendLines(resistanceHistory, "1m", 20);
assert.equal(resistanceLines.length, 1, "Three falling highs with a clear path should create one resistance trendline");
assert.equal(resistanceLines[0].side, "upper");
assert.equal(resistanceLines[0].touches, 3);

assert.deepEqual(
  DIGASH_TRENDLINE_TOLERANCE_PERCENT,
  { "1m": 0.05, "5m": 0.075, "15m": 0.1, "1h": 0.2, "4h": 0.4, "1d": 0.6 },
  "Trendline path tolerance must match the timeframe lookup recovered from Digash",
);

// A change to the visual-mode fields must not affect FoWi's ATR structure.
const fowiStructure = calculateStructure(levelHistory, DEFAULT_STRUCTURE_SETTINGS);
const digashVisualStructure = calculateStructure(levelHistory, {
  ...DEFAULT_STRUCTURE_SETTINGS,
  visualLevelMode: "digash",
  digashLevelTolerancePercent: 4,
  digashLevelMinimumTouches: 5,
});
assert.deepEqual(digashVisualStructure.support, fowiStructure.support);
assert.deepEqual(digashVisualStructure.resistance, fowiStructure.resistance);
assert.deepEqual(digashVisualStructure.rays, fowiStructure.rays);
assert.equal(digashVisualStructure.atr, fowiStructure.atr);

const trendStructure = calculateStructure(supportHistory, DEFAULT_STRUCTURE_SETTINGS);
assert.equal(trendStructure.trendlines.length, 1);
assert.equal(trendStructure.trendlines[0].touches, 3);

console.log("DIGASH_CHART_STRUCTURE_SMOKE_OK", JSON.stringify({
  visualLevels: digashLevels.length,
  exactPrices: digashLevels.map((level) => level.price).sort((a, b) => a - b),
  invalidatedLevels: afterHigherHigh.length,
  supportTrendlines: supportLines.length,
  resistanceTrendlines: resistanceLines.length,
  piercedTrendlines: calculateDigashTrendLines(piercedHistory, "1m", 20).length,
  trendlineTolerances: DIGASH_TRENDLINE_TOLERANCE_PERCENT,
}));
