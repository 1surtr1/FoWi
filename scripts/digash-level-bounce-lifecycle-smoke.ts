import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import { evaluateDigashLevelBounceLifecycle } from "../src/lib/digashLevelBounceLifecycle";

function candle(
  time: number,
  values: Partial<Pick<Candle, "open" | "high" | "low" | "close" | "closed">>,
): Candle {
  const open = values.open ?? 102;
  const close = values.close ?? open;
  return {
    time,
    open,
    high: values.high ?? Math.max(open, close),
    low: values.low ?? Math.min(open, close),
    close,
    volume: 1,
    quoteVolume: 100,
    trades: 1,
    closed: values.closed ?? true,
  };
}

// A swing-low bounce can be a candidate with one visible touch; the video
// explicitly treats single swing extremes and multi-touch levels separately.
const earlyLongBounce = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "swing-extreme",
  touchCount: 1,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  approachDistance: 5,
  intervalSeconds: 60,
  targetLevel: 105,
  candles: [
    candle(100, { open: 104.5, high: 104.8, low: 103.5, close: 104.0 }),
    candle(160, { open: 100.05, high: 100.5, low: 99.85, close: 100.3 }),
  ],
  signals: [
    { kind: "approach-slowdown", direction: "long", time: 130 },
    { kind: "order-flow-shift", direction: "long", time: 150 },
    { kind: "order-flow-shift", direction: "long", time: 170 },
    { kind: "order-flow-shift", direction: "short", time: 171 },
  ],
  managementSignals: [
    { kind: "opposing-level-approach", time: 250 },
    { kind: "activity-fade", time: 260 },
  ],
});
assert.equal(earlyLongBounce.stage, "confirmed");
assert.equal(earlyLongBounce.approachObservedAt, 100);
assert.equal(earlyLongBounce.firstTouchAt, 160);
assert.equal(earlyLongBounce.reactionConfirmedAt, 220);
assert.equal(earlyLongBounce.entryVariants.earlyApproachCandidateAt, 130);
assert.equal(earlyLongBounce.entryVariants.earlyApproachStyle, "slowdown-then-reaction");
assert.equal(earlyLongBounce.entryVariants.limitAtLevelCandidateAt, 160);
assert.equal(earlyLongBounce.entryVariants.reactionCandleConfirmedAt, 220);
assert.equal(earlyLongBounce.entryVariants.orderFlowShiftAt, 150);
assert.equal(earlyLongBounce.managementHints.opposingLevelApproachAt, 250);
assert.equal(earlyLongBounce.managementHints.activityFadeAt, 260);
assert.equal(earlyLongBounce.managementHints.reviewExitAt, 250);
assert.equal(earlyLongBounce.densityInterpretation, "no-density-context");
assert.equal(earlyLongBounce.levelInterpretation, "single-reaction-level");
assert.equal(earlyLongBounce.targetLevel, 105);

// Multi-touch level + an on-level wall is confluence context; wall age/notional
// are retained as observations, not converted into hard pass/fail thresholds.
const levelDensityBounce = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "density-aligned-level",
  touchCount: 2,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  density: {
    relation: "on-level",
    observedSeconds: 300,
    notional: 400_000,
    relativeToActivity: 0.03,
    presentAtDecision: true,
  },
  candles: [candle(100, { open: 100.1, high: 100.45, low: 99.9, close: 100.35 })],
});
assert.equal(levelDensityBounce.stage, "confirmed");
assert.equal(levelDensityBounce.densityInterpretation, "density-confluence");
assert.equal(levelDensityBounce.levelInterpretation, "multi-touch-level-check-liquidity-build-up");
assert.equal(levelDensityBounce.density?.observedSeconds, 300);

// A wall behind the structural level is not silently treated as a clean
// bounce confluence. It is flagged for possible sweep/fakeout classification.
const densityBehindLevel = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "horizontal-cluster",
  touchCount: 2,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  density: {
    relation: "behind-level",
    observedSeconds: 20,
    notional: 200_000,
    presentAtDecision: true,
  },
  candles: [candle(100, { open: 100.1, high: 100.5, low: 99.9, close: 100.3 })],
});
assert.equal(densityBehindLevel.stage, "confirmed");
assert.equal(densityBehindLevel.densityInterpretation, "density-behind-level-review-as-sweep");

// First touch can remain unresolved; the subsequent directional close confirms.
const touchedThenConfirmed = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "horizontal-cluster",
  touchCount: 2,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 100.4, high: 100.5, low: 99.9, close: 100.05 }),
    candle(160, { open: 100.05, high: 100.45, low: 99.95, close: 100.3 }),
  ],
});
assert.equal(touchedThenConfirmed.stage, "confirmed");
assert.equal(touchedThenConfirmed.firstTouchAt, 100);
assert.equal(touchedThenConfirmed.reactionConfirmedAt, 220);

// A close through the support on the first touch fails the candidate.
const failedOnFirstTouch = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "swing-extreme",
  touchCount: 1,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [candle(100, { open: 100.1, high: 100.3, low: 99.5, close: 99.75 })],
});
assert.equal(failedOnFirstTouch.stage, "failed");
assert.equal(failedOnFirstTouch.failureReason, "closed-through-level");

// A gap/drive entirely beyond the zone without trading in it is not called a bounce.
const movedThroughWithoutTouch = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "horizontal-cluster",
  touchCount: 2,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [candle(100, { open: 99.5, high: 99.7, low: 99.2, close: 99.4 })],
});
assert.equal(movedThroughWithoutTouch.stage, "failed");
assert.equal(movedThroughWithoutTouch.failureReason, "moved-through-without-touch");

// A later close through the level invalidates an already confirmed bounce.
const confirmedThenLost = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "horizontal-cluster",
  touchCount: 2,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 100.1, high: 100.4, low: 99.9, close: 100.3 }),
    candle(160, { open: 100.3, high: 100.35, low: 99.6, close: 99.9 }),
  ],
});
assert.equal(confirmedThenLost.stage, "failed");
assert.equal(confirmedThenLost.failureReason, "closed-through-level");

// Bearish resistance rejection mirrors the bullish support case.
const shortBounce = evaluateDigashLevelBounceLifecycle({
  direction: "short",
  level: 100,
  levelKind: "swing-extreme",
  touchCount: 1,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [candle(100, { open: 100.1, high: 100.4, low: 99.7, close: 99.75 })],
});
assert.equal(shortBounce.stage, "confirmed");
assert.equal(shortBounce.direction, "short");

// Proximity alone means approaching, not slowing down or confirmed.
const approachingOnly = evaluateDigashLevelBounceLifecycle({
  direction: "short",
  level: 100,
  levelKind: "horizontal-cluster",
  touchCount: 2,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  approachDistance: 3,
  intervalSeconds: 60,
  candles: [candle(100, { open: 97.5, high: 98.5, low: 97.2, close: 98.1 })],
});
assert.equal(approachingOnly.stage, "approaching");
assert.equal(approachingOnly.approachObservedAt, 100);
assert.equal(approachingOnly.firstTouchAt, undefined);
assert.equal(approachingOnly.entryVariants.earlyApproachCandidateAt, undefined);

// Rapid approach and slowdown-then-reaction are distinct early-entry candidates.
const rapidApproach = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "swing-extreme",
  touchCount: 1,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  approachDistance: 4,
  intervalSeconds: 60,
  candles: [candle(100, { open: 103.5, high: 104.0, low: 102.5, close: 103.0 })],
  signals: [{ kind: "rapid-approach", direction: "long", time: 130 }],
});
assert.equal(rapidApproach.stage, "approaching");
assert.equal(rapidApproach.entryVariants.earlyApproachCandidateAt, 130);
assert.equal(rapidApproach.entryVariants.earlyApproachStyle, "rapid-approach");

// No universal TTL is assumed; expiry is only applied when explicitly supplied.
const noTtl = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "swing-extreme",
  touchCount: 1,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  asOf: 100_000,
});
assert.equal(noTtl.stage, "watching");
const expired = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "swing-extreme",
  touchCount: 1,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  expiresAt: 200,
  asOf: 201,
});
assert.equal(expired.stage, "expired");
assert.equal(expired.expiredAt, 200);

// asOf prevents an unfinished/future candle from being consumed in replay.
const noLookAhead = evaluateDigashLevelBounceLifecycle({
  direction: "long",
  level: 100,
  levelKind: "swing-extreme",
  touchCount: 1,
  issuedAt: 100,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  asOf: 150,
  candles: [candle(100, { open: 100.1, high: 100.4, low: 99.9, close: 100.3 })],
});
assert.equal(noLookAhead.stage, "watching");
assert.equal(noLookAhead.firstTouchAt, undefined);

console.log("DIGASH_LEVEL_BOUNCE_LIFECYCLE_SMOKE_OK", JSON.stringify({
  earlyLongBounce: earlyLongBounce.stage,
  densityConfluence: levelDensityBounce.densityInterpretation,
  densityBehind: densityBehindLevel.densityInterpretation,
  unresolvedThenConfirmed: touchedThenConfirmed.stage,
  firstTouchFailure: failedOnFirstTouch.stage,
  movedThrough: movedThroughWithoutTouch.stage,
  laterInvalidation: confirmedThenLost.stage,
  shortMirror: shortBounce.stage,
  approachingOnly: approachingOnly.stage,
  expired: expired.stage,
}));
