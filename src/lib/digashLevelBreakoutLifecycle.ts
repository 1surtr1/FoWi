import type { Candle, Interval } from "../types";

/** FoWi policy: expire an incomplete breakout watch after 72 chart bars. */
export const DIGASH_BREAKOUT_WATCH_TTL_BARS = 72;

const INTERVAL_SECONDS: Record<Interval, number> = {
  "1m": 60, "3m": 180, "5m": 300, "15m": 900, "30m": 1800,
  "1h": 3600, "2h": 7200, "4h": 14400, "1d": 86400,
};

export function getDigashBreakoutWatchExpiry(
  issuedAt: number,
  interval: Interval,
  ttlBars = DIGASH_BREAKOUT_WATCH_TTL_BARS,
): number {
  if (!Number.isFinite(issuedAt) || issuedAt < 0) {
    throw new Error("issuedAt must be a non-negative Unix timestamp in seconds");
  }
  if (!Number.isFinite(ttlBars) || ttlBars <= 0) {
    throw new Error("ttlBars must be a positive finite number");
  }
  return issuedAt + INTERVAL_SECONDS[interval] * ttlBars;
}

/** Validate a two-or-more level breakout pair without silently repairing it. */
export function isValidDigashBreakoutLevelPair(
  levels: unknown,
  direction: "long" | "short",
  nearestLevel: number,
): levels is number[] {
  if (!Array.isArray(levels) || levels.length < 2) return false;
  if (!levels.every((level) => typeof level === "number" && Number.isFinite(level) && level > 0)) return false;
  if (new Set(levels).size !== levels.length) return false;
  const ordered = [...levels].sort((a, b) => direction === "long" ? a - b : b - a);
  return ordered[0] === nearestLevel;
}

export type DigashBreakoutLifecycleStage =
  | "watch"
  | "triggered"
  | "progressing"
  | "completed"
  | "retesting"
  | "failed"
  | "expired";

export type DigashBreakoutFailureReason =
  | "same-candle-wick-rejection"
  | "reclaimed-original-side";

export type DigashBreakoutCloseAcceptance =
  | "none"
  | "one-close"
  | "two-consecutive-closes"
  | "three-consecutive-closes";

export interface DigashBreakoutPriceTick {
  /** Unix time in seconds. */
  time: number;
  price: number;
}

export interface DigashBreakoutLifecycleInput {
  direction: "long" | "short";
  levels: number[];
  /** Unix time in seconds when the public setup became observable. */
  issuedAt: number;
  /** Optional, explicit TTL. No universal Digash TTL has been established. */
  expiresAt?: number;
  /** Fully post-issue candles. Candle OHLC is not used if precise ticks are supplied. */
  candles?: Candle[];
  /** Optional timestamped prices for exact intrabar crossing detection. */
  ticks?: DigashBreakoutPriceTick[];
  /** Required when combining ticks with closed candles so close events can be ordered exactly. */
  intervalSeconds?: number;
  /** Unix time in seconds at which the state is being evaluated. */
  asOf?: number;
}

export interface DigashBreakoutLifecycleResult {
  stage: DigashBreakoutLifecycleStage;
  direction: "long" | "short";
  /** Ordered in the direction of travel: nearest first, farthest last. */
  levels: number[];
  nearLevel: number;
  farLevel: number;
  crossedLevels: number[];
  closeAcceptance: DigashBreakoutCloseAcceptance;
  firstLevelCrossedAt?: number;
  lastLevelCrossedAt?: number;
  completedAt?: number;
  retestedAt?: number;
  failedAt?: number;
  failureReason?: DigashBreakoutFailureReason;
  expiredAt?: number;
}

/**
 * State evaluator for a public pre-breakout level setup, used by the live event store and deterministic replay tests.
 *
 * The first intrabar crossing is the trade trigger used in Digash's public
 * impulse examples. A candle-close acceptance is tracked separately and is
 * never required to enter the triggered/progressing/completed states.
 *
 * The evaluator is intentionally not connected to the production scanner.
 */
export function evaluateDigashBreakoutLifecycle(
  input: DigashBreakoutLifecycleInput,
): DigashBreakoutLifecycleResult {
  const {
    direction,
    issuedAt,
    expiresAt,
    candles = [],
    ticks = [],
    intervalSeconds,
  } = input;

  if (!Number.isFinite(issuedAt) || issuedAt < 0) {
    throw new Error("issuedAt must be a non-negative Unix timestamp in seconds");
  }
  if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= issuedAt)) {
    throw new Error("expiresAt must be later than issuedAt");
  }

  if (!Array.isArray(input.levels) || input.levels.length < 2
    || !input.levels.every((level) => Number.isFinite(level) && level > 0)
    || new Set(input.levels).size !== input.levels.length) {
    throw new Error("At least two positive, finite, distinct levels are required");
  }
  const uniqueLevels = [...input.levels];

  const levels = direction === "long"
    ? uniqueLevels.sort((a, b) => a - b)
    : uniqueLevels.sort((a, b) => b - a);
  const nearLevel = levels[0];
  const farLevel = levels[levels.length - 1];

  let stage: DigashBreakoutLifecycleStage = "watch";
  let closeStreak = 0;
  let closeAcceptance: DigashBreakoutCloseAcceptance = "none";
  const crossedLevels: number[] = [];
  let firstLevelCrossedAt: number | undefined;
  let firstLevelCrossedBarTime: number | undefined;
  let lastLevelCrossedAt: number | undefined;
  let completedAt: number | undefined;
  let retestedAt: number | undefined;
  let failedAt: number | undefined;
  let failureReason: DigashBreakoutFailureReason | undefined;
  let expiredAt: number | undefined;

  const crosses = (price: number, level: number): boolean =>
    direction === "long" ? price >= level : price <= level;
  const closesBeyond = (close: number, level: number): boolean =>
    direction === "long" ? close > level : close < level;
  const isOriginalSide = (close: number): boolean =>
    direction === "long" ? close < nearLevel : close > nearLevel;
  const isInsideBand = (close: number): boolean =>
    direction === "long"
      ? close > nearLevel && close < farLevel
      : close < nearLevel && close > farLevel;

  const addCrossings = (price: number, time: number, barTime = time): void => {
    if (stage === "failed" || stage === "expired") return;
    for (const level of levels) {
      if (!crossedLevels.includes(level) && crosses(price, level)) {
        crossedLevels.push(level);
        if (firstLevelCrossedAt === undefined) {
          firstLevelCrossedAt = time;
          firstLevelCrossedBarTime = barTime;
        }
        lastLevelCrossedAt = time;
      }
    }
    if (!crossedLevels.length) return;
    if (crossedLevels.length === 1) {
      if (stage === "watch") stage = "triggered";
      return;
    }
    if (crossedLevels.length < levels.length) {
      if (stage !== "retesting") stage = "progressing";
      return;
    }
    if (completedAt === undefined) completedAt = time;
    if (stage !== "retesting") stage = "completed";
  };

  const updateClose = (candle: Candle, closeTime = candle.time): void => {
    if (stage === "failed" || stage === "expired" || stage === "watch") return;
    if (closesBeyond(candle.close, farLevel)) {
      if (crossedLevels.length === levels.length) stage = "completed";
      closeStreak += 1;
      if (closeStreak >= 3) closeAcceptance = "three-consecutive-closes";
      else if (closeStreak >= 2) closeAcceptance = "two-consecutive-closes";
      else closeAcceptance = "one-close";
      return;
    }

    closeStreak = 0;
    if (isOriginalSide(candle.close)) {
      failedAt = closeTime;
      failureReason = candle.time === firstLevelCrossedBarTime
        ? "same-candle-wick-rejection"
        : "reclaimed-original-side";
      stage = "failed";
      return;
    }

    if (isInsideBand(candle.close) && crossedLevels.length > 1) {
      if (retestedAt === undefined) retestedAt = closeTime;
      stage = "retesting";
      return;
    }

    if (crossedLevels.length === 1) {
      stage = "triggered";
    } else if (crossedLevels.length < levels.length) {
      stage = "progressing";
    } else {
      stage = "completed";
    }
  };

  const sortedTicks = ticks
    .filter((tick) => Number.isFinite(tick.time) && Number.isFinite(tick.price) && tick.time >= issuedAt)
    .sort((a, b) => a.time - b.time);
  const allCandles = candles
    .filter((candle) => candle.time >= issuedAt)
    .sort((a, b) => a.time - b.time);
  const closedCandles = allCandles.filter((candle) => candle.closed);
  if (closedCandles.length && (!Number.isFinite(intervalSeconds) || (intervalSeconds ?? 0) <= 0)) {
    throw new Error("intervalSeconds is required when closed candles are supplied");
  }

  const processExpiry = (time: number): boolean => {
    const incomplete = stage !== "completed" && stage !== "failed" && stage !== "expired";
    if (incomplete && expiresAt !== undefined && time >= expiresAt) {
      stage = "expired";
      expiredAt = expiresAt;
      return true;
    }
    return stage === "expired" || stage === "failed";
  };

  if (sortedTicks.length) {
    const events = [
      ...sortedTicks.map((tick) => ({ time: tick.time, type: "tick" as const, tick })),
      ...closedCandles.map((candle) => ({
        time: candle.time + (intervalSeconds ?? 0),
        type: "close" as const,
        candle,
      })),
    ].sort((a, b) => a.time - b.time || (a.type === "close" ? -1 : 1));
    for (const event of events) {
      if (processExpiry(event.time)) break;
      if (event.type === "tick") {
        const containingBar = allCandles.find((candle) =>
          candle.time <= event.time && event.time < candle.time + (intervalSeconds ?? 0),
        );
        addCrossings(event.tick.price, event.time, containingBar?.time ?? event.time);
      } else updateClose(event.candle, event.time);
    }
  } else {
    for (const candle of allCandles) {
      if (processExpiry(candle.time)) break;
      const extreme = direction === "long" ? candle.high : candle.low;
      addCrossings(extreme, candle.time);
      if (candle.closed) updateClose(candle, candle.time + (intervalSeconds ?? 0));
    }
  }

  const latestObservationTime = Math.max(
    issuedAt,
    ...sortedTicks.map((tick) => tick.time),
    ...allCandles.map((candle) => candle.time + (candle.closed ? (intervalSeconds ?? 0) : 0)),
    input.asOf ?? issuedAt,
  );
  const stageAtEnd = stage as DigashBreakoutLifecycleStage;
  const incompleteAtEnd = stageAtEnd !== "completed" && stageAtEnd !== "failed" && stageAtEnd !== "expired";
  if (incompleteAtEnd && expiresAt !== undefined && latestObservationTime >= expiresAt) {
    stage = "expired";
    expiredAt = expiresAt;
  }

  return {
    stage,
    direction,
    levels,
    nearLevel,
    farLevel,
    crossedLevels,
    closeAcceptance,
    firstLevelCrossedAt,
    lastLevelCrossedAt,
    completedAt,
    retestedAt,
    failedAt,
    failureReason,
    expiredAt,
  };
}
