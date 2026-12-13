import assert from "node:assert/strict";
import type { Candle, StructureLevel, StructureSnapshot } from "../src/types";
import { addFormationEvent, clearFormationEvents, getFormationEvents, getFormationStats, updateFormationOutcome } from "../src/lib/formations";
import { FORMATION_EXCLUDED_SYMBOLS, isFormationSymbolAllowed } from "../src/lib/formationPolicy";
import type { DensityWall } from "../src/lib/depthRadar";
import {
  detectConsolidationBreakout,
  detectDensityReaction,
  detectFallingKnife,
  detectImpulseContext,
  detectLimitOrderBounce,
  detectLevelBounce,
  detectLevelBreakout,
  detectLevelFakeout,
  detectMarketStructure,
  detectRetest,
  detectStructureBreak,
  detectTrendlineReaction,
  detectTrendlineBreak,
  detectVolumeSplash,
} from "../src/lib/formationDetectors";

const start = Math.floor(Date.now() / 1000) - 60 * 80;
function candles(count = 60, close = 100): Candle[] {
  return Array.from({ length: count }, (_, index) => ({
    time: start + index * 60,
    open: close - 0.1,
    high: close + 0.3,
    low: close - 0.3,
    close,
    volume: 100,
    quoteVolume: 10_000,
    trades: 100,
    takerBuyVolume: 60,
    takerBuyQuoteVolume: 6_000,
    closed: true,
  }));
}
function level(price: number, side: "support" | "resistance", touches = 3): StructureLevel {
  return {
    id: `${side}-${price}`, price, side, touches, strength: 3,
    lastTouchTime: start + 50 * 60, distancePercent: 0,
    rayStartTime: start + 30 * 60, rayStartPrice: price, rayEndTime: start + 59 * 60,
  };
}
function snapshot(): StructureSnapshot {
  return {
    atr: 1,
    support: [level(100, "support")],
    resistance: [level(104, "resistance"), level(106, "resistance")],
    rays: [level(100, "support"), level(104, "resistance")],
    trendlines: [],
    pivots: [],
    updatedAt: Date.now(),
    lastPrice: 100,
  };
}
function strongBar(time: number, values: Partial<Candle> = {}): Candle {
  return {
    time, open: 100, high: 102, low: 99.8, close: 101.8,
    volume: 400, quoteVolume: 40_000, trades: 250,
    takerBuyVolume: 340, takerBuyQuoteVolume: 34_000, closed: true,
    ...values,
  };
}

const base = candles();
const baseStructure = snapshot();

// 1) Digash-style Level breakout: publish before the current candle closes,
// using separate active swing pivots (single-touch pivots are valid references).
{
  const data = candles(120);
  // Two independent wick highs, each confirmed by one closed bar to its right.
  for (const [index, high] of [[70, 104.4], [95, 104]] as const) {
    data[index] = { ...data[index], open: 100, close: 100.1, high, low: 99.7 };
  }
  // A clear approach toward the resistance zone; the current candle is still live.
  for (let index = data.length - 5; index < data.length - 1; index += 1) {
    const close = 100.2 + (index - (data.length - 5)) * 0.35;
    data[index] = { ...data[index], open: close - 0.15, close, high: close + 0.15, low: close - 0.3 };
  }
  data[data.length - 1] = {
    ...data.at(-1)!, open: 101.85, high: 102.15, low: 101.75, close: 102.0, closed: false,
  };
  const structure = {
    ...baseStructure,
    atr: 1,
    lastPrice: 101.5,
    pivots: [], // breakout uses its own one-right-bar pivots, not the slower chart structure pivots
  };
  const closeOnly = [...data];
  closeOnly[closeOnly.length - 1] = { ...closeOnly.at(-1)!, closed: true };
  assert.equal(detectLevelBreakout(closeOnly, structure, "BREAKUSDT", "1m"), null,
    "the alert must not wait for or be emitted only after the chart candle closes");

  const notConfirmed = [...data];
  notConfirmed[96] = { ...notConfirmed[96], closed: false };
  assert.equal(detectLevelBreakout(notConfirmed, structure, "BREAKUSDT", "1m"), null,
    "a swing pivot must not be used until its single right-hand candle has closed");

  const result = detectLevelBreakout(data, structure, "BREAKUSDT", "1m");
  assert.ok(result, "an approaching price should publish before the current candle closes");
  assert.equal(result.kind, "Level breakout");
  assert.equal(result.status, "forming");
  assert.equal(result.lifecycleStage, "watch");
  assert.equal(result.isContextOnly, true);
  assert.equal(result.direction, "long");
  assert.deepEqual(result.levelPrices, [104.4, 104]);
  assert.equal(result.levelPrice, 104);
  assert.match(result.detectorVersion ?? "", /level-breakout-pair/);
  assert.equal(result.entryPrice, 102, "entryPrice is only the live reference price for charting");
  assert.equal(result.targetPrice, undefined, "a pre-breakout alert must not invent a trade target");
  assert.equal(result.invalidationPrice, undefined, "a pre-breakout alert must not invent a stop");
  assert.equal(result.qualityScore, undefined, "pre-breakout watch alerts must not be scored as trade entries");
  const stats = getFormationStats([result]).find((item) => item.kind === "Level breakout");
  assert.equal(stats?.total, 0, "pre-breakout alerts must not enter the trade sample");
  assert.equal(stats?.contextAlerts, 1, "pre-breakout alerts must be tracked separately from trades");
  clearFormationEvents();
  assert.equal(addFormationEvent(result), true);
  assert.equal(addFormationEvent({ ...result, id: result.id + ":duplicate-level", levelPrice: 106 }), false,
    "one active watch per symbol/timeframe/direction must suppress duplicate pivot alerts");
  const nearBoundaryOnly: Candle = {
    ...data.at(-1)!,
    time: data.at(-1)!.time + 60,
    open: 104.0, high: 104.3, low: 103.9, close: 104.2, closed: true,
  };
  updateFormationOutcome("BREAKUSDT", "1m", nearBoundaryOnly);
  const triggeredWatch = getFormationEvents().find((event) => event.id === result.id);
  assert.equal(triggeredWatch?.status, "confirmed",
    "the first crossed level is the breakout trigger; the second level is a later progression target");
  assert.equal(triggeredWatch?.lifecycleStage, "triggered");
  assert.match(triggeredWatch?.lifecycleDetail ?? "", /1\/2 LEVELS/);

  const beyondLevel: Candle = {
    ...data.at(-1)!,
    time: data.at(-1)!.time + 120,
    open: 104.3, high: 104.8, low: 104.2, close: 104.6, closed: true,
  };
  updateFormationOutcome("BREAKUSDT", "1m", beyondLevel);
  const completedWatch = getFormationEvents().find((event) => event.id === result.id);
  assert.equal(completedWatch?.status, "confirmed", "a closed candle beyond the nearest level must confirm the watch");
  assert.equal(completedWatch?.lifecycleStage, "completed", "watch lifecycle must record that all levels were crossed");
  assert.match(completedWatch?.lifecycleDetail ?? "", /2\/2 LEVELS/);
  const completedStats = getFormationStats(getFormationEvents()).find((item) => item.kind === "Level breakout");
  assert.equal(completedStats?.total, 0, "confirmed watch alerts remain context, not trade entries");
  assert.equal(completedStats?.contextAlerts, 1);
  assert.equal(addFormationEvent({ ...result, id: result.id + ":new-after-break" }), true,
    "a new watch may be emitted after the previous setup has resolved");
  clearFormationEvents();

  const falling = candles(120);
  for (const [index, low] of [[70, 96], [95, 96.4]] as const) {
    falling[index] = { ...falling[index], open: 100, close: 99.9, high: 100.3, low };
  }
  for (let index = falling.length - 5; index < falling.length - 1; index += 1) {
    const close = 99.8 - (index - (falling.length - 5)) * 0.35;
    falling[index] = { ...falling[index], open: close + 0.15, close, high: close + 0.3, low: close - 0.15 };
  }
  falling[falling.length - 1] = {
    ...falling.at(-1)!, open: 98.35, high: 98.45, low: 98.05, close: 98.15, closed: false,
  };
  const shortSetup = detectLevelBreakout(falling, { ...structure, lastPrice: 99 }, "FALLUSDT", "1m");
  assert.ok(shortSetup, "falling price approaching two active support lows should publish a watch");
  assert.equal(shortSetup.direction, "short");
  assert.deepEqual(shortSetup.levelPrices, [96, 96.4]);

  const alreadyTouched = [...data];
  alreadyTouched[alreadyTouched.length - 1] = { ...alreadyTouched.at(-1)!, high: 104.2 };
  assert.equal(detectLevelBreakout(alreadyTouched, structure, "TOUCHEDUSDT", "1m"), null,
    "a wick that has already touched the near boundary is not a pre-touch alert");
  clearFormationEvents();

  const farPrice = [...data];
  farPrice[farPrice.length - 1] = { ...farPrice.at(-1)!, close: 99.0 };
  const farStructure = {
    ...structure,
    pivots: structure.pivots?.filter((item) => item.side === "resistance"),
  };
  assert.equal(detectLevelBreakout(farPrice, farStructure, "FARUSDT", "1m"), null,
    "no setup should be emitted when every level is farther than the ATR approach window");
}

// 2) Bounce: wick tests a level and closes away with a directional candle.
{
  const data = candles();
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 100.2, high: 101.2, low: 100.02, close: 100.85,
  });
  const result = detectLevelBounce(data, baseStructure, "BOUNCEUSDT", "1m");
  assert.ok(result, "support rejection should create a level-bounce event");
  assert.equal(result.direction, "long");
  assert.equal(result.kind, "Level bounce");
}

// 3) Fakeout: sweep below support, then reclaim it before close.
{
  const data = candles();
  data[data.length - 2] = { ...data.at(-2)!, open: 100.2, high: 100.7, low: 99.9, close: 100.2 };
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 100.2, high: 100.85, low: 99.35, close: 100.58,
  });
  const result = detectLevelFakeout(data, baseStructure, "FAKEUSDT", "1m");
  assert.ok(result, "sweep-and-reclaim should produce a false-break event");
  assert.equal(result.direction, "long");
  assert.equal(result.kind, "Level fakeout");
}

// A sweep can reclaim the level on a later close; this must remain distinct from a same-bar wick rejection.
{
  const data = candles(60, 100.2);
  data[57] = { ...data[57], open: 100.25, high: 100.45, low: 100.05, close: 100.2 };
  data[58] = { ...data[58], open: 100.1, high: 100.3, low: 99.1, close: 99.55 };
  data[59] = { ...data[59], open: 99.6, high: 100.35, low: 99.5, close: 100.2 };
  const structure = { ...baseStructure, support: [level(100, "support")], resistance: [level(105, "resistance")] };
  const result = detectLevelFakeout(data, structure, "DELAYFAKEUSDT", "1m");
  assert.ok(result, "a delayed close back across the swept level should create a fakeout event");
  assert.match(result.description, /Отложенный ложный пробой/);
}

// 4) Retest: breakout occurred a few bars ago, level held, current bar retests and reclaims.
{
  const data = candles(60, 99.7);
  data[55] = strongBar(data[55].time, {
    open: 99.7, high: 100.8, low: 99.6, close: 100.55,
  });
  data[56] = { ...data[56], open: 100.45, high: 100.75, low: 100.4, close: 100.55 };
  data[57] = { ...data[57], open: 100.5, high: 100.8, low: 100.35, close: 100.6 };
  data[58] = { ...data[58], open: 100.55, high: 100.75, low: 100.3, close: 100.5 };
  data[59] = { ...data[59], open: 100.3, high: 100.8, low: 100.01, close: 100.62 };
  const structure = {
    ...baseStructure,
    pivots: [{ time: data[30].time, price: 100, side: "resistance" as const, active: false }],
  };
  const result = detectRetest(data, structure, "RETESTUSDT", "1m");
  assert.ok(result, "multi-bar break-and-return should create a retest event");
  assert.equal(result.direction, "long");
}

// 5) Market structure is context only, never a fabricated trade plan.
{
  const data = candles();
  const structure = {
    ...baseStructure,
    pivots: [
      { time: start + 10 * 60, price: 101, side: "resistance" as const, active: false },
      { time: start + 25 * 60, price: 104, side: "resistance" as const, active: false },
      { time: start + 42 * 60, price: 106, side: "resistance" as const, active: true },
      { time: start + 12 * 60, price: 95, side: "support" as const, active: false },
      { time: start + 30 * 60, price: 98, side: "support" as const, active: false },
      { time: start + 48 * 60, price: 100, side: "support" as const, active: true },
    ],
  };
  const result = detectMarketStructure(data, structure, "STRUCTURECTX", "1m");
  assert.ok(result, "HH/HL sequence should expose bullish market structure context");
  assert.equal(result.marketStructureBias, "bullish");
  assert.equal(result.isContextOnly, true);
  assert.equal(result.lifecycleStage, "candidate");
  assert.equal(result.targetPrice, undefined);
  assert.equal(result.invalidationPrice, undefined);
}

// 6) Structure break: established bullish sequence, local bearish correction, then break of its LH.
{
  const data = candles(60, 100);
  for (let index = 53; index < 58; index += 1) {
    data[index] = { ...data[index], open: 101.7, high: 102.1, low: 101.4, close: 101.9 };
  }
  data[58] = { ...data[58], open: 101.4, high: 102.1, low: 101.1, close: 101.9 };
  data[59] = strongBar(data[59].time, {
    open: 102, high: 103.5, low: 101.9, close: 103.2,
  });
  const structure = {
    ...baseStructure,
    resistance: [level(120, "resistance")],
    support: [level(100, "support")],
    pivots: [
      { time: start + 10 * 60, price: 100, side: "resistance" as const, active: false },
      { time: start + 22 * 60, price: 104, side: "resistance" as const, active: false },
      { time: start + 40 * 60, price: 102, side: "resistance" as const, active: true },
      { time: start + 12 * 60, price: 95, side: "support" as const, active: false },
      { time: start + 25 * 60, price: 99, side: "support" as const, active: false },
      { time: start + 43 * 60, price: 97, side: "support" as const, active: true },
    ],
  };
  const result = detectStructureBreak(data, structure, "MSSUSDT", "1m");
  assert.ok(result, "countertrend correction followed by structural break should be detected");
  assert.equal(result.kind, "MSS");
  assert.equal(result.isContextOnly, true);
  assert.equal(result.lifecycleStage, "waiting-for-retest");
  assert.equal(result.structureBreakMode, "mss");
  clearFormationEvents();
  assert.equal(addFormationEvent(result), true);
  const retestCandle: Candle = {
    ...data.at(-1)!, time: data.at(-1)!.time + 60,
    open: 102.1, high: 103.0, low: 102.0, close: 102.7, closed: true,
  };
  updateFormationOutcome("MSSUSDT", "1m", retestCandle);
  const confirmedMss = getFormationEvents().find((event) => event.id === result.id);
  assert.equal(confirmedMss?.status, "confirmed");
  assert.equal(confirmedMss?.isContextOnly, false, "MSS becomes a trade candidate only after its first retest holds");
  assert.match(confirmedMss?.lifecycleDetail ?? "", /FIRST RETEST HELD/);
  assert.ok((confirmedMss?.riskReward ?? 0) >= 1.35);
  clearFormationEvents();
}

// BOS is a separate continuation break in an established HH/HL sequence.
{
  const data = candles(60, 100);
  data[58] = { ...data[58], open: 104.7, high: 105.0, low: 104.4, close: 104.8 };
  data[59] = strongBar(data[59].time, { open: 104.9, high: 106.6, low: 104.7, close: 106.2 });
  const structure = {
    ...baseStructure,
    atr: 1,
    resistance: [level(120, "resistance")],
    pivots: [
      { time: start + 10 * 60, price: 101, side: "resistance" as const, active: false },
      { time: start + 25 * 60, price: 103, side: "resistance" as const, active: false },
      { time: start + 42 * 60, price: 105, side: "resistance" as const, active: true },
      { time: start + 12 * 60, price: 95, side: "support" as const, active: false },
      { time: start + 30 * 60, price: 98, side: "support" as const, active: false },
      { time: start + 48 * 60, price: 100, side: "support" as const, active: true },
    ],
  };
  const result = detectStructureBreak(data, structure, "BOSUSDT", "1m");
  assert.ok(result, "a continuation break of the latest swing high should produce BOS");
  assert.equal(result.kind, "BOS");
  assert.equal(result.direction, "long");
  assert.equal(result.isContextOnly, undefined);
}

// 7) Trendline: two confirmed anchors define the line; the next valid contact is touch three.
{
  const data = candles(90, 103);
  const lineAt = (index: number) => 100 + index * 0.02;
  for (let index = 0; index < data.length; index += 1) {
    const base = lineAt(index) + 0.5;
    data[index] = {
      ...data[index], open: base + 0.05, high: base + 1.0, low: base,
      close: base + 0.1, closed: true,
    };
  }
  for (const index of [20, 45]) {
    const price = lineAt(index);
    data[index] = {
      ...data[index], open: price + 0.25, high: price + 0.8,
      low: price, close: price + 0.3,
    };
  }
  const lastIndex = data.length - 1;
  const projected = lineAt(lastIndex);
  data[lastIndex] = {
    ...data[lastIndex], open: projected + 0.25, high: projected + 1.1,
    low: projected + 0.03, close: projected + 0.85, closed: true,
  };
  const structure = {
    ...baseStructure, atr: 1,
    support: [level(projected, "support")],
    rays: [level(projected, "support")],
    resistance: [level(projected + 5, "resistance")],
    trendlines: [],
  };
  const result = detectTrendlineReaction(data, structure, "TRENDUSDT", "1m");
  assert.ok(result, "two confirmed anchors plus the current third contact should generate a Trendline event");
  assert.equal(result.direction, "long");
  assert.equal(result.lifecycleStage, "confirmed");
  assert.match(result.description, /две подтверждённые точки задают линию, третье касание/);

  const onlyOneAnchor = data.map((candle) => ({ ...candle }));
  onlyOneAnchor[45] = { ...onlyOneAnchor[45], low: lineAt(45) + 0.4 };
  assert.equal(
    detectTrendlineReaction(onlyOneAnchor, structure, "TREND2USDT", "1m"),
    null,
    "one pivot alone cannot define a trendline bounce setup",
  );

  const falling = candles(90, 108);
  const resistanceAt = (index: number) => 110 - index * 0.02;
  for (let index = 0; index < falling.length; index += 1) {
    const base = resistanceAt(index) - 0.5;
    falling[index] = {
      ...falling[index], open: base - 0.1, high: base, low: base - 1.0,
      close: base - 0.2, closed: true,
    };
  }
  for (const index of [20, 45]) {
    const price = resistanceAt(index);
    falling[index] = {
      ...falling[index], open: price - 0.25, high: price,
      low: price - 0.8, close: price - 0.3,
    };
  }
  const fallingLastIndex = falling.length - 1;
  const fallingProjected = resistanceAt(fallingLastIndex);
  falling[fallingLastIndex] = {
    ...falling[fallingLastIndex], open: fallingProjected - 0.25,
    high: fallingProjected - 0.03, low: fallingProjected - 1.1,
    close: fallingProjected - 0.85, closed: true,
  };
  const fallingStructure = {
    ...baseStructure, atr: 1,
    support: [level(fallingProjected - 5, "support")],
    resistance: [level(fallingProjected, "resistance")],
    trendlines: [],
  };
  const fallingResult = detectTrendlineReaction(
    falling, fallingStructure, "TRENDSHORTUSDT", "1m",
  );
  assert.ok(fallingResult, "two confirmed falling-resistance anchors plus the third contact should be detected");
  assert.equal(fallingResult.direction, "short");
}

// Trendline break is a separate live formation; it uses a previously valid three-pivot line and the current close.
{
  const data = candles(90, 105);
  const lineAt = (index: number) => 100 + index * 0.1;
  for (let index = 0; index < data.length; index += 1) {
    const line = lineAt(index);
    data[index] = { ...data[index], open: line + 0.35, high: line + 1.0, low: line + 0.45, close: line + 0.6 };
  }
  for (const index of [20, 35, 50]) {
    const line = lineAt(index);
    data[index] = { ...data[index], open: line + 0.3, high: line + 1.0, low: line, close: line + 0.6 };
  }
  const finalIndex = data.length - 1;
  const finalLine = lineAt(finalIndex);
  data[finalIndex] = { ...data[finalIndex], open: finalLine + 0.3, high: finalLine + 0.35, low: finalLine - 0.6, close: finalLine - 0.35 };
  const structure = {
    ...baseStructure,
    atr: 1,
    support: [level(95, "support")],
    resistance: [level(112, "resistance")],
  };
  const result = detectTrendlineBreak(data, structure, "TRENDLINEBREAKUSDT", "1m", {
    trendlinePeriod: 2, trendlineHistoryBars: 100, trendlineAnchorSource: "high-low",
  });
  assert.ok(result, "a close through a previously valid rising support line should create Trendline break");
  assert.equal(result.kind, "Trendline break");
  assert.equal(result.direction, "short");
  assert.ok(result.trendlineBreakModel, "the formation must retain confirmed anchors for lifecycle follow-through");
  clearFormationEvents();
  assert.equal(addFormationEvent(result), true);
  const retestLine = lineAt(finalIndex + 1);
  const retestCandle: Candle = {
    ...data.at(-1)!, time: data.at(-1)!.time + 60,
    open: retestLine + 0.2, high: retestLine + 0.3,
    low: retestLine - 0.2, close: retestLine - 0.1, closed: true,
  };
  updateFormationOutcome("TRENDLINEBREAKUSDT", "1m", retestCandle);
  const retesting = getFormationEvents().find((event) => event.id === result.id);
  assert.equal(retesting?.lifecycleStage, "retesting");
  assert.match(retesting?.lifecycleDetail ?? "", /RETESTING FROM NEW SIDE/);

  const reclaimLine = lineAt(finalIndex + 2);
  const reclaimCandle: Candle = {
    ...retestCandle, time: retestCandle.time + 60,
    open: reclaimLine, high: reclaimLine + 0.5,
    low: reclaimLine - 0.15, close: reclaimLine + 0.2, closed: true,
  };
  updateFormationOutcome("TRENDLINEBREAKUSDT", "1m", reclaimCandle);
  const failed = getFormationEvents().find((event) => event.id === result.id);
  assert.equal(failed?.status, "invalidated");
  assert.equal(failed?.lifecycleStage, "failed");
  clearFormationEvents();
}

// 8) Consolidation: 24-bar contraction followed by an expanding range break.
{
  const data = candles(60, 100);
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 100.3, high: 101.7, low: 100.25, close: 101.55,
  });
  const structure = {
    ...baseStructure,
    resistance: [level(105, "resistance")],
  };
  const result = detectConsolidationBreakout(data, structure, "BOXUSDT", "1m");
  assert.ok(result, "tight range breakout should be detected after participation expands");
  assert.equal(result.kind, "Consolidation");
}

// 9) Density: wall must persist 5m, exceed $200k and align with an actual structure ray.
{
  const data = candles();
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 100.2, high: 101.1, low: 100, close: 100.8,
  });
  const wall: DensityWall = {
    id: "DENSUSDT:buy:100", symbol: "DENSUSDT", side: "buy", price: 100,
    quantity: 6000, notionalUsd: 600_000, distancePct: 0.1,
    observedForMs: 6 * 60_000, midPrice: 100.1, updatedAt: Date.now(),
  };
  const result = detectDensityReaction(data, baseStructure, [wall], "DENSUSDT", "1m");
  assert.ok(result, "persistent and level-aligned bid wall reaction should be detected");
  assert.equal(result.kind, "Density reaction");
}

// 10) Falling knife: an active, violently dumped coin reverses only after a real bid wall and taker confirmation.
{
  const data = candles(60, 100);
  for (let index = 50; index < 59; index += 1) {
    const close = 100 - (index - 50) * 0.58;
    data[index] = {
      ...data[index],
      open: close + 0.2,
      high: close + 0.35,
      low: close - 0.3,
      close,
      quoteVolume: 18_000,
      trades: 180,
      takerBuyQuoteVolume: 7_000,
    };
  }
  data[59] = {
    ...data[59], open: 95.4, high: 96.35, low: 95.25, close: 96.1,
    quoteVolume: 50_000, trades: 520, takerBuyQuoteVolume: 40_000,
  };
  const knifeSupport = level(95.25, "support");
  const structure = {
    ...baseStructure,
    support: [knifeSupport],
    rays: [knifeSupport],
    resistance: [level(104, "resistance"), level(106, "resistance")],
  };
  const knifeWall: DensityWall = {
    id: "KNIFEUSDT:buy:95.25", symbol: "KNIFEUSDT", side: "buy", price: 95.25,
    quantity: 8000, notionalUsd: 762_000, distancePct: 0.25,
    observedForMs: 2 * 60_000, midPrice: 95.5, updatedAt: Date.now(),
  };
  const result = detectFallingKnife(data, structure, [knifeWall], "KNIFEUSDT", "1m", {
    activity: { quoteVolume: 80_000_000, trades24h: 1_200_000, changePercent: -18 },
  });
  assert.ok(result, "a 4% dump, persistent bid wall and confirmed taker-buy reversal should create a Falling knife trade candidate");
  assert.equal(result.kind, "Falling knife");
  assert.equal(result.direction, "long");
  assert.ok((result.riskReward ?? 0) >= 1.35);
  assert.ok(result.description.includes("Не входить в падающую свечу"));
  assert.equal(detectFallingKnife(data, structure, [], "KNIFEUSDT", "1m", {
    activity: { quoteVolume: 80_000_000, trades24h: 1_200_000 },
  }), null, "Falling knife must not be detected without a visible opposing wall");
}

// 11) A limit-order bounce alert appears before price touches the density; it is context, not a confirmed fill.
{
  const data = candles(60, 102);
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 101.9, high: 102.2, low: 101.75, close: 102,
    quoteVolume: 12_000, takerBuyQuoteVolume: 6_400,
  });
  const support = level(101.5, "support");
  const structure = { ...baseStructure, support: [support], rays: [support] };
  const wall: DensityWall = {
    id: "LIMITUSDT:buy:101.5", symbol: "LIMITUSDT", side: "buy", price: 101.5,
    quantity: 6000, notionalUsd: 615_000, distancePct: 0.25,
    observedForMs: 3 * 60_000, midPrice: 101.8, updatedAt: Date.now(),
  };
  const result = detectLimitOrderBounce(data, structure, [wall], "LIMITUSDT", "1m", {
    activity: { quoteVolume: 80_000_000, trades24h: 1_200_000, changePercent: 4.2 },
  });
  assert.ok(result, "large persistent wall ahead of price with structure confluence should create a pre-touch alert");
  assert.equal(result.kind, "Limit order bounce");
  assert.equal(result.isContextOnly, true);
  assert.equal(result.targetPrice, undefined);
  assert.equal(result.invalidationPrice, undefined);
}

// 12) Impulse is active-coin/price-momentum context, not a standalone entry.
{
  const data = candles();
  data[57] = { ...data[57], open: 100, high: 101.2, low: 99.9, close: 101 };
  data[58] = { ...data[58], open: 101, high: 102, low: 100.9, close: 101.8 };
  data[59] = { ...data[59], open: 101.8, high: 102.8, low: 101.7, close: 102.6 };
  const result = detectImpulseContext(data, baseStructure, "IMPULSEUSDT", "1m", {
    activity: { quoteVolume: 80_000_000, trades24h: 1_200_000, changePercent: 4.2 },
  });
  assert.ok(result, "active contract with a daily move and aligned short impulse should create an activity event");
  assert.equal(result.kind, "Impulse");
  assert.equal(result.isContextOnly, true);
  assert.equal(result.targetPrice, undefined);
  assert.equal(result.invalidationPrice, undefined);
}

// 13) Volume splash is an activity/context event, never a standalone entry.
{
  const data = candles();
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 100, high: 101.2, low: 99.9, close: 100.8,
    quoteVolume: 50_000, trades: 400,
    takerBuyQuoteVolume: 32_000,
  });
  const result = detectVolumeSplash(data, baseStructure, "VOLUMEUSDT", "5m");
  assert.ok(result, "5x relative volume should trigger an activity event");
  assert.equal(result.kind, "Volume splash");
  assert.equal(result.isContextOnly, true);
  assert.equal(result.targetPrice, undefined);
  assert.equal(result.invalidationPrice, undefined);
  assert.ok(result.description.includes("не команда входить"), "volume spikes must be explicitly labelled as non-entry context");
  const stats = getFormationStats([result]);
  const volumeStats = stats.find((item) => item.kind === "Volume splash");
  assert.ok(volumeStats);
  assert.equal(volumeStats.total, 0, "context events must not be counted as trade samples");
  assert.equal(volumeStats.contextAlerts, 1, "context alerts must be counted separately");
  assert.equal(volumeStats.winRate, null, "context alerts must never contribute to win rate");
}

// 14) Digash universe rule: BTC, ETH and SOL are never scanned or saved as formations.
{
  assert.deepEqual(FORMATION_EXCLUDED_SYMBOLS, ["BTCUSDT", "ETHUSDT", "SOLUSDT"]);
  for (const blocked of ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BTC", "ETH", "SOL/USDT"]) {
    assert.equal(isFormationSymbolAllowed(blocked), false, blocked + " must be excluded from formation detection");
  }
  assert.equal(isFormationSymbolAllowed("STRKUSDT"), true);
  const data = candles();
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 100, high: 101.2, low: 99.9, close: 100.8,
    quoteVolume: 50_000, trades: 400, takerBuyQuoteVolume: 32_000,
  });
  assert.equal(detectVolumeSplash(data, baseStructure, "BTCUSDT", "5m"), null);
  assert.equal(detectVolumeSplash(data, baseStructure, "ETHUSDT", "5m"), null);
  assert.equal(detectVolumeSplash(data, baseStructure, "SOLUSDT", "5m"), null);
  const blockedSetupStructure = {
    ...baseStructure,
    pivots: [{ time: data.at(-10)!.time, price: 101, side: "resistance" as const, active: true }],
  };
  assert.equal(detectLevelBreakout(data, blockedSetupStructure, "BTCUSDT", "1m"), null);
  assert.equal(detectLevelBreakout(data, blockedSetupStructure, "ETHUSDT", "1m"), null);
  assert.equal(detectLevelBreakout(data, blockedSetupStructure, "SOLUSDT", "1m"), null);
  clearFormationEvents();
  const blockedEvent = { ...detectVolumeSplash(data, baseStructure, "VOLUMEUSDT", "5m")!, id: "BTCUSDT-blocked", symbol: "BTCUSDT" };
  assert.equal(addFormationEvent(blockedEvent), false, "the event store must refuse a forbidden formation symbol");
  assert.equal(getFormationEvents().some((event) => event.symbol === "BTCUSDT"), false);
  clearFormationEvents();
}

console.log("FORMATION_V2_SMOKE_OK", JSON.stringify({
  breakoutSetup: "ok",
  bounce: "ok",
  fakeout: "ok",
  retest: "ok",
  marketStructureContext: "ok",
  structureBreak: "ok",
  trendline: "ok",
  consolidation: "ok",
  densityReaction: "ok",
  fallingKnife: "ok",
  limitOrderBounceContext: "ok",
  impulseContext: "ok",
  volumeSplashContext: "ok",
  excludedMajors: "ok",
}));
