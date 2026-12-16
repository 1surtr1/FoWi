import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  PriceScaleMode,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { Bell, Maximize2, RefreshCw, SlidersHorizontal, WifiOff } from "lucide-react";
import type { Candle, ChartAppearance, ConnectionState, DerivativesHistoryPayload, DerivativesRange, DrawingTool, Interval, LiquidationEvent, MarkPriceUpdate, StructureLevel, StructureSnapshot } from "../types";
import { fetchDerivativesHistory, fetchKlines } from "../lib/api";
import { marketStream } from "../lib/realtime";
import type { PriceAlert } from "../lib/priceAlerts";
import { calculateStructure } from "../lib/structure";
import { calculateDigashTrendLines, calculateDigashVisualLevels } from "../lib/digashVisualStructure";
import { publishStructure } from "../lib/structureStore";
import { getStructureSettings, subscribeStructureSettings } from "../lib/structureSettings";
import { addFormationEvent, updateFormationOutcome } from "../lib/formations";
import { calculateVwapDvaSeries } from "../lib/vwapDva";
import { isFormationSymbolAllowed } from "../lib/formationPolicy";
import { detectLevelBreakout, getLevelStructureInterval } from "../lib/formationDetectors";
import { BinanceDensityRadar, type DensityWall } from "../lib/depthRadar";

interface MarketChartProps {
  symbol: string;
  interval: Interval;
  onIntervalChange?: (interval: Interval) => void;
  compact?: boolean;
  levelsEnabled?: boolean;
  trendlinesEnabled?: boolean;
  onFocus?: () => void;
  digashMode?: boolean;
  appearance?: ChartAppearance;
  chartHistory?: number;
  chartOffset?: number;
  refreshKey?: number;
  showRsi?: boolean;
  drawingTool?: DrawingTool;
  dailyHighLow?: boolean;
  dailyRange?: { high: number; low: number } | null;
  showTechnical?: boolean;
  showMyTrades?: boolean;
  showNotifications?: boolean;
  magnetEnabled?: boolean;
  showVolumeProfile?: boolean;
  showLiquidations?: boolean;
  priceAlerts?: PriceAlert[];
  onCreatePriceAlert?: (symbol: string, price: number) => void;
  marketVolume24h?: number | null;
  marketTrades24h?: number | null;
  marketChangePercent?: number | null;
}

const intervals: Interval[] = ["1m", "5m", "15m", "1h", "4h", "1d"];

function candleToChart(candle: Candle) {
  return {
    time: candle.time as UTCTimestamp,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
  };
}

function getCurrentSessionVwapDvaData(candles: Candle[]) {
  const points = calculateVwapDvaSeries(candles);
  const latest = points.at(-1);
  if (!latest) return null;
  const sessionPoints = points.filter((point) => point.sessionStartTime === latest.sessionStartTime);
  const values = [
    sessionPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.vwap })),
    sessionPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.upper1 })),
    sessionPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.lower1 })),
    sessionPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.upper15 })),
    sessionPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.lower15 })),
    sessionPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.upper2 })),
    sessionPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.lower2 })),
  ];
  return { sessionStartTime: latest.sessionStartTime, latest, values, points: sessionPoints };
}

function compactNumber(value: number): string {
  if (value >= 1000000000) return (value / 1000000000).toFixed(2) + "B";
  if (value >= 1000000) return (value / 1000000).toFixed(2) + "M";
  if (value >= 1000) return (value / 1000).toFixed(1) + "K";
  return value.toFixed(value >= 1 ? 2 : 5);
}


const RSI_PERIOD = 14;

function calculateRsi(candles: Candle[], period = RSI_PERIOD): Array<{ time: UTCTimestamp; value: number }> {
  if (candles.length <= period) return [];
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const delta = candles[i].close - candles[i - 1].close;
    if (delta >= 0) gain += delta;
    else loss -= delta;
  }
  let averageGain = gain / period;
  let averageLoss = loss / period;
  const points: Array<{ time: UTCTimestamp; value: number }> = [];
  const rsiValue = () => averageLoss === 0 ? 100 : 100 - 100 / (1 + averageGain / averageLoss);
  points.push({ time: candles[period].time as UTCTimestamp, value: rsiValue() });
  for (let i = period + 1; i < candles.length; i += 1) {
    const delta = candles[i].close - candles[i - 1].close;
    const currentGain = Math.max(delta, 0);
    const currentLoss = Math.max(-delta, 0);
    averageGain = (averageGain * (period - 1) + currentGain) / period;
    averageLoss = (averageLoss * (period - 1) + currentLoss) / period;
    points.push({ time: candles[i].time as UTCTimestamp, value: rsiValue() });
  }
  return points;
}

const defaultAppearance: ChartAppearance = {
  upColor: "#0a9d61",
  downColor: "#d92646",
  wickUpColor: "#0a9d61",
  wickDownColor: "#d92646",
  background: "#0e0e18",
  gridColor: "#242432",
  showGrid: true,
  showVolume: true,
  scaleMode: "normal",
  horizontalLevelColor: "#795ceb",
  trendUpColor: "#46b888",
  trendDownColor: "#db5f72",
};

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
  levelsEnabled = false,
  trendlinesEnabled = false,
  onFocus,
  digashMode = false,
  appearance = defaultAppearance,
  chartHistory = 2000,
  chartOffset = 50,
  refreshKey = 0,
  showRsi = false,
  drawingTool,
  dailyHighLow = false,
  dailyRange = null,
  showTechnical = true,
  showMyTrades = false,
  showNotifications = false,
  magnetEnabled = false,
  showVolumeProfile = false,
  showLiquidations = false,
  priceAlerts = [],
  onCreatePriceAlert,
  marketVolume24h = null,
  marketTrades24h = null,
  marketChangePercent = null,
}: MarketChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const vwapDvaFillCanvasRef = useRef<HTMLCanvasElement>(null);
  const volumeProfileCanvasRef = useRef<HTMLCanvasElement>(null);
  const liquidationCanvasRef = useRef<HTMLCanvasElement>(null);
  const rsiContainerRef = useRef<HTMLDivElement>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const derivativesContainerRef = useRef<HTMLDivElement>(null);
  const derivativesChartRef = useRef<IChartApi | null>(null);
  const openInterestSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const fundingSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const vwapDvaSeriesRef = useRef<Array<ISeriesApi<"Line">>>([]);
  const vwapDvaSessionRef = useRef<number | null>(null);
  const liveFundingRef = useRef<MarkPriceUpdate | null>(null);
  const fundingIntervalHoursRef = useRef(8);
  const manualPriceLinesRef = useRef<Array<{ series: ISeriesApi<"Candlestick">; line: IPriceLine }>>([]);
  const manualLineSeriesRef = useRef<Array<ISeriesApi<"Line">>>([]);
  const dailyPriceLinesRef = useRef<IPriceLine[]>([]);
  const pendingTrendPointRef = useRef<{ time: number; price: number } | null>(null);
  const densityWallsRef = useRef<DensityWall[]>([]);
  const marketActivityRef = useRef({
    quoteVolume: marketVolume24h,
    trades24h: marketTrades24h,
    changePercent: marketChangePercent,
  });
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const trendlineSeriesRef = useRef<Array<{ series: ISeriesApi<"Line">; line: StructureSnapshot["trendlines"][number] }>>([]);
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
  const [hoverPrice, setHoverPrice] = useState<number | null>(null);
  const [hoverPriceY, setHoverPriceY] = useState<number | null>(null);
  const [liquidations, setLiquidations] = useState<LiquidationEvent[]>([]);
  const liquidationsRef = useRef<LiquidationEvent[]>(liquidations);
  liquidationsRef.current = liquidations;
  const [structure, setStructure] = useState<StructureSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>(marketStream.getState());
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [levelsVisible, setLevelsVisible] = useState(false);
  const [trendlinesVisible, setTrendlinesVisible] = useState(false);
  const structureRef = useRef<StructureSnapshot | null>(null);
  const breakoutStructureRef = useRef<StructureSnapshot | null>(null);
  const breakoutLevelCandlesRef = useRef<Candle[]>([]);
  const pendingBreakoutLevelCandlesRef = useRef<Map<number, Candle>>(new Map());
  const breakoutStructureClosedTimeRef = useRef(0);
  const breakoutStructureSettingsKeyRef = useRef("");
  const structureSettingsRef = useRef(getStructureSettings());
  const levelsVisibleRef = useRef(levelsVisible);
  const trendlinesVisibleRef = useRef(trendlinesVisible);
  const precision = useMemo(() => pricePrecision(currentPrice ?? 100), [currentPrice]);
  const displayedVolume24h = marketVolume24h ?? volume24h;
  const displayedChangePercent = marketChangePercent ?? changePercent;
  const [derivativesRange, setDerivativesRange] = useState<DerivativesRange>("24h");
  const [derivativesData, setDerivativesData] = useState<DerivativesHistoryPayload | null>(null);
  const [derivativesLoading, setDerivativesLoading] = useState(false);
  const [derivativesError, setDerivativesError] = useState<string | null>(null);
  const [currentFundingDailyPercent, setCurrentFundingDailyPercent] = useState<number | null>(null);
  const [fundingIntervalHours, setFundingIntervalHours] = useState(8);
  const latestOpenInterest = derivativesData?.openInterest.at(-1) ?? null;
  const displayedFundingDailyPercent = currentFundingDailyPercent
    ?? derivativesData?.funding.at(-1)?.normalizedDailyPercent
    ?? null;

  const applyLiveFunding = useCallback((update: MarkPriceUpdate) => {
    liveFundingRef.current = update;
    const dailyPercent = update.fundingRate * 100 * (24 / fundingIntervalHoursRef.current);
    if (!Number.isFinite(dailyPercent)) return;
    setCurrentFundingDailyPercent(dailyPercent);
    const series = fundingSeriesRef.current;
    if (!series) return;
    const time = Math.floor(update.updatedAt / 60_000) * 60;
    try {
      series.update({
        time: time as UTCTimestamp,
        value: dailyPercent,
        color: dailyPercent >= 0 ? "#f08c9d" : "#65d5ad",
      });
    } catch {
      // Ignore an out-of-order websocket update; the next minute bucket will be newer.
    }
  }, []);

  useEffect(() => {
    liveFundingRef.current = null;
    fundingIntervalHoursRef.current = 8;
    setFundingIntervalHours(8);
    setCurrentFundingDailyPercent(null);
  }, [symbol]);

  useEffect(() => {
    if (!digashMode || compact) return;
    let disposed = false;
    let activeController: AbortController | null = null;
    setDerivativesLoading(true);
    setDerivativesError(null);
    setDerivativesData(null);

    const loadHistory = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const payload = await fetchDerivativesHistory(symbol, derivativesRange, controller.signal);
        if (disposed || controller.signal.aborted) return;

        setDerivativesData(payload);
        setDerivativesError(payload.warnings?.length ? payload.warnings.join(" · ") : null);
        const intervalHours = Number.isFinite(payload.fundingIntervalHours) && payload.fundingIntervalHours > 0
          ? payload.fundingIntervalHours
          : 8;
        fundingIntervalHoursRef.current = intervalHours;
        setFundingIntervalHours(intervalHours);

        openInterestSeriesRef.current?.setData(payload.openInterest.map((point) => ({
          time: point.time as UTCTimestamp,
          value: point.openInterestValue,
        })));
        fundingSeriesRef.current?.setData(payload.funding.map((point) => ({
          time: point.time as UTCTimestamp,
          value: point.normalizedDailyPercent,
          color: point.normalizedDailyPercent >= 0 ? "#d96a7d" : "#36ae87",
        })));

        const visibleRange = chartRef.current?.timeScale().getVisibleRange();
        if (visibleRange) derivativesChartRef.current?.timeScale().setVisibleRange(visibleRange);
        else derivativesChartRef.current?.timeScale().fitContent();
        if (liveFundingRef.current) applyLiveFunding(liveFundingRef.current);
      } catch (cause) {
        if (disposed || (cause instanceof DOMException && cause.name === "AbortError")) return;
        setDerivativesError(cause instanceof Error ? cause.message : "Не удалось загрузить историю деривативов");
      } finally {
        if (!disposed) setDerivativesLoading(false);
      }
    };

    void loadHistory();
    const timer = window.setInterval(() => { void loadHistory(); }, 5 * 60_000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      activeController?.abort();
    };
  }, [digashMode, compact, symbol, interval, derivativesRange, showRsi, chartOffset, applyLiveFunding]);

  useEffect(() => {
    if (!digashMode || compact) return;
    return marketStream.subscribeMarkPrices((updates) => {
      const latest = updates
        .filter((update) => update.symbol === symbol)
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (latest) applyLiveFunding(latest);
    });
  }, [digashMode, compact, symbol, applyLiveFunding]);

  useEffect(() => {
    marketActivityRef.current = {
      quoteVolume: marketVolume24h,
      trades24h: marketTrades24h,
      changePercent: marketChangePercent,
    };
  }, [marketVolume24h, marketTrades24h, marketChangePercent]);

  const drawVwapDvaFill = useCallback(() => {
    const canvas = vwapDvaFillCanvasRef.current;
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    if (!canvas || !chart || !series || !digashMode || compact) return;

    const dva = getCurrentSessionVwapDvaData(candleDataRef.current);
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    if (!dva || dva.points.length < 2) return;

    // Fill only the developing Value Area between Session VWAP and ±1σ.
    // The ±1.5σ and ±2σ deviations remain line-only, as in the DVA setup.
    const coordinates = dva.points.map((point) => {
      const x = chart.timeScale().timeToCoordinate(point.time as UTCTimestamp);
      const meanY = series.priceToCoordinate(point.vwap);
      const upperY = series.priceToCoordinate(point.upper1);
      const lowerY = series.priceToCoordinate(point.lower1);
      return x === null || meanY === null || upperY === null || lowerY === null
        ? null
        : { x: Number(x), meanY: Number(meanY), upperY: Number(upperY), lowerY: Number(lowerY) };
    }).filter((point): point is { x: number; meanY: number; upperY: number; lowerY: number } => point !== null);
    if (coordinates.length < 2) return;

    const fillBand = (edge: "upperY" | "lowerY") => {
      context.beginPath();
      coordinates.forEach((point, index) => {
        if (index === 0) context.moveTo(point.x, point.meanY);
        else context.lineTo(point.x, point.meanY);
      });
      for (let index = coordinates.length - 1; index >= 0; index -= 1) {
        const point = coordinates[index];
        context.lineTo(point.x, point[edge]);
      }
      context.closePath();
      context.fill();
    };
    context.fillStyle = "rgba(112,157,213,.075)";
    fillBand("upperY");
    fillBand("lowerY");
  }, [digashMode, compact]);

  const syncPrice = useCallback((price: number) => {
    pendingPriceRef.current = price;
    if (priceFrameRef.current !== null) return;
    priceFrameRef.current = requestAnimationFrame(() => {
      if (pendingPriceRef.current !== null) setCurrentPrice(pendingPriceRef.current);
      priceFrameRef.current = null;
    });
  }, []);

  const drawVolumeProfile = useCallback(() => {
    const canvas = volumeProfileCanvasRef.current;
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    if (!canvas || !chart || !series || !showVolumeProfile) {
      const context = canvas?.getContext("2d");
      if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const data = candleDataRef.current;
    const logical = chart.timeScale().getVisibleLogicalRange();
    if (data.length < 3 || !logical) return;
    const from = Math.max(0, Math.floor(logical.from));
    const to = Math.min(data.length - 1, Math.ceil(logical.to));
    const visible = data.slice(from, to + 1);
    if (visible.length < 3) return;

    const minPrice = Math.min(...visible.map((item) => item.low));
    const maxPrice = Math.max(...visible.map((item) => item.high));
    const range = maxPrice - minPrice;
    if (!(range > 0)) return;

    const binCount = 48;
    const step = range / binCount;
    const volumes = Array.from({ length: binCount }, () => 0);
    for (const candle of visible) {
      const candleLow = Math.min(candle.low, candle.high);
      const candleHigh = Math.max(candle.low, candle.high);
      const lowIndex = Math.max(0, Math.min(binCount - 1, Math.floor((candleLow - minPrice) / step)));
      const highIndex = Math.max(0, Math.min(binCount - 1, Math.floor((candleHigh - minPrice) / step)));
      const volume = Math.max(0, candle.quoteVolume || candle.volume || 0);
      const touchedBins = Math.max(1, highIndex - lowIndex + 1);
      for (let bin = lowIndex; bin <= highIndex; bin += 1) volumes[bin] += volume / touchedBins;
    }

    const total = volumes.reduce((sum, volume) => sum + volume, 0);
    if (!total) return;
    const poc = volumes.indexOf(Math.max(...volumes));
    const valueArea = new Set<number>([poc]);
    let valueAreaVolume = volumes[poc];
    let low = poc - 1;
    let high = poc + 1;
    while (valueAreaVolume < total * 0.7 && (low >= 0 || high < binCount)) {
      const lowerVolume = low >= 0 ? volumes[low] : -1;
      const upperVolume = high < binCount ? volumes[high] : -1;
      if (upperVolume >= lowerVolume) {
        valueArea.add(high);
        valueAreaVolume += Math.max(0, upperVolume);
        high += 1;
      } else {
        valueArea.add(low);
        valueAreaVolume += Math.max(0, lowerVolume);
        low -= 1;
      }
    }

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);

    const maxVolume = Math.max(...volumes);
    const maxBarWidth = Math.max(26, rect.width - 6);
    const valueAreaIndices = [...valueArea].sort((a, b) => a - b);
    const valueAreaLowPrice = minPrice + valueAreaIndices[0] * step;
    const valueAreaHighPrice = minPrice + (valueAreaIndices[valueAreaIndices.length - 1] + 1) * step;
    const valueAreaLowY = series.priceToCoordinate(valueAreaLowPrice);
    const valueAreaHighY = series.priceToCoordinate(valueAreaHighPrice);
    if (valueAreaLowY !== null && valueAreaHighY !== null) {
      context.fillStyle = "rgba(121,92,235,.065)";
      context.fillRect(rect.width - maxBarWidth, Math.min(valueAreaLowY, valueAreaHighY), maxBarWidth, Math.abs(valueAreaLowY - valueAreaHighY));
    }
    for (let index = 0; index < binCount; index += 1) {
      if (!volumes[index]) continue;
      const bottomPrice = minPrice + index * step;
      const topPrice = bottomPrice + step;
      const yTop = series.priceToCoordinate(topPrice);
      const yBottom = series.priceToCoordinate(bottomPrice);
      if (yTop === null || yBottom === null) continue;
      const barTop = Math.min(yTop, yBottom);
      const barHeight = Math.max(1, Math.abs(yBottom - yTop) - 0.5);
      const barWidth = Math.max(1, (volumes[index] / maxVolume) * maxBarWidth);
      const isPoc = index === poc;
      const inValueArea = valueArea.has(index);
      context.fillStyle = isPoc ? "rgba(121,92,235,.86)" : inValueArea ? "rgba(121,92,235,.52)" : "rgba(121,92,235,.22)";
      context.fillRect(rect.width - barWidth, barTop, barWidth, barHeight);
    }

    const pocPrice = minPrice + (poc + 0.5) * step;
    const pocY = series.priceToCoordinate(pocPrice);
    if (pocY !== null) {
      context.strokeStyle = "rgba(164,139,255,.96)";
      context.lineWidth = 1;
      context.setLineDash([3, 3]);
      context.beginPath(); context.moveTo(0, pocY); context.lineTo(rect.width, pocY); context.stroke();
      context.setLineDash([]);
      context.fillStyle = "rgba(164,139,255,.98)";
      context.font = "10px Inter, sans-serif";
      context.textAlign = "right";
      context.fillText("POC", rect.width - 5, Math.max(11, pocY - 3));
    }
    for (const [label, price] of [["VAH", valueAreaHighPrice], ["VAL", valueAreaLowPrice]] as const) {
      const y = series.priceToCoordinate(price);
      if (y === null) continue;
      context.strokeStyle = "rgba(121,92,235,.55)";
      context.lineWidth = 1;
      context.setLineDash([2, 4]);
      context.beginPath(); context.moveTo(0, y); context.lineTo(rect.width, y); context.stroke();
      context.setLineDash([]);
      context.fillStyle = "rgba(196,181,253,.92)";
      context.font = "9px Inter, sans-serif";
      context.textAlign = "right";
      context.fillText(label, rect.width - 5, Math.max(10, y - 2));
    }
    context.fillStyle = "rgba(196,181,253,.85)";
    context.font = "9px Inter, sans-serif";
    context.textAlign = "right";
    context.fillText("OHLCV EST.", rect.width - 5, 12);
  }, [showVolumeProfile]);

  const drawLiquidationBubbles = useCallback(() => {
    const canvas = liquidationCanvasRef.current;
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !chart || !series || !showLiquidations) {
      if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);

    const cutoff = Date.now() - 10 * 60 * 1000;
    const visibleRange = chart.timeScale().getVisibleLogicalRange();
    const data = candleDataRef.current;
    const visibleEvents = liquidationsRef.current
      .filter((event) => event.symbol === symbol && event.eventTime >= cutoff && event.notional > 0)
      .sort((a, b) => a.tradeTime - b.tradeTime);
    if (!visibleEvents.length || !data.length) return;

    const minLogical = visibleRange?.from ?? -Infinity;
    const maxLogical = visibleRange?.to ?? Infinity;
    for (const event of visibleEvents) {
      // Exchange events occur inside a candle. Lightweight Charts only maps exact bar times,
      // so interpolate between the surrounding candle centres instead of asking it to map
      // an arbitrary millisecond timestamp (which would return null for 1m/5m/15m bars).
      const eventSeconds = event.tradeTime / 1000;
      let left = 0;
      let right = data.length - 1;
      let candleIndex = -1;
      while (left <= right) {
        const middle = (left + right) >> 1;
        if (data[middle].time <= eventSeconds) { candleIndex = middle; left = middle + 1; }
        else right = middle - 1;
      }
      if (candleIndex < 0) continue;
      const candle = data[candleIndex];
      const candleX = chart.timeScale().timeToCoordinate(candle.time as UTCTimestamp);
      if (candleX === null) continue;
      let x = candleX;
      const nextCandle = data[candleIndex + 1];
      if (nextCandle) {
        const nextX = chart.timeScale().timeToCoordinate(nextCandle.time as UTCTimestamp);
        if (nextX !== null && nextCandle.time > candle.time) {
          const fraction = Math.max(0, Math.min(1, (eventSeconds - candle.time) / (nextCandle.time - candle.time)));
          x = (candleX + (nextX - candleX) * fraction) as typeof candleX;
        }
      }
      const y = series.priceToCoordinate(event.price);
      if (y === null) continue;
      const logical = chart.timeScale().coordinateToLogical(x);
      if (logical !== null && (logical < minLogical - 1 || logical > maxLogical + 1)) continue;
      if (x < -24 || x > rect.width + 24 || y < -24 || y > rect.height + 24) continue;

      // Absolute size mapping in USD notional, so a $1m event is consistently larger
      // than a $10k event even when the visible sample changes.
      const logNotional = Math.log10(Math.max(1, event.notional));
      const radius = 4.5 + Math.min(1, Math.max(0, (logNotional - 3.5) / 4.5)) * 10.5;
      const isBuy = event.side === "BUY";
      const color = isBuy ? "10,157,97" : "217,38,70";
      context.save();
      context.globalAlpha = .18;
      context.fillStyle = `rgba(${color},.8)`;
      context.beginPath(); context.arc(x, y, radius + 4, 0, Math.PI * 2); context.fill();
      context.globalAlpha = .3;
      context.beginPath(); context.arc(x, y, radius + 1.5, 0, Math.PI * 2); context.fill();
      context.globalAlpha = .88;
      context.fillStyle = `rgba(${color},.9)`;
      context.strokeStyle = `rgba(${color},1)`;
      context.lineWidth = 1.1;
      context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill(); context.stroke();
      const label = compactNumber(event.notional) + "$";
      context.font = "600 9px Inter, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "bottom";
      context.fillStyle = isBuy ? "rgba(83,198,150,.95)" : "rgba(244,111,131,.96)";
      context.shadowColor = "rgba(8,8,10,.92)";
      context.shadowBlur = 3;
      context.fillText(label, x, y - radius - 3);
      context.restore();
    }
  }, [showLiquidations, symbol]);

  const drawStructure = useCallback((snapshot: StructureSnapshot) => {
    structureRef.current = snapshot;
    publishStructure(symbol, interval, snapshot);

    const settings = structureSettingsRef.current;
    // The chart gets its own visual overlays. The published detector snapshot
    // above remains untouched, so formation detection keeps the original ATR
    // levels and two-pivot trendline context.
    const visualRays = settings.visualLevelMode === "digash"
      ? calculateDigashVisualLevels(candleDataRef.current.slice(-settings.digashLevelHistoryBars), settings)
      : snapshot.rays;
    const visualTrendlines = calculateDigashTrendLines(
      candleDataRef.current.slice(-settings.trendlineHistoryBars),
      interval,
      settings.trendlinePeriod,
    );
    const displaySnapshot: StructureSnapshot = {
      ...snapshot,
      rays: visualRays,
      trendlines: visualTrendlines,
    };
    setStructure(displaySnapshot);

    const chart = chartRef.current;
    if (!chart || !candleSeriesRef.current) return;

    for (const ray of raySeriesRef.current) {
      try { chart.removeSeries(ray.series); } catch { /* chart may be disposing */ }
    }
    raySeriesRef.current = [];
    for (const item of trendlineSeriesRef.current) {
      try { chart.removeSeries(item.series); } catch { /* chart may be disposing */ }
    }
    trendlineSeriesRef.current = [];

    const lastTime = candleDataRef.current.at(-1)?.time;
    if (levelsVisibleRef.current && lastTime) {
      const levels: StructureLevel[] = displaySnapshot.rays ?? [
        ...displaySnapshot.resistance.slice(0, 4),
        ...displaySnapshot.support.slice(0, 4),
      ];
      for (const level of levels) {
        const startTime = level.rayStartTime ?? level.lastTouchTime;
        if (startTime >= lastTime) continue;
        const isSupport = level.side === "support";
        const ray = chart.addSeries(LineSeries, {
          color: settings.visualLevelMode === "digash" ? "#a5a2ad" : appearance.horizontalLevelColor,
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

    if (trendlinesVisibleRef.current && lastTime) {
      for (const line of displaySnapshot.trendlines) {
        const elapsed = line.endTime - line.startTime;
        if (elapsed <= 0 || line.endTime > lastTime) continue;
        const slope = (line.endPrice - line.startPrice) / elapsed;
        const endPrice = line.startPrice + slope * (lastTime - line.startTime);
        const series = chart.addSeries(LineSeries, {
          color: line.side === "upper" ? appearance.trendDownColor : appearance.trendUpColor,
          lineWidth: 1,
          lineStyle: 0,
          crosshairMarkerVisible: false,
          lastValueVisible: false,
          priceLineVisible: false,
          pointMarkersVisible: false,
          title: (line.side === "upper" ? "R" : "S") + " trend · " + line.touches,
        });
        series.setData([
          { time: line.startTime as UTCTimestamp, value: line.startPrice },
          { time: lastTime as UTCTimestamp, value: endPrice },
        ]);
        trendlineSeriesRef.current.push({ series, line });
      }
    }
  }, [appearance.horizontalLevelColor, appearance.trendDownColor, appearance.trendUpColor, interval, symbol]);

  useEffect(() => {
    densityWallsRef.current = [];
    if (!digashMode || compact) return;
    const radar = new BinanceDensityRadar();
    radar.start(
      [symbol],
      (walls) => { densityWallsRef.current = walls; },
      () => undefined,
    );
    return () => {
      radar.stop();
      densityWallsRef.current = [];
    };
  }, [digashMode, compact, symbol]);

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
    for (const item of trendlineSeriesRef.current) {
      const trendline = item.line;
      if (candle.time < trendline.endTime) continue;
      const elapsed = trendline.endTime - trendline.startTime;
      if (elapsed <= 0) continue;
      const slope = (trendline.endPrice - trendline.startPrice) / elapsed;
      const projected = trendline.startPrice + slope * (candle.time - trendline.startTime);
      item.series.update({ time: candle.time as UTCTimestamp, value: projected });
    }
    volumeSeries.update({
      time: candle.time as UTCTimestamp,
      value: candle.volume,
      color: candle.close >= candle.open
        ? appearance.upColor + "55"
        : appearance.downColor + "55",
    });

    const current = candleDataRef.current;
    if (current.length && current.at(-1)!.time === candle.time) {
      current[current.length - 1] = candle;
    } else {
      current.push(candle);
      if (current.length > 3000) {
        current.splice(0, current.length - 2500);
        candleSeries.setData(current.map(candleToChart));
        volumeSeries.setData(current.map((item) => ({
          time: item.time as UTCTimestamp,
          value: item.volume,
          color: item.close >= item.open
            ? appearance.upColor + "55"
            : appearance.downColor + "55",
        })));
      }
    }
    if (vwapDvaSeriesRef.current.length === 7 && digashMode && !compact) {
      const dva = getCurrentSessionVwapDvaData(current);
      if (dva) {
        if (vwapDvaSessionRef.current !== dva.sessionStartTime) {
          vwapDvaSeriesRef.current.forEach((line, index) => line.setData(dva.values[index]));
          vwapDvaSessionRef.current = dva.sessionStartTime;
        } else {
          const values = [
            dva.latest.vwap, dva.latest.upper1, dva.latest.lower1,
            dva.latest.upper15, dva.latest.lower15, dva.latest.upper2, dva.latest.lower2,
          ];
          vwapDvaSeriesRef.current.forEach((line, index) => {
            line.update({ time: dva.latest.time as UTCTimestamp, value: values[index] });
          });
        }
      }
    }
    if (rsiSeriesRef.current && digashMode && showRsi) {
      rsiSeriesRef.current.setData(calculateRsi(current));
    }
    if (digashMode && !compact) requestAnimationFrame(drawVwapDvaFill);
    if (showVolumeProfile) requestAnimationFrame(drawVolumeProfile);
    if (showLiquidations) requestAnimationFrame(drawLiquidationBubbles);
    lastTimeRef.current = candle.time;
    syncPrice(candle.close);
    setLastUpdate(Date.now());

    const levelCandles = breakoutLevelCandlesRef.current;
    if (isFormationSymbolAllowed(symbol) && current.length >= 30 && levelCandles.length >= 30) {
      const closedHistory = levelCandles.filter((item) => item.closed).slice(-600);
      if (closedHistory.length >= 30) {
        const setupSettings = structureSettingsRef.current;
        const settingsKey = JSON.stringify(setupSettings);
        const latestClosedTime = closedHistory.at(-1)?.time ?? 0;
        if (
          !breakoutStructureRef.current ||
          latestClosedTime !== breakoutStructureClosedTimeRef.current ||
          settingsKey !== breakoutStructureSettingsKeyRef.current
        ) {
          breakoutStructureRef.current = calculateStructure(closedHistory, {
            ...setupSettings,
            lookbackBars: Math.max(setupSettings.lookbackBars, Math.min(600, closedHistory.length)),
          });
          breakoutStructureClosedTimeRef.current = latestClosedTime;
          breakoutStructureSettingsKeyRef.current = settingsKey;
        }
        const setupStructure = breakoutStructureRef.current;
        if (!setupStructure) return;
        const marketActivity = marketActivityRef.current;
        const setupContext = {
          activity: marketActivity.quoteVolume !== null
            ? {
              quoteVolume: marketActivity.quoteVolume,
              trades24h: marketActivity.trades24h ?? undefined,
              changePercent: marketActivity.changePercent ?? undefined,
            }
            : undefined,
          trendlinePeriod: setupSettings.trendlinePeriod,
          trendlineHistoryBars: setupSettings.trendlineHistoryBars,
          trendlineAnchorSource: "high-low" as const,
          pivotRightBars: setupSettings.pivotRightBars,
        };
        const levelSetup = detectLevelBreakout(
          current,
          setupStructure,
          symbol,
          interval,
          setupContext,
          levelCandles,
        );
        if (levelSetup) addFormationEvent(levelSetup);
      }
    }

    if (candle.closed) {
      // Only Level breakout remains active in the live formation feed.
      // Other detector implementations are kept in source for later research.
      if (isFormationSymbolAllowed(symbol)) updateFormationOutcome(symbol, interval, candle);
      drawStructure(calculateStructure(current, structureSettingsRef.current));
    }
  }, [appearance.downColor, appearance.upColor, digashMode, compact, drawStructure, drawLiquidationBubbles, drawVolumeProfile, drawVwapDvaFill, interval, showLiquidations, showRsi, showVolumeProfile, symbol, syncPrice]);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const chart = createChart(container, {
      autoSize: false,
      width: container.clientWidth || 500,
      height: container.clientHeight || 250,
      layout: {
        background: { type: ColorType.Solid, color: appearance.background },
        textColor: "#9fa1a4",
        fontFamily: "Inter, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif",
        fontSize: digashMode ? 12 : compact ? 10 : 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
        horzLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(121, 92, 235, 0.42)", width: 1, style: 2 },
        horzLine: { color: "rgba(121, 92, 235, 0.42)", width: 1, style: 2 },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.08, bottom: appearance.showVolume ? 0.22 : 0.06 },
        mode: appearance.scaleMode === "logarithmic" ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        minimumWidth: compact ? 56 : 64,
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: digashMode ? chartOffset : 5,
        barSpacing: digashMode ? 4.5 : compact ? 6 : 8,
        minBarSpacing: 0.25,
        lockVisibleTimeRangeOnResize: true,
      },
      localization: {
        priceFormatter: (price: number) => price.toFixed(pricePrecision(price)),
      },
      handleScroll: { pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: false, pinch: true },
    });

    const handleWheelZoom = (event: WheelEvent) => {
      const bounds = container.getBoundingClientRect();
      const priceAxisWidth = compact ? 64 : 78;
      if (event.clientX >= bounds.right - priceAxisWidth) return;
      event.preventDefault();
      event.stopPropagation();
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 40 : event.deltaY;
      const sensitivity = digashMode ? 0.001 : 0.0007;
      const currentSpacing = chart.timeScale().options().barSpacing;
      const nextSpacing = Math.max(digashMode ? 0.25 : 0.5, Math.min(36, currentSpacing * Math.exp(-delta * sensitivity)));
      chart.timeScale().applyOptions({ barSpacing: nextSpacing });
    };
    container.addEventListener("wheel", handleWheelZoom, { passive: false, capture: true });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: appearance.upColor,
      downColor: appearance.downColor,
      borderVisible: false,
      wickUpColor: appearance.wickUpColor,
      wickDownColor: appearance.wickDownColor,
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
    volume.applyOptions({ visible: appearance.showVolume });
    volume.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      visible: false,
      borderVisible: false,
    });

    const vwapDvaSeries: Array<ISeriesApi<"Line">> = [];
    if (digashMode && !compact) {
      const bandDefinitions = [
        { title: "SESSION VWAP", color: "#f0c66c", width: 2 as const, style: 0 as const, last: true },
        { title: "DVA +1σ", color: "rgba(112,157,213,.84)", width: 1 as const, style: 0 as const, last: false },
        { title: "DVA -1σ", color: "rgba(112,157,213,.84)", width: 1 as const, style: 0 as const, last: false },
        { title: "DVA +1.5σ", color: "rgba(170,134,222,.78)", width: 1 as const, style: 2 as const, last: false },
        { title: "DVA -1.5σ", color: "rgba(170,134,222,.78)", width: 1 as const, style: 2 as const, last: false },
        { title: "DVA +2σ", color: "rgba(220,157,99,.82)", width: 1 as const, style: 3 as const, last: false },
        { title: "DVA -2σ", color: "rgba(220,157,99,.82)", width: 1 as const, style: 3 as const, last: false },
      ];
      for (const definition of bandDefinitions) {
        vwapDvaSeries.push(chart.addSeries(LineSeries, {
          color: definition.color,
          lineWidth: definition.width,
          lineStyle: definition.style,
          crosshairMarkerVisible: false,
          lastValueVisible: definition.last,
          priceLineVisible: false,
          title: definition.title,
          pointMarkersVisible: false,
        }));
      }
    }
    vwapDvaSeriesRef.current = vwapDvaSeries;
    vwapDvaSessionRef.current = null;

    let rsiChart: IChartApi | null = null;
    let rsiSeries: ISeriesApi<"Line"> | null = null;
    if (digashMode && showRsi && rsiContainerRef.current) {
      rsiChart = createChart(rsiContainerRef.current, {
        autoSize: false,
        width: rsiContainerRef.current.clientWidth || 500,
        height: rsiContainerRef.current.clientHeight || 100,
        layout: {
          background: { type: ColorType.Solid, color: appearance.background },
          textColor: "#9fa1a4",
          fontFamily: "Inter, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif",
          fontSize: 11,
          attributionLogo: false,
        },
        grid: {
          vertLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
          horzLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
        },
        rightPriceScale: { borderVisible: false, minimumWidth: 56 },
        timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: chartOffset, barSpacing: 4.5 },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: { color: "rgba(121, 92, 235, 0.42)", width: 1, style: 2 },
          horzLine: { color: "rgba(121, 92, 235, 0.25)", width: 1, style: 2 },
        },
      });
      rsiSeries = rsiChart.addSeries(LineSeries, {
        color: "#b5a6d9",
        lineWidth: 1,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      rsiSeries.createPriceLine({ price: 70, color: "rgba(159,161,164,.45)", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "70" });
      rsiSeries.createPriceLine({ price: 30, color: "rgba(159,161,164,.45)", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "30" });
      rsiChartRef.current = rsiChart;
      rsiSeriesRef.current = rsiSeries;
    }

    let derivativesChart: IChartApi | null = null;
    let openInterestSeries: ISeriesApi<"Line"> | null = null;
    let fundingSeries: ISeriesApi<"Histogram"> | null = null;
    if (digashMode && !compact && derivativesContainerRef.current) {
      const derivativesContainer = derivativesContainerRef.current;
      derivativesChart = createChart(derivativesContainer, {
        autoSize: false,
        width: derivativesContainer.clientWidth || 500,
        height: derivativesContainer.clientHeight || 100,
        layout: {
          background: { type: ColorType.Solid, color: appearance.background },
          textColor: "#9fa1a4",
          fontFamily: "Inter, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif",
          fontSize: 10,
          attributionLogo: false,
        },
        grid: {
          vertLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
          horzLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
        },
        leftPriceScale: { visible: true, borderVisible: false, minimumWidth: 62, scaleMargins: { top: 0.12, bottom: 0.12 } },
        rightPriceScale: { visible: true, borderVisible: false, minimumWidth: 62, scaleMargins: { top: 0.12, bottom: 0.12 } },
        timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: chartOffset, barSpacing: 4.5, lockVisibleTimeRangeOnResize: true },
        handleScroll: false,
        handleScale: false,
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: { color: "rgba(121, 92, 235, 0.42)", width: 1, style: 2 },
          horzLine: { color: "rgba(121, 92, 235, 0.22)", width: 1, style: 2 },
        },
        localization: {
          priceFormatter: (value: number) => compactNumber(value),
        },
      });
      openInterestSeries = derivativesChart.addSeries(LineSeries, {
        priceScaleId: "left",
        color: "#9a86ff",
        lineWidth: 2,
        crosshairMarkerVisible: true,
        lastValueVisible: true,
        priceLineVisible: false,
        priceFormat: { type: "custom", formatter: (value: number) => compactNumber(value), minMove: 1 },
      });
      fundingSeries = derivativesChart.addSeries(HistogramSeries, {
        priceScaleId: "right",
        color: "#36ae87",
        base: 0,
        lastValueVisible: true,
        priceLineVisible: false,
        priceFormat: { type: "custom", formatter: (value: number) => value.toFixed(3) + "%", minMove: 0.0001 },
      });
      derivativesChartRef.current = derivativesChart;
      openInterestSeriesRef.current = openInterestSeries;
      fundingSeriesRef.current = fundingSeries;
    }

    let chartDisposed = false;
    let resizeFrame = 0;
    const resizeChart = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        if (chartDisposed) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (width > 0 && height > 0) chart.resize(width, height);
        const rsiContainer = rsiContainerRef.current;
        if (rsiChart && rsiContainer) {
          const rsiWidth = rsiContainer.clientWidth;
          const rsiHeight = rsiContainer.clientHeight;
          if (rsiWidth > 0 && rsiHeight > 0) rsiChart.resize(rsiWidth, rsiHeight);
        }
        const derivativesContainer = derivativesContainerRef.current;
        if (derivativesChart && derivativesContainer) {
          const derivativesWidth = derivativesContainer.clientWidth;
          const derivativesHeight = derivativesContainer.clientHeight;
          if (derivativesWidth > 0 && derivativesHeight > 0) derivativesChart.resize(derivativesWidth, derivativesHeight);
        }
      });
    };
    const chartResizeObserver = new ResizeObserver(resizeChart);
    chartResizeObserver.observe(container);
    if (rsiContainerRef.current && rsiChart) chartResizeObserver.observe(rsiContainerRef.current);
    if (derivativesContainerRef.current && derivativesChart) chartResizeObserver.observe(derivativesContainerRef.current);
    resizeChart();

    chartRef.current = chart;
    candleSeriesRef.current = candles;
    volumeSeriesRef.current = volume;
    return () => {
      chartDisposed = true;
      chartResizeObserver.disconnect();
      cancelAnimationFrame(resizeFrame);
      if (priceFrameRef.current !== null) cancelAnimationFrame(priceFrameRef.current);
      container.removeEventListener("wheel", handleWheelZoom, true);
      // Lightweight Charts can have one paint RAF queued when React unmounts
      // the page. Let that paint finish before disposing its canvas binding.
      window.setTimeout(() => {
        chart.remove();
        rsiChart?.remove();
        derivativesChart?.remove();
      }, 40);
      rsiChartRef.current = null;
      rsiSeriesRef.current = null;
      vwapDvaSeriesRef.current = [];
      vwapDvaSessionRef.current = null;
      derivativesChartRef.current = null;
      openInterestSeriesRef.current = null;
      fundingSeriesRef.current = null;
      manualPriceLinesRef.current = [];
      manualLineSeriesRef.current = [];
      dailyPriceLinesRef.current = [];
      pendingTrendPointRef.current = null;
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      trendlineSeriesRef.current = [];
      raySeriesRef.current = [];
      hasLoadedRef.current = false;
    };
  }, [symbol, interval, compact, digashMode, showRsi, chartOffset]);

  useEffect(() => {
    let disposed = false;
    let cleanupSocket: (() => void) | null = null;
    let cleanupLevelSocket: (() => void) | null = null;
    let cleanupTicker: (() => void) | null = null;
    const controller = new AbortController();
    const levelInterval = getLevelStructureInterval(interval);
    setLoading(true);
    setError(null);
    hasLoadedRef.current = false;
    candleDataRef.current = [];
    pendingLiveCandlesRef.current.clear();
    lastTimeRef.current = 0;
    setStructure(null);
    structureRef.current = null;
    trendlineSeriesRef.current = [];
    breakoutStructureRef.current = null;
    breakoutLevelCandlesRef.current = [];
    pendingBreakoutLevelCandlesRef.current.clear();
    breakoutStructureClosedTimeRef.current = 0;
    breakoutStructureSettingsKeyRef.current = "";
    setCurrentPrice(null);

    // Update the breakout reference series first. For same-timeframe detection,
    // applyLiveCandle must see the latest completed candle in this cache.
    cleanupLevelSocket = marketStream.subscribeKline(symbol, levelInterval, (levelCandle) => {
      if (!hasLoadedRef.current) {
        pendingBreakoutLevelCandlesRef.current.set(levelCandle.time, levelCandle);
        if (pendingBreakoutLevelCandlesRef.current.size > 30) {
          const oldest = pendingBreakoutLevelCandlesRef.current.keys().next().value;
          if (oldest !== undefined) pendingBreakoutLevelCandlesRef.current.delete(oldest);
        }
        return;
      }
      const currentLevelCandles = breakoutLevelCandlesRef.current;
      const previousLevelCandle = currentLevelCandles.at(-1);
      if (previousLevelCandle && levelCandle.time < previousLevelCandle.time) return;
      if (previousLevelCandle?.time === levelCandle.time) currentLevelCandles[currentLevelCandles.length - 1] = levelCandle;
      else currentLevelCandles.push(levelCandle);
      if (currentLevelCandles.length > 620) currentLevelCandles.splice(0, currentLevelCandles.length - 600);
    });
    cleanupSocket = marketStream.subscribeKline(symbol, interval, applyLiveCandle);
    cleanupTicker = marketStream.subscribeTickers((tickers) => {
      const ticker = tickers.find((item) => item.symbol === symbol);
      if (!ticker) return;
      setChangePercent(ticker.changePercent);
      setVolume24h(ticker.quoteVolume);
    });

    const chartHistoryPromise = fetchKlines(symbol, interval, chartHistory, controller.signal);
    const levelHistoryPromise = levelInterval === interval
      ? chartHistoryPromise
      : fetchKlines(symbol, levelInterval, 600, controller.signal).catch(() => [] as Candle[]);
    Promise.all([chartHistoryPromise, levelHistoryPromise])
      .then(([loadedCandles, loadedLevelCandles]) => {
        if (disposed || !loadedCandles.length) return;
        const candleMap = new Map(loadedCandles.map((candle) => [candle.time, candle]));
        for (const [time, liveCandle] of pendingLiveCandlesRef.current) {
          const existing = candleMap.get(time);
          if (!existing || liveCandle.time >= existing.time) candleMap.set(time, liveCandle);
        }
        pendingLiveCandlesRef.current.clear();
        const candles = [...candleMap.values()].sort((a, b) => a.time - b.time);
        candleDataRef.current = candles;
        const levelCandleMap = new Map(loadedLevelCandles.map((candle) => [candle.time, candle]));
        for (const [time, liveCandle] of pendingBreakoutLevelCandlesRef.current) {
          const existing = levelCandleMap.get(time);
          if (!existing || liveCandle.time >= existing.time) levelCandleMap.set(time, liveCandle);
        }
        pendingBreakoutLevelCandlesRef.current.clear();
        breakoutLevelCandlesRef.current = [...levelCandleMap.values()].sort((a, b) => a.time - b.time).slice(-600);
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
        if (vwapDvaSeriesRef.current.length === 7 && digashMode && !compact) {
          const dva = getCurrentSessionVwapDvaData(candles);
          if (dva) {
            vwapDvaSeriesRef.current.forEach((line, index) => line.setData(dva.values[index]));
            vwapDvaSessionRef.current = dva.sessionStartTime;
          }
          requestAnimationFrame(drawVwapDvaFill);
        }
        volume.setData(candles.map((candle) => ({
          time: candle.time as UTCTimestamp,
          value: candle.volume,
          color: candle.close >= candle.open
            ? appearance.upColor + "55"
            : appearance.downColor + "55",
        })));
        volume.applyOptions({ visible: appearance.showVolume });
        if (rsiSeriesRef.current && digashMode && showRsi) {
          rsiSeriesRef.current.setData(calculateRsi(candles));
        }
        // Start on a practical recent window; older loaded bars stay available to zoom out/pan.
        const initialVisibleBars = compact ? 240 : digashMode ? 650 : 450;
        const to = candles.length - 1 + (digashMode ? chartOffset : 5);
        const from = Math.max(0, to - initialVisibleBars);
        const initialRange = { from, to };
        chart.timeScale().setVisibleLogicalRange(initialRange);
        if (rsiChartRef.current && digashMode && showRsi) {
          rsiChartRef.current.timeScale().setVisibleLogicalRange({
            from: from - RSI_PERIOD,
            to: to - RSI_PERIOD,
          });
        }
        syncPrice(candles.at(-1)!.close);
        drawStructure(calculateStructure(candles, structureSettingsRef.current));
        if (showVolumeProfile) requestAnimationFrame(drawVolumeProfile);
        if (showLiquidations) requestAnimationFrame(drawLiquidationBubbles);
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
      cleanupLevelSocket?.();
      cleanupTicker?.();
    };
  }, [symbol, interval, applyLiveCandle, drawStructure, drawLiquidationBubbles, drawVolumeProfile, syncPrice, chartHistory, refreshKey, appearance.showVolume, digashMode, showRsi, showVolumeProfile, showLiquidations]);

  useEffect(() => {
    const chart = chartRef.current;
    const candles = candleSeriesRef.current;
    const volume = volumeSeriesRef.current;
    if (chart) {
      chart.applyOptions({
        layout: { background: { type: ColorType.Solid, color: appearance.background }, textColor: "#9fa1a4" },
        grid: {
          vertLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
          horzLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
        },
        rightPriceScale: { mode: appearance.scaleMode === "logarithmic" ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal },
      });
    }
    candles?.applyOptions({
      upColor: appearance.upColor,
      downColor: appearance.downColor,
      wickUpColor: appearance.wickUpColor,
      wickDownColor: appearance.wickDownColor,
    });
    volume?.applyOptions({ visible: appearance.showVolume });
    if (rsiChartRef.current) {
      rsiChartRef.current.applyOptions({
        layout: { background: { type: ColorType.Solid, color: appearance.background } },
        grid: {
          vertLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
          horzLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
        },
      });
    }
    if (derivativesChartRef.current) {
      derivativesChartRef.current.applyOptions({
        layout: { background: { type: ColorType.Solid, color: appearance.background } },
        grid: {
          vertLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
          horzLines: { color: appearance.showGrid ? appearance.gridColor : "#0e0e18" },
        },
      });
    }
  }, [appearance]);

  useEffect(() => {
    const mainChart = chartRef.current;
    const derivativesChart = derivativesChartRef.current;
    if (!digashMode || compact || !mainChart || !derivativesChart) return;
    const syncVisibleRange = (range: unknown) => {
      if (!range || typeof range !== "object") return;
      const visible = range as { from: UTCTimestamp; to: UTCTimestamp };
      if (!Number.isFinite(Number(visible.from)) || !Number.isFinite(Number(visible.to))) return;
      try {
        derivativesChart.timeScale().setVisibleRange({ from: visible.from, to: visible.to });
      } catch {
        // The data pane can have a shorter history than the price chart.
      }
    };
    mainChart.timeScale().subscribeVisibleTimeRangeChange(syncVisibleRange);
    const currentRange = mainChart.timeScale().getVisibleRange();
    if (currentRange) syncVisibleRange(currentRange);
    return () => mainChart.timeScale().unsubscribeVisibleTimeRangeChange(syncVisibleRange);
  }, [digashMode, compact, symbol, interval, derivativesRange, showRsi, chartOffset]);

  useEffect(() => {
    const chart = chartRef.current;
    const canvas = vwapDvaFillCanvasRef.current;
    if (!digashMode || compact || !chart || !canvas) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(drawVwapDvaFill);
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(canvas);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(schedule);
      observer.disconnect();
    };
  }, [digashMode, compact, drawVwapDvaFill, symbol, interval, chartOffset]);

  useEffect(() => {
    const chart = chartRef.current;
    const canvas = volumeProfileCanvasRef.current;
    if (!showVolumeProfile || !chart || !canvas) {
      drawVolumeProfile();
      return;
    }
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(drawVolumeProfile);
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(canvas);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(schedule);
      observer.disconnect();
    };
  }, [drawVolumeProfile, showVolumeProfile, symbol, interval]);

  useEffect(() => {
    if (!showLiquidations) return;
    const unsubscribe = marketStream.subscribeLiquidations((event) => {
      if (event.symbol !== symbol) return;
      setLiquidations((current) => {
        const cutoff = Date.now() - 10 * 60 * 1000;
        const next = current.filter((item) => item.eventTime >= cutoff && item.id !== event.id);
        next.push(event);
        return next.slice(-500);
      });
    });
    return unsubscribe;
  }, [showLiquidations, symbol]);

  useEffect(() => {
    const chart = chartRef.current;
    const canvas = liquidationCanvasRef.current;
    if (!showLiquidations || !chart || !canvas) {
      drawLiquidationBubbles();
      return;
    }
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(drawLiquidationBubbles);
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(canvas);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(schedule);
      observer.disconnect();
    };
  }, [drawLiquidationBubbles, showLiquidations, symbol, interval]);

  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;
    for (const line of dailyPriceLinesRef.current) {
      try { series.removePriceLine(line); } catch { /* line already removed */ }
    }
    dailyPriceLinesRef.current = [];
    if (digashMode && dailyHighLow && dailyRange && dailyRange.high > dailyRange.low) {
      dailyPriceLinesRef.current = [
        series.createPriceLine({ price: dailyRange.high, color: "rgba(217,38,70,.85)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "24H HIGH" }),
        series.createPriceLine({ price: dailyRange.low, color: "rgba(10,157,97,.85)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "24H LOW" }),
      ];
    }
    return () => {
      for (const line of dailyPriceLinesRef.current) {
        try { series.removePriceLine(line); } catch { /* line already removed */ }
      }
      dailyPriceLinesRef.current = [];
    };
  }, [dailyHighLow, dailyRange?.high, dailyRange?.low, digashMode]);

  useEffect(() => {
    setLevelsVisible(levelsEnabled);
  }, [levelsEnabled]);

  useEffect(() => {
    setTrendlinesVisible(trendlinesEnabled);
  }, [trendlinesEnabled]);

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
    const container = containerRef.current;
    const series = candleSeriesRef.current;
    if (!container || !series || !digashMode) return;
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      const bounds = container.getBoundingClientRect();
      const price = series.coordinateToPrice(event.clientY - bounds.top);
      if (price === null) return;
      const line = series.createPriceLine({
        price,
        color: "#d8d2e8",
        lineWidth: 1,
        lineStyle: 0,
        axisLabelVisible: true,
        title: "Луч · ПКМ",
      });
      manualPriceLinesRef.current.push({ series, line });
    };
    container.addEventListener("contextmenu", handleContextMenu);
    return () => container.removeEventListener("contextmenu", handleContextMenu);
  }, [digashMode, symbol, interval]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    if (!chart || !series || !digashMode || !drawingTool || drawingTool === "cursor" || drawingTool === "magnet" || drawingTool === "volume-profile") return;

    const addPriceLine = (price: number, title: string, color: string, lineStyle: 2 | 0 = 2) => {
      const line = series.createPriceLine({
        price,
        color,
        lineWidth: 1,
        lineStyle,
        axisLabelVisible: true,
        title,
      });
      manualPriceLinesRef.current.push({ series, line });
    };
    const addSegment = (first: { time: number; price: number }, second: { time: number; price: number }, title = "Drawing") => {
      const line = chart.addSeries(LineSeries, {
        color: "#937bee",
        lineWidth: 2,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
        title,
      });
      line.setData([
        { time: first.time as UTCTimestamp, value: first.price },
        { time: second.time as UTCTimestamp, value: second.price },
      ]);
      manualLineSeriesRef.current.push(line);
    };
    const clearDrawings = () => {
      for (const item of manualPriceLinesRef.current) {
        try { item.series.removePriceLine(item.line); } catch { /* line already removed */ }
      }
      manualPriceLinesRef.current = [];
      for (const item of manualLineSeriesRef.current) {
        try { chart.removeSeries(item); } catch { /* series already removed */ }
      }
      manualLineSeriesRef.current = [];
      pendingTrendPointRef.current = null;
    };

    const handleClick = (param: Parameters<IChartApi["subscribeClick"]>[0] extends (arg: infer P) => void ? P : never) => {
      if (drawingTool === "delete") { clearDrawings(); return; }
      if (!param.point) return;
      const pointTime = typeof param.time === "number" ? param.time : candleDataRef.current.at(-1)?.time;
      if (typeof pointTime !== "number") return;
      const chartPrice = series.coordinateToPrice(param.point.y);
      if (chartPrice === null) return;
      let price = Number(chartPrice);
      if (magnetEnabled && candleDataRef.current.length) {
        let nearest = Number.POSITIVE_INFINITY;
        let snapped = price;
        for (const candle of candleDataRef.current) {
          for (const candidate of [candle.open, candle.high, candle.low, candle.close]) {
            const distance = Math.abs(candidate - price);
            if (distance < nearest) { nearest = distance; snapped = candidate; }
          }
        }
        price = snapped;
      }
      const point = { time: pointTime, price };

      if (drawingTool === "horizontal-ray") {
        addPriceLine(price, "Manual level", "#937bee", 0);
        return;
      }
      if (drawingTool === "text") {
        const label = window.prompt("Подпись на графике", "FoWi note");
        if (label === null) return;
        addPriceLine(price, label.trim() || "FoWi note", "#e6c46a", 0);
        return;
      }
      if (drawingTool === "line" || drawingTool === "trend-ray" || drawingTool === "brush" || drawingTool === "rectangle" || drawingTool === "ruler" || drawingTool === "fibonacci" || drawingTool === "long-position" || drawingTool === "short-position") {
        if (!pendingTrendPointRef.current) {
          pendingTrendPointRef.current = point;
          return;
        }
        const first = pendingTrendPointRef.current;
        pendingTrendPointRef.current = null;
        if (drawingTool === "line") {
          addSegment(first, point, "Manual line");
        } else if (drawingTool === "trend-ray") {
          const last = candleDataRef.current.at(-1)?.time ?? point.time;
          const slope = (point.price - first.price) / Math.max(1, point.time - first.time);
          const projected = first.price + slope * (last - first.time);
          addSegment(first, { time: last, price: projected }, "Trend ray");
        } else if (drawingTool === "brush") {
          addSegment(first, point, "Brush");
          pendingTrendPointRef.current = point;
        } else if (drawingTool === "rectangle") {
          const left = Math.min(first.time, point.time);
          const right = Math.max(first.time, point.time);
          const top = Math.max(first.price, point.price);
          const bottom = Math.min(first.price, point.price);
          addSegment({ time: left, price: top }, { time: right, price: top }, "Rectangle top");
          addSegment({ time: left, price: bottom }, { time: right, price: bottom }, "Rectangle bottom");
          addSegment({ time: left, price: bottom }, { time: left, price: top }, "Rectangle left");
          addSegment({ time: right, price: bottom }, { time: right, price: top }, "Rectangle right");
        } else if (drawingTool === "ruler") {
          const delta = point.price - first.price;
          const percent = first.price ? delta / first.price * 100 : 0;
          addSegment(first, point, `Δ ${delta >= 0 ? "+" : ""}${delta.toFixed(2)} (${percent.toFixed(2)}%)`);
          addPriceLine(first.price, "Ruler start", "#d7a84f");
          addPriceLine(point.price, `Ruler end · ${percent.toFixed(2)}%`, "#d7a84f");
        } else if (drawingTool === "fibonacci") {
          const low = Math.min(first.price, point.price);
          const high = Math.max(first.price, point.price);
          const ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
          for (const ratio of ratios) {
            const level = low + (high - low) * ratio;
            addPriceLine(level, `Fib ${(ratio * 100).toFixed(1)}%`, "#b59cfa");
          }
        } else if (drawingTool === "long-position" || drawingTool === "short-position") {
          const entry = first.price;
          const stop = point.price;
          const risk = Math.abs(entry - stop);
          if (risk <= 0) return;
          const isLong = drawingTool === "long-position";
          const target = entry + (isLong ? 2 : -2) * risk;
          const sideColor = isLong ? "#0a9d61" : "#d92646";
          addPriceLine(entry, isLong ? "LONG · ENTRY" : "SHORT · ENTRY", "#937bee", 0);
          addPriceLine(stop, "STOP", "#d92646", 0);
          addPriceLine(target, "TARGET · 2R", sideColor, 0);
        }
      }
    };
    chart.subscribeClick(handleClick);
    return () => chart.unsubscribeClick(handleClick);
  }, [digashMode, drawingTool, magnetEnabled]);

  useEffect(() => {
    const mainChart = chartRef.current;
    const rsiChart = rsiChartRef.current;
    if (!digashMode || !showRsi || !mainChart || !rsiChart) return;
    const syncVisibleRange = (range: { from: number; to: number } | null) => {
      if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) return;
      // RSI has no values for the first 14 candles; shift its logical range back
      // by the same number of bars so its timestamps stay aligned without asking
      // Lightweight Charts to map a time that does not exist in the RSI series.
      rsiChart.timeScale().setVisibleLogicalRange({
        from: range.from - RSI_PERIOD,
        to: range.to - RSI_PERIOD,
      });
    };
    mainChart.timeScale().subscribeVisibleLogicalRangeChange(syncVisibleRange);
    const currentRange = mainChart.timeScale().getVisibleLogicalRange();
    if (currentRange) syncVisibleRange(currentRange);
    return () => mainChart.timeScale().unsubscribeVisibleLogicalRangeChange(syncVisibleRange);
  }, [digashMode, showRsi, symbol, interval]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    if (!chart || !series || !digashMode) return;
    const wrapper = containerRef.current?.parentElement;
    if (!wrapper) return;
    const clearHoverPrice = () => {
      setHoverPrice(null);
      setHoverPriceY(null);
    };
    // Keep the quick alert visible while the pointer moves from the chart
    // onto the button; hide it only after leaving the whole plotting surface.
    wrapper.addEventListener("pointerleave", clearHoverPrice);
    const handleCrosshair = (param: Parameters<IChartApi["subscribeCrosshairMove"]>[0] extends (arg: infer P) => void ? P : never) => {
      if (!param.point) return;
      const price = series.coordinateToPrice(param.point.y);
      if (price === null) {
        setHoverPrice(null);
        setHoverPriceY(null);
        return;
      }
      setHoverPrice(Number(price));
      setHoverPriceY(param.point.y);
    };
    chart.subscribeCrosshairMove(handleCrosshair);
    return () => {
      chart.unsubscribeCrosshairMove(handleCrosshair);
      wrapper.removeEventListener("pointerleave", clearHoverPrice);
      clearHoverPrice();
    };
  }, [digashMode, symbol, interval]);

  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;
    const lines = priceAlerts.filter((alert) => alert.symbol === symbol && alert.triggeredAt === null).map((alert) => series.createPriceLine({
      price: alert.price,
      color: alert.direction === "above" ? "rgba(56,185,140,.95)" : "rgba(224,107,125,.95)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: alert.direction === "above" ? "🔔 ЦЕЛЬ ↑" : "🔔 ЦЕЛЬ ↓",
    }));
    return () => { for (const line of lines) { try { series.removePriceLine(line); } catch { /* chart may be disposing */ } } };
  }, [priceAlerts, symbol, interval]);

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
    <section className={"chart-card" + (compact ? " chart-card-compact" : "") + (digashMode ? " digash-chart-card" : "")} onMouseDown={onFocus}>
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
        {digashMode && (
          <div className="digash-chart-readouts">
            <div className="digash-chart-ohlc">{symbol} - {interval}</div>
            <div className="digash-chart-indicator-switches">
              <label title="Показывает состояние слоя ваших сделок"><input type="checkbox" checked={showMyTrades} onChange={(event) => window.dispatchEvent(new CustomEvent("fowi-trades-toggle", { detail: event.target.checked }))} />Мои сделки</label>
              <label title="Активные ценовые уведомления и переход к их настройке"><input type="checkbox" checked={showNotifications} onChange={(event) => window.dispatchEvent(new CustomEvent("fowi-notifications-toggle", { detail: event.target.checked }))} />Уведомления</label>
              <label title="Крупнейшие публичные force-order snapshots Binance USD-M за секунду"><input type="checkbox" checked={showLiquidations} onChange={(event) => window.dispatchEvent(new CustomEvent("fowi-liquidations-toggle", { detail: event.target.checked }))} />Ликвидации</label>
              <label title="Объём, изменение цены и корреляционные показатели"><input type="checkbox" checked={showTechnical} onChange={(event) => window.dispatchEvent(new CustomEvent("fowi-technical-toggle", { detail: event.target.checked }))} />Тех. данные о монете</label>
            </div>
            {showTechnical && <div className="digash-chart-data">
              {displayedVolume24h !== null && <span>Объём (24ч): <b>{compactNumber(displayedVolume24h)}</b></span>}
              {displayedChangePercent !== null && <span>Изм цены (24ч): <b className={displayedChangePercent >= 0 ? "positive" : "negative"}>{displayedChangePercent.toFixed(2)}%</b></span>}
              <span>Корреляция (24ч): <b>—</b></span>
            </div>}
            {showMyTrades && <div className="digash-chart-feature-note">
              <strong>Мои сделки</strong>
              <span>История сделок пока не подключена.</span>
              <span>FoWi не запрашивает торговые API-ключи. Данные появятся после отдельной настройки безопасного read-only источника.</span>
            </div>}
            {showNotifications && <div className="digash-chart-feature-note">
              <strong>Уведомления</strong>
              <span>{priceAlerts.filter((alert) => alert.symbol === symbol && alert.triggeredAt === null).length} активных ценовых уведомлений для {symbol}</span>
              {priceAlerts.filter((alert) => alert.symbol === symbol && alert.triggeredAt === null).slice(0, 3).map((alert) => <span key={alert.id}>{alert.direction === "above" ? "выше" : "ниже"} {alert.price.toLocaleString("en-US", { maximumFractionDigits: 8 })}</span>)}
              <button type="button" onClick={() => window.dispatchEvent(new Event("fowi-open-alerts"))}>Управлять уведомлениями</button>
            </div>}
          </div>
        )}
        <div ref={containerRef} className="chart-plot" />
        {digashMode && !compact && <canvas ref={vwapDvaFillCanvasRef} className="digash-dva-fill-canvas" aria-hidden="true" />}
        {digashMode && showVolumeProfile && <canvas ref={volumeProfileCanvasRef} className="digash-volume-profile-canvas" title="Профиль видимого диапазона · приближённая оценка по OHLCV" />}
        {digashMode && showLiquidations && <canvas ref={liquidationCanvasRef} className="digash-liquidation-canvas" title="Реальные события публичного Binance force-order потока · не все ликвидации" />}
        {digashMode && onCreatePriceAlert && hoverPrice !== null && hoverPriceY !== null && (
          <button
            type="button"
            className="digash-price-alert-quick"
            style={{
              top: `${Math.max(6, Math.min((containerRef.current?.clientHeight ?? 400) - 32, hoverPriceY - 14)) + (containerRef.current?.offsetTop ?? 0)}px`,
              right: "86px",
            }}
            title={`Поставить уведомление на ${hoverPrice.toFixed(precision)}`}
            aria-label={`Поставить уведомление на ${hoverPrice.toFixed(precision)}`}
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => { event.preventDefault(); event.stopPropagation(); onCreatePriceAlert(symbol, hoverPrice); }}
          ><Bell size={13} /><span>{hoverPrice.toFixed(precision)}</span></button>
        )}
        {loading && <div className="chart-overlay"><RefreshCw size={15} className="spin" /> Loading candles…</div>}
        {error && !loading && <div className="chart-overlay chart-error"><WifiOff size={15} />{error}</div>}
      </div>

      {digashMode && !compact && (
        <div className="digash-derivatives-panel" aria-label="История открытого интереса и funding">
          <div className="digash-derivatives-head">
            <div className="digash-derivatives-metric" title="Открытый интерес в денежном выражении по данным Binance USD-M">
              <span>OPEN INTEREST · USDT</span>
              <strong>{latestOpenInterest ? compactNumber(latestOpenInterest.openInterestValue) : "—"}</strong>
            </div>
            <div className="digash-derivatives-metric" title={currentFundingDailyPercent !== null
              ? `Текущая оценка funding в линейном эквиваленте за 24 часа. Интервал расчёта: ${fundingIntervalHours} ч.`
              : `Последняя рассчитанная ставка funding в линейном эквиваленте за 24 часа. Интервал расчёта: ${fundingIntervalHours} ч.`}>
              <span>FUNDING · 24H EQUIVALENT</span>
              <strong className={displayedFundingDailyPercent === null ? "" : displayedFundingDailyPercent >= 0 ? "negative" : "positive"}>
                {displayedFundingDailyPercent === null ? "—" : (displayedFundingDailyPercent >= 0 ? "+" : "") + displayedFundingDailyPercent.toFixed(4) + "%"}
              </strong>
            </div>
            <span className="digash-derivatives-interval">период funding: {fundingIntervalHours}h</span>
            <div className="digash-derivatives-ranges" role="group" aria-label="Период истории деривативов">
              {(["24h", "7d", "30d"] as DerivativesRange[]).map((range) => (
                <button key={range} type="button" className={derivativesRange === range ? "active" : ""} onClick={() => setDerivativesRange(range)}>
                  {range}
                </button>
              ))}
            </div>
            <span className={"digash-derivatives-status" + (derivativesError ? " warning" : "")}>
              {derivativesLoading ? "Загрузка…" : derivativesError ? "Частичные данные" : derivativesData ? currentFundingDailyPercent !== null ? "выплаты + live-оценка" : "история выплат" : "Ожидание данных"}
            </span>
          </div>
          <div ref={derivativesContainerRef} className="digash-derivatives-chart" />
          {derivativesError && <div className="digash-derivatives-warning" title={derivativesError}>Некоторые данные недоступны: {derivativesError}</div>}
        </div>
      )}

      {digashMode && showRsi && (
        <div className="digash-rsi-panel">
          <div className="digash-rsi-title">Индекс относительной силы (RSI)</div>
          <div ref={rsiContainerRef} className="digash-rsi-chart" />
        </div>
      )}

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