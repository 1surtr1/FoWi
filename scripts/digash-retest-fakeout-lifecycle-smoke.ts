import assert from "node:assert/strict";
import type { Candle } from "../src/types";
import {
  evaluateDigashFakeoutLifecycle,
  evaluateDigashRetestLifecycle,
} from "../src/lib/digashRetestFakeoutLifecycle";

function candle(
  time: number,
  values: Partial<Pick<Candle, "open" | "high" | "low" | "close" | "closed">>,
): Candle {
  const open = values.open ?? 100;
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

// A retest waits after a confirmed breakout; the first touch is recorded once.
const retestLong = evaluateDigashRetestLifecycle({
  direction: "long",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 101,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 101, high: 101.3, low: 100.3, close: 100.8 }),
    candle(160, { open: 100.8, high: 101.0, low: 100.05, close: 100.3 }),
  ],
  confirmations: [
    { kind: "order-flow", direction: "long", time: 180 },
    { kind: "micro-range-break", direction: "long", time: 240 },
    { kind: "order-flow", direction: "short", time: 190 },
  ],
});
assert.equal(retestLong.stage, "confirmed");
assert.equal(retestLong.firstTouchAt, 160);
assert.equal(retestLong.confirmedAt, 220);
assert.equal(retestLong.entryVariants.limitAtLevelCandidateAt, 160);
assert.equal(retestLong.entryVariants.rejectionCandleConfirmedAt, 220);
assert.equal(retestLong.entryVariants.orderFlowConfirmedAt, 180);
assert.equal(retestLong.entryVariants.microRangeBreakConfirmedAt, 240);

// A touch that closes exactly on the level is unresolved until a later close.
const touchedThenConfirmed = evaluateDigashRetestLifecycle({
  direction: "long",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 101,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 100.5, high: 100.8, low: 99.9, close: 100 }),
    candle(160, { open: 100, high: 100.5, low: 99.95, close: 100.2 }),
  ],
});
assert.equal(touchedThenConfirmed.stage, "confirmed");
assert.equal(touchedThenConfirmed.firstTouchAt, 100);
assert.equal(touchedThenConfirmed.confirmedAt, 220);

// A close back through the level on the first touch is a failed retest.
const lostOnFirstTouch = evaluateDigashRetestLifecycle({
  direction: "long",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 101,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [candle(100, { open: 100.1, high: 100.3, low: 99.6, close: 99.85 })],
});
assert.equal(lostOnFirstTouch.stage, "failed");
assert.equal(lostOnFirstTouch.failureReason, "first-touch-closed-through-level");
const lateFlowAfterFailedRetest = evaluateDigashRetestLifecycle({
  direction: "long",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 101,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [candle(100, { open: 100.1, high: 100.3, low: 99.6, close: 99.85 })],
  confirmations: [{ kind: "order-flow", direction: "long", time: 300 }],
});
assert.equal(lateFlowAfterFailedRetest.entryVariants.orderFlowConfirmedAt, undefined);

// A later loss of a previously confirmed level invalidates the retest.
const confirmedThenLost = evaluateDigashRetestLifecycle({
  direction: "long",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 101,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 100.1, high: 100.3, low: 99.9, close: 100.15 }),
    candle(160, { open: 100.15, high: 100.2, low: 99.6, close: 99.9 }),
  ],
});
assert.equal(confirmedThenLost.stage, "failed");
assert.equal(confirmedThenLost.failureReason, "confirmed-level-later-lost");

// Short-side mirror.
const retestShort = evaluateDigashRetestLifecycle({
  direction: "short",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 99,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  intervalSeconds: 60,
  candles: [candle(100, { open: 99.9, high: 100.1, low: 99.5, close: 99.7 })],
});
assert.equal(retestShort.stage, "confirmed");
assert.equal(retestShort.entryVariants.limitAtLevelCandidateAt, 100);

// TTL is opt-in; no default retest expiration is inferred.
const retestNoTtl = evaluateDigashRetestLifecycle({
  direction: "short",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 99,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  asOf: 100_000,
});
assert.equal(retestNoTtl.stage, "waiting-for-first-retest");
const retestExpired = evaluateDigashRetestLifecycle({
  direction: "short",
  level: 100,
  breakoutAt: 100,
  breakoutClose: 99,
  zoneLow: 99.8,
  zoneHigh: 100.2,
  expiresAt: 200,
  asOf: 201,
});
assert.equal(retestExpired.stage, "expired");

// Long fakeout: sweep below support, then reclaim in the same candle.
const fakeoutSameCandle = evaluateDigashFakeoutLifecycle({
  direction: "long",
  level: 100,
  approachClose: 100.3,
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [candle(100, { open: 100.2, high: 100.5, low: 99.5, close: 100.1 })],
});
assert.equal(fakeoutSameCandle.stage, "reclaimed");
assert.equal(fakeoutSameCandle.reclaimMode, "same-candle");
assert.equal(fakeoutSameCandle.reclaimedAt, 160);
assert.equal(fakeoutSameCandle.maxSweepDistance, 0.5);

// The sweep may persist for several candles before the reclaim; no two-close
// acceptance is imposed and a sweep alone is not yet a fakeout.
const fakeoutDelayed = evaluateDigashFakeoutLifecycle({
  direction: "long",
  level: 100,
  approachClose: 100.2,
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 100.2, high: 100.3, low: 99.5, close: 99.8 }),
    candle(160, { open: 99.8, high: 100.3, low: 99.6, close: 100.1 }),
  ],
});
assert.equal(fakeoutDelayed.stage, "reclaimed");
assert.equal(fakeoutDelayed.reclaimMode, "delayed-close");

const sweepOnly = evaluateDigashFakeoutLifecycle({
  direction: "long",
  level: 100,
  approachClose: 100.2,
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [candle(100, { open: 100.2, high: 100.3, low: 99.5, close: 99.7 })],
});
assert.equal(sweepOnly.stage, "swept");

// A later close back beyond the swept side invalidates the reclaim.
const fakeoutReclaimLost = evaluateDigashFakeoutLifecycle({
  direction: "long",
  level: 100,
  approachClose: 100.2,
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [
    candle(100, { open: 100.2, high: 100.5, low: 99.5, close: 100.1 }),
    candle(160, { open: 100.1, high: 100.2, low: 99.5, close: 99.8 }),
  ],
});
assert.equal(fakeoutReclaimLost.stage, "failed");
assert.equal(fakeoutReclaimLost.failureReason, "reclaimed-level-later-lost");

// Short fakeout: sweep above resistance, then reclaim below it.
const fakeoutShort = evaluateDigashFakeoutLifecycle({
  direction: "short",
  level: 100,
  approachClose: 99.8,
  issuedAt: 100,
  intervalSeconds: 60,
  candles: [candle(100, { open: 99.8, high: 100.5, low: 99.5, close: 99.9 })],
});
assert.equal(fakeoutShort.stage, "reclaimed");
assert.equal(fakeoutShort.reclaimMode, "same-candle");

// Fakeout TTL is also opt-in.
const fakeoutNoTtl = evaluateDigashFakeoutLifecycle({
  direction: "long",
  level: 100,
  approachClose: 100.2,
  issuedAt: 100,
  asOf: 100_000,
});
assert.equal(fakeoutNoTtl.stage, "watching");
const fakeoutExpired = evaluateDigashFakeoutLifecycle({
  direction: "long",
  level: 100,
  approachClose: 100.2,
  issuedAt: 100,
  expiresAt: 200,
  asOf: 201,
});
assert.equal(fakeoutExpired.stage, "expired");

console.log("DIGASH_RETEST_FAKEOUT_LIFECYCLE_SMOKE_OK", JSON.stringify({
  retest: retestLong.stage,
  retestFailure: lostOnFirstTouch.stage,
  retestInvalidated: confirmedThenLost.stage,
  fakeoutSameCandle: fakeoutSameCandle.reclaimMode,
  fakeoutDelayed: fakeoutDelayed.reclaimMode,
  sweepOnly: sweepOnly.stage,
  fakeoutInvalidated: fakeoutReclaimLost.stage,
}));
