import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Layers3, Search, Target } from "lucide-react";
import type { Candle, FormationEvent, FormationKind, FormationStatus } from "../types";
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
      {data.map((candle) => {
        const index = data.indexOf(candle);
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

function EventRow({ event }: { event: FormationEvent }) {
  const Icon = event.direction === "long" ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="formation-row">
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
    </div>
  );
}

function EventCard({ event }: { event: FormationEvent }) {
  const Icon = event.direction === "long" ? ArrowUpRight : ArrowDownRight;
  return (
    <article className="formation-event-card">
      <div className="formation-event-card-chart">
        <MiniChart candles={event.sourceCandles ?? []} direction={event.direction} />
        <span className={"formation-chart-direction " + event.direction}><Icon size={13} /> {event.direction.toUpperCase()}</span>
        <span className="formation-chart-timeframe">{event.interval}</span>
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
    </article>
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
          <p>Live confirmed structures from the charts currently being monitored</p>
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
            {filtered.slice(0, 5).map((event) => <EventRow key={event.id} event={event} />)}
          </div>
        ) : (
          <div className="formation-event-grid">
            {filtered.map((event) => <EventCard key={event.id} event={event} />)}
          </div>
        )
      ) : (
        <div className="formation-empty">
          <div className="formation-empty-icon"><Activity size={19} /></div>
          <strong>No confirmed formations yet</strong>
          <span>The level-break detector is active on the visible chart grid. A card appears only after a closed candle confirms a break.</span>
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
                <small>{item.kind !== "Level breakout" ? "Planned · detector not enabled" : item.winRate === null ? "No resolved outcomes yet" : item.winRate.toFixed(0) + "% target hit · " + item.averageR?.toFixed(2) + "R average"}</small>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}