import type {
  Candle,
  StructureLevel,
  StructureSnapshot,
  TrendLine,
  StructureSettings,
  StructurePivot,
} from "../types";
import { DEFAULT_STRUCTURE_SETTINGS } from "./structureSettings";

interface IndexedPivot extends StructurePivot {
  index: number;
}

function averageTrueRange(candles: Candle[], period = 14): number {
  if (candles.length < 2) return candles.at(-1)?.close ? candles.at(-1)!.close * 0.002 : 0;
  const recent = candles.slice(-period - 1);
  const ranges = recent.slice(1).map((candle, index) => {
    const previousClose = recent[index].close;
    return Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    );
  });
  const average = ranges.reduce((sum, value) => sum + value, 0) / Math.max(ranges.length, 1);
  return average || (candles.at(-1)?.close ?? 1) * 0.001;
}

function findPivots(candles: Candle[], left = 3, right = 3): IndexedPivot[] {
  const pivots: IndexedPivot[] = [];
  for (let index = left; index < candles.length - right; index += 1) {
    const current = candles[index];
    let isHigh = true;
    let isLow = true;

    for (let offset = 1; offset <= left; offset += 1) {
      if (candles[index - offset].high >= current.high) isHigh = false;
      if (candles[index - offset].low <= current.low) isLow = false;
    }
    for (let offset = 1; offset <= right; offset += 1) {
      if (candles[index + offset].high > current.high) isHigh = false;
      if (candles[index + offset].low < current.low) isLow = false;
    }

    if (isHigh) {
      pivots.push({
        index,
        time: current.time,
        price: current.high,
        side: "resistance",
        active: true,
      });
    }
    if (isLow) {
      pivots.push({
        index,
        time: current.time,
        price: current.low,
        side: "support",
        active: true,
      });
    }
  }
  return pivots;
}

function markPivotValidity(pivots: IndexedPivot[], candles: Candle[]): IndexedPivot[] {
  return pivots.map((pivot) => {
    let active = true;
    for (let index = pivot.index + 1; index < candles.length; index += 1) {
      const candle = candles[index];
      const invalidated = pivot.side === "resistance"
        ? candle.high > pivot.price
        : candle.low < pivot.price;
      if (invalidated) {
        active = false;
        break;
      }
    }
    return { ...pivot, active };
  });
}

function clusterPivots(
  pivots: IndexedPivot[],
  side: "support" | "resistance",
  price: number,
  tolerance: number,
  minimumTouches: number,
  candles: Candle[],
): StructureLevel[] {
  const clusters: Array<{
    sum: number;
    count: number;
    pivots: IndexedPivot[];
  }> = [];

  const orderedPivots = pivots
    .filter((item) => item.side === side && item.active)
    .sort((a, b) => a.price - b.price);

  for (const pivot of orderedPivots) {
    const existing = clusters.find((cluster) =>
      Math.abs(cluster.sum / cluster.count - pivot.price) <= tolerance,
    );
    if (existing) {
      existing.sum += pivot.price;
      existing.count += 1;
      existing.pivots.push(pivot);
    } else {
      clusters.push({
        sum: pivot.price,
        count: 1,
        pivots: [pivot],
      });
    }

    clusters.sort((a, b) => a.sum / a.count - b.sum / b.count);
    for (let index = 0; index < clusters.length - 1;) {
      const left = clusters[index];
      const right = clusters[index + 1];
      const leftMean = left.sum / left.count;
      const rightMean = right.sum / right.count;
      if (rightMean - leftMean <= tolerance) {
        left.sum += right.sum;
        left.count += right.count;
        left.pivots.push(...right.pivots);
        clusters.splice(index + 1, 1);
      } else {
        index += 1;
      }
    }
  }

  return clusters
    .filter((cluster) => cluster.count >= minimumTouches)
    .map((cluster) => {
      const anchor = cluster.pivots.reduce((latest, pivot) =>
        pivot.time > latest.time ? pivot : latest,
      );
      // The ray sits on the exact wick extreme of the latest still-valid pivot,
      // not on the average of all touches in the cluster.
      const levelPrice = anchor.price;
      const distancePercent = ((levelPrice - price) / price) * 100;
      const referenceTime = candles.at(-1)?.time ?? anchor.time;
      const age = Math.max(0, (referenceTime - anchor.time) / 86400);
      const freshness = Math.max(0, 1 - age / 30);
      const strength = cluster.count * 0.72 + freshness * 0.8;
      return {
        id: `${side}-${anchor.time}-${Math.round(levelPrice / tolerance)}`,
        price: levelPrice,
        side,
        touches: cluster.count,
        strength,
        lastTouchTime: anchor.time,
        distancePercent,
        rayStartTime: anchor.time,
        rayStartPrice: levelPrice,
        rayEndTime: candles.at(-1)?.time ?? anchor.time,
      };
    });
}

function buildActiveRays(
  pivots: IndexedPivot[],
  supportClusters: StructureLevel[],
  resistanceClusters: StructureLevel[],
  lastPrice: number,
  tolerance: number,
  levelsPerSide: number,
  lastTime: number,
): StructureLevel[] {
  const result: StructureLevel[] = [];
  for (const side of ["support", "resistance"] as const) {
    const clusters = side === "support" ? supportClusters : resistanceClusters;
    const activePivots = pivots
      .filter((pivot) => pivot.active && pivot.side === side)
      .filter((pivot) => side === "support" ? pivot.price < lastPrice : pivot.price > lastPrice);

    const standalone = activePivots
      .filter((pivot) => !clusters.some((level) => Math.abs(level.price - pivot.price) <= tolerance))
      .map((pivot): StructureLevel => ({
        id: `pivot-ray-${side}-${pivot.time}`,
        price: pivot.price,
        side,
        touches: 1,
        strength: 1.52,
        lastTouchTime: pivot.time,
        distancePercent: ((pivot.price - lastPrice) / lastPrice) * 100,
        rayStartTime: pivot.time,
        rayStartPrice: pivot.price,
        rayEndTime: lastTime,
      }));

    result.push(...[...clusters, ...standalone]
      .sort((a, b) => Math.abs(a.distancePercent) - Math.abs(b.distancePercent)
        || b.lastTouchTime - a.lastTouchTime)
      .slice(0, levelsPerSide));
  }
  return result;
}

function createTrendLines(
  pivots: IndexedPivot[],
  candles: Candle[],
): TrendLine[] {
  const lastTime = candles.at(-1)?.time;
  if (!lastTime) return [];
  const result: TrendLine[] = [];

  for (const side of ["resistance", "support"] as const) {
    // Trendlines use confirmed pivots even after a prior horizontal pivot has
    // been taken out; a sloping line has its own geometry and invalidation.
    const points = pivots
      .filter((pivot) => pivot.side === side)
      .slice(-8);
    if (points.length < 2) continue;
    const first = points.at(-2)!;
    const last = points.at(-1)!;
    if (last.time <= first.time) continue;

    const slope = (last.price - first.price) / (last.time - first.time);
    const extrapolated = last.price + slope * (lastTime - last.time);
    const upper = side === "resistance";
    result.push({
      id: upper ? "upper-trendline" : "lower-trendline",
      side: upper ? "upper" : "lower",
      startTime: first.time,
      startPrice: first.price,
      endTime: lastTime,
      endPrice: extrapolated,
      touches: points.length,
    });
  }

  return result;
}

export function calculateStructure(
  candles: Candle[],
  settings: StructureSettings = DEFAULT_STRUCTURE_SETTINGS,
): StructureSnapshot {
  const recent = candles.slice(-settings.lookbackBars);
  const last = recent.at(-1);
  const lastPrice = last?.close ?? 0;
  const atr = averageTrueRange(recent);
  if (recent.length < 20 || !last) {
    return {
      atr,
      support: [],
      resistance: [],
      rays: [],
      trendlines: [],
      pivots: [],
      updatedAt: Date.now(),
      lastPrice,
    };
  }

  const rawPivots = findPivots(recent, settings.pivotLeftBars, settings.pivotRightBars);
  const pivots = markPivotValidity(rawPivots, recent);
  const tolerance = Math.max(atr * settings.toleranceAtr, lastPrice * 0.00065);
  const supports = clusterPivots(
    pivots, "support", lastPrice, tolerance, settings.minimumTouches, recent,
  )
    .filter((level) => level.price < lastPrice)
    .sort((a, b) => Math.abs(a.distancePercent) - Math.abs(b.distancePercent))
    .slice(0, settings.levelsPerSide)
    .sort((a, b) => b.price - a.price);

  const resistances = clusterPivots(
    pivots, "resistance", lastPrice, tolerance, settings.minimumTouches, recent,
  )
    .filter((level) => level.price > lastPrice)
    .sort((a, b) => a.price - b.price)
    .slice(0, settings.levelsPerSide);
  const rays = buildActiveRays(
    pivots,
    supports,
    resistances,
    lastPrice,
    tolerance,
    settings.levelsPerSide,
    last.time,
  );

  return {
    atr,
    support: supports,
    resistance: resistances,
    rays,
    trendlines: createTrendLines(rawPivots, recent),
    pivots: pivots.slice(-240).map(({ index: _index, ...pivot }) => pivot),
    updatedAt: Date.now(),
    lastPrice,
  };
}

export function getLatestActivePivot(
  structure: StructureSnapshot,
  side: "support" | "resistance",
): StructurePivot | undefined {
  return structure.pivots
    ?.filter((pivot) => pivot.side === side && pivot.active)
    .sort((a, b) => b.time - a.time)[0];
}

export function getNearestLevel(
  structure: StructureSnapshot,
  side: "support" | "resistance",
): StructureLevel | undefined {
  const levels = side === "support" ? structure.support : structure.resistance;
  return levels[0];
}