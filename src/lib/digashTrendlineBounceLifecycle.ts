import type { Candle } from "../types";

export type DigashTrendlineBounceStage =
  | "watching"
  | "approaching"
  | "touched"
  | "confirmed"
  | "broken"
  | "expired";

export type DigashTrendlineSide = "lower" | "upper";
export type DigashTrendlineAnchorSource = "high-low" | "close";
export type DigashTrendlineEntryPlan =
  | "direct-trendline-bounce"
  | "pre-position-for-horizontal-breakout";

export interface DigashTrendlineAnchor {
  /** Unix time in seconds when the swing point occurred. */
  time: number;
  price: number;
  /** Unix time in seconds when the pivot became confirmed/knowable. */
  confirmedAt: number;
}

export interface DigashTrendlineSignal {
  kind: "approach-slowdown" | "order-flow-shift" | "horizontal-breakout";
  direction: "long" | "short";
  /** Unix time in seconds. */
  time: number;
}

export interface DigashTrendlineManagementSignal {
  kind: "opposing-liquidity-approach" | "reaction-weakening";
  /** Unix time in seconds. */
  time: number;
}

export interface DigashTrendlineBounceInput {
  direction: "long" | "short";
  side: DigashTrendlineSide;
  /** Two already-confirmed anchors define the line; the next valid contact is touch #3. */
  firstAnchor: DigashTrendlineAnchor;
  secondAnchor: DigashTrendlineAnchor;
  /** Source used to derive the anchor prices. Live candle touch still uses OHLC range. */
  anchorSource: DigashTrendlineAnchorSource;
  /** Pivot period selected in the chart/screener settings. Recorded, not guessed. */
  period: number;
  /** Absolute price tolerance around the projected line. Caller supplies the chosen tolerance. */
  touchTolerance: number;
  issuedAt: number;
  /** The public CHZ example enters on the third touch; caller may test other values. */
  minimumTouchesToConfirm?: number;
  /** Optional absolute distance before touch for approach context. */
  approachDistance?: number;
  /** Optional body-ratio hypothesis. Omit to avoid imposing an unpublished candle threshold. */
  minimumReactionBodyRatio?: number;
  entryPlan: DigashTrendlineEntryPlan;
  /** Horizontal breakout level expected after the trendline bounce, if applicable. */
  targetLevel?: number;
  /** Optional explicit TTL. No universal Digash trendline alert TTL is public. */
  expiresAt?: number;
  asOf?: number;
  candles?: Candle[];
  intervalSeconds?: number;
  signals?: DigashTrendlineSignal[];
  managementSignals?: DigashTrendlineManagementSignal[];
}

export interface DigashTrendlineBounceResult {
  stage: DigashTrendlineBounceStage;
  direction: "long" | "short";
  side: DigashTrendlineSide;
  anchorSource: DigashTrendlineAnchorSource;
  period: number;
  firstAnchor: DigashTrendlineAnchor;
  secondAnchor: DigashTrendlineAnchor;
  slopePerSecond: number;
  touchTolerance: number;
  minimumTouchesToConfirm: number;
  touchCount: number;
  projectedLinePrice?: number;
  approachObservedAt?: number;
  firstTouchAt?: number;
  confirmedAt?: number;
  brokenAt?: number;
  failureReason?: "wick-or-close-pierced-line" | "rejection-never-confirmed";
  expiredAt?: number;
  targetLevel?: number;
  entryPlan: DigashTrendlineEntryPlan;
  entryVariants: {
    /** Candidate only; not a fill or a queue-priority claim. */
    preTouchCandidateAt?: number;
    /** Confirmed directional rejection after a qualifying line contact. */
    reactionCandleConfirmedAt?: number;
    orderFlowShiftAt?: number;
  };
  continuation: {
    /** Timestamp of the separate horizontal breakout after a pre-positioned bounce. */
    horizontalBreakoutAt?: number;
  };
  managementHints: {
    opposingLiquidityApproachAt?: number;
    reactionWeakeningAt?: number;
    reviewExitAt?: number;
  };
}

/**
 * Trendline-bounce lifecycle evaluator used by the live formation detector and deterministic replay tests.
 *
 * It starts from two confirmed anchor points and treats a subsequent valid
 * contact as the third touch, matching the public CHZ example's described
 * sequence. It is intentionally separate from FoWi's production three-pivot
 * visual line builder and current Trendline detector.
 */
export function evaluateDigashTrendlineBounce(
  input: DigashTrendlineBounceInput,
): DigashTrendlineBounceResult {
  const {
    direction,
    side,
    firstAnchor,
    secondAnchor,
    anchorSource,
    period,
    touchTolerance,
    issuedAt,
    minimumTouchesToConfirm = 3,
    approachDistance,
    minimumReactionBodyRatio,
    entryPlan,
    targetLevel,
    expiresAt,
    asOf,
    candles = [],
    signals = [],
    managementSignals = [],
    intervalSeconds,
  } = input;

  if (!Number.isFinite(firstAnchor.time) || !Number.isFinite(secondAnchor.time)
    || firstAnchor.time < 0 || secondAnchor.time <= firstAnchor.time) {
    throw new Error("Trendline anchors must have increasing, non-negative timestamps");
  }
  if (!Number.isFinite(firstAnchor.price) || !Number.isFinite(secondAnchor.price)
    || firstAnchor.price <= 0 || secondAnchor.price <= 0) {
    throw new Error("Trendline anchor prices must be positive and finite");
  }
  if (!Number.isFinite(firstAnchor.confirmedAt) || firstAnchor.confirmedAt < firstAnchor.time
    || !Number.isFinite(secondAnchor.confirmedAt) || secondAnchor.confirmedAt < secondAnchor.time) {
    throw new Error("Each anchor must carry a valid confirmation timestamp");
  }
  if (!Number.isFinite(issuedAt) || issuedAt <= secondAnchor.time
    || firstAnchor.confirmedAt > issuedAt || secondAnchor.confirmedAt > issuedAt) {
    throw new Error("Both anchors must be confirmed and knowable by issuedAt");
  }
  if (!Number.isInteger(period) || period < 2) throw new Error("period must be an integer >= 2");
  if (!Number.isFinite(touchTolerance) || touchTolerance <= 0) {
    throw new Error("touchTolerance must be positive and finite");
  }
  if (!Number.isInteger(minimumTouchesToConfirm) || minimumTouchesToConfirm < 3) {
    throw new Error("minimumTouchesToConfirm must be an integer >= 3");
  }
  if (approachDistance !== undefined
    && (!Number.isFinite(approachDistance) || approachDistance <= touchTolerance)) {
    throw new Error("approachDistance must exceed touchTolerance");
  }
  if (minimumReactionBodyRatio !== undefined
    && (!Number.isFinite(minimumReactionBodyRatio)
      || minimumReactionBodyRatio < 0 || minimumReactionBodyRatio > 1)) {
    throw new Error("minimumReactionBodyRatio must be between 0 and 1");
  }
  if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= issuedAt)) {
    throw new Error("expiresAt must be later than issuedAt");
  }
  if (asOf !== undefined && (!Number.isFinite(asOf) || asOf < issuedAt)) {
    throw new Error("asOf must be finite and not earlier than issuedAt");
  }
  if (entryPlan === "pre-position-for-horizontal-breakout" && targetLevel === undefined) {
    throw new Error("targetLevel is required for pre-position-for-horizontal-breakout");
  }
  if (targetLevel !== undefined && (!Number.isFinite(targetLevel) || targetLevel <= 0)) {
    throw new Error("targetLevel must be positive and finite");
  }
  if (candles.some((candle) => candle.closed)
    && (!Number.isFinite(intervalSeconds) || (intervalSeconds ?? 0) <= 0)) {
    throw new Error("intervalSeconds is required for closed candles");
  }

  const slopePerSecond = (secondAnchor.price - firstAnchor.price)
    / (secondAnchor.time - firstAnchor.time);
  if (!Number.isFinite(slopePerSecond) || slopePerSecond === 0) {
    throw new Error("Trendline slope must be finite and non-zero");
  }
  if (direction === "long" && (side !== "lower" || slopePerSecond <= 0)) {
    throw new Error("Long trendline bounce requires a rising lower support line");
  }
  if (direction === "short" && (side !== "upper" || slopePerSecond >= 0)) {
    throw new Error("Short trendline bounce requires a falling upper resistance line");
  }

  const linePriceAt = (time: number): number =>
    firstAnchor.price + slopePerSecond * (time - firstAnchor.time);
  const initialLinePrice = linePriceAt(issuedAt);
  if (!(initialLinePrice > 0) || !Number.isFinite(initialLinePrice)) {
    throw new Error("Projected trendline price must remain positive and finite");
  }
  if (targetLevel !== undefined) {
    if (direction === "long" && targetLevel <= initialLinePrice) {
      throw new Error("Long targetLevel must be above the projected trendline");
    }
    if (direction === "short" && targetLevel >= initialLinePrice) {
      throw new Error("Short targetLevel must be below the projected trendline");
    }
  }

  let stage: DigashTrendlineBounceStage = "watching";
  let touchCount = 2;
  let approachObservedAt: number | undefined;
  let firstTouchAt: number | undefined;
  let confirmedAt: number | undefined;
  let brokenAt: number | undefined;
  let failureReason: DigashTrendlineBounceResult["failureReason"];
  let expiredAt: number | undefined;
  let projectedLinePrice = initialLinePrice;

  const candleRange = (candle: Candle): number =>
    Math.max(candle.high - candle.low, candle.close * 1e-8, 1e-12);
  const bodyRatio = (candle: Candle): number =>
    Math.min(1, Math.abs(candle.close - candle.open) / candleRange(candle));
  const directionalRejection = (candle: Candle, linePrice: number): boolean => {
    const bodyPass = minimumReactionBodyRatio === undefined
      || bodyRatio(candle) >= minimumReactionBodyRatio;
    return direction === "long"
      ? candle.close > candle.open && candle.close > linePrice && bodyPass
      : candle.close < candle.open && candle.close < linePrice && bodyPass;
  };
  const piercesLine = (candle: Candle, linePrice: number): boolean =>
    direction === "long"
      ? candle.low < linePrice - touchTolerance || candle.close < linePrice - touchTolerance
      : candle.high > linePrice + touchTolerance || candle.close > linePrice + touchTolerance;
  const touchesLine = (candle: Candle, linePrice: number): boolean =>
    candle.low <= linePrice + touchTolerance
      && candle.high >= linePrice - touchTolerance;
  const entersApproachBand = (candle: Candle, linePrice: number): boolean => {
    if (approachDistance === undefined) return false;
    return direction === "long"
      ? candle.low > linePrice + touchTolerance
        && candle.low <= linePrice + approachDistance
      : candle.high < linePrice - touchTolerance
        && candle.high >= linePrice - approachDistance;
  };

  const sortedCandles = candles
    .filter((candle) => candle.closed
      && candle.time >= issuedAt
      && (asOf === undefined || candle.time + (intervalSeconds ?? 0) <= asOf))
    .slice()
    .sort((a, b) => a.time - b.time);

  for (const candle of sortedCandles) {
    const closeTime = candle.time + (intervalSeconds ?? 0);
    if (expiresAt !== undefined && closeTime >= expiresAt && stage !== "confirmed") {
      stage = "expired";
      expiredAt = expiresAt;
      if (touchCount >= minimumTouchesToConfirm) failureReason = "rejection-never-confirmed";
      break;
    }

    projectedLinePrice = linePriceAt(closeTime);
    if (!(projectedLinePrice > 0) || !Number.isFinite(projectedLinePrice)) {
      stage = "broken";
      brokenAt = closeTime;
      failureReason = "wick-or-close-pierced-line";
      break;
    }

    if (piercesLine(candle, projectedLinePrice)) {
      stage = "broken";
      brokenAt = closeTime;
      failureReason = "wick-or-close-pierced-line";
      break;
    }

    if (stage === "watching" && entersApproachBand(candle, projectedLinePrice)) {
      stage = "approaching";
      approachObservedAt = candle.time;
    }

    if (stage === "watching" || stage === "approaching") {
      if (!touchesLine(candle, projectedLinePrice)) continue;
      touchCount += 1;
      if (firstTouchAt === undefined) firstTouchAt = candle.time;

      if (touchCount >= minimumTouchesToConfirm && directionalRejection(candle, projectedLinePrice)) {
        stage = "confirmed";
        confirmedAt = closeTime;
      } else {
        stage = "touched";
      }
      continue;
    }

    if (stage === "touched") {
      if (directionalRejection(candle, projectedLinePrice)) {
        stage = touchCount >= minimumTouchesToConfirm ? "confirmed" : "touched";
        if (stage === "confirmed") confirmedAt = closeTime;
      }
      continue;
    }
  }

  if ((stage === "watching" || stage === "approaching" || stage === "touched")
    && expiresAt !== undefined && (asOf ?? issuedAt) >= expiresAt) {
    stage = "expired";
    expiredAt = expiresAt;
    if (touchCount >= minimumTouchesToConfirm) failureReason = "rejection-never-confirmed";
  }

  const terminalTime = brokenAt ?? expiredAt;
  const validSignals = signals
    .filter((signal) => signal.direction === direction
      && Number.isFinite(signal.time)
      && signal.time >= issuedAt
      && (asOf === undefined || signal.time <= asOf)
      && (terminalTime === undefined || signal.time <= terminalTime))
    .slice()
    .sort((a, b) => a.time - b.time);
  const firstSignal = (kind: DigashTrendlineSignal["kind"]): number | undefined =>
    validSignals.find((signal) => signal.kind === kind)?.time;

  const slowdownSignalAt = firstSignal("approach-slowdown");
  const preTouchCandidateAt = slowdownSignalAt !== undefined
    && (firstTouchAt === undefined || slowdownSignalAt < firstTouchAt)
      ? slowdownSignalAt
      : undefined;
  const orderFlowShiftAt = firstTouchAt === undefined
    ? undefined
    : validSignals.find((signal) =>
      signal.kind === "order-flow-shift" && signal.time >= firstTouchAt
    )?.time;
  const horizontalBreakoutSignalAt = firstSignal("horizontal-breakout");
  const horizontalBreakoutAt = entryPlan === "pre-position-for-horizontal-breakout"
    && confirmedAt !== undefined
    && horizontalBreakoutSignalAt !== undefined
    && horizontalBreakoutSignalAt >= confirmedAt
      ? horizontalBreakoutSignalAt
      : undefined;

  const validManagementSignals = managementSignals
    .filter((signal) => Number.isFinite(signal.time)
      && confirmedAt !== undefined
      && signal.time >= confirmedAt
      && (asOf === undefined || signal.time <= asOf)
      && (terminalTime === undefined || signal.time <= terminalTime))
    .slice()
    .sort((a, b) => a.time - b.time);
  const firstManagementSignal = (kind: DigashTrendlineManagementSignal["kind"]): number | undefined =>
    validManagementSignals.find((signal) => signal.kind === kind)?.time;
  const opposingLiquidityApproachAt = firstManagementSignal("opposing-liquidity-approach");
  const reactionWeakeningAt = firstManagementSignal("reaction-weakening");
  const reviewExitAt = [opposingLiquidityApproachAt, reactionWeakeningAt]
    .filter((time): time is number => time !== undefined)
    .sort((a, b) => a - b)[0];

  return {
    stage,
    direction,
    side,
    anchorSource,
    period,
    firstAnchor,
    secondAnchor,
    slopePerSecond,
    touchTolerance,
    minimumTouchesToConfirm,
    touchCount,
    projectedLinePrice,
    approachObservedAt,
    firstTouchAt,
    confirmedAt,
    brokenAt,
    failureReason,
    expiredAt,
    targetLevel,
    entryPlan,
    entryVariants: {
      preTouchCandidateAt,
      reactionCandleConfirmedAt: confirmedAt,
      orderFlowShiftAt,
    },
    continuation: { horizontalBreakoutAt },
    managementHints: {
      opposingLiquidityApproachAt,
      reactionWeakeningAt,
      reviewExitAt,
    },
  };
}
