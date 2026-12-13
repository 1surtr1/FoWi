import type { Candle } from "../types";

export type DigashLevelBounceStage =
  | "watching"
  | "approaching"
  | "touched"
  | "confirmed"
  | "failed"
  | "expired";

export type DigashBounceLevelKind =
  | "horizontal-cluster"
  | "swing-extreme"
  | "density-aligned-level";

export type DigashBounceDensityRelation =
  | "on-level"
  | "near-level"
  | "behind-level"
  | "not-aligned"
  | "unknown";

export interface DigashBounceDensityContext {
  relation: DigashBounceDensityRelation;
  /** Local observation age. This is not exchange queue age. */
  observedSeconds?: number;
  /** Notional in quote currency; units are determined by the source venue. */
  notional?: number;
  /** Optional ratio of wall notional to a chosen activity/turnover baseline. */
  relativeToActivity?: number;
  /** Whether the wall was still visible at the decision timestamp. */
  presentAtDecision?: boolean;
}

export interface DigashBounceSignal {
  kind: "rapid-approach" | "approach-slowdown" | "order-flow-shift";
  direction: "long" | "short";
  /** Unix time in seconds. */
  time: number;
}

export interface DigashBounceManagementSignal {
  kind: "opposing-level-approach" | "activity-fade";
  /** Unix time in seconds. These are external observations, not auto-inferred exits. */
  time: number;
}

export interface DigashLevelBounceLifecycleInput {
  direction: "long" | "short";
  level: number;
  levelKind: DigashBounceLevelKind;
  /** Number of visible historical reactions/touches used to describe the level. */
  touchCount: number;
  /** Unix time in seconds when this level-bounce watch began. */
  issuedAt: number;
  zoneLow: number;
  zoneHigh: number;
  /** Absolute approach distance. Proximity does not itself mean slowdown. */
  approachDistance?: number;
  /** Optional explicit TTL. No universal Digash LevelBounce TTL is known. */
  expiresAt?: number;
  /** Unix time in seconds at which the state is evaluated, for expiry checks. */
  asOf?: number;
  candles?: Candle[];
  intervalSeconds?: number;
  /** External observations, not reconstructed from historical OHLC. */
  signals?: DigashBounceSignal[];
  /** Separate trade-management observations after reaction confirmation. */
  managementSignals?: DigashBounceManagementSignal[];
  density?: DigashBounceDensityContext;
  /** Optional next opposing structural level; not an automatic fixed target. */
  targetLevel?: number;
}

export interface DigashLevelBounceLifecycleResult {
  stage: DigashLevelBounceStage;
  direction: "long" | "short";
  level: number;
  levelKind: DigashBounceLevelKind;
  touchCount: number;
  zoneLow: number;
  zoneHigh: number;
  approachObservedAt?: number;
  firstTouchAt?: number;
  reactionConfirmedAt?: number;
  failedAt?: number;
  failureReason?: "closed-through-level" | "moved-through-without-touch";
  expiredAt?: number;
  targetLevel?: number;
  density?: DigashBounceDensityContext;
  levelInterpretation:
    | "single-reaction-level"
    | "multi-touch-level-check-liquidity-build-up";
  densityInterpretation:
    | "no-density-context"
    | "density-confluence"
    | "nearby-density-context"
    | "density-behind-level-review-as-sweep"
    | "density-not-aligned"
    | "density-relation-unknown";
  managementHints: {
    opposingLevelApproachAt?: number;
    activityFadeAt?: number;
    /** Earliest management cue; it requests review, not an automatic exit. */
    reviewExitAt?: number;
  };
  entryVariants: {
    /** Candidate only: does not imply a limit order filled. */
    earlyApproachCandidateAt?: number;
    earlyApproachStyle?: "rapid-approach" | "slowdown-then-reaction";
    /** Candidate only: a price touch does not imply queue priority or a fill. */
    limitAtLevelCandidateAt?: number;
    /** A completed candle confirmed rejection away from the level. */
    reactionCandleConfirmedAt?: number;
    /** Externally supplied flow confirmation; no historical L2 is inferred. */
    orderFlowShiftAt?: number;
  };
}

/**
 * LevelBounce lifecycle evaluator used by the live formation detector and deterministic research tests.
 *
 * The evaluator records approach, first touch, directional reaction and
 * invalidation separately. It does not impose a two-touch minimum, ATR
 * percentage, wall-size threshold, five-minute wall lifetime or a default TTL.
 * Entry styles are exposed as candidates/metadata and are not assumed fills.
 */
export function evaluateDigashLevelBounceLifecycle(
  input: DigashLevelBounceLifecycleInput,
): DigashLevelBounceLifecycleResult {
  const {
    direction,
    level,
    levelKind,
    touchCount,
    issuedAt,
    zoneLow,
    zoneHigh,
    approachDistance,
    expiresAt,
    candles = [],
    signals = [],
    density,
    targetLevel,
  } = input;

  if (!Number.isFinite(level) || level <= 0) throw new Error("level must be positive and finite");
  if (!Number.isFinite(issuedAt) || issuedAt < 0) throw new Error("issuedAt must be non-negative");
  if (input.asOf !== undefined && (!Number.isFinite(input.asOf) || input.asOf < issuedAt)) {
    throw new Error("asOf must be finite and not earlier than issuedAt");
  }
  if (!Number.isInteger(touchCount) || touchCount < 1) throw new Error("touchCount must be a positive integer");
  if (!Number.isFinite(zoneLow) || !Number.isFinite(zoneHigh)
    || zoneLow > level || zoneHigh < level || zoneLow > zoneHigh) {
    throw new Error("The bounce zone must be finite, ordered, and contain the level");
  }
  if (approachDistance !== undefined
    && (!Number.isFinite(approachDistance) || approachDistance <= 0
      || (direction === "long" ? approachDistance <= zoneHigh - level : approachDistance <= level - zoneLow))) {
    throw new Error("approachDistance must be positive and extend beyond the bounce zone");
  }
  if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= issuedAt)) {
    throw new Error("expiresAt must be later than issuedAt");
  }
  if (targetLevel !== undefined && (!Number.isFinite(targetLevel)
    || (direction === "long" ? targetLevel <= level : targetLevel >= level))) {
    throw new Error("targetLevel must be beyond the bounce level in the expected reaction direction");
  }
  if (density?.observedSeconds !== undefined
    && (!Number.isFinite(density.observedSeconds) || density.observedSeconds < 0)) {
    throw new Error("density observedSeconds must be finite and non-negative");
  }
  if (density?.notional !== undefined && (!Number.isFinite(density.notional) || density.notional < 0)) {
    throw new Error("density notional must be finite and non-negative");
  }
  if (density?.relativeToActivity !== undefined
    && (!Number.isFinite(density.relativeToActivity) || density.relativeToActivity < 0)) {
    throw new Error("density relativeToActivity must be finite and non-negative");
  }
  if (candles.some((candle) => candle.closed)
    && (!Number.isFinite(input.intervalSeconds) || (input.intervalSeconds ?? 0) <= 0)) {
    throw new Error("intervalSeconds is required for closed candles");
  }

  let stage: DigashLevelBounceStage = "watching";
  let approachObservedAt: number | undefined;
  let firstTouchAt: number | undefined;
  let reactionConfirmedAt: number | undefined;
  let failedAt: number | undefined;
  let failureReason: DigashLevelBounceLifecycleResult["failureReason"];
  let expiredAt: number | undefined;
  let limitAtLevelCandidateAt: number | undefined;

  const closesThroughLevel = (close: number): boolean =>
    direction === "long" ? close < level : close > level;
  const confirmsRejection = (candle: Candle): boolean =>
    direction === "long"
      ? candle.close > level && candle.close > candle.open
      : candle.close < level && candle.close < candle.open;
  const intersectsZone = (candle: Candle): boolean =>
    candle.low <= zoneHigh && candle.high >= zoneLow;
  const movedEntirelyThrough = (candle: Candle): boolean =>
    direction === "long" ? candle.high < zoneLow : candle.low > zoneHigh;
  const enteredApproachBand = (candle: Candle): boolean => {
    if (approachDistance === undefined) return false;
    return direction === "long"
      ? candle.low > zoneHigh && candle.low <= level + approachDistance
      : candle.high < zoneLow && candle.high >= level - approachDistance;
  };

  const sortedCandles = candles
    .filter((candle) => candle.closed
      && candle.time >= issuedAt
      && (input.asOf === undefined || candle.time + (input.intervalSeconds ?? 0) <= input.asOf))
    .slice()
    .sort((a, b) => a.time - b.time);

  for (const candle of sortedCandles) {
    const closeTime = candle.time + (input.intervalSeconds ?? 0);

    if (expiresAt !== undefined && closeTime >= expiresAt
      && stage !== "confirmed") {
      stage = "expired";
      expiredAt = expiresAt;
      break;
    }

    if (stage === "watching" && enteredApproachBand(candle)) {
      stage = "approaching";
      approachObservedAt = candle.time;
    }

    if (stage === "watching" || stage === "approaching") {
      if (movedEntirelyThrough(candle)) {
        stage = "failed";
        failedAt = closeTime;
        failureReason = "moved-through-without-touch";
        break;
      }
      if (!intersectsZone(candle)) continue;

      firstTouchAt = candle.time;
      limitAtLevelCandidateAt = candle.time;
      if (closesThroughLevel(candle.close)) {
        stage = "failed";
        failedAt = closeTime;
        failureReason = "closed-through-level";
        break;
      }
      if (confirmsRejection(candle)) {
        stage = "confirmed";
        reactionConfirmedAt = closeTime;
      } else {
        stage = "touched";
      }
      continue;
    }

    if (stage === "touched") {
      if (closesThroughLevel(candle.close)) {
        stage = "failed";
        failedAt = closeTime;
        failureReason = "closed-through-level";
        break;
      }
      if (confirmsRejection(candle)) {
        stage = "confirmed";
        reactionConfirmedAt = closeTime;
      }
      continue;
    }

    if (stage === "confirmed" && closesThroughLevel(candle.close)) {
      stage = "failed";
      failedAt = closeTime;
      failureReason = "closed-through-level";
      break;
    }
  }

  if ((stage === "watching" || stage === "approaching" || stage === "touched")
    && expiresAt !== undefined && (input.asOf ?? issuedAt) >= expiresAt) {
    stage = "expired";
    expiredAt = expiresAt;
  }

  const terminalTime = failedAt ?? expiredAt;
  const signalWindowStart = approachObservedAt ?? issuedAt;
  const validSignals = signals
    .filter((signal) => signal.direction === direction
      && Number.isFinite(signal.time)
      && signal.time >= signalWindowStart
      && (input.asOf === undefined || signal.time <= input.asOf)
      && (terminalTime === undefined || signal.time <= terminalTime))
    .sort((a, b) => a.time - b.time);

  const firstSignal = (kind: DigashBounceSignal["kind"]): number | undefined =>
    validSignals.find((signal) => signal.kind === kind)?.time;

  const rapidApproachTime = firstSignal("rapid-approach");
  const slowdownTime = firstSignal("approach-slowdown");
  const earlyApproachSignal = [
    rapidApproachTime === undefined ? undefined : { time: rapidApproachTime, style: "rapid-approach" as const },
    slowdownTime === undefined ? undefined : { time: slowdownTime, style: "slowdown-then-reaction" as const },
  ].filter((item): item is { time: number; style: "rapid-approach" | "slowdown-then-reaction" } =>
    item !== undefined && (firstTouchAt === undefined || item.time < firstTouchAt),
  ).sort((a, b) => a.time - b.time)[0];
  const earlyApproachCandidateAt = earlyApproachSignal?.time;
  const earlyApproachStyle = earlyApproachSignal?.style;
  const orderFlowShiftAt = firstSignal("order-flow-shift");

  const validManagementSignals = (input.managementSignals ?? [])
    .filter((signal) => Number.isFinite(signal.time)
      && reactionConfirmedAt !== undefined
      && signal.time >= reactionConfirmedAt
      && (input.asOf === undefined || signal.time <= input.asOf)
      && (terminalTime === undefined || signal.time <= terminalTime))
    .slice()
    .sort((a, b) => a.time - b.time);
  const firstManagementSignal = (kind: DigashBounceManagementSignal["kind"]): number | undefined =>
    validManagementSignals.find((signal) => signal.kind === kind)?.time;
  const opposingLevelApproachAt = firstManagementSignal("opposing-level-approach");
  const activityFadeAt = firstManagementSignal("activity-fade");
  const reviewExitAt = [opposingLevelApproachAt, activityFadeAt]
    .filter((time): time is number => time !== undefined)
    .sort((a, b) => a - b)[0];

  let densityInterpretation: DigashLevelBounceLifecycleResult["densityInterpretation"];
  switch (density?.relation) {
    case "on-level":
      densityInterpretation = "density-confluence";
      break;
    case "near-level":
      densityInterpretation = "nearby-density-context";
      break;
    case "behind-level":
      densityInterpretation = "density-behind-level-review-as-sweep";
      break;
    case "not-aligned":
      densityInterpretation = "density-not-aligned";
      break;
    case "unknown":
      densityInterpretation = "density-relation-unknown";
      break;
    default:
      densityInterpretation = "no-density-context";
  }

  return {
    stage,
    direction,
    level,
    levelKind,
    touchCount,
    zoneLow,
    zoneHigh,
    approachObservedAt,
    firstTouchAt,
    reactionConfirmedAt,
    failedAt,
    failureReason,
    expiredAt,
    targetLevel,
    levelInterpretation: touchCount >= 2
      ? "multi-touch-level-check-liquidity-build-up"
      : "single-reaction-level",
    density: density ? { ...density } : undefined,
    densityInterpretation,
    managementHints: {
      opposingLevelApproachAt,
      activityFadeAt,
      reviewExitAt,
    },
    entryVariants: {
      earlyApproachCandidateAt,
      earlyApproachStyle,
      limitAtLevelCandidateAt,
      reactionCandleConfirmedAt: reactionConfirmedAt,
      orderFlowShiftAt,
    },
  };
}
