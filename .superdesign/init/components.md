# Shared UI components

The current project uses custom React components rather than an external component library.

## MarketChart
- File: `src/components/MarketChart.tsx`
- Description: Live Binance USD-M candlestick chart, volume histogram, structure levels and chart layer controls.
- Props: `symbol`, `interval`, `compact`, `levelsEnabled`, `onFocus`, `onIntervalChange`.

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { Maximize2, RefreshCw, SlidersHorizontal, WifiOff } from "lucide-react";
import type { Candle, ConnectionState, Interval, StructureLevel, StructureSnapshot } from "../types";
import { fetchKlines } from "../lib/api";
import { marketStream } from "../lib/realtime";
import { calculateStructure } from "../lib/structure";
import { publishStructure } from "../lib/structureStore";
import { getStructureSettings, subscribeStructureSettings } from "../lib/structureSettings";
import { addFormationEvent, detectLevelBreakout, detectStructureBreak, updateFormationOutcome } from "../lib/formations";

interface MarketChartProps {
  symbol: string;
  interval: Interval;
  onIntervalChange?: (interval: Interval) => void;
  compact?: boolean;
  levelsEnabled?: boolean;
  onFocus?: () => void;
}

const intervals: Interval[] = ["1m", "5m", "15m", "1h", "4h"];

function candleToChart(candle: Candle) {
  return {
    time: candle.time as UTCTimestamp,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
  };
}

function compactNumber(value: number): string {
  if (value >= 1000000000) return (value / 1000000000).toFixed(2) + "B";
  if (value >= 1000000) return (value / 1000000).toFixed(2) + "M";
  if (value >= 1000) return (value / 1000).toFixed(1) + "K";
  return value.toFixed(value >= 1 ? 2 : 5);
}

function pricePrecision(price: number): number {
  if (price >= 1000) return 1;
  if (price >= 10) return 2;
  if (price >= 1) return 3;
  if (price >= 0.1) return 4;
  if (price >= 0.001) return 6;
  return 8;
}

export function MarketChart({
  symbol,
  interval,
  onIntervalChange,
  compact = false,
  levelsEnabled = true,
  onFocus,
}: MarketChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const upperLineRef = useRef<ISeriesApi<"Line"> | null>(null);
  const lowerLineRef = useRef<ISeriesApi<"Line"> | null>(null);
  const candleDataRef = useRef<Candle[]>([]);
  const pendingLiveCandlesRef = useRef<Map<number, Candle>>(new Map());
  const raySeriesRef = useRef<Array<{ series: ISeriesApi<"Line">; price: number }>>([]);
  const lastTimeRef = useRef<number>(0);
  const hasLoadedRef = useRef(false);
  const priceFrameRef = useRef<number | null>(null);
  const pendingPriceRef = useRef<number | null>(null);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [changePercent, setChangePercent] = useState<number | null>(null);
  const [volume24h, setVolume24h] = useState<number | null>(null);
  const [structure, setStructure] = useState<StructureSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>(marketStream.getState());
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [levelsVisible, setLevelsVisible] = useState(true);
  const [trendlinesVisible, setTrendlinesVisible] = useState(true);
  const structureRef = useRef<StructureSnapshot | null>(null);
  const structureSettingsRef = useRef(getStructureSettings());
  const levelsVisibleRef = useRef(levelsVisible);
  const trendlinesVisibleRef = useRef(trendlinesVisible);
  const precision = useMemo(() => pricePrecision(currentPrice ?? 100), [currentPrice]);

  const syncPrice = useCallback((price: number) => {
    pendingPriceRef.current = price;
    if (priceFrameRef.current !== null) return;
    priceFrameRef.current = requestAnimationFrame(() => {
      if (pendingPriceRef.current !== null) setCurrentPrice(pendingPriceRef.current);
      priceFrameRef.current = null;
    });
  }, []);

  const drawStructure = useCallback((snapshot: StructureSnapshot) => {
    structureRef.current = snapshot;
    setStructure(snapshot);
    publishStructure(symbol, interval, snapshot);
    const chart = chartRef.current;
    if (!chart || !candleSeriesRef.current) return;

    for (const ray of raySeriesRef.current) {
      try { chart.removeSeries(ray.series); } catch { /* chart may be disposing */ }
    }
    raySeriesRef.current = [];

    const lastTime = candleDataRef.current.at(-1)?.time;
    if (levelsVisibleRef.current && lastTime) {
      const levels: StructureLevel[] = snapshot.rays ?? [
        ...snapshot.resistance.slice(0, 4),
        ...snapshot.support.slice(0, 4),
      ];
      for (const level of levels) {
        const startTime = level.rayStartTime ?? level.lastTouchTime;
        if (startTime >= lastTime) continue;
        const isSupport = level.side === "support";
        const ray = chart.addSeries(LineSeries, {
          color: isSupport ? "rgba(49, 184, 137, 0.88)" : "rgba(224, 102, 119, 0.88)",
          lineWidth: 1,
          lineStyle: 0,
          crosshairMarkerVisible: false,
          lastValueVisible: true,
          priceLineVisible: false,
          pointMarkersVisible: false,
          title: (isSupport ? "S" : "R") + " · " + level.touches,
        });
        ray.setData([
          { time: startTime as UTCTimestamp, value: level.rayStartPrice ?? level.price },
          { time: lastTime as UTCTimestamp, value: level.price },
        ]);
        raySeriesRef.current.push({ series: ray, price: level.price });
      }
    }

    const upper = snapshot.trendlines.find((line) => line.side === "upper");
    const lower = snapshot.trendlines.find((line) => line.side === "lower");

    upperLineRef.current?.setData(
      trendlinesVisibleRef.current && upper && lastTime
        ? [
            { time: upper.startTime as UTCTimestamp, value: upper.startPrice },
            { time: lastTime as UTCTimestamp, value: upper.endPrice },
          ]
        : [],
    );
    lowerLineRef.current?.setData(
      trendlinesVisibleRef.current && lower && lastTime
        ? [
            { time: lower.startTime as UTCTimestamp, value: lower.startPrice },
            { time: lastTime as UTCTimestamp, value: lower.endPrice },
          ]
        : [],
    );
  }, [interval, symbol]);

  const applyLiveCandle = useCallback((candle: Candle) => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !volumeSeries) return;
    if (!hasLoadedRef.current) {
      pendingLiveCandlesRef.current.set(candle.time, candle);
      if (pendingLiveCandlesRef.current.size > 50) {
        const oldest = pendingLiveCandlesRef.current.keys().next().value;
        if (oldest !== undefined) pendingLiveCandlesRef.current.delete(oldest);
      }
      return;
    }
    if (candle.time < lastTimeRef.current) return;

    candleSeries.update(candleToChart(candle));
    for (const ray of raySeriesRef.current) {
      ray.series.update({ time: candle.time as UTCTimestamp, value: ray.price });
    }
    const trendlines = structureRef.current?.trendlines ?? [];
    for (const trendline of trendlines) {
      if (candle.time < trendline.endTime) continue;
      const elapsed = trendline.endTime - trendline.startTime;
      if (elapsed <= 0) continue;
      const slope = (trendline.endPrice - trendline.startPrice) / elapsed;
      const projected = trendline.startPrice + slope * (candle.time - trendline.startTime);
      const series = trendline.side === "upper" ? upperLineRef.current : lowerLineRef.current;
      series?.update({ time: candle.time as UTCTimestamp, value: projected });
    }
    volumeSeries.update({
      time: candle.time as UTCTimestamp,
      value: candle.volume,
      color: candle.close >= candle.open
        ? "rgba(41, 183, 135, 0.34)"
        : "rgba(224, 102, 119, 0.34)",
    });

    const current = candleDataRef.current;
    if (current.length && current.at(-1)!.time === candle.time) {
      current[current.length - 1] = candle;
    } else {
      current.push(candle);
      if (current.length > 1000) {
        current.splice(0, current.length - 700);
        candleSeries.setData(current.map(candleToChart));
        volumeSeries.setData(current.map((item) => ({
          time: item.time as UTCTimestamp,
          value: item.volume,
          color: item.close >= item.open
            ? "rgba(41, 183, 135, 0.34)"
            : "rgba(224, 102, 119, 0.34)",
        })));
      }
    }
    lastTimeRef.current = candle.time;
    syncPrice(candle.close);
    setLastUpdate(Date.now());

    if (candle.closed) {
      const previousStructure = calculateStructure(current.slice(0, -1), structureSettingsRef.current);
      updateFormationOutcome(symbol, interval, candle);
      const levelEvent = detectLevelBreakout(current, previousStructure, symbol, interval);
      const structureEvent = detectStructureBreak(current, previousStructure, symbol, interval);
      if (levelEvent) addFormationEvent(levelEvent);
      if (structureEvent) addFormationEvent(structureEvent);
      drawStructure(calculateStructure(current, structureSettingsRef.current));
    }
  }, [drawStructure, interval, symbol, syncPrice]);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const chart = createChart(container, {
      autoSize: true,
      width: container.clientWidth || 500,
      height: container.clientHeight || 250,
      layout: {
        background: { type: ColorType.Solid, color: "#0b0d12" },
        textColor: "#7f8795",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        fontSize: compact ? 10 : 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.035)" },
        horzLines: { color: "rgba(255,255,255,0.045)" },
      },
      crosshair: {
        vertLine: { color: "rgba(148, 129, 238, 0.45)", width: 1, style: 2 },
        horzLine: { color: "rgba(148, 129, 238, 0.45)", width: 1, style: 2 },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.08, bottom: 0.23 },
        minimumWidth: compact ? 56 : 64,
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 5,
        barSpacing: compact ? 6 : 8,
        minBarSpacing: 3,
        lockVisibleTimeRangeOnResize: true,
      },
      localization: {
        priceFormatter: (price: number) => price.toFixed(pricePrecision(price)),
      },
      handleScroll: { vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true },
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#35b98c",
      downColor: "#e06478",
      borderVisible: false,
      wickUpColor: "#35b98c",
      wickDownColor: "#e06478",
      priceLineVisible: true,
      lastValueVisible: true,
      priceFormat: { type: "price", precision: 8, minMove: 0.00000001 },
    });

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
      lastValueVisible: false,
      priceLineVisible: false,
      base: 0,
    });
    volume.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      visible: false,
      borderVisible: false,
    });

    const upper = chart.addSeries(LineSeries, {
      color: "rgba(222, 103, 120, 0.72)",
      lineWidth: 1,
      lineStyle: 0,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
      pointMarkersVisible: false,
    });
    const lower = chart.addSeries(LineSeries, {
      color: "rgba(53, 185, 140, 0.72)",
      lineWidth: 1,
      lineStyle: 0,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
      pointMarkersVisible: false,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candles;
    volumeSeriesRef.current = volume;
    upperLineRef.current = upper;
    lowerLineRef.current = lower;

    return () => {
      if (priceFrameRef.current !== null) cancelAnimationFrame(priceFrameRef.current);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      upperLineRef.current = null;
      lowerLineRef.current = null;
      raySeriesRef.current = [];
      hasLoadedRef.current = false;
    };
  }, [symbol, interval, compact]);

  useEffect(() => {
    let disposed = false;
    let cleanupSocket: (() => void) | null = null;
    let cleanupTicker: (() => void) | null = null;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    hasLoadedRef.current = false;
    candleDataRef.current = [];
    pendingLiveCandlesRef.current.clear();
    lastTimeRef.current = 0;
    setStructure(null);
    structureRef.current = null;
    setCurrentPrice(null);

    cleanupSocket = marketStream.subscribeKline(symbol, interval, applyLiveCandle);
    cleanupTicker = marketStream.subscribeTickers((tickers) => {
      const ticker = tickers.find((item) => item.symbol === symbol);
      if (!ticker) return;
      setChangePercent(ticker.changePercent);
      setVolume24h(ticker.quoteVolume);
    });

    fetchKlines(symbol, interval, 500, controller.signal)
      .then((loadedCandles) => {
        if (disposed || !loadedCandles.length) return;
        const candleMap = new Map(loadedCandles.map((candle) => [candle.time, candle]));
        for (const [time, liveCandle] of pendingLiveCandlesRef.current) {
          const existing = candleMap.get(time);
          if (!existing || liveCandle.time >= existing.time) candleMap.set(time, liveCandle);
        }
        pendingLiveCandlesRef.current.clear();
        const candles = [...candleMap.values()].sort((a, b) => a.time - b.time);
        candleDataRef.current = candles;
        lastTimeRef.current = candles.at(-1)!.time;
        const series = candleSeriesRef.current;
        const volume = volumeSeriesRef.current;
        const chart = chartRef.current;
        if (!series || !volume || !chart) return;

        const initialPrecision = pricePrecision(candles.at(-1)!.close);
        series.applyOptions({
          priceFormat: {
            type: "price",
            precision: initialPrecision,
            minMove: 1 / 10 ** initialPrecision,
          },
        });
        series.setData(candles.map(candleToChart));
        volume.setData(candles.map((candle) => ({
          time: candle.time as UTCTimestamp,
          value: candle.volume,
          color: candle.close >= candle.open
            ? "rgba(41, 183, 135, 0.34)"
            : "rgba(224, 102, 119, 0.34)",
        })));
        chart.timeScale().fitContent();
        syncPrice(candles.at(-1)!.close);
        drawStructure(calculateStructure(candles, structureSettingsRef.current));
        hasLoadedRef.current = true;
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (disposed || (cause instanceof DOMException && cause.name === "AbortError")) return;
        setError(cause instanceof Error ? cause.message : "Unable to load market data");
        setLoading(false);
      });

    return () => {
      disposed = true;
      controller.abort();
      cleanupSocket?.();
      cleanupTicker?.();
    };
  }, [symbol, interval, applyLiveCandle, drawStructure, syncPrice]);

  useEffect(() => {
    setLevelsVisible(levelsEnabled);
  }, [levelsEnabled]);

  useEffect(() => subscribeStructureSettings((settings) => {
    structureSettingsRef.current = settings;
    if (candleDataRef.current.length) {
      drawStructure(calculateStructure(candleDataRef.current, settings));
    }
  }), [drawStructure]);

  useEffect(() => {
    levelsVisibleRef.current = levelsVisible;
    if (structureRef.current) drawStructure(structureRef.current);
  }, [drawStructure, levelsVisible]);

  useEffect(() => {
    trendlinesVisibleRef.current = trendlinesVisible;
    if (structureRef.current) drawStructure(structureRef.current);
  }, [drawStructure, trendlinesVisible]);

  useEffect(() => {
    let wasLive = marketStream.getState() === "live";
    const unsubscribe = marketStream.subscribeState((next) => {
      if (next === "live" && !wasLive && hasLoadedRef.current) {
        const controller = new AbortController();
        fetchKlines(symbol, interval, 4, controller.signal)
          .then((latest) => {
            if (!latest.length) return;
            for (const candle of latest) {
              if (candle.time >= lastTimeRef.current) applyLiveCandle(candle);
            }
          })
          .catch(() => undefined);
      }
      wasLive = next === "live";
      setConnection(next);
    });
    return unsubscribe;
  }, [applyLiveCandle, interval, symbol]);

  const priceText = currentPrice === null ? "—" : currentPrice.toFixed(precision);
  const activeRays = structure?.rays ?? [
    ...(structure?.support ?? []),
    ...(structure?.resistance ?? []),
  ];
  const nearestSupportRay = activeRays
    .filter((level) => level.side === "support")
    .sort((a, b) => Math.abs(a.distancePercent) - Math.abs(b.distancePercent))[0];
  const nearestResistanceRay = activeRays
    .filter((level) => level.side === "resistance")
    .sort((a, b) => Math.abs(a.distancePercent) - Math.abs(b.distancePercent))[0];

  return (
    <section className={"chart-card" + (compact ? " chart-card-compact" : "")} onMouseDown={onFocus}>
      <header className="chart-card-head">
        <div className="chart-title-cluster">
          <span className="symbol-mark">{symbol.slice(0, 1)}</span>
          <div className="chart-title-copy">
            <div className="chart-symbol-line">
              <strong>{symbol}</strong>
              <span className="chart-interval">{interval}</span>
            </div>
            <span className="chart-market-label">BINANCE · USD-M PERPETUAL</span>
          </div>
        </div>
        <div className="chart-head-actions">
          <span className={"chart-feed-dot " + (connection === "live" ? "is-live" : "")} title={connection} />
          <button className="icon-button chart-action" onClick={(event) => {
            event.stopPropagation();
            setShowSettings((value) => !value);
          }} aria-label="Chart settings"><SlidersHorizontal size={13} /></button>
          <button className="icon-button chart-action" onClick={(event) => {
            event.stopPropagation();
            onFocus?.();
          }} aria-label="Focus chart"><Maximize2 size={13} /></button>
        </div>
      </header>

      <div className="chart-price-row">
        <div className="chart-price">{priceText}</div>
        <div className={changePercent !== null && changePercent < 0 ? "price-negative" : "price-positive"}>
          {changePercent === null ? "Live price" : (changePercent >= 0 ? "+" : "") + changePercent.toFixed(2) + "%"}
        </div>
        <span className="chart-price-meta">{loading ? "Loading" : error ? "No data" : "Live"}</span>
      </div>

      <div className="chart-quick-intervals">
        {intervals.map((value) => (
          <button
            key={value}
            className={value === interval ? "interval-chip active" : "interval-chip"}
            onClick={(event) => {
              event.stopPropagation();
              onIntervalChange?.(value);
            }}
          >{value}</button>
        ))}
      </div>

      <div className="chart-plot-wrap">
        <div ref={containerRef} className="chart-plot" />
        {loading && <div className="chart-overlay"><RefreshCw size={15} className="spin" /> Loading candles…</div>}
        {error && !loading && <div className="chart-overlay chart-error"><WifiOff size={15} />{error}</div>}
      </div>

      <div className="chart-card-foot">
        <div className="chart-stat"><span>24H VOL</span><strong>{volume24h === null ? "—" : compactNumber(volume24h)}</strong></div>
        <div className="chart-stat"><span>ATR</span><strong>{structure ? structure.atr.toPrecision(4) : "—"}</strong></div>
        <div className="chart-stat"><span>RAYS</span><strong>{structure ? activeRays.length : "—"}</strong></div>
        <div className="chart-stat"><span>LAST UPDATE</span><strong>{lastUpdate ? new Date(lastUpdate).toLocaleTimeString("ru-RU", { hour12: false }) : "—"}</strong></div>
      </div>

      {structure && (
        <div className="chart-level-strip">
          <span className="level-strip-label">AUTO STRUCTURE</span>
          {nearestSupportRay && <span className="level-mini support-mini">S {nearestSupportRay.price.toFixed(precision)} · {nearestSupportRay.touches}T</span>}
          {nearestResistanceRay && <span className="level-mini resistance-mini">R {nearestResistanceRay.price.toFixed(precision)} · {nearestResistanceRay.touches}T</span>}
          {activeRays.length === 0 && <span className="no-levels">Waiting for confirmed pivot rays</span>}
        </div>
      )}

      {showSettings && (
        <div className="chart-settings-popover" onMouseDown={(event) => event.stopPropagation()}>
          <div className="popover-head">Chart layers</div>
          <label><input type="checkbox" checked={levelsVisible} onChange={(event) => setLevelsVisible(event.target.checked)} /> Horizontal levels</label>
          <label><input type="checkbox" checked={trendlinesVisible} onChange={(event) => setTrendlinesVisible(event.target.checked)} /> Trendlines</label>
          <div className="popover-foot">Levels update after each closed candle</div>
        </div>
      )}
    </section>
  );
}

export function useMarketConnection() {
  const [connection, setConnection] = useState<ConnectionState>(marketStream.getState());
  useEffect(() => marketStream.subscribeState(setConnection), []);
  return connection;
}
```

## FormationBrowser
- File: `src/components/FormationBrowser.tsx`
- Description: Event feed with type/status filters, miniature chart cards and a formation detail chart modal.
- Props: `compact`.

```tsx
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Layers3,
  Search,
  Target,
  X,
  Crosshair,
  Maximize2,
} from "lucide-react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle, FormationEvent, FormationKind, FormationStatus, StructureLevel } from "../types";
import { getFormationEvents, getFormationStats, subscribeFormationEvents } from "../lib/formations";

const kinds: Array<"All" | FormationKind> = [
  "All",
  "Level breakout",
  "Structure break",
  "Retest",
  "Trendline",
  "Consolidation",
  "Density reaction",
];

const statusLabel: Record<FormationStatus, string> = {
  forming: "FORMING",
  confirmed: "CONFIRMED",
  target_reached: "TARGET",
  invalidated: "INVALIDATED",
  expired: "EXPIRED",
};

function formatPrice(value: number): string {
  if (value >= 1000) return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (value >= 1) return value.toFixed(4);
  return value.toPrecision(5);
}

function formatDate(value: number): string {
  return new Date(value).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function MiniChart({ candles, direction }: { candles: Candle[]; direction: "long" | "short" }) {
  const data = candles.slice(-48);
  if (!data.length) return <div className="formation-chart-empty">No source chart snapshot</div>;

  const width = 360;
  const height = 88;
  const min = Math.min(...data.map((candle) => candle.low));
  const max = Math.max(...data.map((candle) => candle.high));
  const span = Math.max(max - min, Math.abs(max) * 0.000001, 0.00000001);
  const xStep = width / data.length;
  const bodyWidth = Math.max(2, xStep * 0.55);
  const y = (price: number) => height - 6 - ((price - min) / span) * (height - 12);

  return (
    <svg className="formation-mini-chart" viewBox={"0 0 " + width + " " + height} preserveAspectRatio="none" aria-label="Formation source chart">
      {[0.25, 0.5, 0.75].map((fraction) => (
        <line key={fraction} x1="0" x2={width} y1={height * fraction} y2={height * fraction} stroke="rgba(255,255,255,.065)" strokeDasharray="2 4" />
      ))}
      {data.map((candle, index) => {
        const x = index * xStep + xStep / 2;
        const up = candle.close >= candle.open;
        const colour = up ? "#38b98c" : "#e06b7d";
        const top = Math.min(y(candle.open), y(candle.close));
        const bodyHeight = Math.max(1.5, Math.abs(y(candle.open) - y(candle.close)));
        return (
          <g key={candle.time}>
            <line x1={x} x2={x} y1={y(candle.high)} y2={y(candle.low)} stroke={colour} strokeWidth="1" opacity=".92" />
            <rect x={x - bodyWidth / 2} y={top} width={bodyWidth} height={bodyHeight} rx=".7" fill={colour} />
          </g>
        );
      })}
      <line x1="0" x2={width} y1={y(data[data.length - 1].close)} y2={y(data[data.length - 1].close)} stroke={direction === "long" ? "rgba(56,185,140,.55)" : "rgba(224,107,125,.55)"} strokeDasharray="4 4" />
    </svg>
  );
}

function EventDetails({ event }: { event: FormationEvent }) {
  return (
    <div className="formation-levels">
      <div><span>LEVEL</span><strong>{formatPrice(event.levelPrice)}</strong></div>
      <div><span>ENTRY</span><strong>{formatPrice(event.entryPrice)}</strong></div>
      <div><span>INVALIDATION</span><strong>{formatPrice(event.invalidationPrice)}</strong></div>
      <div><span>TARGET · 2R</span><strong>{formatPrice(event.targetPrice)}</strong></div>
    </div>
  );
}

function EventRow({ event, onOpen }: { event: FormationEvent; onOpen: (event: FormationEvent) => void }) {
  const Icon = event.direction === "long" ? ArrowUpRight : ArrowDownRight;
  return (
    <button className="formation-row formation-row-clickable" onClick={() => onOpen(event)} title="Open formation chart">
      <div className={"formation-direction " + event.direction}><Icon size={16} /></div>
      <div className="formation-main">
        <div className="formation-symbol-line">
          <strong>{event.symbol}</strong>
          <span className="formation-timeframe">{event.interval}</span>
          <span className="formation-exchange">{event.exchange}</span>
        </div>
        <div className="formation-type">{event.kind}</div>
        <div className="formation-description">{event.description}</div>
      </div>
      <EventDetails event={event} />
      <div className="formation-status">
        <span className={"status-pill " + event.status}>{statusLabel[event.status]}</span>
        <span className="formation-detected">{formatDate(event.detectedAt)}</span>
      </div>
    </button>
  );
}

function EventCard({ event, onOpen }: { event: FormationEvent; onOpen: (event: FormationEvent) => void }) {
  const Icon = event.direction === "long" ? ArrowUpRight : ArrowDownRight;
  return (
    <button className="formation-event-card formation-event-card-clickable" onClick={() => onOpen(event)} title="Open formation chart">
      <div className="formation-event-card-chart">
        <MiniChart candles={event.sourceCandles ?? []} direction={event.direction} />
        <span className={"formation-chart-direction " + event.direction}><Icon size={13} /> {event.direction.toUpperCase()}</span>
        <span className="formation-chart-timeframe">{event.interval}</span>
        <span className="formation-chart-open"><Maximize2 size={12} /> OPEN CHART</span>
      </div>
      <div className="formation-event-card-body">
        <div className="formation-card-meta">
          <div className="formation-card-symbol">
            <strong>{event.symbol}</strong>
            <span>{event.exchange}</span>
          </div>
          <span className={"status-pill " + event.status}>{statusLabel[event.status]}</span>
        </div>
        <div className="formation-event-title">{event.kind}</div>
        <p className="formation-event-description">{event.description}</p>
        <EventDetails event={event} />
        <div className="formation-card-footer">
          <span>{event.detectorVersion}</span>
          <span>{formatDate(event.detectedAt)}</span>
        </div>
      </div>
    </button>
  );
}

function findFallbackAnchor(candles: Candle[], level: StructureLevel): Candle | undefined {
  if (!candles.length) return undefined;
  return candles.reduce((best, candle) => {
    const currentPrice = level.side === "resistance" ? candle.high : candle.low;
    const bestPrice = level.side === "resistance" ? best.high : best.low;
    const currentDistance = Math.abs(currentPrice - level.price);
    const bestDistance = Math.abs(bestPrice - level.price);
    return currentDistance < bestDistance || (currentDistance === bestDistance && candle.time > best.time)
      ? candle
      : best;
  });
}

function FormationDetailChart({ event }: { event: FormationEvent }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [chartReady, setChartReady] = useState(false);
  const candles = useMemo(
    () => [...(event.sourceCandles ?? [])].sort((a, b) => a.time - b.time),
    [event.sourceCandles],
  );

  useEffect(() => {
    if (!containerRef.current || !candles.length) return;
    const chart = createChart(containerRef.current, {
      autoSize: true,
      height: 440,
      layout: {
        background: { type: ColorType.Solid, color: "#0b0d12" },
        textColor: "#8992a2",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.035)" },
        horzLines: { color: "rgba(255,255,255,0.045)" },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.08, bottom: 0.22 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
      },
      crosshair: {
        vertLine: { color: "rgba(148,124,240,.42)", width: 1, style: 2 },
        horzLine: { color: "rgba(148,124,240,.42)", width: 1, style: 2 },
      },
      localization: {
        priceFormatter: (price: number) => formatPrice(price),
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#35b98c",
      downColor: "#e06478",
      borderVisible: false,
      wickUpColor: "#35b98c",
      wickDownColor: "#e06478",
      priceLineVisible: false,
      lastValueVisible: true,
    });
    candleSeries.setData(candles.map((candle) => ({
      time: candle.time as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    })));

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
      base: 0,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      visible: false,
      borderVisible: false,
    });
    volumeSeries.setData(candles.map((candle) => ({
      time: candle.time as UTCTimestamp,
      value: candle.volume,
      color: candle.close >= candle.open ? "rgba(41,183,135,.34)" : "rgba(224,102,119,.34)",
    })));

    const lastTime = Math.max(candles.at(-1)!.time, event.triggerTime);
    const snapshot = event.structureSnapshot;

    const drawRay = (level: StructureLevel) => {
      const fallback = findFallbackAnchor(candles, level);
      const startTime = level.rayStartTime ?? fallback?.time ?? candles[0].time;
      const startPrice = level.rayStartPrice ?? level.price;
      const triggerIndex = candles.findIndex((candle) => candle.time === event.triggerTime);
      const previousCandleTime = triggerIndex > 0 ? candles[triggerIndex - 1].time : lastTime;
      const endTime = Math.min(level.rayEndTime ?? previousCandleTime, previousCandleTime);
      if (startTime >= endTime) return;
      const isSupport = level.side === "support";
      const ray = chart.addSeries(LineSeries, {
        color: isSupport ? "rgba(56,185,140,.94)" : "rgba(224,107,125,.94)",
        lineWidth: 2,
        lineStyle: 0,
        crosshairMarkerVisible: false,
        lastValueVisible: true,
        priceLineVisible: false,
        pointMarkersVisible: false,
        title: (isSupport ? "S" : "R") + " · " + level.touches,
      });
      ray.setData([
        { time: startTime as UTCTimestamp, value: startPrice },
        { time: endTime as UTCTimestamp, value: level.price },
      ]);
    };

    for (const level of snapshot.rays ?? [...snapshot.resistance, ...snapshot.support]) drawRay(level);

    for (const trendline of snapshot.trendlines) {
      const duration = trendline.endTime - trendline.startTime;
      if (duration <= 0 || trendline.startTime >= lastTime) continue;
      const slope = (trendline.endPrice - trendline.startPrice) / duration;
      const projected = trendline.startPrice + slope * (lastTime - trendline.startTime);
      const line = chart.addSeries(LineSeries, {
        color: trendline.side === "upper" ? "rgba(224,107,125,.9)" : "rgba(56,185,140,.9)",
        lineWidth: 2,
        lineStyle: 0,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
        pointMarkersVisible: false,
      });
      line.setData([
        { time: trendline.startTime as UTCTimestamp, value: trendline.startPrice },
        { time: lastTime as UTCTimestamp, value: projected },
      ]);
    }

    candleSeries.createPriceLine({
      price: event.levelPrice,
      color: "rgba(151,129,241,.95)",
      lineWidth: 1,
      lineStyle: 0,
      axisLabelVisible: true,
      title: event.kind === "Structure break" ? "STRUCTURE BREAK" : "LEVEL BREAK",
    });
    candleSeries.createPriceLine({
      price: event.entryPrice,
      color: "rgba(151,129,241,.62)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "ENTRY",
    });
    candleSeries.createPriceLine({
      price: event.invalidationPrice,
      color: "rgba(224,107,125,.9)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "INVALIDATION",
    });
    candleSeries.createPriceLine({
      price: event.targetPrice,
      color: "rgba(56,185,140,.9)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "TARGET 2R",
    });

    chart.timeScale().fitContent();
    chartRef.current = chart;
    setChartReady(true);

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, event]);

  return (
    <div className="formation-detail-chart-shell">
      {!candles.length && <div className="formation-detail-no-data">This event has no saved candle history.</div>}
      <div ref={containerRef} className="formation-detail-chart" />
      {chartReady && (
        <div className="formation-chart-legend">
          <span className="legend-support">Horizontal support rays</span>
          <span className="legend-resistance">Horizontal resistance rays</span>
          <span className="legend-trend">Solid trendlines</span>
          <span className="legend-plan">Break / entry / stop / target</span>
        </div>
      )}
    </div>
  );
}

function FormationDetailModal({ event, onClose }: { event: FormationEvent; onClose: () => void }) {
  useEffect(() => {
    const handleKey = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const Icon = event.direction === "long" ? ArrowUpRight : ArrowDownRight;
  const candleCount = event.sourceCandles?.length ?? 0;

  return (
    <div className="formation-detail-backdrop" onMouseDown={onClose}>
      <section className="formation-detail-modal" role="dialog" aria-modal="true" aria-label={event.symbol + " formation chart"} onMouseDown={(mouseEvent) => mouseEvent.stopPropagation()}>
        <header className="formation-detail-header">
          <div className="formation-detail-heading">
            <span className={"formation-direction " + event.direction}><Icon size={16} /></span>
            <div>
              <div className="formation-detail-title-line">
                <strong>{event.symbol}</strong>
                <span className="formation-timeframe">{event.interval}</span>
                <span className={"status-pill " + event.status}>{statusLabel[event.status]}</span>
              </div>
              <div className="formation-detail-subtitle">{event.kind} · {event.exchange} · {formatDate(event.detectedAt)}</div>
            </div>
          </div>
          <button className="icon-button formation-detail-close" onClick={onClose} aria-label="Close chart"><X size={16} /></button>
        </header>

        <div className="formation-detail-toolbar">
          <span><Crosshair size={13} /> SOURCE SNAPSHOT</span>
          <span>{candleCount} candles saved</span>
          <span>{event.detectorVersion}</span>
        </div>
        <FormationDetailChart event={event} />
        <div className="formation-detail-plan">
          <div><span>LEVEL</span><strong>{formatPrice(event.levelPrice)}</strong></div>
          <div><span>ENTRY</span><strong>{formatPrice(event.entryPrice)}</strong></div>
          <div><span>INVALIDATION · −1R</span><strong>{formatPrice(event.invalidationPrice)}</strong></div>
          <div><span>TARGET · +2R</span><strong>{formatPrice(event.targetPrice)}</strong></div>
        </div>
        <p className="formation-detail-description">{event.description}</p>
      </section>
    </div>
  );
}

interface FormationBrowserProps {
  compact?: boolean;
}

export function FormationBrowser({ compact = false }: FormationBrowserProps) {
  const [events, setEvents] = useState<FormationEvent[]>(() => getFormationEvents());
  const [activeKind, setActiveKind] = useState<"All" | FormationKind>("All");
  const [query, setQuery] = useState("");
  const [activeStatus, setActiveStatus] = useState<"All" | "confirmed" | "forming" | "resolved">("All");
  const [selectedEvent, setSelectedEvent] = useState<FormationEvent | null>(null);

  useEffect(() => subscribeFormationEvents(() => setEvents([...getFormationEvents()])), []);

  const filtered = useMemo(() => events.filter((event) => {
    const kindMatch = activeKind === "All" || event.kind === activeKind;
    const queryMatch = !query || (event.symbol + " " + event.kind).toLowerCase().includes(query.toLowerCase());
    const statusMatch = activeStatus === "All"
      || (activeStatus === "resolved" ? event.status === "target_reached" || event.status === "invalidated"
        : event.status === activeStatus);
    return kindMatch && queryMatch && statusMatch;
  }), [events, activeKind, query, activeStatus]);

  const stats = useMemo(() => getFormationStats(events), [events]);
  const confirmed = events.filter((event) => event.status === "confirmed").length;
  const resolved = events.filter((event) => event.status === "target_reached" || event.status === "invalidated").length;
  const winCount = events.filter((event) => event.status === "target_reached").length;
  const winRate = resolved ? (winCount / resolved) * 100 : null;

  return (
    <section className={"formation-browser" + (compact ? " formation-browser-compact" : "")}>
      <div className="section-heading formation-heading">
        <div>
          <div className="eyebrow"><Layers3 size={12} /> DETECTION FEED</div>
          <h2>Formation Browser</h2>
          <p>Click a formation to inspect its captured chart, active rays and structure</p>
        </div>
        {!compact && (
          <div className="formation-summary-stats">
            <div><span>EVENTS</span><strong>{events.length}</strong></div>
            <div><span>ACTIVE</span><strong>{confirmed}</strong></div>
            <div><span>RESOLVED</span><strong>{resolved}</strong></div>
            <div><span>TARGET HIT</span><strong>{winRate === null ? "—" : winRate.toFixed(0) + "%"}</strong></div>
          </div>
        )}
      </div>

      <div className="formation-toolbar">
        <div className="formation-tabs">
          {kinds.map((kind) => (
            <button
              key={kind}
              className={activeKind === kind ? "formation-tab active" : "formation-tab"}
              onClick={() => setActiveKind(kind)}
            >{kind}</button>
          ))}
        </div>
        <div className="formation-filters">
          <div className="formation-search"><Search size={13} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Symbol or formation" /></div>
          <select value={activeStatus} onChange={(event) => setActiveStatus(event.target.value as typeof activeStatus)}>
            <option value="All">All statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="forming">Forming</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </div>

      {filtered.length > 0 ? (
        compact ? (
          <div className="formation-list">
            {filtered.slice(0, 5).map((event) => <EventRow key={event.id} event={event} onOpen={setSelectedEvent} />)}
          </div>
        ) : (
          <div className="formation-event-grid">
            {filtered.map((event) => <EventCard key={event.id} event={event} onOpen={setSelectedEvent} />)}
          </div>
        )
      ) : (
        <div className="formation-empty">
          <div className="formation-empty-icon"><Activity size={19} /></div>
          <strong>No confirmed formations yet</strong>
          <span>The detectors only create cards after a closed candle confirms a setup.</span>
        </div>
      )}

      {!compact && (
        <div className="detector-stats">
          <div className="detector-stats-head">
            <div><span className="eyebrow"><Target size={12} /> PERFORMANCE</span><h3>Detector statistics</h3></div>
            <span className="stats-note">Price-only outcomes · fixed 2R target / 1R invalidation · no fills or fees</span>
          </div>
          <div className="detector-stats-grid">
            {stats.map((item) => (
              <div className="detector-stat-card" key={item.kind}>
                <span>{item.kind}</span>
                <strong>{item.total}</strong>
                <small>
                  {item.kind !== "Level breakout" && item.kind !== "Structure break"
                    ? "Planned · detector not enabled"
                    : item.winRate === null
                      ? "No resolved outcomes yet"
                      : item.winRate.toFixed(0) + "% target hit · " + item.averageR?.toFixed(2) + "R average"}
                </small>
              </div>
            ))}
          </div>
        </div>
      )}
      {selectedEvent && <FormationDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
    </section>
  );
}
```
