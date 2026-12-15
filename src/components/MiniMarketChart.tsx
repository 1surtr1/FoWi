import { useEffect, useMemo, useRef, useState } from "react";
import type { Candle, Interval } from "../types";
import { fetchKlines } from "../lib/api";
import { marketStream } from "../lib/realtime";

const CHART_WIDTH = 600;
const CHART_HEIGHT = 190;
const PRICE_TOP = 9;
const PRICE_BOTTOM = 141;
const VOLUME_TOP = 151;
const VOLUME_BOTTOM = 187;

function mergeCandle(candles: Candle[], next: Candle): Candle[] {
  const index = candles.findIndex((candle) => candle.time === next.time);
  if (index >= 0) {
    const updated = [...candles];
    updated[index] = next;
    return updated;
  }
  if (candles.length && next.time < candles[candles.length - 1].time) return candles;
  return [...candles, next].slice(-125);
}

function priceY(value: number, min: number, span: number): number {
  return PRICE_BOTTOM - ((value - min) / span) * (PRICE_BOTTOM - PRICE_TOP);
}

export function MiniMarketChart({
  symbol,
  interval,
  onOpen,
  onCandlesChange,
}: {
  symbol: string;
  interval: Interval;
  onOpen: () => void;
  onCandlesChange?: (symbol: string, interval: Interval, candles: Candle[]) => void;
}) {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const loadedRef = useRef(false);
  const pendingRef = useRef<Candle | null>(null);
  const candlesRef = useRef<Candle[]>([]);
  const callbackRef = useRef(onCandlesChange);

  useEffect(() => {
    callbackRef.current = onCandlesChange;
  }, [onCandlesChange]);

  useEffect(() => {
    let disposed = false;
    loadedRef.current = false;
    pendingRef.current = null;
    candlesRef.current = [];
    setCandles([]);
    setLoading(true);
    setFailed(false);

    const unsubscribe = marketStream.subscribeKline(symbol, interval, (candle) => {
      if (disposed) return;
      if (!loadedRef.current) {
        pendingRef.current = candle;
        return;
      }
      const next = mergeCandle(candlesRef.current, candle);
      candlesRef.current = next;
      setCandles(next);
      callbackRef.current?.(symbol, interval, next);
    });

    // Do not cancel a shared in-flight request on unmount: React StrictMode can
    // remount the same card immediately and reuse the exact same API promise.
    void fetchKlines(symbol, interval, 125)
      .then((loaded) => {
        if (disposed) return;
        const ordered = [...loaded].sort((a, b) => a.time - b.time);
        if (pendingRef.current) {
          const pending = pendingRef.current;
          const index = ordered.findIndex((candle) => candle.time === pending.time);
          if (index >= 0) ordered[index] = pending;
          else if (!ordered.length || pending.time > ordered[ordered.length - 1].time) ordered.push(pending);
        }
        loadedRef.current = true;
        if (!ordered.length) {
          setFailed(true);
          setLoading(false);
          return;
        }
        const next = ordered.slice(-125);
        candlesRef.current = next;
        setCandles(next);
        callbackRef.current?.(symbol, interval, next);
        setLoading(false);
      })
      .catch(() => {
        if (disposed) return;
        setFailed(true);
        setLoading(false);
      });

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [symbol, interval]);

  const drawing = useMemo(() => {
    if (!candles.length) return null;
    let min = Math.min(...candles.map((candle) => candle.low));
    let max = Math.max(...candles.map((candle) => candle.high));
    const padding = Math.max((max - min) * 0.06, Math.abs(max) * 0.0001, 0.00000001);
    min -= padding;
    max += padding;
    const span = Math.max(max - min, 1e-8);
    const step = CHART_WIDTH / candles.length;
    const bodyWidth = Math.max(1.6, Math.min(5.2, step * 0.62));
    const maxVolume = Math.max(...candles.map((candle) => candle.quoteVolume), 1);

    return candles.map((candle, index) => {
      const x = step * index + step / 2;
      const up = candle.close >= candle.open;
      const color = up ? "#12a875" : "#d84b60";
      const openY = priceY(candle.open, min, span);
      const closeY = priceY(candle.close, min, span);
      const highY = priceY(candle.high, min, span);
      const lowY = priceY(candle.low, min, span);
      const bodyY = Math.min(openY, closeY);
      const bodyHeight = Math.max(1.4, Math.abs(closeY - openY));
      const volumeHeight = Math.max(1, (candle.quoteVolume / maxVolume) * (VOLUME_BOTTOM - VOLUME_TOP));
      return {
        key: candle.time,
        x,
        bodyX: x - bodyWidth / 2,
        bodyY,
        bodyWidth,
        bodyHeight,
        highY,
        lowY,
        volumeY: VOLUME_BOTTOM - volumeHeight,
        volumeHeight,
        color,
      };
    });
  }, [candles]);

  return (
    <div className="fowi-mini-chart-wrap">
      {drawing && (
        <svg className="fowi-mini-chart-svg" viewBox={"0 0 " + CHART_WIDTH + " " + CHART_HEIGHT} preserveAspectRatio="none" aria-label={"Свечной график " + symbol}>
          <g className="fowi-mini-chart-guides">
            {[0, 1, 2, 3].map((line) => {
              const y = PRICE_TOP + ((PRICE_BOTTOM - PRICE_TOP) / 3) * line;
              return <line key={line} x1="0" x2={CHART_WIDTH} y1={y} y2={y}/>;
            })}
            <line x1="0" x2={CHART_WIDTH} y1={VOLUME_TOP - 4} y2={VOLUME_TOP - 4}/>
          </g>
          <g>
            {drawing.map((bar) => (
              <g key={bar.key}>
                <line x1={bar.x} x2={bar.x} y1={bar.highY} y2={bar.lowY} stroke={bar.color} strokeWidth="1"/>
                <rect x={bar.bodyX} y={bar.bodyY} width={bar.bodyWidth} height={bar.bodyHeight} fill={bar.color}/>
                <rect x={bar.bodyX} y={bar.volumeY} width={bar.bodyWidth} height={bar.volumeHeight} fill={bar.color} opacity=".3"/>
              </g>
            ))}
          </g>
        </svg>
      )}
      {loading && <span className="fowi-mini-chart-state">Загрузка свечей…</span>}
      {failed && !loading && <span className="fowi-mini-chart-state error">Нет свечных данных</span>}
      <button className="fowi-mini-chart-open" onClick={onOpen} aria-label={"Открыть график " + symbol} title="Открыть подробный график"/>
    </div>
  );
}
