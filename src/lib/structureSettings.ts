import type { StructureSettings } from "../types";

const STORAGE_KEY = "fowi.structure-settings.v1";

export const DEFAULT_STRUCTURE_SETTINGS: StructureSettings = {
  lookbackBars: 240,
  pivotLeftBars: 3,
  pivotRightBars: 3,
  toleranceAtr: 0.35,
  minimumTouches: 2,
  levelsPerSide: 4,
};

let settings: StructureSettings = { ...DEFAULT_STRUCTURE_SETTINGS };
const listeners = new Set<(value: StructureSettings) => void>();

function hydrate() {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<StructureSettings>;
    settings = {
      ...DEFAULT_STRUCTURE_SETTINGS,
      ...parsed,
      lookbackBars: Math.min(800, Math.max(80, Number(parsed.lookbackBars ?? 240))),
      pivotLeftBars: Math.min(8, Math.max(2, Number(parsed.pivotLeftBars ?? 3))),
      pivotRightBars: Math.min(8, Math.max(2, Number(parsed.pivotRightBars ?? 3))),
      toleranceAtr: Math.min(1.2, Math.max(0.1, Number(parsed.toleranceAtr ?? 0.35))),
      minimumTouches: Math.min(6, Math.max(2, Number(parsed.minimumTouches ?? 2))),
      levelsPerSide: Math.min(8, Math.max(1, Number(parsed.levelsPerSide ?? 4))),
    };
  } catch {
    settings = { ...DEFAULT_STRUCTURE_SETTINGS };
  }
}

hydrate();

export function getStructureSettings(): StructureSettings {
  return { ...settings };
}

export function updateStructureSettings(patch: Partial<StructureSettings>): StructureSettings {
  settings = {
    ...settings,
    ...patch,
  };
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