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
                  {item.winRate === null
                    ? item.pending > 0
                      ? item.pending + " active · no resolved outcomes yet"
                      : item.total > 0
                        ? "No resolved outcomes yet"
                        : "No events captured yet"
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