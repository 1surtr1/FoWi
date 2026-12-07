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