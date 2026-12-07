import type { Interval, StructureSnapshot } from "../types";

const snapshots = new Map<string, StructureSnapshot>();
const listeners = new Set<() => void>();

function keyOf(symbol: string, interval: Interval) {
  return symbol.toUpperCase() + ":" + interval;
}

export function publishStructure(symbol: string, interval: Interval, snapshot: StructureSnapshot) {
  snapshots.set(keyOf(symbol, interval), snapshot);
  listeners.forEach((listener) => listener());
}

export function getStructureSnapshots() {
  return [...snapshots.entries()].map(([key, snapshot]) => ({ key, snapshot }));
}

export function subscribeStructures(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}