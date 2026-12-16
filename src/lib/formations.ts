import type {
  Candle,
  FormationEvent,
  FormationKind,
  FormationStats,
  Interval,
  StructureSnapshot,
  StructurePivot,
} from "../types";
import type { DensityWall } from "./depthRadar";
import { getLatestActivePivot } from "./structure";
import { isFormationSymbolAllowed } from "./formationPolicy";
import {
  DIGASH_BREAKOUT_WATCH_TTL_BARS,
  evaluateDigashBreakoutLifecycle,
  getDigashBreakoutWatchExpiry,
  isValidDigashBreakoutLevelPair,
} from "./digashLevelBreakoutLifecycle";
import { evaluateDigashRetestLifecycle } from "./digashRetestFakeoutLifecycle";
import { evaluateDigashTrendlineBreak } from "./digashTrendlineBreakLifecycle";
import { getVwapDvaSessionStart } from "./vwapDva";

const STORAGE_KEY = "fowi.formation-events.v1";
const listeners = new Set<() => void>();
let events: FormationEvent[] = [];

function hydrate() {
  if (typeof window === "undefined" || events.length) return;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const previous = JSON.parse(stored) as FormationEvent[];
      const nowSeconds = Math.floor(Date.now() / 1000);
      events = previous.filter((event) =>
        isFormationSymbolAllowed(event.symbol) &&
        (event.kind !== "Level breakout" || event.detectorVersion === "level-breakout-pair/0.5.0")
      ).map((event) => {
        const lifecycleStage = event.lifecycleStage ?? (
          event.kind === "Level breakout" && event.isContextOnly ? "watch"
            : event.status === "forming" ? "candidate"
              : event.status === "confirmed" ? "confirmed"
              : event.status === "expired" ? "expired"
                : event.status === "invalidated" ? "invalidated" : "resolved"
        );
        if (event.kind !== "Level breakout" || !event.isContextOnly) {
          return { ...event, lifecycleStage };
        }
        if (!isValidDigashBreakoutLevelPair(event.levelPrices, event.direction, event.levelPrice)) {
          return {
            ...event, status: "invalidated" as const, lifecycleStage: "invalidated" as const,
            lifecycleDetail: "INVALID LEVEL PAIR · EVENT IGNORED",
            description: event.description + " Некорректная пара уровней: событие отключено.",
            resolvedAt: event.resolvedAt ?? event.triggerTime,
          };
        }
        const expiresAt = getDigashBreakoutWatchExpiry(event.triggerTime, event.interval);
        const terminal = ["completed", "failed", "expired", "invalidated"].includes(lifecycleStage);
        if (!terminal && nowSeconds >= expiresAt) {
          return {
            ...event, status: "expired" as const, lifecycleStage: "expired" as const,
            lifecycleDetail: "EXPIRED · WATCH TTL (" + DIGASH_BREAKOUT_WATCH_TTL_BARS + " BARS)",
            resolvedAt: event.resolvedAt ?? event.triggerTime + intervalSecondsFor(event.interval) * DIGASH_BREAKOUT_WATCH_TTL_BARS,
          };
        }
        return { ...event, lifecycleStage };
      });
      if (events.length !== previous.length || previous.some((event) => !event.lifecycleStage)
        || events.some((event, index) => event.status !== previous[index]?.status
          || event.lifecycleStage !== previous[index]?.lifecycleStage)) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(0, 300)));
      }
    }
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


function intervalSecondsFor(interval: Interval): number {
  const values: Record<Interval, number> = {
    "1m": 60, "3m": 180, "5m": 300, "15m": 900, "30m": 1800,
    "1h": 3600, "2h": 7200, "4h": 14400, "1d": 86400,
  };
  return values[interval];
}

function mergeEventCandles(event: FormationEvent, candle: Candle): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const item of event.sourceCandles ?? []) byTime.set(item.time, item);
  byTime.set(candle.time, candle);
  return [...byTime.values()].sort((a, b) => a.time - b.time).slice(-240);
}

function breakoutStageLabel(stage: string): string {
  const labels: Record<string, string> = {
    watch: "WATCH · LEVELS NOT CROSSED",
    triggered: "TRIGGERED · FIRST LEVEL CROSSED",
    progressing: "PROGRESSING · NEXT LEVELS IN PLAY",
    completed: "COMPLETED · ALL LEVELS CROSSED",
    retesting: "RETESTING · PRICE BACK INSIDE LEVEL BAND",
    failed: "FAILED · ORIGINAL SIDE RECLAIMED",
    expired: "EXPIRED",
  };
  return labels[stage] ?? stage.toUpperCase();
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
  kind: FormationKind;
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
  const slug = kind.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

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
    lifecycleStage: "confirmed",
    detectorVersion,
    description,
    structureSnapshot: cloneStructure(structure),
    // Keep enough context to inspect the event on a full chart.
    sourceCandles: candles.slice(-240).map((candle) => ({ ...candle })),
  };
}

export function getFormationEvents(): FormationEvent[] {
  hydrate();
  return events.filter((event) => isFormationSymbolAllowed(event.symbol));
}

export function subscribeFormationEvents(listener: () => void): () => void {
  hydrate();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function expireStaleBreakoutWatches(asOfSeconds: number) {
  let changed = false;
  events = events.map((existing) => {
    if (existing.kind !== "Level breakout" || !existing.isContextOnly
      || !["watch", "triggered", "progressing", "retesting"].includes(existing.lifecycleStage ?? "watch")
      || !["forming", "confirmed"].includes(existing.status)) return existing;
    if (!isValidDigashBreakoutLevelPair(existing.levelPrices, existing.direction, existing.levelPrice)) {
      changed = true;
      return {
        ...existing, status: "invalidated" as const, lifecycleStage: "invalidated" as const,
        lifecycleDetail: "INVALID LEVEL PAIR · EVENT IGNORED",
        resolvedAt: existing.resolvedAt ?? asOfSeconds,
      };
    }
    const expiresAt = getDigashBreakoutWatchExpiry(existing.triggerTime, existing.interval);
    if (asOfSeconds < expiresAt) return existing;
    changed = true;
    return {
      ...existing, status: "expired" as const, lifecycleStage: "expired" as const,
      lifecycleDetail: "EXPIRED · WATCH TTL (" + DIGASH_BREAKOUT_WATCH_TTL_BARS + " BARS)",
      resolvedAt: expiresAt,
    };
  });
  if (changed) publish();
}

export function addFormationEvent(event: FormationEvent): boolean {
  hydrate();
  if (!isFormationSymbolAllowed(event.symbol)) return false;
  if (event.kind === "Level breakout" && event.isContextOnly) {
    if (!isValidDigashBreakoutLevelPair(event.levelPrices, event.direction, event.levelPrice)) return false;
    expireStaleBreakoutWatches(event.triggerTime);
  }
  if (events.some((existing) => existing.id === event.id)) return false;
  if (
    event.kind === "Level breakout" && event.isContextOnly && event.status === "forming"
    && events.some((existing) =>
      existing.kind === "Level breakout" && existing.isContextOnly
      && existing.symbol === event.symbol && existing.interval === event.interval
      && ["watch", "triggered", "progressing", "retesting"].includes(existing.lifecycleStage ?? "watch")
      && existing.status !== "invalidated" && existing.status !== "expired"
    )
  ) return false;
  if (event.kind === "VWAP DVA" && event.vwapDva) {
    const duplicateActiveSetup = events.some((existing) =>
      existing.kind === "VWAP DVA" && existing.vwapDva
      && existing.symbol === event.symbol
      && existing.interval === event.interval
      && existing.vwapDva.sessionStartTime === event.vwapDva!.sessionStartTime
      && existing.vwapDva.setup === event.vwapDva!.setup
      && (existing.status === "forming" || existing.status === "confirmed")
    );
    if (duplicateActiveSetup) return false;
  }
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
  if (!isFormationSymbolAllowed(symbol)) return;
  let changed = false;
  const seconds = intervalSecondsFor(interval);
  const closeTime = candle.time + seconds;

  events = events.map((event) => {
    if (event.symbol !== symbol || event.interval !== interval) return event;

    // Public Digash breakout alerts are stateful: first crossing is the trigger,
    // further levels are progression, and a return to the original side is failure.
    if (
      event.kind === "Level breakout" &&
      event.isContextOnly &&
      (event.status === "forming" || event.status === "confirmed")
    ) {
      if (candle.time < event.triggerTime || !candle.closed) return event;
      const history = mergeEventCandles(event, candle);
      if (!isValidDigashBreakoutLevelPair(event.levelPrices, event.direction, event.levelPrice)) {
        changed = true;
        return {
          ...event, status: "invalidated" as const, lifecycleStage: "invalidated" as const,
          lifecycleDetail: "INVALID LEVEL PAIR · EVENT IGNORED",
          description: event.description + " Некорректная пара уровней: событие отключено.",
          resolvedAt: candle.time,
        };
      }
      const levels = event.levelPrices;
      const expiresAt = getDigashBreakoutWatchExpiry(event.triggerTime, interval);
      const lifecycle = evaluateDigashBreakoutLifecycle({
        direction: event.direction,
        levels,
        issuedAt: event.triggerTime,
        expiresAt,
        candles: history,
        intervalSeconds: seconds,
        asOf: closeTime,
      });
      const status = lifecycle.stage === "failed" ? "invalidated"
        : lifecycle.stage === "expired" ? "expired"
          : lifecycle.stage === "watch" ? "forming" : "confirmed";
      const terminal = lifecycle.stage === "failed" || lifecycle.stage === "expired";
      changed = true;
      return {
        ...event,
        status,
        lifecycleStage: lifecycle.stage,
        lifecycleDetail: lifecycle.stage === "expired"
          ? "EXPIRED · WATCH TTL (" + DIGASH_BREAKOUT_WATCH_TTL_BARS + " BARS)"
          : breakoutStageLabel(lifecycle.stage) +
            ` · ${lifecycle.crossedLevels.length}/${lifecycle.levels.length} LEVELS · CLOSE ${lifecycle.closeAcceptance}`,
        sourceCandles: history,
        resolvedAt: lifecycle.stage === "expired"
          ? lifecycle.expiredAt ?? candle.time
          : terminal ? candle.time : event.resolvedAt,
        description: lifecycle.stage === "failed"
          ? event.description + ` Сетап провален: ${lifecycle.failureReason === "same-candle-wick-rejection" ? "прокол был отвергнут той же свечой" : "цена вернулась на исходную сторону"}.`
          : event.description,
      };
    }

    if (
      event.kind === "VWAP DVA" && event.vwapDva
      && (event.status === "forming" || event.status === "confirmed")
    ) {
      if (!candle.closed || candle.time <= event.triggerTime) return event;
      const history = mergeEventCandles(event, candle);
      if (getVwapDvaSessionStart(candle.time) !== event.vwapDva.sessionStartTime) {
        changed = true;
        return {
          ...event,
          status: "expired" as const,
          lifecycleStage: "expired" as const,
          lifecycleDetail: "DVA SESSION ENDED",
          sourceCandles: history,
          resolvedAt: candle.time,
          description: event.description + " Сессия завершилась; сценарий снят.",
        };
      }
      const targetTouched = event.targetPrice !== undefined && (event.direction === "long"
        ? candle.high >= event.targetPrice
        : candle.low <= event.targetPrice);
      const invalidationTouched = event.invalidationPrice !== undefined && (event.direction === "long"
        ? candle.low <= event.invalidationPrice
        : candle.high >= event.invalidationPrice);
      if (!targetTouched && !invalidationTouched) {
        if (history.length === event.sourceCandles.length) return event;
        changed = true;
        return { ...event, sourceCandles: history };
      }
      // Conservative same-candle rule: when target and stop are both touched,
      // treat the outcome as invalidated because intrabar order is unknown.
      const status = targetTouched && !invalidationTouched ? "target_reached" as const : "invalidated" as const;
      changed = true;
      return {
        ...event,
        status,
        lifecycleStage: status === "target_reached" ? "completed" as const : "failed" as const,
        lifecycleDetail: status === "target_reached" ? "DVA TARGET REACHED" : "DVA INVALIDATED",
        sourceCandles: history,
        outcomeR: status === "target_reached" ? event.riskReward : -1,
        resolvedAt: candle.time,
      };
    }

    // MSS is not an entry on the structure-break candle. Keep it as a watch
    // until the first retest holds; the horizontal Retest detector remains a
    // separate event for ordinary level breakouts.
    if (
      event.kind === "MSS" && event.structureBreakMode === "mss" && event.isContextOnly
      && event.status === "forming" && candle.closed && closeTime > (event.breakoutCloseTime ?? event.triggerTime)
    ) {
      const history = mergeEventCandles(event, candle);
      const lifecycle = evaluateDigashRetestLifecycle({
        direction: event.direction,
        level: event.levelPrice,
        breakoutAt: event.breakoutCloseTime ?? event.triggerTime + seconds,
        breakoutClose: event.sourceCandles.find((item) => item.time === event.triggerTime)?.close ?? event.entryPrice,
        zoneLow: event.retestZoneLow ?? event.levelPrice - Math.max(event.structureSnapshot.atr * 0.24, event.levelPrice * 0.0004),
        zoneHigh: event.retestZoneHigh ?? event.levelPrice + Math.max(event.structureSnapshot.atr * 0.24, event.levelPrice * 0.0004),
        candles: history,
        intervalSeconds: seconds,
        asOf: closeTime,
      });
      if (lifecycle.stage === "failed") {
        changed = true;
        return {
          ...event,
          status: "invalidated",
          lifecycleStage: "failed",
          lifecycleDetail: "MSS FAILED · FIRST RETEST LOST THE BROKEN LEVEL",
          sourceCandles: history,
          resolvedAt: candle.time,
          description: event.description + " Первый ретест не удержал сломанный уровень; MSS-сценарий снят.",
        };
      }
      if (lifecycle.stage === "confirmed" && lifecycle.confirmedAt === closeTime) {
        const retestCandles = history.filter((item) => lifecycle.firstTouchAt === undefined || item.time >= lifecycle.firstTouchAt);
        const baseLow = Math.min(...retestCandles.map((item) => item.low), candle.low);
        const baseHigh = Math.max(...retestCandles.map((item) => item.high), candle.high);
        const atr = Math.max(event.structureSnapshot.atr, candle.close * 0.0005);
        const stopBuffer = Math.max(atr * 0.12, event.levelPrice * 0.00035);
        const invalidationPrice = event.direction === "long"
          ? Math.min(baseLow, (event.retestZoneLow ?? event.levelPrice)) - stopBuffer
          : Math.max(baseHigh, (event.retestZoneHigh ?? event.levelPrice)) + stopBuffer;
        const risk = Math.abs(candle.close - invalidationPrice);
        if (!(risk > 0)) return event;
        const targetCandidates = (event.direction === "long"
          ? event.structureSnapshot.resistance
          : event.structureSnapshot.support)
          .filter((level) => event.direction === "long" ? level.price > candle.close : level.price < candle.close)
          .sort((a, b) => Math.abs(a.price - candle.close) - Math.abs(b.price - candle.close));
        const structuralTarget = targetCandidates[0]?.price;
        const targetPrice = structuralTarget ?? (event.direction === "long" ? candle.close + risk * 2 : candle.close - risk * 2);
        const riskReward = Math.abs(targetPrice - candle.close) / risk;
        const eligible = Number.isFinite(riskReward) && riskReward >= 1.35;
        changed = true;
        return {
          ...event,
          triggerTime: candle.time,
          detectedAt: Date.now(),
          entryPrice: candle.close,
          invalidationPrice,
          targetPrice,
          riskReward,
          targetReason: structuralTarget === undefined ? "расчётная цель 2R после ретеста" : "ближайший встречный структурный уровень после ретеста",
          isContextOnly: !eligible,
          status: "confirmed",
          lifecycleStage: "confirmed",
          lifecycleDetail: eligible ? "MSS · FIRST RETEST HELD · ENTRY CANDIDATE" : "MSS · RETEST HELD · R/R FILTER",
          sourceCandles: history,
          description: event.description + (eligible
            ? " Первый ретест удержан закрытием; только теперь формация превращается в торгового кандидата. Стоп установлен за локальную проторговку, цель — ближайшая встречная структура."
            : " Первый ретест удержан, но ожидаемое соотношение риск/прибыль ниже 1.35R; событие оставлено как контекст, без торгового кандидата."),
        };
      }
      changed = true;
      return {
        ...event,
        lifecycleStage: lifecycle.stage === "touched" ? "touched" : "waiting-for-retest",
        lifecycleDetail: lifecycle.stage === "touched" ? "MSS · FIRST RETEST TOUCHED · WAITING FOR REJECTION" : "MSS · WAITING FOR FIRST RETEST",
        sourceCandles: history,
      };
    }

    if (
      event.kind === "Trendline break" && event.trendlineBreakModel
      && event.status === "confirmed" && candle.closed && closeTime > event.triggerTime
    ) {
      const history = mergeEventCandles(event, candle);
      const model = event.trendlineBreakModel;
      const lifecycle = evaluateDigashTrendlineBreak({
        side: model.side,
        anchors: model.anchors,
        anchorSource: model.anchorSource,
        period: model.period,
        anchorTolerance: model.anchorTolerance,
        breakTolerance: model.breakTolerance,
        issuedAt: model.issuedAt,
        confirmationMode: "first-close",
        candles: history,
        intervalSeconds: seconds,
        asOf: closeTime,
      });
      if (lifecycle.stage === "failed") {
        changed = true;
        return {
          ...event,
          status: "invalidated",
          lifecycleStage: "failed",
          lifecycleDetail: "TRENDLINE BREAK FAILED · ORIGINAL SIDE RECLAIMED",
          sourceCandles: history,
          resolvedAt: candle.time,
          description: event.description + " Слом потерял силу: закрытие вернулось на исходную сторону наклонной; сценарий аннулирован.",
        };
      }
      changed = true;
      return {
        ...event,
        lifecycleStage: lifecycle.stage,
        lifecycleDetail: lifecycle.retestedAt !== undefined
          ? "TRENDLINE BREAK · RETESTING FROM NEW SIDE"
          : "TRENDLINE BREAK · CONFIRMED",
        sourceCandles: history,
      };
    }

    if (
      candle.time <= event.triggerTime ||
      event.status !== "confirmed" ||
      event.isContextOnly ||
      event.targetPrice === undefined ||
      event.invalidationPrice === undefined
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
    return {
      ...event,
      status,
      lifecycleStage: status === "target_reached" ? "resolved" : "invalidated",
      lifecycleDetail: status === "target_reached" ? "TARGET REACHED" : "INVALIDATED",
      outcomeR,
      resolvedAt: candle.time,
    };
  });
  if (changed) publish();
}

export { detectLevelBreakout } from "./formationDetectors";

export function detectStructureBreak(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
): FormationEvent | null {
  if (!isFormationSymbolAllowed(symbol)) return null;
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

export function detectRetest(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
): FormationEvent | null {
  if (!isFormationSymbolAllowed(symbol)) return null;
  if (candles.length < 25) return null;
  const last = candles.at(-1)!;
  const previous = candles.at(-2)!;
  if (!last.closed) return null;

  const atr = Math.max(structure.atr, last.close * 0.0005);
  const buffer = Math.max(atr * 0.2, last.close * 0.0002);
  // A pivot is expected to be marked inactive after a breakout wick.
  // Keep recent inactive pivots here: they are exactly the levels price may retest.
  const retestCutoff = candles.at(-30)?.time ?? 0;
  const pivots = (structure.pivots ?? []).filter((pivot) => pivot.time >= retestCutoff);

  // A retest is a post-break return to the broken pivot, followed by a close
  // back in the breakout direction. A mere touch without prior displacement
  // is deliberately not labelled as a retest.
  const candidates: Array<{ pivot: StructurePivot; direction: "long" | "short"; description: string }> = [];
  for (const pivot of pivots) {
    if (pivot.side === "resistance") {
      const brokeAbove = previous.close > pivot.price + buffer;
      const touchedFromAbove = last.low <= pivot.price + buffer;
      const reclaimed = last.close > pivot.price + buffer * 0.15 && last.close >= last.open;
      if (brokeAbove && touchedFromAbove && reclaimed) candidates.push({
        pivot,
        direction: "long",
        description: "Price broke above a confirmed swing high, returned to test the former resistance and closed back above it.",
      });
    } else {
      const brokeBelow = previous.close < pivot.price - buffer;
      const touchedFromBelow = last.high >= pivot.price - buffer;
      const rejected = last.close < pivot.price - buffer * 0.15 && last.close <= last.open;
      if (brokeBelow && touchedFromBelow && rejected) candidates.push({
        pivot,
        direction: "short",
        description: "Price broke below a confirmed swing low, retested the former support from underneath and closed back below it.",
      });
    }
  }

  const selected = candidates.sort((a, b) => Math.abs(last.close - a.pivot.price) - Math.abs(last.close - b.pivot.price))[0];
  if (!selected) return null;
  return buildConfirmedEvent({
    candles, structure, symbol, interval,
    kind: "Retest",
    direction: selected.direction,
    levelPrice: selected.pivot.price,
    detectorVersion: "retest/0.1.0",
    description: selected.description,
  });
}

export function detectTrendlineReaction(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
): FormationEvent | null {
  if (!isFormationSymbolAllowed(symbol)) return null;
  if (candles.length < 30) return null;
  const last = candles.at(-1)!;
  if (!last.closed) return null;
  const atr = Math.max(structure.atr, last.close * 0.0005);
  const buffer = atr * 0.22;
  const candidates: Array<{ linePrice: number; direction: "long" | "short"; score: number; description: string }> = [];

  for (const line of structure.trendlines) {
    const duration = line.endTime - line.startTime;
    if (duration <= 0 || line.touches < 2) continue;
    const slope = (line.endPrice - line.startPrice) / duration;
    const linePrice = line.endPrice + slope * (last.time - line.endTime);
    if (!Number.isFinite(linePrice) || linePrice <= 0) continue;

    if (line.side === "lower") {
      const touched = last.low <= linePrice + buffer;
      const rejected = last.close >= linePrice + buffer * 0.12 && last.close > last.open;
      if (touched && rejected) candidates.push({
        linePrice, direction: "long", score: Math.abs(last.close - linePrice),
        description: `Price tested the rising support trendline (${line.touches} confirmed swing points) and closed back above it.`,
      });
    } else {
      const touched = last.high >= linePrice - buffer;
      const rejected = last.close <= linePrice - buffer * 0.12 && last.close < last.open;
      if (touched && rejected) candidates.push({
        linePrice, direction: "short", score: Math.abs(last.close - linePrice),
        description: `Price tested the falling resistance trendline (${line.touches} confirmed swing points) and closed back below it.`,
      });
    }
  }

  const selected = candidates.sort((a, b) => a.score - b.score)[0];
  if (!selected) return null;
  return buildConfirmedEvent({
    candles, structure, symbol, interval,
    kind: "Trendline",
    direction: selected.direction,
    levelPrice: selected.linePrice,
    detectorVersion: "trendline-reaction/0.1.0",
    description: selected.description,
  });
}

export function detectConsolidationBreakout(
  candles: Candle[],
  structure: StructureSnapshot,
  symbol: string,
  interval: Interval,
): FormationEvent | null {
  if (!isFormationSymbolAllowed(symbol)) return null;
  const windowSize = 24;
  if (candles.length < windowSize + 2) return null;
  const last = candles.at(-1)!;
  if (!last.closed) return null;
  const range = candles.slice(-(windowSize + 1), -1);
  const previous = candles.at(-2)!;
  const rangeHigh = Math.max(...range.map((candle) => candle.high));
  const rangeLow = Math.min(...range.map((candle) => candle.low));
  const atr = Math.max(structure.atr, last.close * 0.0005);
  const height = rangeHigh - rangeLow;
  // Require a compact range rather than naming any pause a consolidation.
  if (!(height > 0) || height > atr * 4.5) return null;
  const averageVolume = range.reduce((sum, candle) => sum + candle.volume, 0) / range.length;
  const averageTrades = range.reduce((sum, candle) => sum + candle.trades, 0) / range.length;
  const volumeExpansion = averageVolume > 0 && last.volume >= averageVolume * 1.15;
  const tradeExpansion = averageTrades > 0 && last.trades >= averageTrades * 1.15;
  if (!volumeExpansion && !tradeExpansion) return null;
  const buffer = Math.max(atr * 0.1, last.close * 0.00015);

  if (previous.close <= rangeHigh + buffer && last.close > rangeHigh + buffer) {
    return buildConfirmedEvent({
      candles, structure, symbol, interval,
      kind: "Consolidation",
      direction: "long",
      levelPrice: rangeHigh,
      detectorVersion: "consolidation-breakout/0.1.0",
      description: `Closed candle broke the top of a ${windowSize}-bar range measuring ${(height / atr).toFixed(1)} ATR, with expanding volume or trade count.`,
    });
  }
  if (previous.close >= rangeLow - buffer && last.close < rangeLow - buffer) {
    return buildConfirmedEvent({
      candles, structure, symbol, interval,
      kind: "Consolidation",
      direction: "short",
      levelPrice: rangeLow,
      detectorVersion: "consolidation-breakout/0.1.0",
      description: `Closed candle broke the bottom of a ${windowSize}-bar range measuring ${(height / atr).toFixed(1)} ATR, with expanding volume or trade count.`,
    });
  }
  return null;
}

export function detectDensityReaction(
  candles: Candle[],
  structure: StructureSnapshot,
  walls: DensityWall[],
  symbol: string,
  interval: Interval,
): FormationEvent | null {
  if (!isFormationSymbolAllowed(symbol)) return null;
  if (candles.length < 25 || !walls.length) return null;
  const last = candles.at(-1)!;
  if (!last.closed) return null;
  const atr = Math.max(structure.atr, last.close * 0.0005);
  const proximity = atr * 0.3;
  const candidates: Array<{ wall: DensityWall; direction: "long" | "short" }> = [];
  for (const wall of walls) {
    if (wall.symbol !== symbol.toUpperCase() || wall.notionalUsd < 100_000 || wall.observedForMs < 5_000 || wall.distancePct > 0.6) continue;
    if (wall.side === "buy") {
      const approachedFromAbove = last.open >= wall.price - proximity;
      const touched = last.low <= wall.price + proximity;
      const bounced = last.close >= wall.price + proximity * 0.35 && last.close > last.open;
      if (approachedFromAbove && touched && bounced) candidates.push({ wall, direction: "long" });
    } else {
      const approachedFromBelow = last.open <= wall.price + proximity;
      const touched = last.high >= wall.price - proximity;
      const rejected = last.close <= wall.price - proximity * 0.35 && last.close < last.open;
      if (approachedFromBelow && touched && rejected) candidates.push({ wall, direction: "short" });
    }
  }
  const selected = candidates.sort((a, b) => b.wall.notionalUsd - a.wall.notionalUsd)[0];
  if (!selected) return null;
  const amount = selected.wall.notionalUsd >= 1_000_000
    ? `$${(selected.wall.notionalUsd / 1_000_000).toFixed(2)}M`
    : `$${Math.round(selected.wall.notionalUsd / 1_000)}K`;
  const ageSeconds = Math.max(1, Math.round(selected.wall.observedForMs / 1000));
  return buildConfirmedEvent({
    candles, structure, symbol, interval,
    kind: "Density reaction",
    direction: selected.direction,
    levelPrice: selected.wall.price,
    detectorVersion: "density-reaction/0.1.0",
    description: `Price reacted to a ${selected.wall.side.toUpperCase()} liquidity wall of approximately ${amount}, observed in Binance top-20 depth for ${ageSeconds}s. Age is measured from FoWi's first observation, not exchange queue time.`,
  });
}

export function getFormationStats(rows: FormationEvent[]): FormationStats[] {
  const kinds: FormationKind[] = [
    "Level breakout",
    "VWAP DVA",
    "Level bounce",
    "Level fakeout",
    "Retest",
    "Structure break",
    "MSS",
    "BOS",
    "Market structure",
    "Trendline",
    "Trendline break",
    "Consolidation",
    "Density reaction",
    "Volume splash",
    "Falling knife",
    "Limit order bounce",
    "Impulse",
  ];
  return kinds.map((kind) => {
    const selected = rows.filter((row) => row.kind === kind);
    const contextAlerts = selected.filter((row) => row.isContextOnly).length;
    const tradeEvents = selected.filter((row) => !row.isContextOnly);
    const wins = tradeEvents.filter((row) => row.status === "target_reached");
    const losses = tradeEvents.filter((row) => row.status === "invalidated");
    const resolved = [...wins, ...losses];
    const averageR = resolved.length
      ? resolved.reduce((sum, row) => sum + (row.outcomeR ?? 0), 0) / resolved.length
      : null;
    return {
      kind,
      total: tradeEvents.length,
      wins: wins.length,
      losses: losses.length,
      pending: tradeEvents.filter((row) => row.status === "confirmed").length,
      contextAlerts,
      winRate: resolved.length ? wins.length / resolved.length : null,
      averageR,
    };
  });
}