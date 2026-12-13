import type { StructureSettings } from "../types";

const STORAGE_KEY = "fowi.structure-settings.v1";

export const DEFAULT_STRUCTURE_SETTINGS: StructureSettings = {
  lookbackBars: 240,
  pivotLeftBars: 3,
  pivotRightBars: 3,
  toleranceAtr: 0.35,
  minimumTouches: 2,
  levelsPerSide: 4,
  visualLevelMode: "fowi-atr",
  digashLevelPeriod: 20,
  digashLevelTolerancePercent: 0.5,
  digashLevelMinimumTouches: 0,
  digashLevelMinimumAgeHours: 0,
  digashLevelHistoryBars: 400,
  trendlinePeriod: 20,
  trendlineHistoryBars: 400,
};

let settings: StructureSettings = { ...DEFAULT_STRUCTURE_SETTINGS };
const listeners = new Set<(value: StructureSettings) => void>();

function finiteNumber(value: unknown, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, finiteNumber(value, fallback)));
}

function normalizeSettings(value: Partial<StructureSettings>): StructureSettings {
  return {
    ...DEFAULT_STRUCTURE_SETTINGS,
    ...value,
    lookbackBars: clamp(value.lookbackBars, DEFAULT_STRUCTURE_SETTINGS.lookbackBars, 80, 800),
    pivotLeftBars: clamp(value.pivotLeftBars, DEFAULT_STRUCTURE_SETTINGS.pivotLeftBars, 2, 8),
    pivotRightBars: clamp(value.pivotRightBars, DEFAULT_STRUCTURE_SETTINGS.pivotRightBars, 2, 8),
    toleranceAtr: clamp(value.toleranceAtr, DEFAULT_STRUCTURE_SETTINGS.toleranceAtr, 0.1, 1.2),
    minimumTouches: clamp(value.minimumTouches, DEFAULT_STRUCTURE_SETTINGS.minimumTouches, 2, 6),
    levelsPerSide: clamp(value.levelsPerSide, DEFAULT_STRUCTURE_SETTINGS.levelsPerSide, 1, 8),
    visualLevelMode: value.visualLevelMode === "digash" ? "digash" : "fowi-atr",
    digashLevelPeriod: clamp(value.digashLevelPeriod, DEFAULT_STRUCTURE_SETTINGS.digashLevelPeriod, 10, 80),
    digashLevelTolerancePercent: clamp(
      value.digashLevelTolerancePercent,
      DEFAULT_STRUCTURE_SETTINGS.digashLevelTolerancePercent,
      0.05,
      5,
    ),
    digashLevelMinimumTouches: clamp(
      value.digashLevelMinimumTouches,
      DEFAULT_STRUCTURE_SETTINGS.digashLevelMinimumTouches,
      0,
      5,
    ),
    digashLevelMinimumAgeHours: clamp(
      value.digashLevelMinimumAgeHours,
      DEFAULT_STRUCTURE_SETTINGS.digashLevelMinimumAgeHours,
      0,
      1000,
    ),
    digashLevelHistoryBars: clamp(value.digashLevelHistoryBars, DEFAULT_STRUCTURE_SETTINGS.digashLevelHistoryBars, 100, 1000),
    trendlinePeriod: clamp(value.trendlinePeriod, DEFAULT_STRUCTURE_SETTINGS.trendlinePeriod, 10, 80),
    trendlineHistoryBars: clamp(value.trendlineHistoryBars, DEFAULT_STRUCTURE_SETTINGS.trendlineHistoryBars, 50, 1000),
  };
}

function hydrate() {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    settings = normalizeSettings(JSON.parse(raw) as Partial<StructureSettings>);
  } catch {
    settings = { ...DEFAULT_STRUCTURE_SETTINGS };
  }
}

hydrate();

export function getStructureSettings(): StructureSettings {
  return { ...settings };
}

export function updateStructureSettings(patch: Partial<StructureSettings>): StructureSettings {
  settings = normalizeSettings({ ...settings, ...patch });
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Keep updated in-memory settings if storage is unavailable.
    }
  }
  const snapshot = { ...settings };
  listeners.forEach((listener) => listener(snapshot));
  return snapshot;
}

export function resetStructureSettings(): StructureSettings {
  return updateStructureSettings(DEFAULT_STRUCTURE_SETTINGS);
}

export function subscribeStructureSettings(listener: (value: StructureSettings) => void): () => void {
  listeners.add(listener);
  listener({ ...settings });
  return () => { listeners.delete(listener); };
}
