import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import { evaluateDigashTrendlineBounce } from "../src/lib/digashTrendlineBounceLifecycle";

function candle(
  time: number,
  values: Partial<Pick<Candle, "open" | "high" | "low" | "close" | "closed">>,
): Candle {
  const open = values.open ?? 100.02;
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

const longAnchors = {
  firstAnchor: { time: 100, price: 100, confirmedAt: 150 },
  secondAnchor: { time: 200, price: 100.01, confirmedAt: 250 },
};

// The third contact is the first potential entry after two confirmed anchors.
const thirdTouchLong = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  approachDistance: 0.5,
  entryPlan: "direct-trendline-bounce",
  intervalSeconds: 60,
  candles: [
    candle(260, { open: 100.025, high: 100.1, low: 100.015, close: 100.07 }),
  ],
});
assert.equal(thirdTouchLong.stage, "confirmed");
assert.equal(thirdTouchLong.touchCount, 3);
assert.equal(thirdTouchLong.firstTouchAt, 260);
assert.equal(thirdTouchLong.confirmedAt, 320);
assert.ok(Math.abs((thirdTouchLong.projectedLinePrice ?? 0) - 100.022) < 1e-9);
assert.equal(thirdTouchLong.entryVariants.reactionCandleConfirmedAt, 320);

// A third touch without an immediate directional rejection remains touched;
// a later aligned close confirms the same reaction without counting a new touch.
const delayedLongReaction = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  entryPlan: "direct-trendline-bounce",
  intervalSeconds: 60,
  candles: [
    candle(260, { open: 100.025, high: 100.08, low: 100.015, close: 100.018 }),
    candle(320, { open: 100.02, high: 100.1, low: 100.02, close: 100.08 }),
  ],
});
assert.equal(delayedLongReaction.stage, "confirmed");
assert.equal(delayedLongReaction.touchCount, 3);
assert.equal(delayedLongReaction.firstTouchAt, 260);
assert.equal(delayedLongReaction.confirmedAt, 380);

// An optional stronger-candle threshold is explicit, rather than silently
// inventing a Digash numeric cutoff.
const strongCandleGate = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  minimumReactionBodyRatio: 0.7,
  issuedAt: 260,
  entryPlan: "direct-trendline-bounce",
  intervalSeconds: 60,
  candles: [
    candle(260, { open: 100.02, high: 100.1, low: 100.015, close: 100.04 }),
  ],
});
assert.equal(strongCandleGate.stage, "touched");

// A line pierce beyond the explicit tolerance invalidates the setup.
const lineBroken = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  entryPlan: "direct-trendline-bounce",
  intervalSeconds: 60,
  candles: [candle(260, { open: 100.02, high: 100.08, low: 99.8, close: 100.02 })],
});
assert.equal(lineBroken.stage, "broken");
assert.equal(lineBroken.failureReason, "wick-or-close-pierced-line");

// Fast/slow approach metadata is separate from a real line touch.
const approaching = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "close",
  period: 20,
  touchTolerance: 0.1,
  approachDistance: 0.8,
  issuedAt: 260,
  entryPlan: "direct-trendline-bounce",
  intervalSeconds: 60,
  candles: [candle(260, { open: 100.55, high: 100.7, low: 100.5, close: 100.6 })],
  signals: [{ kind: "approach-slowdown", direction: "long", time: 280 }],
});
assert.equal(approaching.stage, "approaching");
assert.equal(approaching.firstTouchAt, undefined);
assert.equal(approaching.anchorSource, "close");
assert.equal(approaching.entryVariants.preTouchCandidateAt, 280);

// Pre-positioning toward a horizontal breakout is separate from the direct
// trendline bounce. The later horizontal break is recorded as another event.
const prePositionForBreakout = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  entryPlan: "pre-position-for-horizontal-breakout",
  targetLevel: 105,
  intervalSeconds: 60,
  candles: [candle(260, { open: 100.025, high: 100.1, low: 100.015, close: 100.07 })],
  signals: [
    { kind: "horizontal-breakout", direction: "long", time: 400 },
    { kind: "order-flow-shift", direction: "long", time: 330 },
  ],
  managementSignals: [
    { kind: "opposing-liquidity-approach", time: 430 },
    { kind: "reaction-weakening", time: 440 },
  ],
});
assert.equal(prePositionForBreakout.stage, "confirmed");
assert.equal(prePositionForBreakout.continuation.horizontalBreakoutAt, 400);
assert.equal(prePositionForBreakout.entryVariants.orderFlowShiftAt, 330);
assert.equal(prePositionForBreakout.managementHints.opposingLiquidityApproachAt, 430);
assert.equal(prePositionForBreakout.managementHints.reactionWeakeningAt, 440);
assert.equal(prePositionForBreakout.managementHints.reviewExitAt, 430);
const breakoutBeforeBounce = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  entryPlan: "pre-position-for-horizontal-breakout",
  targetLevel: 105,
  intervalSeconds: 60,
  candles: [candle(260, { open: 100.025, high: 100.1, low: 100.015, close: 100.07 })],
  signals: [{ kind: "horizontal-breakout", direction: "long", time: 300 }],
});
assert.equal(breakoutBeforeBounce.stage, "confirmed");
assert.equal(breakoutBeforeBounce.continuation.horizontalBreakoutAt, undefined);

// No default expiry; explicit TTL is supported.
const noTtl = evaluateDigashTrendlineBounce({
  direction: "short",
  side: "upper",
  firstAnchor: { time: 100, price: 110, confirmedAt: 150 },
  secondAnchor: { time: 200, price: 109.99, confirmedAt: 250 },
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  asOf: 10_000,
  entryPlan: "direct-trendline-bounce",
});
assert.equal(noTtl.stage, "watching");
const expired = evaluateDigashTrendlineBounce({
  direction: "short",
  side: "upper",
  firstAnchor: { time: 100, price: 110, confirmedAt: 150 },
  secondAnchor: { time: 200, price: 109.99, confirmedAt: 250 },
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  expiresAt: 300,
  asOf: 301,
  entryPlan: "direct-trendline-bounce",
});
assert.equal(expired.stage, "expired");

// Bearish resistance line and reaction mirror the long support case.
const shortBounce = evaluateDigashTrendlineBounce({
  direction: "short",
  side: "upper",
  firstAnchor: { time: 100, price: 110, confirmedAt: 150 },
  secondAnchor: { time: 200, price: 109.99, confirmedAt: 250 },
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  entryPlan: "direct-trendline-bounce",
  intervalSeconds: 60,
  candles: [candle(260, { open: 109.98, high: 109.99, low: 109.9, close: 109.92 })],
});
assert.equal(shortBounce.stage, "confirmed");
assert.equal(shortBounce.direction, "short");
assert.equal(shortBounce.touchCount, 3);

// asOf excludes an unfinished/future candle and prevents look-ahead.
const noLookAhead = evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  ...longAnchors,
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  asOf: 300,
  entryPlan: "direct-trendline-bounce",
  intervalSeconds: 60,
  candles: [candle(260, { open: 100.025, high: 100.1, low: 100.015, close: 100.07 })],
});
assert.equal(noLookAhead.stage, "watching");
assert.equal(noLookAhead.touchCount, 2);

// Invalid anchor geometry must be rejected (flat or descending lower support).
assert.throws(() => evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  firstAnchor: { time: 100, price: 101, confirmedAt: 150 },
  secondAnchor: { time: 200, price: 100, confirmedAt: 250 },
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  entryPlan: "direct-trendline-bounce",
}), /rising lower support/);
assert.throws(() => evaluateDigashTrendlineBounce({
  direction: "long",
  side: "lower",
  firstAnchor: { time: 100, price: 100, confirmedAt: 150 },
  secondAnchor: { time: 200, price: 100.01, confirmedAt: 300 },
  anchorSource: "high-low",
  period: 20,
  touchTolerance: 0.1,
  issuedAt: 260,
  entryPlan: "direct-trendline-bounce",
}), /confirmed and knowable/);

console.log("DIGASH_TRENDLINE_BOUNCE_LIFECYCLE_SMOKE_OK", JSON.stringify({
  thirdTouchLong: thirdTouchLong.stage,
  delayedReaction: delayedLongReaction.stage,
  strongerCandleGate: strongCandleGate.stage,
  lineBroken: lineBroken.stage,
  approachingOnly: approaching.stage,
  prePositionedBreakout: prePositionForBreakout.continuation.horizontalBreakoutAt,
  shortMirror: shortBounce.stage,
  noLookAhead: noLookAhead.stage,
  expired: expired.stage,
}));
