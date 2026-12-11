import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import { calculateStructure, getLatestActivePivot } from "../src/lib/structure";
import {
  addFormationEvent,
  clearFormationEvents,
  detectConsolidationBreakout,
  detectDensityReaction,
  detectLevelBreakout,
  detectRetest,
  detectStructureBreak,
  detectTrendlineReaction,
  getFormationEvents,
  getFormationStats,
  updateFormationOutcome,
} from "../src/lib/formations";
import type { DensityWall } from "../src/lib/depthRadar";
import { DEFAULT_STRUCTURE_SETTINGS } from "../src/lib/structureSettings";

const now = Math.floor(Date.now() / 1000);
const cycle = [100, 102, 104, 102, 100, 98, 96, 98];
const history: Candle[] = Array.from({ length: 240 }, (_, index) => {
  const close = cycle[index % cycle.length];
  return {
    time: now - (240 - index) * 60,
    open: close - 0.12,
    high: close + 0.45,
    low: close - 0.45,
    close,
    volume: 100 + (index % 7) * 12,
    quoteVolume: 10000,
    trades: 50 + index % 20,
    closed: true,
  };
});

const structure = calculateStructure(history, DEFAULT_STRUCTURE_SETTINGS);
assert.ok(structure.atr > 0, "ATR should be positive");
assert.ok(structure.support.length > 0, "Repeated swing lows should create support levels");
assert.ok(structure.resistance.length > 0, "Repeated swing highs should create resistance levels");
assert.ok(structure.support.every((level) => level.price < structure.lastPrice), "Support must be below current price");
assert.ok(structure.resistance.every((level) => level.price > structure.lastPrice), "Resistance must be above current price");

const resistance = structure.resistance[0];
const breakoutHistory = history.slice();
breakoutHistory[breakoutHistory.length - 1] = {
  ...breakoutHistory.at(-1)!,
  open: resistance.price - 0.2,
  high: resistance.price + 0.1,
  low: resistance.price - 0.4,
  close: resistance.price - 0.1,
};
const breakoutTime = now;
breakoutHistory.push({
  time: breakoutTime,
  open: resistance.price - 0.1,
  high: resistance.price + 1.8,
  low: resistance.price - 0.2,
  close: resistance.price + 1.5,
  volume: 240,
  quoteVolume: 24000,
  trades: 130,
  closed: true,
});

clearFormationEvents();
const event = detectLevelBreakout(breakoutHistory, structure, "TESTUSDT", "1m");
assert.ok(event, "A confirmed close through resistance should trigger a breakout event");
assert.equal(event?.riskReward, 2, "Breakout scenarios should use a 2R target");
assert.ok(event && event.structureSnapshot.resistance.length > 0, "Event must preserve its source structure snapshot");
assert.equal(event?.sourceCandles.length, 240, "Formation detail should preserve a full 240-candle source snapshot");
assert.ok(event?.structureSnapshot.pivots?.length, "Formation snapshot should preserve confirmed pivots");
assert.ok(event?.structureSnapshot.rays?.length, "Formation snapshot should preserve active wick rays");
assert.equal(event?.sourceCandles.at(-1)?.time, event?.triggerTime, "Source candles should include the breakout candle");
assert.ok(event?.structureSnapshot.rays?.every((ray) => (ray.rayEndTime ?? 0) < event!.triggerTime), "Captured rays must end before the candle that invalidated the broken level");
assert.ok(event?.structureSnapshot.support.every((level) => level.rayStartTime && level.rayStartPrice === level.price), "Support rays should start at their exact pivot wick low");
assert.ok(event?.structureSnapshot.resistance.every((level) => level.rayStartTime && level.rayStartPrice === level.price), "Resistance rays should start at their exact pivot wick high");
addFormationEvent(event!);
assert.equal(getFormationEvents().length, 1, "Event should be recorded once");
const swingHigh = getLatestActivePivot(structure, "resistance");
assert.ok(swingHigh, "A confirmed active swing high should be available for structure-break detection");
const structureBreakCandle: Candle = {
  time: breakoutTime + 120,
  open: swingHigh!.price - 0.1,
  high: swingHigh!.price + 0.9,
  low: swingHigh!.price - 0.3,
  close: swingHigh!.price + 0.5,
  volume: 310,
  quoteVolume: 31000,
  trades: 155,
  closed: true,
};
const structureBreak = detectStructureBreak(
  [...history, structureBreakCandle],
  structure,
  "STRUCTURETEST",
  "1m",
);
assert.ok(structureBreak, "A closed candle crossing the latest active swing high should trigger Structure break");
assert.equal(structureBreak?.kind, "Structure break");
assert.equal(structureBreak?.riskReward, 2);
assert.equal(structureBreak?.sourceCandles.length, 240);
addFormationEvent(structureBreak!);
const structureStats = getFormationStats(getFormationEvents()).find((row) => row.kind === "Structure break");
assert.equal(structureStats?.total, 1, "Structure break must maintain its own detector count");
assert.equal(structureStats?.pending, 1, "An unresolved structure break must remain pending, not count as a win");

const invalidatingCandle = structureBreakCandle;
const postBreak: Candle[] = [
  invalidatingCandle,
  { ...invalidatingCandle, time: invalidatingCandle.time + 60, open: swingHigh!.price + 0.5, high: swingHigh!.price + 0.7, low: swingHigh!.price + 0.2, close: swingHigh!.price + 0.4 },
  { ...invalidatingCandle, time: invalidatingCandle.time + 120, open: swingHigh!.price + 0.4, high: swingHigh!.price + 0.6, low: swingHigh!.price + 0.1, close: swingHigh!.price + 0.3 },
  { ...invalidatingCandle, time: invalidatingCandle.time + 180, open: swingHigh!.price + 0.3, high: swingHigh!.price + 0.55, low: swingHigh!.price + 0.05, close: swingHigh!.price + 0.25 },
];
const afterNewHigh = calculateStructure([...history, ...postBreak], DEFAULT_STRUCTURE_SETTINGS);
const priorPivot = afterNewHigh.pivots?.find((pivot) => pivot.time === swingHigh!.time);
assert.equal(priorPivot?.active, false, "A prior high pivot must be invalidated after a later candle makes a higher high");
const newActiveHigh = afterNewHigh.pivots?.find((pivot) => pivot.side === "resistance" && pivot.active && pivot.time > swingHigh!.time);
assert.ok(newActiveHigh, "The newer high must become the active structure pivot");
assert.ok(afterNewHigh.rays?.some((ray) => ray.side === "resistance" && ray.rayStartTime === newActiveHigh.time && ray.rayStartPrice === newActiveHigh.price), "A fresh wick ray must start exactly at the new confirmed high");
assert.ok(afterNewHigh.rays?.every((ray) => ray.rayStartTime !== swingHigh!.time), "The old resistance ray must no longer extend from the superseded high");


const targetOutcome: Candle = {
  time: breakoutTime + 60,
  open: event!.targetPrice! - 0.5,
  high: event!.targetPrice! + 0.5,
  low: event!.targetPrice! - 0.7,
  close: event!.targetPrice!,
  volume: 200,
  quoteVolume: 20000,
  trades: 90,
  closed: true,
};
updateFormationOutcome("TESTUSDT", "1m", targetOutcome);
const recorded = getFormationEvents().find((row) => row.kind === "Level breakout")!;
assert.equal(recorded.status, "target_reached", "A later candle touching target should resolve as a win");
assert.equal(recorded.outcomeR, 2, "Winning outcome should record +2R");
const stats = getFormationStats(getFormationEvents()).find((row) => row.kind === "Level breakout");
assert.equal(stats?.total, 1);
assert.equal(stats?.winRate, 1);
assert.equal(stats?.averageR, 2);

// Retest: breakout is already established on the previous close; current bar
// taps the old resistance and closes back above it.
const retestHistory = history.slice();
retestHistory[retestHistory.length - 2] = {
  ...retestHistory.at(-2)!, open: 100.9, high: 102.0, low: 100.6, close: 101.5,
};
retestHistory[retestHistory.length - 1] = {
  ...retestHistory.at(-1)!, time: now, open: 101.0, high: 101.8, low: 99.8, close: 101.2, closed: true,
};
const retestStructure = {
  ...structure,
  pivots: [{ time: now - 900, price: 100, side: "resistance" as const, active: false }],
  trendlines: [],
};
const retestEvent = detectRetest(retestHistory, retestStructure, "RETESTTEST", "1m");
assert.ok(retestEvent, "A successful return to broken resistance should produce a Retest event");
assert.equal(retestEvent?.direction, "long");
assert.equal(retestEvent?.kind, "Retest");

// Trendline: the latest confirmed rising support is tagged and rejected upward.
const trendlineStructure = {
  ...structure,
  pivots: [],
  trendlines: [{ id: "support-test", side: "lower" as const, startTime: now - 660, startPrice: 98.6, endTime: now - 60, endPrice: 100, touches: 3 }],
};
const trendlineEvent = detectTrendlineReaction(retestHistory, trendlineStructure, "TRENDTEST", "1m");
assert.ok(trendlineEvent, "A rising support-line bounce should produce a Trendline event");
assert.equal(trendlineEvent?.direction, "long");
assert.equal(trendlineEvent?.kind, "Trendline");

// Consolidation: a 24-bar low-range base breaks with expanding participation.
const consolidationHistory = history.slice();
consolidationHistory[consolidationHistory.length - 1] = {
  ...consolidationHistory.at(-1)!, time: now, open: 104.6, high: 106.0, low: 104.4,
  close: 105.5, volume: 520, trades: 310, closed: true,
};
const consolidationEvent = detectConsolidationBreakout(consolidationHistory, structure, "RANGETEST", "1m");
assert.ok(consolidationEvent, "A tight 24-bar range breakout with expanding volume should produce a Consolidation event");
assert.equal(consolidationEvent?.direction, "long");
assert.equal(consolidationEvent?.kind, "Consolidation");

// Density reaction: an aged, meaningful bid wall is touched and price bounces.
const walls: DensityWall[] = [{
  id: "DENSITYTEST:buy:100", symbol: "DENSITYTEST", side: "buy", price: 100,
  quantity: 6000, notionalUsd: 600000, distancePct: 0.1, observedForMs: 6 * 60_000,
  midPrice: 100.1, updatedAt: Date.now(),
}];
const densityEvent = detectDensityReaction(retestHistory, structure, walls, "DENSITYTEST", "1m");
assert.ok(densityEvent, "A bounce from an aged large bid wall should produce a Density reaction event");
assert.equal(densityEvent?.direction, "long");
assert.equal(densityEvent?.kind, "Density reaction");
assert.ok(densityEvent?.description.includes("$600K"), "Density reaction description must include the observed wall size");

const kindsCount = getFormationStats([]).length;
assert.equal(kindsCount, 13, "Formation Browser should expose ten YouTube categories plus three separately classified strategies/contexts");

console.log("STRUCTURE_SMOKE_OK", JSON.stringify({
  atr: structure.atr,
  supportLevels: structure.support.length,
  resistanceLevels: structure.resistance.length,
  trendlines: structure.trendlines.length,
  event: event?.kind,
  outcome: recorded.status,
  outcomeR: recorded.outcomeR,
  winRate: stats?.winRate,
  structureBreak: structureBreak?.kind,
  structureBreakPending: structureStats?.pending,
  additionalDetectors: {
    retest: retestEvent?.kind,
    trendline: trendlineEvent?.kind,
    consolidation: consolidationEvent?.kind,
    densityReaction: densityEvent?.kind,
  },
  formationCategories: kindsCount,
  oldRayInvalidated: priorPivot?.active === false,
  newRayAnchor: newActiveHigh?.time,
}));
