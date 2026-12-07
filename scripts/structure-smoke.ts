import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import { calculateStructure } from "../src/lib/structure";
import { addFormationEvent, clearFormationEvents, detectLevelBreakout, getFormationEvents, getFormationStats, updateFormationOutcome } from "../src/lib/formations";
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
assert.equal(event?.sourceCandles.length, 48, "Formation card should preserve 48 source candles for its mini-chart");
addFormationEvent(event!);
assert.equal(getFormationEvents().length, 1, "Event should be recorded once");

const targetOutcome: Candle = {
  time: breakoutTime + 60,
  open: event!.targetPrice - 0.5,
  high: event!.targetPrice + 0.5,
  low: event!.targetPrice - 0.7,
  close: event!.targetPrice,
  volume: 200,
  quoteVolume: 20000,
  trades: 90,
  closed: true,
};
updateFormationOutcome("TESTUSDT", "1m", targetOutcome);
const recorded = getFormationEvents()[0];
assert.equal(recorded.status, "target_reached", "A later candle touching target should resolve as a win");
assert.equal(recorded.outcomeR, 2, "Winning outcome should record +2R");
const stats = getFormationStats(getFormationEvents()).find((row) => row.kind === "Level breakout");
assert.equal(stats?.total, 1);
assert.equal(stats?.winRate, 1);
assert.equal(stats?.averageR, 2);

console.log("STRUCTURE_SMOKE_OK", JSON.stringify({
  atr: structure.atr,
  supportLevels: structure.support.length,
  resistanceLevels: structure.resistance.length,
  trendlines: structure.trendlines.length,
  event: event?.kind,
  outcome: recorded.status,
  outcomeR: recorded.outcomeR,
  winRate: stats?.winRate,
}));
