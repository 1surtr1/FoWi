import type {
  Candle,
  FormationEvent,
  FormationKind,
  FormationStats,
  Interval,
  StructureSnapshot,
  StructurePivot,
} from "../types";
import { getLatestActivePivot } from "./structure";

const STORAGE_KEY = "fowi.formation-events.v1";
const listeners = new Set<() => void>();
let events: FormationEvent[] = [];

function hydrate() {
  if (typeof window === "undefined" || events.length) return;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) events = JSON.parse(stored) as FormationEvent[];
  } catch {
    events = [];
  }
}

function persist() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(0, 300)));
  } catch {
    // Storage may be disabled or full; in-memory events remain available.
  }
}

function publish() {
  persist();
  listeners.forEach((listener) => listener());
}

function cloneStructure(structure: StructureSnapshot): StructureSnapshot {
  return {
    atr: structure.atr,
    support: structure.support.map((item) => ({ ...item })),
    resistance: structure.resistance.map((item) => ({ ...item })),
    rays: structure.rays?.map((item) => ({ ...item })),
    trendlines: structure.trendlines.map((item) => ({ ...item })),
    pivots: structure.pivots?.map((item) => ({ ...item })),
    updatedAt: structure.updatedAt,
    lastPrice: structure.lastPrice,
  };
}

function buildConfirmedEvent(args: {
  candles: Candle[];
  structure: StructureSnapshot;
  symbol: string;
  interval: Interval;
  kind: "Level breakout" | "Structure break";
  direction: "long" | "short";
  levelPrice: number;
  detectorVersion: string;
  description: string;
}): FormationEvent {
  const {
    candles,
    structure,
    symbol,
    interval,
    kind,
    direction,
    levelPrice,
    detectorVersion,
    description,
  } = args;
  const last = candles.at(-1)!;
  const entryPrice = last.close;
  const atr = Math.max(structure.atr, entryPrice * 0.0005);
  const stopDistance = Math.max(atr * 0.65, entryPrice * 0.0015);
  const invalidationPrice = direction === "long"
    ? Math.min(levelPrice - atr * 0.18, entryPrice - stopDistance)
    : Math.max(levelPrice + atr * 0.18, entryPrice + stopDistance);
  const targetPrice = direction === "long"
    ? entryPrice + Math.abs(entryPrice - invalidationPrice) * 2
    : entryPrice - Math.abs(invalidationPrice - entryPrice) * 2;
  const safeSymbol = symbol.toUpperCase();
  const slug = kind === "Level breakout" ? "level-breakout" : "structure-break";

  return {
    id: `${safeSymbol}-${interval}-${slug}-${last.time}-${Math.round(levelPrice * 1e6)}`,
    kind,
    symbol: safeSymbol,
    interval,
    exchange: "Binance USD-M",
    direction,
    detectedAt: Date.now(),
    triggerTime: last.time,
    levelPrice,
    entryPrice,
    invalidationPrice,
    targetPrice,
    riskReward: 2,
    status: "confirmed",
    detectorVersion,
    description,
    structureSnapshot: cloneStructure(structure),
    // Keep enough context to inspect the event on a full chart.
    sourceCandles: candles.slice(-240).map((candle) => ({ ...candle })),
  };
}

export function getFormationEvents(): FormationEvent[] {
  hydrate();
  return events;
}

export function subscribeFormationEvents(listener: () => void): () => void {
  hydrate();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function addFormationEvent(event: FormationEvent): boolean {
  hydrate();
  if (events.some((existing) => existing.id === event.id)) return false;
  events = [event, ...events].slice(0, 300);
  publish();
  return true;
}

export function clearFormationEvents() {
  events = [];
  publish();
}

export function updateFormationOutcome(
  symbol: string,
  interval: Interval,
  candle: Candle,
) {
  hydrate();
  let changed = false;
  events = events.map((event) => {
    if (
      event.symbol !== symbol ||
      event.interval !== interval ||
      event.status !== "confirmed" ||
      candle.time <= event.triggerTime
    ) return event;

    const targetTouched = event.direction === "long"
      ? candle.high >= event.targetPrice
      : candle.low <= event.targetPrice;
    const invalidationTouched = event.direction === "long"
      ? candle.low <= event.invalidationPrice
      : candle.high >= event.invalidationPrice;

    if (!targetTouched && !invalidationTouched) return event;

    const status = targetTouched && invalidationTouched
      ? "invalidated"
      : targetTouched
        ? "target_reached"
        : "invalidated";

    const outcomeR = status === "target_reached"
      ? event.riskReward
      : -1;
    changed = true;
    return { ...event, status, outcomeR, resolvedAt: candle.time };
  });
  if (changed) publish();
}

export function detectLevelBreakout(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
): FormationEvent | null {
  if (candles.length < 25) return null;
  const last = candles.at(-1)!;
  const previous = candles.at(-2)!;
  if (!last.closed) return null;

  const atr = Math.max(structure.atr, last.close * 0.0005);
  const buffer = atr * 0.12;
  const resistance = structure.resistance.find((level) =>
    previous.close <= level.price + buffer &&
    last.close > level.price + buffer,
  );
  const support = structure.support.find((level) =>
    previous.close >= level.price - buffer &&
    last.close < level.price - buffer,
  );
  const level = resistance ?? support;
  if (!level) return null;

  const direction = resistance ? "long" : "short";
  return buildConfirmedEvent({
    candles,
    structure,
    symbol,
    interval,
    kind: "Level breakout",
    direction,
    levelPrice: level.price,
    detectorVersion: "level-breakout/0.1.0",
    description: `Closed candle crossed an active ${level.side} pivot cluster (${level.touches} unbroken touches). Price-only 2R/1R outcome is tracked; no order is executed.`,
  });
}

export function detectStructureBreak(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
): FormationEvent | null {
  if (candles.length < 25) return null;
  const last = candles.at(-1)!;
  const previous = candles.at(-2)!;
  if (!last.closed) return null;

  const highPivot: StructurePivot | undefined = getLatestActivePivot(structure, "resistance");
  const lowPivot: StructurePivot | undefined = getLatestActivePivot(structure, "support");
  const buffer = Math.max(structure.atr * 0.08, last.close * 0.00015);

  const brokeHigh = Boolean(
    highPivot &&
    previous.close <= highPivot.price + buffer &&
    last.close > highPivot.price + buffer,
  );
  const brokeLow = Boolean(
    lowPivot &&
    previous.close >= lowPivot.price - buffer &&
    last.close < lowPivot.price - buffer,
  );

  if (!brokeHigh && !brokeLow) return null;
  const pivot = brokeHigh ? highPivot : lowPivot;
  if (!pivot) return null;

  const direction = brokeHigh ? "long" : "short";
  const label = brokeHigh ? "swing high" : "swing low";
  return buildConfirmedEvent({
    candles,
    structure,
    symbol,
    interval,
    kind: "Structure break",
    direction,
    levelPrice: pivot.price,
    detectorVersion: "structure-break/0.1.0",
    description: `Closed candle broke the latest active confirmed ${label} (${pivot.active ? "wick pivot" : "structure"}). This is a swing-structure break, separate from the multi-touch level-cluster detector.`,
  });
}

export function getFormationStats(rows: FormationEvent[]): FormationStats[] {
  const kinds: FormationKind[] = [
    "Level breakout",
    "Structure break",
    "Retest",
    "Trendline",
    "Consolidation",
    "Density reaction",
  ];
  return kinds.map((kind) => {
    const selected = rows.filter((row) => row.kind === kind);
    const wins = selected.filter((row) => row.status === "target_reached");
    const losses = selected.filter((row) => row.status === "invalidated");
    const resolved = [...wins, ...losses];
    const averageR = resolved.length
      ? resolved.reduce((sum, row) => sum + (row.outcomeR ?? 0), 0) / resolved.length
      : null;
    return {
      kind,
      total: selected.length,
      wins: wins.length,
      losses: losses.length,
      pending: selected.filter((row) => row.status === "confirmed").length,
      winRate: resolved.length ? wins.length / resolved.length : null,
      averageR,
    };
  });
}