import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import {
  DIGASH_BREAKOUT_WATCH_TTL_BARS,
  evaluateDigashBreakoutLifecycle,
  getDigashBreakoutWatchExpiry,
  isValidDigashBreakoutLevelPair,
} from "../src/lib/digashLevelBreakoutLifecycle";

function candle(
  time: number,
  values: Partial<Pick<Candle, "open" | "high" | "low" | "close" | "closed">>,
): Candle {
  const open = values.open ?? 99.5;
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

// A pre-breakout setup stays on watch before the nearest line is crossed.
const watch = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [101, 100],
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [candle(100, { open: 99.4, high: 99.9, low: 99.2, close: 99.8 })],
});
assert.equal(watch.stage, "watch");
assert.deepEqual(watch.levels, [100, 101]);

// First-level crossing triggers the setup immediately; no candle close beyond
// the full range is required to record the impulse entry trigger.
const firstCross = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [101, 100],
  issuedAt: 100,
  ticks: [{ time: 101, price: 99.9 }, { time: 102, price: 100.02 }],
  candles: [candle(100, { open: 99.8, high: 100.02, low: 99.7, close: 100.01, closed: false })],
});
assert.equal(firstCross.stage, "triggered");
assert.equal(firstCross.firstLevelCrossedAt, 102);
assert.equal(firstCross.closeAcceptance, "none");

// Ticks and closes are ordered chronologically: a later tick cannot undo a
// failure that has already occurred at the same candle close.
const orderedWickFailure = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [100, 101],
  issuedAt: 100,
  intervalSeconds: 60,
  ticks: [{ time: 120, price: 100.1 }, { time: 160, price: 101.2 }],
  candles: [candle(100, { open: 99.8, high: 100.2, low: 99.7, close: 99.85 })],
});
assert.equal(orderedWickFailure.stage, "failed");
assert.equal(orderedWickFailure.failureReason, "same-candle-wick-rejection");
assert.deepEqual(orderedWickFailure.crossedLevels, [100]);
assert.equal(orderedWickFailure.failedAt, 160);

// A same-candle wick through the first boundary that closes back to the
// original side is a failed / level-poke candidate.
const wickReject = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [100, 101],
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [candle(100, { open: 99.8, high: 100.15, low: 99.7, close: 99.85 })],
});
assert.equal(wickReject.stage, "failed");
assert.equal(wickReject.failureReason, "same-candle-wick-rejection");

// Crossing both levels completes the range traversal; the close is still
// measured independently from the intrabar trigger.
const completed = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [101, 100],
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 99.8, high: 101.1, low: 99.7, close: 101.05 }),
    candle(160, { open: 101.05, high: 101.2, low: 100.9, close: 101.1 }),
  ],
});
assert.equal(completed.stage, "completed");
assert.deepEqual(completed.crossedLevels, [100, 101]);
assert.equal(completed.closeAcceptance, "two-consecutive-closes");

// A return inside the band is a retest/reclaim, not an automatic failure.
const retest = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [100, 101],
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 99.8, high: 101.1, low: 99.7, close: 101.05 }),
    candle(160, { open: 101.05, high: 101.2, low: 100.4, close: 100.7 }),
  ],
});
assert.equal(retest.stage, "retesting");
assert.equal(retest.failedAt, undefined);
assert.equal(retest.retestedAt, 220);
const retestContinuation = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [100, 101],
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 99.8, high: 101.1, low: 99.7, close: 101.05 }),
    candle(160, { open: 101.05, high: 101.2, low: 100.4, close: 100.7 }),
    candle(220, { open: 100.7, high: 101.2, low: 100.6, close: 101.1 }),
  ],
});
assert.equal(retestContinuation.stage, "completed", "A later renewed close beyond the far level resumes the completed state");

// A later close through the nearest boundary invalidates the idea.
const fullReclaim = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [100, 101],
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 99.8, high: 101.1, low: 99.7, close: 101.05 }),
    candle(160, { open: 101.05, high: 101.1, low: 99.7, close: 99.8 }),
  ],
});
assert.equal(fullReclaim.stage, "failed");
assert.equal(fullReclaim.failureReason, "reclaimed-original-side");

// Expiry is opt-in. The same setup stays in watch without an explicit TTL.
const noTtl = evaluateDigashBreakoutLifecycle({
  direction: "short",
  levels: [98, 99],
  issuedAt: 100,
  asOf: 100_000,
});
assert.equal(noTtl.stage, "watch");
const expired = evaluateDigashBreakoutLifecycle({
  direction: "short",
  levels: [98, 99],
  issuedAt: 100,
  expiresAt: 200,
  asOf: 201,
});
assert.equal(expired.stage, "expired");
assert.equal(expired.expiredAt, 200);

// FoWi uses a fixed 72-chart-bar TTL for incomplete watches.
assert.equal(DIGASH_BREAKOUT_WATCH_TTL_BARS, 72);
assert.equal(getDigashBreakoutWatchExpiry(100, "5m"), 100 + 72 * 300);
assert.equal(getDigashBreakoutWatchExpiry(100, "15m"), 100 + 72 * 900);
const triggeredThenExpired = evaluateDigashBreakoutLifecycle({
  direction: "long",
  levels: [100, 101],
  issuedAt: 100,
  expiresAt: 220,
  intervalSeconds: 60,
  candles: [candle(100, { open: 99.8, high: 100.2, low: 99.7, close: 100.1 })],
  asOf: 220,
});
assert.equal(triggeredThenExpired.stage, "expired", "TTL also closes a watch that triggered but never completed");
assert.equal(triggeredThenExpired.expiredAt, 220);

// Invalid pairs are rejected; the validator must not silently deduplicate or repair them.
assert.equal(isValidDigashBreakoutLevelPair([101, 100], "long", 100), true);
assert.equal(isValidDigashBreakoutLevelPair([100, 100], "long", 100), false);
assert.equal(isValidDigashBreakoutLevelPair([100, Number.NaN], "long", 100), false);
assert.equal(isValidDigashBreakoutLevelPair([100, 101], "long", 101), false);
assert.equal(isValidDigashBreakoutLevelPair([99, 98], "short", 99), true);
assert.throws(() => evaluateDigashBreakoutLifecycle({
  direction: "long", levels: [100, 100], issuedAt: 100,
}), /distinct levels/);

// Mirrored short-side progression and full reclaim.
const short = evaluateDigashBreakoutLifecycle({
  direction: "short",
  levels: [99, 98],
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 99.5, high: 99.7, low: 97.9, close: 97.95 }),
    candle(160, { open: 97.95, high: 98.1, low: 97.8, close: 97.9 }),
    candle(220, { open: 97.9, high: 99.1, low: 97.8, close: 99.05 }),
  ],
});
assert.equal(short.stage, "failed");
assert.equal(short.failureReason, "reclaimed-original-side");
assert.deepEqual(short.crossedLevels, [99, 98]);

console.log("DIGASH_LIFECYCLE_SMOKE_OK", JSON.stringify({
  watch: watch.stage,
  firstCross: firstCross.stage,
  wickReject: wickReject.stage,
  completed: completed.stage,
  retest: retest.stage,
  fullReclaim: fullReclaim.stage,
  expired: expired.stage,
  triggeredThenExpired: triggeredThenExpired.stage,
  levelPairValidation: "ok",
  shortMirror: short.stage,
}));
