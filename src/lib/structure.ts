import type {
  Candle,
  StructureLevel,
  StructureSnapshot,
  TrendLine,
  StructureSettings,
} from "../types";
import { DEFAULT_STRUCTURE_SETTINGS } from "./structureSettings";

interface Pivot {
  index: number;
  time: number;
  price: number;
  side: "support" | "resistance";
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

function findPivots(candles: Candle[], left = 3, right = 3): Pivot[] {
  const pivots: Pivot[] = [];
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
      pivots.push({ index, time: current.time, price: current.high, side: "resistance" });
    }
    if (isLow) {
      pivots.push({ index, time: current.time, price: current.low, side: "support" });
    }
  }
  return pivots;
}

function clusterPivots(
  pivots: Pivot[],
  side: "support" | "resistance",
  price: number,
  tolerance: number,
  minimumTouches: number,
): StructureLevel[] {
  const clusters: Array<{
    sum: number;
    count: number;
    lastTime: number;
  }> = [];

  const orderedPivots = pivots
    .filter((item) => item.side === side)
    .sort((a, b) => a.price - b.price);

  for (const pivot of orderedPivots) {
    const existing = clusters.find((cluster) =>
      Math.abs(cluster.sum / cluster.count - pivot.price) <= tolerance,
    );
    if (existing) {
      existing.sum += pivot.price;
      existing.count += 1;
      existing.lastTime = Math.max(existing.lastTime, pivot.time);
    } else {
      clusters.push({
        sum: pivot.price,
        count: 1,
        lastTime: pivot.time,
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
        left.lastTime = Math.max(left.lastTime, right.lastTime);
        clusters.splice(index + 1, 1);
      } else {
        index += 1;
      }
    }
  }

  return clusters
    .filter((cluster) => cluster.count >= minimumTouches)
    .map((cluster, index) => {
      const levelPrice = cluster.sum / cluster.count;
      const distancePercent = ((levelPrice - price) / price) * 100;
      const age = Math.max(0, (Date.now() / 1000 - cluster.lastTime) / 86400);
      const freshness = Math.max(0, 1 - age / 30);
      const strength = cluster.count * 0.72 + freshness * 0.8;
      return {
        id: `${side}-${index}-${Math.round(levelPrice / tolerance)}`,
        price: levelPrice,
        side,
        touches: cluster.count,
        strength,
        lastTouchTime: cluster.lastTime,
        distancePercent,
      };
    });
}

function createTrendLines(
  pivots: Pivot[],
  candles: Candle[],
): TrendLine[] {
  const lastTime = candles.at(-1)?.time;
  if (!lastTime) return [];
  const result: TrendLine[] = [];

  for (const side of ["resistance", "support"] as const) {
    const points = pivots
      .filter((pivot) => pivot.side === side)
      .slice(-5);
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
      trendlines: [],
      updatedAt: Date.now(),
      lastPrice,
    };
  }

  const pivots = findPivots(recent, settings.pivotLeftBars, settings.pivotRightBars);
  const tolerance = Math.max(atr * settings.toleranceAtr, lastPrice * 0.00065);
  const supports = clusterPivots(pivots, "support", lastPrice, tolerance, settings.minimumTouches)
    .filter((level) => level.price < lastPrice)
    .sort((a, b) => Math.abs(a.distancePercent) - Math.abs(b.distancePercent))
    .slice(0, settings.levelsPerSide)
    .sort((a, b) => b.price - a.price);

  const resistances = clusterPivots(pivots, "resistance", lastPrice, tolerance, settings.minimumTouches)
    .filter((level) => level.price > lastPrice)
    .sort((a, b) => a.price - b.price)
    .slice(0, settings.levelsPerSide);

  return {
    atr,
    support: supports,
    resistance: resistances,
    trendlines: createTrendLines(pivots, recent),
    updatedAt: Date.now(),
    lastPrice,
  };
}

export function getNearestLevel(
  structure: StructureSnapshot,
  side: "support" | "resistance",
): StructureLevel | undefined {
  const levels = side === "support" ? structure.support : structure.resistance;
  return levels[0];
}