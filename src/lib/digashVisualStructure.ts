import type { Candle, StructureLevel, StructureSettings, TrendLine } from "../types";

/**
 * Recreates the local chart-level calculation found in Digash's bundled
 * Angular client. This is a chart-visual layer only; it is deliberately not
 * used by FoWi's trade detectors or ATR-based structural snapshot.
 */
export function calculateDigashVisualLevels(
  candles: Candle[],
  settings: StructureSettings,
  nowMs = Date.now(),
): StructureLevel[] {
  const history = candles.filter((candle) => candle.closed);
  const period = Math.max(2, Math.round(settings.digashLevelPeriod));
  if (history.length <= period + 1) return [];

  const highs: Array<{ index: number; time: number; price: number; side: "resistance"; touches: number }> = [];
  const lows: Array<{ index: number; time: number; price: number; side: "support"; touches: number }> = [];

  // Digash's local helper scans to the penultimate bar; the right-hand
  // window is naturally shorter near the chart edge, matching its behaviour.
  for (let index = period; index < history.length - 1; index += 1) {
    const current = history[index];
    const left = history.slice(index - period, index);
    const right = history.slice(index + 1, index + period + 1);
    const isHigh = left.every((item) => current.high >= item.high)
      && right.every((item) => current.high >= item.high);
    const isLow = left.every((item) => current.low <= item.low)
      && right.every((item) => current.low <= item.low);

    if (isHigh && !history.slice(index + 1).some((item) => item.high > current.high)) {
      highs.push({ index, time: current.time, price: current.high, side: "resistance", touches: 0 });
    }
    if (isLow && !history.slice(index + 1).some((item) => item.low < current.low)) {
      lows.push({ index, time: current.time, price: current.low, side: "support", touches: 0 });
    }
  }

  // Digash counts pairwise proximity across the combined high/low pivot list.
  // Each pivot remains at its exact wick price; prices are not averaged.
  const pivots = [...highs, ...lows];
  const tolerancePercent = Math.max(0, settings.digashLevelTolerancePercent);
  for (let first = 0; first < pivots.length; first += 1) {
    for (let second = first + 1; second < pivots.length; second += 1) {
      const firstPrice = pivots[first].price;
      const secondPrice = pivots[second].price;
      const midpoint = (firstPrice + secondPrice) / 2;
      if (midpoint > 0 && Math.abs(firstPrice - secondPrice) <= midpoint * tolerancePercent / 100) {
        pivots[first].touches += 1;
        // The source client copies the incremented first count to the second pivot.
        pivots[second].touches = pivots[first].touches;
      }
    }
  }

  const last = history.at(-1);
  if (!last || last.close <= 0) return [];
  const minTouchCount = Math.max(0, Math.round(settings.digashLevelMinimumTouches));
  const minimumAgeMinutes = Math.max(0, settings.digashLevelMinimumAgeHours) * 60;
  const seenPrices = new Set<string>();
  // The client reverses and removes duplicate exact prices before applying
  // touch-count and age filters.
  const deduplicated = pivots.slice().reverse().filter((pivot) => {
    const key = String(pivot.price);
    if (seenPrices.has(key)) return false;
    seenPrices.add(key);
    return true;
  });
  const ordered = deduplicated
    .filter((pivot) => pivot.touches >= minTouchCount)
    .filter((pivot) => Math.floor((nowMs - pivot.time * 1000) / 60_000) > minimumAgeMinutes);

  return ordered.map((pivot) => ({
    id: `digash-${pivot.side}-${pivot.time}-${pivot.price.toPrecision(12)}`,
    price: pivot.price,
    side: pivot.side,
    touches: pivot.touches,
    strength: Math.max(1, pivot.touches),
    lastTouchTime: pivot.time,
    distancePercent: ((pivot.price - last.close) / last.close) * 100,
    rayStartTime: pivot.time,
    rayStartPrice: pivot.price,
    rayEndTime: last.time,
  }));
}

interface TrendPivot {
  index: number;
  time: number;
  price: number;
}

export const DIGASH_TRENDLINE_TOLERANCE_PERCENT: Readonly<Record<string, number>> = {
  "1m": 0.05,
  "5m": 0.075,
  "15m": 0.1,
  "1h": 0.2,
  "4h": 0.4,
  "1d": 0.6,
};

/**
 * Recreates Digash's local three-pivot trendline builder. It only uses closed
 * bars and emits a line after three confirmed, correctly ordered pivots pass
 * a full-path wick validation. The returned line is extended to the latest
 * closed candle. This replaces the previous two-pivot visual approximation.
 */
export function calculateDigashTrendLines(
  candles: Candle[],
  interval: string,
  period = 20,
): TrendLine[] {
  const history = candles.filter((candle) => candle.closed);
  const pivotRadius = Math.max(2, Math.round(period));
  if (history.length <= pivotRadius + 1) return [];

  const tolerancePercent = DIGASH_TRENDLINE_TOLERANCE_PERCENT[interval] ?? 0.1;
  const highs: TrendPivot[] = [];
  const lows: TrendPivot[] = [];

  for (let index = pivotRadius; index < history.length - 1; index += 1) {
    const current = history[index];
    const left = history.slice(index - pivotRadius, index);
    const right = history.slice(index + 1, index + pivotRadius + 1);
    if (left.every((item) => current.high > item.high)
      && right.every((item) => current.high > item.high)) {
      highs.push({ index, time: current.time, price: current.high });
    }
    if (left.every((item) => current.low < item.low)
      && right.every((item) => current.low < item.low)) {
      lows.push({ index, time: current.time, price: current.low });
    }
  }

  const result: TrendLine[] = [];
  // Digash processes the lower candidates first and reserves anchor times globally.
  const usedAnchorTimes = new Set<number>();
  for (const side of ["lower", "upper"] as const) {
    const pivots = side === "lower" ? lows : highs;

    // Match the source client's chronological greedy selection: use the first
    // valid triple whose three anchor pivots have not already been consumed.
    for (let first = 0; first < pivots.length - 2; first += 1) {
      // The bundled client advances the third (latest) pivot first, then
      // tests every earlier middle pivot for that candidate.
      for (let lastPivot = first + 2; lastPivot < pivots.length; lastPivot += 1) {
        for (let middle = first + 1; middle < lastPivot; middle += 1) {
          const a = pivots[first];
          const b = pivots[middle];
          const c = pivots[lastPivot];
          if (usedAnchorTimes.has(a.time) || usedAnchorTimes.has(b.time) || usedAnchorTimes.has(c.time)) continue;

          const ordered = side === "lower"
            ? a.price <= b.price && b.price <= c.price
            : a.price >= b.price && b.price >= c.price;
          if (!ordered) continue;

          const spanBars = c.index - a.index;
          if (spanBars <= 0) continue;
          const slopePerBar = (c.price - a.price) / spanBars;
          const projectedAtMiddle = a.price + slopePerBar * (b.index - a.index);
          const middleCandle = history[b.index];
          const middleReference = side === "lower" ? middleCandle.low : middleCandle.high;
          const middleTolerance = middleReference * tolerancePercent / 100;
          if (Math.abs(b.price - projectedAtMiddle) >= middleTolerance) continue;

          let pathValid = true;
          for (let index = a.index + 1; index < history.length; index += 1) {
            const candle = history[index];
            const projected = a.price + slopePerBar * (index - a.index);
            const reference = side === "lower" ? candle.low : candle.high;
            const tolerance = reference * tolerancePercent / 100;
            const pierced = side === "lower"
              ? candle.low < projected - tolerance
              : candle.high > projected + tolerance;
            if (pierced) {
              pathValid = false;
              break;
            }
          }
          if (!pathValid) continue;

          const lastCandle = history.at(-1)!;
          const endPrice = a.price + slopePerBar * (history.length - 1 - a.index);
          result.push({
            id: `digash-${side}-${a.time}-${b.time}-${c.time}`,
            side,
            startTime: a.time,
            startPrice: a.price,
            endTime: lastCandle.time,
            endPrice,
            touches: 3,
          });
          usedAnchorTimes.add(a.time);
          usedAnchorTimes.add(b.time);
          usedAnchorTimes.add(c.time);
        }
      }
    }
  }

  return result;
}
