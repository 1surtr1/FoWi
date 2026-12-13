import type { Candle } from "../types";

export type DigashRetestLifecycleStage =
  | "waiting-for-first-retest"
  | "touched"
  | "confirmed"
  | "failed"
  | "expired";

export type DigashRetestFailureReason =
  | "first-touch-closed-through-level"
  | "confirmed-level-later-lost";

export type DigashRetestEntryVariant = "order-flow" | "micro-range-break";

export interface DigashRetestConfirmation {
  kind: DigashRetestEntryVariant;
  direction: "long" | "short";
  /** Timestamp supplied by the independent order-flow / micro-range observer. */
  time: number;
}

export interface DigashRetestLifecycleInput {
  direction: "long" | "short";
  level: number;
  /** The already-confirmed breakout close; candles below must be post-break. */
  breakoutAt: number;
  breakoutClose: number;
  /** Explicit retest zone. No hidden ATR percentage is assumed by this evaluator. */
  zoneLow: number;
  zoneHigh: number;
  /** Optional explicit TTL. No universal Digash retest TTL is publicly established. */
  expiresAt?: number;
  candles?: Candle[];
  intervalSeconds?: number;
  confirmations?: DigashRetestConfirmation[];
  asOf?: number;
}

export interface DigashRetestLifecycleResult {
  stage: DigashRetestLifecycleStage;
  direction: "long" | "short";
  level: number;
  zoneLow: number;
  zoneHigh: number;
  firstTouchAt?: number;
  confirmedAt?: number;
  failedAt?: number;
  failureReason?: DigashRetestFailureReason;
  expiredAt?: number;
  entryVariants: {
    /** Candidate only: the evaluator never assumes that a limit order filled. */
    limitAtLevelCandidateAt?: number;
    /** A closed retest candle held the broken level in its new role. */
    rejectionCandleConfirmedAt?: number;
    /** External confirmation; no L2/tape threshold is invented here. */
    orderFlowConfirmedAt?: number;
    /** External micro-range detector confirmation. */
    microRangeBreakConfirmedAt?: number;
  };
}

/**
 * Retest lifecycle evaluator used by the live formation detector and deterministic replay tests.
 *
 * The break is an input fact, not detected here. The first return to the
 * explicit zone is recorded once. Limit-at-level, rejection-candle,
 * order-flow and micro-range entries remain separate variants. A touch is
 * never treated as proof of a fill.
 */
export function evaluateDigashRetestLifecycle(
  input: DigashRetestLifecycleInput,
): DigashRetestLifecycleResult {
  const {
    direction,
    level,
    breakoutAt,
    breakoutClose,
    zoneLow,
    zoneHigh,
    expiresAt,
    candles = [],
    intervalSeconds,
    confirmations = [],
  } = input;

  if (!Number.isFinite(level) || level <= 0) throw new Error("level must be positive and finite");
  if (!Number.isFinite(breakoutAt) || breakoutAt < 0) throw new Error("breakoutAt must be non-negative");
  if (!Number.isFinite(breakoutClose)) throw new Error("breakoutClose must be finite");
  if (direction === "long" ? breakoutClose <= level : breakoutClose >= level) {
    throw new Error("breakoutClose must be on the post-break side of the level");
  }
  if (!Number.isFinite(zoneLow) || !Number.isFinite(zoneHigh) || zoneLow > level || zoneHigh < level || zoneLow > zoneHigh) {
    throw new Error("The retest zone must be finite, ordered, and contain the broken level");
  }
  if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= breakoutAt)) {
    throw new Error("expiresAt must be later than breakoutAt");
  }
  if (candles.some((candle) => candle.closed) && (!Number.isFinite(intervalSeconds) || (intervalSeconds ?? 0) <= 0)) {
    throw new Error("intervalSeconds is required for closed candles");
  }

  let stage: DigashRetestLifecycleStage = "waiting-for-first-retest";
  let firstTouchAt: number | undefined;
  let confirmedAt: number | undefined;
  let failedAt: number | undefined;
  let failureReason: DigashRetestFailureReason | undefined;
  let expiredAt: number | undefined;
  let limitAtLevelCandidateAt: number | undefined;
  let rejectionCandleConfirmedAt: number | undefined;

  const closesOnBreakSide = (close: number): boolean =>
    direction === "long" ? close > level : close < level;
  const closesOnOriginalSide = (close: number): boolean =>
    direction === "long" ? close < level : close > level;

  const sortedCandles = candles
    .filter((candle) => candle.closed && candle.time >= breakoutAt)
    .slice()
    .sort((a, b) => a.time - b.time);

  for (const candle of sortedCandles) {
    const closeTime = candle.time + (intervalSeconds ?? 0);
    if (expiresAt !== undefined && closeTime >= expiresAt && stage !== "confirmed") {
      stage = "expired";
      expiredAt = expiresAt;
      break;
    }

    if (stage === "waiting-for-first-retest") {
      const intersectsZone = candle.low <= zoneHigh && candle.high >= zoneLow;
      if (!intersectsZone) continue;
      firstTouchAt = candle.time;
      limitAtLevelCandidateAt = candle.time;
      if (closesOnBreakSide(candle.close)) {
        stage = "confirmed";
        confirmedAt = closeTime;
        rejectionCandleConfirmedAt = closeTime;
      } else if (closesOnOriginalSide(candle.close)) {
        stage = "failed";
        failedAt = closeTime;
        failureReason = "first-touch-closed-through-level";
      } else {
        stage = "touched";
      }
      if (stage === "failed") break;
      continue;
    }

    if (stage === "touched") {
      if (closesOnBreakSide(candle.close)) {
        stage = "confirmed";
        confirmedAt = closeTime;
        rejectionCandleConfirmedAt = closeTime;
      } else if (closesOnOriginalSide(candle.close)) {
        stage = "failed";
        failedAt = closeTime;
        failureReason = "first-touch-closed-through-level";
        break;
      }
      continue;
    }

    if (stage === "confirmed" && closesOnOriginalSide(candle.close)) {
      stage = "failed";
      failedAt = closeTime;
      failureReason = "confirmed-level-later-lost";
      break;
    }
  }

  if (stage !== "confirmed" && stage !== "failed" && stage !== "expired"
    && expiresAt !== undefined && (input.asOf ?? breakoutAt) >= expiresAt) {
    stage = "expired";
    expiredAt = expiresAt;
  }

  const firstTouchTime = firstTouchAt;
  const relevantConfirmations = confirmations
    .filter((item) => item.direction === direction
      && Number.isFinite(item.time)
      && firstTouchTime !== undefined
      && item.time >= firstTouchTime
      && (failedAt === undefined || item.time <= failedAt)
      && (expiredAt === undefined || item.time <= expiredAt))
    .sort((a, b) => a.time - b.time);

  const firstConfirmation = (kind: DigashRetestEntryVariant): number | undefined =>
    relevantConfirmations.find((item) => item.kind === kind)?.time;

  return {
    stage,
    direction,
    level,
    zoneLow,
    zoneHigh,
    firstTouchAt,
    confirmedAt,
    failedAt,
    failureReason,
    expiredAt,
    entryVariants: {
      limitAtLevelCandidateAt,
      rejectionCandleConfirmedAt,
      orderFlowConfirmedAt: firstConfirmation("order-flow"),
      microRangeBreakConfirmedAt: firstConfirmation("micro-range-break"),
    },
  };
}

export type DigashFakeoutLifecycleStage = "watching" | "swept" | "reclaimed" | "failed" | "expired";
export type DigashFakeoutReclaimMode = "same-candle" | "delayed-close";
export type DigashFakeoutFailureReason = "reclaimed-level-later-lost";

export interface DigashFakeoutLifecycleInput {
  /** Direction of the trade after a failed move beyond the level. */
  direction: "long" | "short";
  level: number;
  /** Last known close before the sweep; must be on the original side. */
  approachClose: number;
  issuedAt: number;
  /** Optional absolute price distance; zero means any strict cross of the level. */
  sweepBuffer?: number;
  /** Optional absolute reclaim clearance; default zero means close strictly across level. */
  reclaimBuffer?: number;
  /** Optional expiry; no universal Digash Formation TTL is established. */
  expiresAt?: number;
  candles?: Candle[];
  intervalSeconds?: number;
  asOf?: number;
}

export interface DigashFakeoutLifecycleResult {
  stage: DigashFakeoutLifecycleStage;
  direction: "long" | "short";
  level: number;
  sweepAt?: number;
  reclaimedAt?: number;
  reclaimMode?: DigashFakeoutReclaimMode;
  failedAt?: number;
  failureReason?: DigashFakeoutFailureReason;
  maxSweepDistance: number;
  expiredAt?: number;
}

/**
 * Failed-break / level-poke lifecycle evaluator used by the live formation detector and deterministic replay tests.
 *
 * A sweep is only a candidate. One completed close back across the level
 * records the reclaim; no two-close confirmation is imposed. OHLC timestamps
 * are candle-level approximations, not exact intrabar event times.
 */
export function evaluateDigashFakeoutLifecycle(
  input: DigashFakeoutLifecycleInput,
): DigashFakeoutLifecycleResult {
  const {
    direction,
    level,
    approachClose,
    issuedAt,
    sweepBuffer = 0,
    reclaimBuffer = 0,
    expiresAt,
    candles = [],
    intervalSeconds,
  } = input;

  if (!Number.isFinite(level) || level <= 0) throw new Error("level must be positive and finite");
  if (!Number.isFinite(issuedAt) || issuedAt < 0) throw new Error("issuedAt must be non-negative");
  if (!Number.isFinite(approachClose)) throw new Error("approachClose must be finite");
  if (direction === "long" ? approachClose < level : approachClose > level) {
    throw new Error("approachClose must be on the original side of the level");
  }
  if (!Number.isFinite(sweepBuffer) || sweepBuffer < 0 || !Number.isFinite(reclaimBuffer) || reclaimBuffer < 0) {
    throw new Error("sweepBuffer and reclaimBuffer must be finite and non-negative");
  }
  if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= issuedAt)) {
    throw new Error("expiresAt must be later than issuedAt");
  }
  if (candles.some((candle) => candle.closed) && (!Number.isFinite(intervalSeconds) || (intervalSeconds ?? 0) <= 0)) {
    throw new Error("intervalSeconds is required for closed candles");
  }

  let stage: DigashFakeoutLifecycleStage = "watching";
  let sweepAt: number | undefined;
  let reclaimedAt: number | undefined;
  let reclaimMode: DigashFakeoutReclaimMode | undefined;
  let failedAt: number | undefined;
  let failureReason: DigashFakeoutFailureReason | undefined;
  let maxSweepDistance = 0;
  let expiredAt: number | undefined;

  const swept = (candle: Candle): boolean => direction === "long"
    ? candle.low < level - sweepBuffer
    : candle.high > level + sweepBuffer;
  const reclaimed = (close: number): boolean => direction === "long"
    ? close > level + reclaimBuffer
    : close < level - reclaimBuffer;
  const lostAfterReclaim = (close: number): boolean => direction === "long"
    ? close < level - reclaimBuffer
    : close > level + reclaimBuffer;

  const sortedCandles = candles
    .filter((candle) => candle.closed && candle.time >= issuedAt)
    .slice()
    .sort((a, b) => a.time - b.time);

  for (const candle of sortedCandles) {
    const closeTime = candle.time + (intervalSeconds ?? 0);
    if (expiresAt !== undefined && closeTime >= expiresAt && stage !== "reclaimed") {
      stage = "expired";
      expiredAt = expiresAt;
      break;
    }

    if (stage === "watching" && swept(candle)) {
      stage = "swept";
      sweepAt = candle.time;
      const depth = direction === "long" ? level - candle.low : candle.high - level;
      maxSweepDistance = Math.max(maxSweepDistance, depth);
      if (reclaimed(candle.close)) {
        stage = "reclaimed";
        reclaimedAt = closeTime;
        reclaimMode = "same-candle";
      }
      continue;
    }

    if (stage === "swept") {
      const depth = direction === "long" ? level - candle.low : candle.high - level;
      maxSweepDistance = Math.max(maxSweepDistance, Math.max(0, depth));
      if (reclaimed(candle.close)) {
        stage = "reclaimed";
        reclaimedAt = closeTime;
        reclaimMode = "delayed-close";
      }
      continue;
    }

    if (stage === "reclaimed" && lostAfterReclaim(candle.close)) {
      stage = "failed";
      failedAt = closeTime;
      failureReason = "reclaimed-level-later-lost";
      break;
    }
  }

  if ((stage === "watching" || stage === "swept") && expiresAt !== undefined && (input.asOf ?? issuedAt) >= expiresAt) {
    stage = "expired";
    expiredAt = expiresAt;
  }

  return {
    stage,
    direction,
    level,
    sweepAt,
    reclaimedAt,
    reclaimMode,
    failedAt,
    failureReason,
    maxSweepDistance,
    expiredAt,
  };
}
