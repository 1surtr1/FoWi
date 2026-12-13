import type { Candle, Interval, StructureLevel, StructureSettings } from "../types";
import { calculateDigashVisualLevels } from "./digashVisualStructure";

/**
 * Experimental selector hypothesis for Digash's public pre-breakout alerts.
 *
 * The visual level generator remains unchanged. This second-stage selector
 * filters pivot age (not touch age), then ranks same-side levels by distance
 * from the latest completed close. Current evidence only supports 1m and 5m.
 * It is not wired into the production detector until further validation.
 */
export const DIGASH_FORMATION_MIN_PIVOT_AGE_MINUTES: Readonly<Partial<Record<Interval, number>>> = {
  "1m": 60,
  "5m": 60,
};

export interface DigashFormationLevelPairSelection {
  status: "selected" | "insufficient-levels" | "unvalidated-timeframe" | "insufficient-history";
  interval: Interval;
  side: "support" | "resistance";
  minimumPivotAgeMinutes: number | null;
  availableLevels: number;
  levels: StructureLevel[];
}

export function selectDigashFormationLevelPair(
  candles: Candle[],
  settings: StructureSettings,
  interval: Interval,
  side: "support" | "resistance",
  nowMs = Date.now(),
): DigashFormationLevelPairSelection {
  const minimumPivotAgeMinutes = DIGASH_FORMATION_MIN_PIVOT_AGE_MINUTES[interval];
  if (minimumPivotAgeMinutes === undefined) {
    return {
      status: "unvalidated-timeframe",
      interval,
      side,
      minimumPivotAgeMinutes: null,
      availableLevels: 0,
      levels: [],
    };
  }

  const closed = candles.filter((candle) => candle.closed);
  const latest = closed.at(-1);
  if (!latest || latest.close <= 0 || closed.length < 400) {
    return {
      status: "insufficient-history",
      interval,
      side,
      minimumPivotAgeMinutes,
      availableLevels: 0,
      levels: [],
    };
  }

  // This is a separate formation-selection profile. It does not mutate the
  // visual engine's configured settings, the ATR structure snapshot or chart.
  const levelSettings: StructureSettings = {
    ...settings,
    digashLevelMinimumTouches: 0,
    digashLevelMinimumAgeHours: 0,
  };
  const ageFiltered = calculateDigashVisualLevels(closed.slice(-400), levelSettings, nowMs)
    .filter((level) => level.side === side)
    .filter((level) => Math.floor((nowMs - level.lastTouchTime * 1000) / 60_000) >= minimumPivotAgeMinutes)
    .sort((a, b) => Math.abs(a.price - latest.close) - Math.abs(b.price - latest.close));

  const levels = ageFiltered.slice(0, 2);
  return {
    status: levels.length === 2 ? "selected" : "insufficient-levels",
    interval,
    side,
    minimumPivotAgeMinutes,
    availableLevels: ageFiltered.length,
    levels,
  };
}
