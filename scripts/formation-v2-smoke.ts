import assert from "node:assert/strict";
import type { Candle, StructureLevel, StructureSnapshot } from "../src/types";
import { addFormationEvent, clearFormationEvents, getFormationEvents, getFormationStats } from "../src/lib/formations";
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

// 1) Horizontal breakout: multiple prior touches + body close through + participation.
{
  const data = candles();
  data[data.length - 2] = { ...data.at(-2)!, close: 100.8, open: 100.4, high: 101, low: 100.2 };
  data[data.length - 1] = strongBar(data.at(-1)!.time, {
    open: 103.8, high: 104.85, low: 103.75, close: 104.65,
  });
  const result = detectLevelBreakout(data, baseStructure, "BREAKUSDT", "1m");
  assert.ok(result, "multi-touch horizontal breakout should be detected");
  assert.equal(result.kind, "Level breakout");
  assert.ok((result.qualityScore ?? 0) > 60);
  assert.ok((result.riskReward ?? 0) >= 1.35);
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
    resistance: [level(107, "resistance")],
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
  assert.equal(result.kind, "Structure break");
}

// 7) Trendline: confirmed rising support is tagged and defended by the third contact.
{
  const data = candles();
  const lastTime = data.at(-1)!.time;
  data[data.length - 1] = strongBar(lastTime, {
    open: 101.3, high: 102.5, low: 101.02, close: 102.25,
  });
  const trendSupport = level(101.1, "support");
  const structure = {
    ...baseStructure,
    support: [trendSupport],
    rays: [trendSupport],
    resistance: [level(106, "resistance")],
    trendlines: [{
      id: "lower", side: "lower" as const, startTime: lastTime - 660,
      startPrice: 100, endTime: lastTime - 60, endPrice: 101, touches: 3,
    }],
  };
  for (let index = 56; index < 59; index += 1) {
    data[index] = { ...data[index], open: 101.1, high: 101.5, low: 100.9, close: 101.2 };
  }
  const result = detectTrendlineReaction(data, structure, "TRENDUSDT", "1m");
  assert.ok(result, "rising trendline rejection should generate a Trendline event");
  assert.equal(result.direction, "long");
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
  clearFormationEvents();
  const blockedEvent = { ...detectVolumeSplash(data, baseStructure, "VOLUMEUSDT", "5m")!, id: "BTCUSDT-blocked", symbol: "BTCUSDT" };
  assert.equal(addFormationEvent(blockedEvent), false, "the event store must refuse a forbidden formation symbol");
  assert.equal(getFormationEvents().some((event) => event.symbol === "BTCUSDT"), false);
  clearFormationEvents();
}

console.log("FORMATION_V2_SMOKE_OK", JSON.stringify({
  breakout: "ok",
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
