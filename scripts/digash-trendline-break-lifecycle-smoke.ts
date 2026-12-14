import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import { evaluateDigashTrendlineBreak } from "../src/lib/digashTrendlineBreakLifecycle";

function candle(
  time: number,
  values: Partial<Pick<Candle, "open" | "high" | "low" | "close" | "closed">>,
): Candle {
  const open = values.open ?? 103.1;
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

const risingSupport = {
  side: "lower" as const,
  anchors: [
    { time: 100, price: 100, confirmedAt: 150 },
    { time: 200, price: 101, confirmedAt: 250 },
    { time: 300, price: 102, confirmedAt: 350 },
  ] as [
    { time: number; price: number; confirmedAt: number },
    { time: number; price: number; confirmedAt: number },
    { time: number; price: number; confirmedAt: number },
  ],
  anchorSource: "high-low" as const,
  period: 20,
  anchorTolerance: 0.02,
  breakTolerance: 0.1,
  issuedAt: 360,
  intervalSeconds: 60,
};

// Rising lower support is a downside break and therefore a short event.
// The first close is a candidate; follow-through on a later close accepts it.
const supportBreakFollowThrough = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "follow-through",
  candles: [
    candle(360, { open: 103.1, high: 103.35, low: 102.6, close: 102.8 }),
    candle(420, { open: 102.8, high: 103.0, low: 102.3, close: 102.5 }),
  ],
});
assert.equal(supportBreakFollowThrough.direction, "short");
assert.equal(supportBreakFollowThrough.stage, "confirmed");
assert.equal(supportBreakFollowThrough.breakoutAt, 420);
assert.equal(supportBreakFollowThrough.confirmedAt, 480);

// The first closed candle can be accepted immediately, but this is an explicit
// policy choice rather than a claimed universal Digash rule.
const firstCloseAccepted = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "first-close",
  candles: [
    candle(360, { open: 103.1, high: 103.35, low: 102.6, close: 102.8 }),
  ],
});
assert.equal(firstCloseAccepted.stage, "confirmed");
assert.equal(firstCloseAccepted.breakoutAt, 420);
assert.equal(firstCloseAccepted.confirmedAt, 420);

// A downside break that later returns and closes back above the original line
// is a failed candidate, not an accepted break.
const candidateReclaimed = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "follow-through",
  candles: [
    candle(360, { open: 103.1, high: 103.35, low: 102.6, close: 102.8 }),
    candle(420, { open: 103.7, high: 104.2, low: 103.5, close: 104.0 }),
  ],
});
assert.equal(candidateReclaimed.stage, "failed");
assert.equal(candidateReclaimed.failureReason, "candidate-reclaimed");

// Once accepted, a later close that fully reclaims the original side invalidates
// the breakout. Wick movement alone is not enough to mark it failed.
const confirmedThenReclaimed = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "first-close",
  candles: [
    candle(360, { open: 103.1, high: 103.35, low: 102.6, close: 102.8 }),
    candle(420, { open: 103.0, high: 104.2, low: 102.9, close: 104.1 }),
  ],
});
assert.equal(confirmedThenReclaimed.stage, "failed");
assert.equal(confirmedThenReclaimed.failureReason, "confirmed-break-reclaimed");

// A same-bar wick probe below rising support that closes back above the line
// is recorded separately from a candle-close breakout.
const wickRejection = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "first-close",
  candles: [
    candle(360, { open: 103.4, high: 103.6, low: 102.7, close: 103.4 }),
  ],
});
assert.equal(wickRejection.stage, "wick-pierce");
assert.equal(wickRejection.wickPiercedAt, 420);
assert.equal(wickRejection.wickRejectedAt, 420);
assert.equal(wickRejection.breakoutAt, undefined);

// After a confirmed break, a return to the line that closes on the new side
// is a retest. This is not a new trendline breakout event.
const brokenThenRetested = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "first-close",
  candles: [
    candle(360, { open: 103.1, high: 103.35, low: 102.6, close: 102.8 }),
    candle(420, { open: 102.8, high: 103.0, low: 102.3, close: 102.5 }),
    candle(480, { open: 104.5, high: 104.5, low: 103.9, close: 104.0 }),
  ],
});
assert.equal(brokenThenRetested.stage, "retesting");
assert.equal(brokenThenRetested.retestedAt, 540);
assert.equal(brokenThenRetested.failureReason, undefined);

// Falling upper resistance is tracked in the opposite direction: an upside
// close through the line is a long break.
const fallingResistance = evaluateDigashTrendlineBreak({
  side: "upper",
  anchors: [
    { time: 100, price: 110, confirmedAt: 150 },
    { time: 200, price: 109, confirmedAt: 250 },
    { time: 300, price: 108, confirmedAt: 350 },
  ],
  anchorSource: "close",
  period: 25,
  anchorTolerance: 0.02,
  breakTolerance: 0.1,
  issuedAt: 360,
  intervalSeconds: 60,
  confirmationMode: "first-close",
  candles: [
    candle(360, { open: 106.7, high: 107.4, low: 106.6, close: 107.2 }),
  ],
});
assert.equal(fallingResistance.direction, "long");
assert.equal(fallingResistance.stage, "confirmed");
assert.equal(fallingResistance.anchorSource, "close");

// Approach is informational only and does not trigger a break.
const approaching = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "first-close",
  approachDistance: 0.5,
  candles: [
    candle(360, { open: 103.35, high: 103.5, low: 103.2, close: 103.3 }),
  ],
});
assert.equal(approaching.stage, "approaching");
assert.equal(approaching.breakoutAt, undefined);

// Optional body gate is caller-specified; no numeric gate is silently imposed.
const bodyFiltered = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "first-close",
  minimumBreakBodyRatio: 0.8,
  candles: [
    candle(360, { open: 103.15, high: 103.5, low: 102.5, close: 103.05 }),
  ],
});
assert.equal(bodyFiltered.breakoutAt, undefined);

// Incomplete and not-yet-closed bars are excluded; asOf also prevents future
// closes from leaking into a historical evaluation.
const noLookAhead = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "first-close",
  asOf: 400,
  candles: [
    candle(360, { open: 103.1, high: 103.35, low: 102.6, close: 102.8 }),
    candle(420, { open: 102.8, high: 103.0, low: 102.3, close: 102.5, closed: false }),
  ],
});
assert.equal(noLookAhead.stage, "watching");
assert.equal(noLookAhead.breakoutAt, undefined);

// No universal TTL is assumed; an explicit expiry can be supplied.
const expired = evaluateDigashTrendlineBreak({
  ...risingSupport,
  confirmationMode: "follow-through",
  expiresAt: 500,
  asOf: 500,
});
assert.equal(expired.stage, "expired");
assert.equal(expired.expiredAt, 500);

// A falling line that eventually extrapolates to zero is retired cleanly;
// it must not throw and take down the formation event updater.
const expiredByProjection = evaluateDigashTrendlineBreak({
  side: "upper",
  anchors: [
    { time: 100, price: 110, confirmedAt: 150 },
    { time: 200, price: 109, confirmedAt: 250 },
    { time: 300, price: 108, confirmedAt: 350 },
  ],
  anchorSource: "high-low",
  period: 20,
  anchorTolerance: 0.02,
  breakTolerance: 0.1,
  issuedAt: 360,
  asOf: 12_000,
  confirmationMode: "first-close",
});
assert.equal(expiredByProjection.stage, "expired");
assert.equal(expiredByProjection.linePriceAtAsOf, null);
assert.equal(expiredByProjection.expiredAt, 12_000);

// Invalid geometry, pivot confirmation, and middle-pivot validation are rejected.
assert.throws(() => evaluateDigashTrendlineBreak({
  ...risingSupport,
  side: "lower",
  anchors: [
    { time: 100, price: 102, confirmedAt: 150 },
    { time: 200, price: 101, confirmedAt: 250 },
    { time: 300, price: 100, confirmedAt: 350 },
  ],
  confirmationMode: "first-close",
}), /lower support trendline must be rising/);
assert.throws(() => evaluateDigashTrendlineBreak({
  ...risingSupport,
  anchors: [
    { time: 100, price: 100, confirmedAt: 150 },
    { time: 200, price: 101, confirmedAt: 250 },
    { time: 300, price: 102, confirmedAt: 370 },
  ],
  confirmationMode: "first-close",
}), /confirmed and knowable/);
assert.throws(() => evaluateDigashTrendlineBreak({
  ...risingSupport,
  anchors: [
    { time: 100, price: 100, confirmedAt: 150 },
    { time: 200, price: 101.5, confirmedAt: 250 },
    { time: 300, price: 102, confirmedAt: 350 },
  ],
  confirmationMode: "first-close",
}), /middle pivot is outside/);

console.log("DIGASH_TRENDLINE_BREAK_LIFECYCLE_SMOKE_OK", JSON.stringify({
  shortBreak: supportBreakFollowThrough.stage,
  longBreak: fallingResistance.stage,
  wickRejection: wickRejection.stage,
  retest: brokenThenRetested.stage,
  candidateReclaimed: candidateReclaimed.failureReason,
  confirmedReclaimed: confirmedThenReclaimed.failureReason,
  noLookAhead: noLookAhead.stage,
  expired: expired.stage,
}));
