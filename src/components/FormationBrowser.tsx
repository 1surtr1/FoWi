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
  ChevronDown,
  Check,
  Star,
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
import type { Candle, FormationEvent, FormationKind, FormationStatus, Interval, MarketTicker, StructureLevel } from "../types";
import { getFormationEvents, getFormationStats, subscribeFormationEvents } from "../lib/formations";
import { formationScanner, type FormationScannerStatus } from "../lib/formationScanner";
import { isFormationSymbolAllowed } from "../lib/formationPolicy";

// Only the horizontal Level Breakout and the new VWAP DVA are active.
// Other detector implementations remain in source and history.
const ACTIVE_FORMATION_KINDS: FormationKind[] = ["Level breakout", "VWAP DVA"];
const kinds: Array<"All" | FormationKind> = ["All", ...ACTIVE_FORMATION_KINDS];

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
  if (event.vwapDva) {
    const dva = event.vwapDva;
    const setupLabel = dva.setup === "value-rejection" ? "VALUE REJECTION"
      : dva.setup === "breakout-retest" ? "BREAKOUT RETEST" : "REACCEPTANCE";
    return (
      <div className="formation-levels formation-context-levels">
        <div><span>SETUP / STATE</span><strong>{setupLabel} · {dva.state.toUpperCase()}</strong></div>
        <div><span>VWAP / VALUE</span><strong>{formatPrice(dva.vwap)} · {formatPrice(dva.lower1)} – {formatPrice(dva.upper1)}</strong></div>
        <div><span>±1.5σ</span><strong>{formatPrice(dva.lower15)} – {formatPrice(dva.upper15)}</strong></div>
        <div><span>±2σ</span><strong>{formatPrice(dva.lower2)} – {formatPrice(dva.upper2)}</strong></div>
        <div><span>DELTA / OI 5M</span><strong>{dva.deltaPercent === null ? "—" : (dva.deltaPercent >= 0 ? "+" : "") + dva.deltaPercent.toFixed(2) + "%"} · {dva.oiChange5m === null ? "OI —" : (dva.oiChange5m >= 0 ? "+" : "") + dva.oiChange5m.toFixed(3) + "%"}</strong></div>
        <div><span>FLOW</span><strong>{dva.flowQuality.toUpperCase()} · {dva.flowContext.toUpperCase()}</strong></div>
      </div>
    );
  }
  if (event.isContextOnly) {
    return (
      <div className="formation-levels formation-context-levels">
        <div><span>{event.kind === "Level breakout" ? "NEAREST LEVEL" : "REFERENCE"}</span><strong>{formatPrice(event.levelPrice)}</strong></div>
        {event.kind === "Level breakout" && event.levelPrices && event.levelPrices.length > 1 && (
          <div><span>LEVELS</span><strong>{event.levelPrices.map(formatPrice).join(" · ")}</strong></div>
        )}
        {event.kind === "MSS" && event.retestZoneLow !== undefined && event.retestZoneHigh !== undefined && (
          <div><span>FIRST RETEST ZONE</span><strong>{formatPrice(event.retestZoneLow)} – {formatPrice(event.retestZoneHigh)}</strong></div>
        )}
        <div><span>TYPE</span><strong>{event.kind === "Level breakout" ? "PRE-BREAKOUT WATCH" : event.kind === "MSS" ? "STRUCTURE SHIFT · RETEST ENTRY" : event.lifecycleDetail ?? "CONTEXT ONLY"}</strong></div>
        {event.lifecycleDetail && event.kind !== "Level breakout" && <div><span>STAGE</span><strong>{event.lifecycleDetail}</strong></div>}
        {event.qualityScore !== undefined && <div><span>ACTIVITY / QUALITY</span><strong>{event.qualityScore}/100 · {event.qualityGrade}</strong></div>}
      </div>
    );
  }
  return (
    <div className="formation-levels">
      <div><span>LEVEL</span><strong>{formatPrice(event.levelPrice)}</strong></div>
      <div><span>ENTRY</span><strong>{formatPrice(event.entryPrice)}</strong></div>
      <div><span>INVALIDATION</span><strong>{event.invalidationPrice === undefined ? "—" : formatPrice(event.invalidationPrice)}</strong></div>
      <div><span>TARGET · {event.riskReward === undefined ? "—" : event.riskReward.toFixed(1) + "R"}</span><strong>{event.targetPrice === undefined ? "—" : formatPrice(event.targetPrice)}</strong></div>
      {event.lifecycleDetail && <div><span>STAGE</span><strong>{event.lifecycleDetail}</strong></div>}
      {event.qualityScore !== undefined && <div><span>QUALITY</span><strong>{event.qualityScore}/100 · {event.qualityGrade}</strong></div>}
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
    const container = containerRef.current;
    const chart = createChart(container, {
      autoSize: false,
      width: container.clientWidth || 900,
      height: container.clientHeight || 440,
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

    if (event.trendlineBreakModel) {
      const model = event.trendlineBreakModel;
      const first = model.anchors[0];
      const last = model.anchors[2];
      const duration = last.time - first.time;
      if (duration > 0) {
        const slope = (last.price - first.price) / duration;
        const projected = first.price + slope * (lastTime - first.time);
        const brokenLine = chart.addSeries(LineSeries, {
          color: model.side === "lower" ? "rgba(224,107,125,.98)" : "rgba(56,185,140,.98)",
          lineWidth: 2,
          lineStyle: 2,
          crosshairMarkerVisible: false,
          lastValueVisible: false,
          priceLineVisible: false,
          pointMarkersVisible: true,
          title: model.side === "lower" ? "BROKEN RISING SUPPORT" : "BROKEN FALLING RESISTANCE",
        });
        brokenLine.setData([
          { time: first.time as UTCTimestamp, value: first.price },
          { time: lastTime as UTCTimestamp, value: projected },
        ]);
      }
    }

    candleSeries.createPriceLine({
      price: event.levelPrice,
      color: "rgba(151,129,241,.95)",
      lineWidth: 1,
      lineStyle: 0,
      axisLabelVisible: true,
      title: event.kind.toUpperCase(),
    });
    if (event.vwapDva) {
      const dvaLines = [
        { price: event.vwapDva.vwap, title: "SESSION VWAP", color: "#f0c66c", style: 0 as const, width: 2 as const },
        { price: event.vwapDva.upper1, title: "+1σ VAH", color: "#709dd5", style: 0 as const, width: 1 as const },
        { price: event.vwapDva.lower1, title: "-1σ VAL", color: "#709dd5", style: 0 as const, width: 1 as const },
        { price: event.vwapDva.upper15, title: "+1.5σ", color: "#aa86de", style: 2 as const, width: 1 as const },
        { price: event.vwapDva.lower15, title: "-1.5σ", color: "#aa86de", style: 2 as const, width: 1 as const },
        { price: event.vwapDva.upper2, title: "+2σ", color: "#dc9d63", style: 3 as const, width: 1 as const },
        { price: event.vwapDva.lower2, title: "-2σ", color: "#dc9d63", style: 3 as const, width: 1 as const },
      ];
      for (const line of dvaLines) candleSeries.createPriceLine({
        price: line.price,
        color: line.color,
        lineWidth: line.width,
        lineStyle: line.style,
        axisLabelVisible: true,
        title: line.title,
      });
    }
    for (const [index, price] of (event.levelPrices ?? []).entries()) {
      if (Math.abs(price - event.levelPrice) <= Math.max(Math.abs(price), 1) * 1e-10) continue;
      candleSeries.createPriceLine({
        price,
        color: event.direction === "long" ? "rgba(56,185,140,.86)" : "rgba(224,107,125,.86)",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "LEVEL " + (index + 1),
      });
    }
    if (event.retestZoneLow !== undefined && event.retestZoneHigh !== undefined) {
      for (const [price, title] of [
        [event.retestZoneLow, "MSS RETEST ZONE LOW"],
        [event.retestZoneHigh, "MSS RETEST ZONE HIGH"],
      ] as const) {
        candleSeries.createPriceLine({
          price,
          color: "rgba(151,129,241,.72)",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title,
        });
      }
    }
    candleSeries.createPriceLine({
      price: event.entryPrice,
      color: "rgba(151,129,241,.62)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: event.isContextOnly ? "REFERENCE" : "ENTRY",
    });
    if (event.invalidationPrice !== undefined) candleSeries.createPriceLine({
      price: event.invalidationPrice,
      color: "rgba(224,107,125,.9)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "INVALIDATION",
    });
    if (event.targetPrice !== undefined) candleSeries.createPriceLine({
      price: event.targetPrice,
      color: "rgba(56,185,140,.9)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: event.riskReward === undefined ? "TARGET" : `TARGET ${event.riskReward.toFixed(1)}R`,
    });

    chart.timeScale().fitContent();
    let disposed = false;
    let resizeFrame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        if (disposed) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (width > 0 && height > 0) chart.resize(width, height);
      });
    });
    observer.observe(container);
    chartRef.current = chart;
    setChartReady(true);

    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(resizeFrame);
      chartRef.current = null;
      // Drain the pending chart paint before the canvas binding is disposed.
      window.setTimeout(() => chart.remove(), 40);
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
        {event.vwapDva ? (
          <div className="formation-detail-plan formation-context-plan">
            <div><span>SETUP / STATE</span><strong>{event.vwapDva.setup.toUpperCase()} · {event.vwapDva.state.toUpperCase()}</strong></div>
            <div><span>SESSION VWAP</span><strong>{formatPrice(event.vwapDva.vwap)}</strong></div>
            <div><span>VALUE AREA · ±1σ</span><strong>{formatPrice(event.vwapDva.lower1)} – {formatPrice(event.vwapDva.upper1)}</strong></div>
            <div><span>OUTER · ±2σ</span><strong>{formatPrice(event.vwapDva.lower2)} – {formatPrice(event.vwapDva.upper2)}</strong></div>
            <div><span>DELTA / OI 5M</span><strong>{event.vwapDva.deltaPercent === null ? "—" : event.vwapDva.deltaPercent.toFixed(2) + "%"} / {event.vwapDva.oiChange5m === null ? "—" : event.vwapDva.oiChange5m.toFixed(3) + "%"}</strong></div>
            <div><span>FLOW CONTEXT</span><strong>{event.vwapDva.flowQuality.toUpperCase()} · {event.vwapDva.flowContext.toUpperCase()}</strong></div>
            <div><span>REFERENCE TARGET</span><strong>{event.targetPrice === undefined ? "—" : formatPrice(event.targetPrice)}</strong></div>
            <div><span>INVALIDATION</span><strong>{event.invalidationPrice === undefined ? "—" : formatPrice(event.invalidationPrice)}</strong></div>
          </div>
        ) : event.isContextOnly ? (
          <div className="formation-detail-plan formation-context-plan">
            <div><span>{event.kind === "Level breakout" ? "NEAREST WATCH LEVEL" : "CONTEXT / REFERENCE"}</span><strong>{formatPrice(event.levelPrice)}</strong></div>
            {event.kind === "Level breakout" && !!event.levelPrices?.length && (
              <div><span>ALL WATCH LEVELS</span><strong>{event.levelPrices.map(formatPrice).join(" · ")}</strong></div>
            )}
            <div><span>{event.lifecycleDetail ? "LIFECYCLE" : event.kind === "Level breakout" ? "ALERT TYPE" : "QUALITY"}</span><strong>{event.lifecycleDetail ?? (event.kind === "Level breakout" ? "PRE-BREAKOUT WATCH" : String(event.qualityScore ?? "—") + "/100 · " + (event.qualityGrade ?? "—"))}</strong></div>
            {event.kind === "MSS" && event.retestZoneLow !== undefined && event.retestZoneHigh !== undefined && (
              <div><span>FIRST RETEST ZONE</span><strong>{formatPrice(event.retestZoneLow)} – {formatPrice(event.retestZoneHigh)}</strong></div>
            )}
            <div><span>TRADE PLAN</span><strong>{event.kind === "MSS" ? "WAITING FOR FIRST RETEST" : "NOT GENERATED"}</strong></div>
          </div>
        ) : (
          <div className="formation-detail-plan">
            <div><span>LEVEL</span><strong>{formatPrice(event.levelPrice)}</strong></div>
            <div><span>ENTRY</span><strong>{formatPrice(event.entryPrice)}</strong></div>
            <div><span>INVALIDATION · −1R</span><strong>{event.invalidationPrice === undefined ? "—" : formatPrice(event.invalidationPrice)}</strong></div>
            <div><span>TARGET · +{event.riskReward?.toFixed(1) ?? "—"}R</span><strong>{event.targetPrice === undefined ? "—" : formatPrice(event.targetPrice)}</strong></div>
            <div><span>QUALITY</span><strong>{event.qualityScore ?? "—"}/100 · {event.qualityGrade ?? "—"}</strong></div>
          </div>
        )}
        <p className="formation-detail-description">{event.description}</p>
        {!!event.qualityReasons?.length && <div className="formation-quality-reasons"><strong>Почему такой рейтинг</strong>{event.qualityReasons.map((reason) => <span key={reason}>{reason}</span>)}</div>}
      </section>
    </div>
  );
}

interface FormationBrowserProps {
  compact?: boolean;
  tickers?: MarketTicker[];
  favoriteSymbols?: string[];
}

const SCAN_FILTER_KEY = "fowi.formation-scan-filters.v1";
const allIntervals: Interval[] = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1d"];
const horizonIntervals: Record<string, Interval[]> = {
  Scalp: ["1m", "5m", "15m"],
  Medium: ["15m", "30m", "1h", "2h"],
  Long: ["4h", "1d"],
};

interface SavedFormationFilters {
  symbols: string[];
  intervals: Interval[];
}

function inferHorizon(intervals: Interval[]): string {
  const selected = [...intervals].sort();
  for (const [name, values] of Object.entries(horizonIntervals)) {
    const expected = [...values].sort();
    if (selected.length === expected.length && selected.every((item, index) => item === expected[index])) return name;
  }
  return "Custom";
}

function loadFormationFilters(): SavedFormationFilters {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SCAN_FILTER_KEY) ?? "null") as Partial<SavedFormationFilters> | null;
    return {
      symbols: Array.isArray(parsed?.symbols)
        ? parsed!.symbols.filter((item): item is string => typeof item === "string" && isFormationSymbolAllowed(item)).slice(0, 50)
        : [],
      intervals: Array.isArray(parsed?.intervals)
        ? parsed!.intervals.filter((item): item is Interval => allIntervals.includes(item as Interval))
        : ["1m", "5m", "15m"],
    };
  } catch {
    return { symbols: [], intervals: ["1m", "5m", "15m"] };
  }
}

function volumeLabel(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${Math.round(value)}`;
}

export function FormationBrowser({ compact = false, tickers = [], favoriteSymbols = [] }: FormationBrowserProps) {
  const [events, setEvents] = useState<FormationEvent[]>(() => getFormationEvents());
  const [activeKind, setActiveKind] = useState<"All" | FormationKind>("All");
  const [query, setQuery] = useState("");
  const [activeStatus, setActiveStatus] = useState<"All" | "confirmed" | "forming" | "resolved">("All");
  const [selectedEvent, setSelectedEvent] = useState<FormationEvent | null>(null);
  const [savedFilters, setSavedFilters] = useState<SavedFormationFilters>(() => loadFormationFilters());
  const [symbolQuery, setSymbolQuery] = useState("");
  const [symbolPickerOpen, setSymbolPickerOpen] = useState(false);
  const [horizon, setHorizon] = useState(() => inferHorizon(loadFormationFilters().intervals));
  const [scannerStatus, setScannerStatus] = useState<FormationScannerStatus>(() => formationScanner.getStatus());

  const selectedSymbols = savedFilters.symbols;
  const selectedIntervals = savedFilters.intervals;
  const sortedTickers = useMemo(() => tickers
    .filter((ticker) => isFormationSymbolAllowed(ticker.symbol))
    .sort((a, b) => b.quoteVolume - a.quoteVolume), [tickers]);
  const visibleSymbols = useMemo(() => sortedTickers
    .filter((ticker) => ticker.symbol.toLowerCase().includes(symbolQuery.trim().toLowerCase()))
    .slice(0, 80), [sortedTickers, symbolQuery]);

  useEffect(() => subscribeFormationEvents(() => setEvents([...getFormationEvents()])), []);
  useEffect(() => formationScanner.setMarketTickers(sortedTickers), [sortedTickers]);

  // Seed the first run with a manageable liquid universe. It can be changed to
  // favourites or a hand-picked list in the selector; the preference is saved.
  useEffect(() => {
    if (selectedSymbols.length || !sortedTickers.length) return;
    setSavedFilters((current) => ({ ...current, symbols: sortedTickers.slice(0, 20).map((ticker) => ticker.symbol) }));
  }, [selectedSymbols.length, sortedTickers]);

  useEffect(() => {
    try { window.localStorage.setItem(SCAN_FILTER_KEY, JSON.stringify(savedFilters)); } catch { /* local storage can be disabled */ }
  }, [savedFilters]);

  useEffect(() => {
    if (!selectedSymbols.length || !selectedIntervals.length) {
      formationScanner.stop();
      setScannerStatus(formationScanner.getStatus());
      return;
    }
    let mounted = true;
    void formationScanner.start(selectedSymbols, selectedIntervals, (status) => {
      if (mounted) setScannerStatus(status);
    });
    return () => {
      mounted = false;
      formationScanner.stop();
    };
  }, [selectedSymbols.join(","), selectedIntervals.join(",")]);

  const updateSymbols = (symbols: string[]) => setSavedFilters((current) => ({
    ...current,
    symbols: [...new Set(symbols.filter(isFormationSymbolAllowed))].slice(0, 50),
  }));
  const toggleSymbol = (symbol: string) => updateSymbols(
    selectedSymbols.includes(symbol) ? selectedSymbols.filter((item) => item !== symbol) : [...selectedSymbols, symbol],
  );
  const setHorizonIntervals = (value: string) => {
    setHorizon(value);
    if (value === "Custom") return;
    setSavedFilters((current) => ({ ...current, intervals: horizonIntervals[value] ?? current.intervals }));
  };
  const toggleInterval = (value: Interval) => {
    setHorizon("Custom");
    setSavedFilters((current) => ({
      ...current,
      intervals: current.intervals.includes(value)
        ? current.intervals.filter((item) => item !== value)
        : [...current.intervals, value],
    }));
  };
  const selectTopCoins = (count: number) => updateSymbols(sortedTickers.slice(0, count).map((ticker) => ticker.symbol));
  const selectFavorites = () => updateSymbols(favoriteSymbols.slice(0, 50));
  const selectVisibleCoins = () => updateSymbols([...selectedSymbols, ...visibleSymbols.map((ticker) => ticker.symbol)]);
  const clearSymbols = () => updateSymbols([]);
  const addManualSymbol = () => {
    const raw = symbolQuery.trim().toUpperCase().replace(/[\s/_-]/g, "");
    const manual = raw.endsWith("USDT") ? raw : `${raw}USDT`;
    if (!/^[A-Z0-9]{2,30}USDT$/.test(manual) || selectedSymbols.length >= 50) return;
    updateSymbols([...selectedSymbols, manual]);
    setSymbolQuery("");
  };

  const filtered = useMemo(() => events.filter((event) => {
    const kindMatch = ACTIVE_FORMATION_KINDS.includes(event.kind)
      && (activeKind === "All" || event.kind === activeKind);
    const symbolMatch = selectedSymbols.includes(event.symbol);
    const intervalMatch = selectedIntervals.includes(event.interval);
    const queryMatch = !query || (event.symbol + " " + event.kind + " " + (event.lifecycleDetail ?? "") + " " + event.description).toLowerCase().includes(query.toLowerCase());
    const statusMatch = activeStatus === "All"
      || (activeStatus === "resolved"
        ? event.status === "target_reached" || event.status === "invalidated" || event.status === "expired" || (event.isContextOnly && event.status === "confirmed")
        : event.status === activeStatus);
    return kindMatch && symbolMatch && intervalMatch && queryMatch && statusMatch;
  }), [events, activeKind, selectedSymbols, selectedIntervals, query, activeStatus]);

  const stats = useMemo(
    () => getFormationStats(filtered).filter((item) => ACTIVE_FORMATION_KINDS.includes(item.kind)),
    [filtered],
  );
  const activeStages = new Set([
    "watch", "triggered", "progressing", "waiting-for-retest", "approaching",
    "touched", "retesting", "break-candidate", "swept",
  ]);
  const confirmed = filtered.filter((event) =>
    (event.status === "confirmed" && !event.isContextOnly)
    || (event.isContextOnly && activeStages.has(event.lifecycleStage ?? "watch"))
  ).length;
  const resolved = filtered.filter((event) =>
    event.status === "target_reached" || event.status === "invalidated" || event.status === "expired"
    || (event.kind === "MSS" && event.isContextOnly && event.lifecycleStage === "confirmed")
    || (event.kind === "Level breakout" && event.lifecycleStage === "completed")
  ).length;
  const resolvedTrades = filtered.filter((event) => !event.isContextOnly && (event.status === "target_reached" || event.status === "invalidated")).length;
  const winCount = filtered.filter((event) => !event.isContextOnly && event.status === "target_reached").length;
  const winRate = resolvedTrades ? (winCount / resolvedTrades) * 100 : null;

  return (
    <section className={"formation-browser" + (compact ? " formation-browser-compact" : "")}>
      <div className="section-heading formation-heading">
        <div>
          <div className="eyebrow"><Layers3 size={12} /> DETECTION FEED</div>
          <h2>Formation Browser</h2>
          <p>Активны два независимых сценария: пробой горизонтального уровня и VWAP DVA. DVA различает ротацию, принятый выход за Value Area и возврат внутрь; OI и candle-level taker delta используются для подтверждения, а не заменяют контекст. Остальные формации выключены. BTC, ETH и SOL исключены из сканирования.</p>
        </div>
        {!compact && (
          <div className="formation-summary-stats">
            <div><span>EVENTS</span><strong>{filtered.length}</strong></div>
            <div><span>ACTIVE</span><strong>{confirmed}</strong></div>
            <div><span>RESOLVED</span><strong>{resolved}</strong></div>
            <div title="Only completed trade candidates count; context-only alerts are excluded."><span>TARGET HIT</span><strong>{winRate === null ? "—" : winRate.toFixed(0) + "%"}</strong></div>
          </div>
        )}
      </div>

      <div className="formation-scan-controls">
        <div className="formation-scan-topline">
          <div className="formation-filter-group">
            <span className="formation-filter-label">БИРЖА</span>
            <span className="formation-exchange-chip">BINANCE USD-M <Check size={11} /></span>
          </div>
          <div className="formation-filter-group">
            <span className="formation-filter-label">ГОРИЗОНТ</span>
            <div className="formation-horizon-pills">
              {([['Scalp', 'Скальпинг'], ['Medium', 'Среднесрок'], ['Long', 'Долгосрок'], ['Custom', 'Свой']] as const).map(([value, label]) => (
                <button key={value} className={horizon === value ? "active" : ""} onClick={() => setHorizonIntervals(value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="formation-filter-group formation-coin-filter">
            <span className="formation-filter-label">ВЫБОРКА МОНЕТ</span>
            <button className={symbolPickerOpen ? "formation-coin-trigger active" : "formation-coin-trigger"} onClick={() => setSymbolPickerOpen((value) => !value)}>
              <span>{selectedSymbols.length ? `${selectedSymbols.length} монет выбрано` : "Выбрать монеты"}</span><ChevronDown size={13}/>
            </button>
            {symbolPickerOpen && (
              <div className="formation-coin-popover">
                <div className="formation-coin-presets">
                  <button onClick={() => selectTopCoins(20)}>Топ-20</button>
                  <button onClick={() => selectTopCoins(50)}>Топ-50</button>
                  <button onClick={selectFavorites} disabled={!favoriteSymbols.length}><Star size={11}/> Избранное</button>
                  <button onClick={clearSymbols}>Очистить</button>
                </div>
                <div className="formation-coin-search"><Search size={13}/><input value={symbolQuery} onChange={(event) => setSymbolQuery(event.target.value)} placeholder="Найти монету, например BTC"/></div>
                <div className="formation-coin-list">
                  {visibleSymbols.map((ticker) => (
                    <label key={ticker.symbol} className={selectedSymbols.includes(ticker.symbol) ? "selected" : ""}>
                      <input type="checkbox" checked={selectedSymbols.includes(ticker.symbol)} disabled={!selectedSymbols.includes(ticker.symbol) && selectedSymbols.length >= 50} onChange={() => toggleSymbol(ticker.symbol)}/>
                      <strong>{ticker.symbol.replace("USDT", "")}</strong><span>{volumeLabel(ticker.quoteVolume)}</span>
                    </label>
                  ))}
                  {!visibleSymbols.length && <div className="formation-coin-no-results">Монета не найдена в списке топ-500.</div>}
                </div>
                <div className="formation-coin-manual">
                  <button onClick={selectVisibleCoins} disabled={!visibleSymbols.length || selectedSymbols.length >= 50}>Добавить видимые</button>
                  <button onClick={addManualSymbol} disabled={!symbolQuery.trim() || selectedSymbols.length >= 50}>Добавить контракт</button>
                  <span>{selectedSymbols.length}/50 · выбор сохраняется</span>
                  <button className="formation-coin-close" onClick={() => setSymbolPickerOpen(false)}>Готово</button>
                </div>
              </div>
            )}
          </div>
          <div className="formation-scan-status">
            <span className={scannerStatus.marketConnection === "live" ? "scan-status-dot live" : "scan-status-dot"}/>
            <strong>{scannerStatus.loadedPairs}/{scannerStatus.requestedPairs || 0}</strong>
            <span>контекстов · {scannerStatus.marketConnection === "live" ? "LIVE" : scannerStatus.marketConnection.toUpperCase()}{scannerStatus.failedPairs ? ` · ошибок ${scannerStatus.failedPairs}` : ""}</span>
          </div>
        </div>
        <div className="formation-timeframes-row">
          <span className="formation-filter-label">ТАЙМФРЕЙМЫ</span>
          <div className="formation-timeframe-pills">
            {allIntervals.map((value) => <button key={value} className={selectedIntervals.includes(value) ? "active" : ""} onClick={() => toggleInterval(value)}>{value}</button>)}
          </div>
          <span className="formation-scan-cap" title="Level Breakout и VWAP DVA. DVA использует Session VWAP HLC3 ± volume-weighted standard deviation; acceptance проверяется по закрытым свечам.">{selectedSymbols.length} монет × {selectedIntervals.length} ТФ · до 450 потоков · live + закрытия свечей</span>
        </div>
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
          <strong>{selectedSymbols.length ? "Ожидаем новые формации" : "Выбери монеты для сканирования"}</strong>
          <span>{selectedSymbols.length ? "Сканер отслеживает пробой уровней и три DVA-сценария: rejection края value, breakout-retest после acceptance и reacceptance обратно внутрь. OI/Delta усиливают подтверждение, но отсутствие OI не скрывает ценовой сетап." : "Открой выборку монет и выбери топ-20, избранное или свой список."}</span>
        </div>
      )}

      {!compact && (
        <div className="detector-stats">
          <div className="detector-stats-head">
            <div><span className="eyebrow"><Target size={12} /> PERFORMANCE</span><h3>Active formation outcomes</h3></div>
            <span className="stats-note">DVA alerts are context-only and do not count as backtested entries. All outcomes are before fees, spread and slippage.</span>
          </div>
          <div className="detector-stats-grid">
            {stats.map((item) => (
              <div className="detector-stat-card" key={item.kind}>
                <span>{item.kind}</span>
                <strong>{item.total}</strong>
                <small>
                  {item.contextAlerts > 0 ? item.contextAlerts + " context alerts · " : ""}
                  {item.winRate === null
                    ? item.pending > 0
                      ? item.pending + " active · no resolved trade outcomes yet"
                      : item.total > 0
                        ? "No resolved trade outcomes yet"
                        : item.contextAlerts > 0 ? "not trade entries" : "No trade candidates captured yet"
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