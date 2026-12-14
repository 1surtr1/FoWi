import type { Candle } from "../types";

export type DigashTrendlineBreakStage =
  | "watching"
  | "approaching"
  | "wick-pierce"
  | "break-candidate"
  | "confirmed"
  | "retesting"
  | "failed"
  | "expired";

export type DigashTrendlineBreakConfirmation = "first-close" | "follow-through";

export interface DigashTrendlineBreakAnchor {
  /** Unix time in seconds when the pivot occurred. */
  time: number;
  price: number;
  /** Unix time in seconds when the pivot became knowable. */
  confirmedAt: number;
}

export interface DigashTrendlineBreakInput {
  /** The line side determines the only directional break tracked by this evaluator. */
  side: "lower" | "upper";
  /** Three chronological, already-confirmed pivots: first, middle, last. */
  anchors: [DigashTrendlineBreakAnchor, DigashTrendlineBreakAnchor, DigashTrendlineBreakAnchor];
  anchorSource: "high-low" | "close";
  period: number;
  /** Maximum absolute deviation of the middle anchor from the first-to-last line. */
  anchorTolerance: number;
  /** Absolute price distance accepted as a line-break buffer. */
  breakTolerance: number;
  issuedAt: number;
  /** Explicitly choose whether one close or later follow-through confirms a break. */
  confirmationMode: DigashTrendlineBreakConfirmation;
  /** Optional absolute distance for an approach-only state. */
  approachDistance?: number;
  /** Optional candle-body filter; no unpublished numeric cutoff is assumed. */
  minimumBreakBodyRatio?: number;
  /** Optional expiry. No universal Digash trendline-break TTL is public. */
  expiresAt?: number;
  /** Evaluation time in Unix seconds; bars closing after it are excluded. */
  asOf?: number;
  candles?: Candle[];
  intervalSeconds?: number;
}

export interface DigashTrendlineBreakResult {
  stage: DigashTrendlineBreakStage;
  direction: "long" | "short";
  side: "lower" | "upper";
  anchorSource: "high-low" | "close";
  period: number;
  confirmationMode: DigashTrendlineBreakConfirmation;
  linePriceAtAsOf: number | null;
  breakoutAt?: number;
  confirmedAt?: number;
  wickPiercedAt?: number;
  wickRejectedAt?: number;
  retestedAt?: number;
  failedAt?: number;
  failureReason?: "candidate-reclaimed" | "confirmed-break-reclaimed";
  expiredAt?: number;
}

/**
 * Lifecycle evaluator for breaks of a confirmed inclined trendline, used by the live detector and event store.
 *
 * A lower rising support line is monitored for a downside break (short); an
 * upper falling resistance line is monitored for an upside break (long).
 * A wick through and close back on the original side is kept distinct from a
 * candle close through the line. The first close can be recorded as a
 * candidate, with acceptance either immediate or deferred to later
 * follow-through according to the caller's explicit policy.
 *
 * The live scanner and event store use this evaluator to detect the break and track retest / failed reclaim follow-through.
 */
export function evaluateDigashTrendlineBreak(
  input: DigashTrendlineBreakInput,
): DigashTrendlineBreakResult {
  const {
    side,
    anchors,
    anchorSource,
    period,
    anchorTolerance,
    breakTolerance,
    issuedAt,
    confirmationMode,
    approachDistance,
    minimumBreakBodyRatio,
    expiresAt,
    asOf,
    candles = [],
    intervalSeconds,
  } = input;

  if (!Number.isFinite(issuedAt) || issuedAt < 0) {
    throw new Error("issuedAt must be a non-negative Unix timestamp in seconds");
  }
  if (!Number.isInteger(period) || period < 2) throw new Error("period must be an integer >= 2");
  if (!Number.isFinite(anchorTolerance) || anchorTolerance <= 0) {
    throw new Error("anchorTolerance must be positive and finite");
  }
  if (!Number.isFinite(breakTolerance) || breakTolerance <= 0) {
    throw new Error("breakTolerance must be positive and finite");
  }
  if (approachDistance !== undefined
    && (!Number.isFinite(approachDistance) || approachDistance <= breakTolerance)) {
    throw new Error("approachDistance must exceed breakTolerance");
  }
  if (minimumBreakBodyRatio !== undefined
    && (!Number.isFinite(minimumBreakBodyRatio)
      || minimumBreakBodyRatio < 0 || minimumBreakBodyRatio > 1)) {
    throw new Error("minimumBreakBodyRatio must be between 0 and 1");
  }
  if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= issuedAt)) {
    throw new Error("expiresAt must be later than issuedAt");
  }
  if (asOf !== undefined && (!Number.isFinite(asOf) || asOf < issuedAt)) {
    throw new Error("asOf must be finite and not earlier than issuedAt");
  }
  if (candles.length > 0
    && (!Number.isFinite(intervalSeconds) || (intervalSeconds ?? 0) <= 0)) {
    throw new Error("intervalSeconds is required when candles are supplied");
  }

  const [first, middle, last] = anchors;
  for (let index = 0; index < anchors.length; index += 1) {
    const anchor = anchors[index];
    if (!Number.isFinite(anchor.time) || anchor.time < 0
      || !Number.isFinite(anchor.price) || anchor.price <= 0
      || !Number.isFinite(anchor.confirmedAt) || anchor.confirmedAt < anchor.time) {
      throw new Error("Every anchor needs positive finite price and valid timestamps");
    }
    if (index > 0 && anchor.time <= anchors[index - 1].time) {
      throw new Error("Trendline anchors must be strictly chronological");
    }
    if (anchor.confirmedAt > issuedAt) {
      throw new Error("All three pivots must be confirmed and knowable by issuedAt");
    }
  }
  if (issuedAt <= last.time) {
    throw new Error("issuedAt must be later than the final anchor pivot");
  }

  const slopePerSecond = (last.price - first.price) / (last.time - first.time);
  if (!Number.isFinite(slopePerSecond) || slopePerSecond === 0) {
    throw new Error("Trendline slope must be finite and non-zero");
  }
  if (side === "lower" && slopePerSecond <= 0) {
    throw new Error("A lower support trendline must be rising for this break model");
  }
  if (side === "upper" && slopePerSecond >= 0) {
    throw new Error("An upper resistance trendline must be falling for this break model");
  }

  const linePriceAt = (time: number): number =>
    first.price + slopePerSecond * (time - first.time);
  const projectedMiddle = linePriceAt(middle.time);
  if (Math.abs(middle.price - projectedMiddle) > anchorTolerance) {
    throw new Error("The middle pivot is outside the supplied trendline validation tolerance");
  }
  const initialLinePrice = linePriceAt(issuedAt);
  if (!Number.isFinite(initialLinePrice) || initialLinePrice <= 0) {
    throw new Error("Projected trendline price must remain positive and finite");
  }

  const direction = side === "upper" ? "long" : "short";
  const closesBeyond = (close: number, line: number): boolean =>
    direction === "long" ? close > line + breakTolerance : close < line - breakTolerance;
  const closesBackOnOriginalSide = (close: number, line: number): boolean =>
    direction === "long" ? close < line - breakTolerance : close > line + breakTolerance;
  const bodyRatio = (candle: Candle): number =>
    Math.min(1, Math.abs(candle.close - candle.open)
      / Math.max(candle.high - candle.low, Math.abs(candle.close) * 1e-8, 1e-12));
  const bodyPasses = (candle: Candle): boolean =>
    minimumBreakBodyRatio === undefined || bodyRatio(candle) >= minimumBreakBodyRatio;

  let stage: DigashTrendlineBreakStage = "watching";
  let breakoutAt: number | undefined;
  let candidateBarTime: number | undefined;
  let confirmedAt: number | undefined;
  let wickPiercedAt: number | undefined;
  let wickRejectedAt: number | undefined;
  let retestedAt: number | undefined;
  let failedAt: number | undefined;
  let failureReason: DigashTrendlineBreakResult["failureReason"];
  let expiredAt: number | undefined;
  let terminal = false;

  const observations = candles
    .filter((candle) => candle.closed && candle.time >= issuedAt)
    .filter((candle) => {
      const closeTime = candle.time + (intervalSeconds ?? 0);
      return asOf === undefined || closeTime <= asOf;
    })
    .slice()
    .sort((a, b) => a.time - b.time);

  for (const candle of observations) {
    const closeTime = candle.time + (intervalSeconds ?? 0);
    if (expiresAt !== undefined && closeTime >= expiresAt
      && confirmedAt === undefined && !terminal) {
      stage = "expired";
      expiredAt = expiresAt;
      terminal = true;
      break;
    }

    const lineAtClose = linePriceAt(closeTime);
    const lineAtMid = linePriceAt(candle.time + (intervalSeconds ?? 0) / 2);
    const closesThrough = closesBeyond(candle.close, lineAtClose);
    const reclaimsOriginalSide = closesBackOnOriginalSide(candle.close, lineAtClose);
    const wickThrough = direction === "long"
      ? candle.high > lineAtMid + breakTolerance
      : candle.low < lineAtMid - breakTolerance;
    const contactsLine = candle.low <= lineAtMid + breakTolerance
      && candle.high >= lineAtMid - breakTolerance;

    if (terminal) break;

    if (confirmedAt !== undefined) {
      if (reclaimsOriginalSide) {
        stage = "failed";
        failedAt = closeTime;
        failureReason = "confirmed-break-reclaimed";
        terminal = true;
        break;
      }
      if (contactsLine && closesThrough) {
        if (retestedAt === undefined) retestedAt = closeTime;
        stage = "retesting";
      }
      continue;
    }

    if (breakoutAt !== undefined) {
      if (candle.time <= (candidateBarTime ?? -Infinity)) continue;
      if (closesThrough && bodyPasses(candle)) {
        confirmedAt = closeTime;
        stage = "confirmed";
        continue;
      }
      if (reclaimsOriginalSide) {
        stage = "failed";
        failedAt = closeTime;
        failureReason = "candidate-reclaimed";
        terminal = true;
        break;
      }
      continue;
    }

    if (closesThrough && bodyPasses(candle)) {
      breakoutAt = closeTime;
      candidateBarTime = candle.time;
      stage = "break-candidate";
      if (confirmationMode === "first-close") {
        confirmedAt = closeTime;
        stage = "confirmed";
      }
      continue;
    }

    if (wickThrough) {
      wickPiercedAt = closeTime;
      if (reclaimsOriginalSide) wickRejectedAt = closeTime;
      stage = "wick-pierce";
      continue;
    }

    if (approachDistance !== undefined
      && Math.abs(candle.close - lineAtClose) <= approachDistance) {
      stage = "approaching";
    } else if (stage === "approaching") {
      stage = "watching";
    }
  }

  const latestCloseTime = observations.length
    ? observations[observations.length - 1].time + (intervalSeconds ?? 0)
    : issuedAt;
  const evaluationTime = Math.max(issuedAt, asOf ?? latestCloseTime, latestCloseTime);
  if (confirmedAt === undefined && !terminal && expiresAt !== undefined
    && evaluationTime >= expiresAt) {
    stage = "expired";
    expiredAt = expiresAt;
  }

  const projectedLinePrice = linePriceAt(asOf ?? latestCloseTime);
  const linePriceAtAsOf = Number.isFinite(projectedLinePrice) && projectedLinePrice > 0
    ? projectedLinePrice
    : null;
  // Trendlines are local geometric models, not infinite rays. Once a falling
  // line extrapolates to zero or below, stop tracking that line instead of
  // throwing from the event store and interrupting the scanner.
  if (linePriceAtAsOf === null && !terminal) {
    stage = "expired";
    expiredAt = evaluationTime;
    terminal = true;
  }

  return {
    stage,
    direction,
    side,
    anchorSource,
    period,
    confirmationMode,
    linePriceAtAsOf,
    breakoutAt,
    confirmedAt,
    wickPiercedAt,
    wickRejectedAt,
    retestedAt,
    failedAt,
    failureReason,
    expiredAt,
  };
}
