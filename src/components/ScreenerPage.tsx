import { useMemo, useState } from "react";
import {
  Activity, ArrowDown, ArrowUp, Bell, ChevronDown, ListFilter,
  Plus, RefreshCw, Search, SlidersHorizontal, Star, X,
} from "lucide-react";
import type { ConnectionState, Interval, MarketTicker } from "../types";

type ViewKind = "deals" | "gainers" | "favorites" | "all";
type ScreenerView = { id: string; label: string; kind: ViewKind };
type SortKey = "symbol" | "price" | "change" | "volume" | "range";

const DEFAULT_VIEWS: ScreenerView[] = [
  { id: "deals", label: "Сделки", kind: "deals" },
  { id: "gainers", label: "Топ роста", kind: "gainers" },
];

function price(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value >= 10000) return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (value >= 100) return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (value >= 1) return value.toFixed(3);
  if (value >= 0.001) return value.toFixed(5);
  return value.toPrecision(5);
}

function usd(value: number): string {
  if (value >= 1_000_000_000) return "$" + (value / 1_000_000_000).toFixed(2) + "B";
  if (value >= 1_000_000) return "$" + (value / 1_000_000).toFixed(1) + "M";
  if (value >= 1_000) return "$" + (value / 1_000).toFixed(0) + "K";
  return "$" + value.toFixed(0);
}

function rangePercent(ticker: MarketTicker): number {
  return Math.max(0, (ticker.high - ticker.low) / Math.max(ticker.price, 1e-8) * 100);
}

export function ScreenerPage({
  tickers, connection, favoriteSymbols, alertSymbols,
  onToggleFavorite, onToggleAlert, onOpenChart, onRefresh,
}: {
  tickers: MarketTicker[];
  connection: ConnectionState;
  favoriteSymbols: Set<string>;
  alertSymbols: Set<string>;
  onToggleFavorite: (symbol: string) => void;
  onToggleAlert: (symbol: string) => void;
  onOpenChart: (symbol: string, interval: Interval) => void;
  onRefresh: () => void;
}) {
  const [views, setViews] = useState<ScreenerView[]>(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem("fowi.screener.views.v1") || "[]") as ScreenerView[];
      const custom = Array.isArray(stored)
        ? stored.filter((view) => view && typeof view.id === "string" && typeof view.label === "string" && view.kind === "all")
        : [];
      return [...DEFAULT_VIEWS, ...custom];
    } catch {
      return DEFAULT_VIEWS;
    }
  });
  const [activeView, setActiveView] = useState("deals");
  const [interval, setInterval] = useState<Interval>("5m");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [direction, setDirection] = useState<"all" | "up" | "down">("all");
  const [minimumVolume, setMinimumVolume] = useState(0);
  const [minimumRange, setMinimumRange] = useState(0);
  const [sortBy, setSortBy] = useState<SortKey>("volume");
  const [sortDescending, setSortDescending] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(() => new Date());

  const selectedView = views.find((view) => view.id === activeView) ?? DEFAULT_VIEWS[0];

  const addView = () => {
    const number = views.filter((view) => view.kind === "all").length + 1;
    const view: ScreenerView = { id: "custom-" + Date.now(), label: "Мой список " + number, kind: "all" };
    const next = [...views, view];
    setViews(next);
    setActiveView(view.id);
    try {
      window.localStorage.setItem("fowi.screener.views.v1", JSON.stringify(next.filter((item) => item.kind === "all")));
    } catch { /* local storage may be unavailable */ }
  };

  const removeView = (view: ScreenerView) => {
    const next = views.filter((item) => item.id !== view.id);
    setViews(next);
    if (activeView === view.id) setActiveView("deals");
    try {
      window.localStorage.setItem("fowi.screener.views.v1", JSON.stringify(next.filter((item) => item.kind === "all")));
    } catch { /* local storage may be unavailable */ }
  };

  const chooseView = (view: ScreenerView) => {
    setActiveView(view.id);
    if (view.kind === "gainers") {
      setSortBy("change");
      setSortDescending(true);
      setDirection("up");
    } else {
      setSortBy("volume");
      setSortDescending(true);
      setDirection("all");
    }
  };

  const rows = useMemo(() => {
    const filtered = tickers
      .filter((ticker) => ticker.symbol.toLowerCase().includes(search.trim().toLowerCase()))
      .filter((ticker) => ticker.quoteVolume >= minimumVolume)
      .filter((ticker) => direction === "all" || (direction === "up" ? ticker.changePercent > 0 : ticker.changePercent < 0))
      .filter((ticker) => rangePercent(ticker) >= minimumRange)
      .filter((ticker) => selectedView.kind !== "favorites" || favoriteSymbols.has(ticker.symbol));
    const directionMultiplier = sortDescending ? -1 : 1;
    filtered.sort((a, b) => {
      if (sortBy === "symbol") return directionMultiplier * a.symbol.localeCompare(b.symbol);
      if (sortBy === "price") return directionMultiplier * (a.price - b.price);
      if (sortBy === "change") return directionMultiplier * (a.changePercent - b.changePercent);
      if (sortBy === "range") return directionMultiplier * (rangePercent(a) - rangePercent(b));
      return directionMultiplier * (a.quoteVolume - b.quoteVolume);
    });
    return filtered;
  }, [tickers, search, minimumVolume, direction, minimumRange, selectedView.kind, favoriteSymbols, sortBy, sortDescending]);

  const changeSort = (field: SortKey) => {
    if (sortBy === field) setSortDescending((value) => !value);
    else {
      setSortBy(field);
      setSortDescending(field !== "symbol");
    }
  };

  const refresh = () => {
    setLastRefresh(new Date());
    onRefresh();
  };

  const live = connection === "live";

  return (
    <main className="fowi-screener-page">
      <div className="fowi-screener-workspace">
        <header className="fowi-screener-toolbar">
          <div className="fowi-screener-tabs" role="tablist" aria-label="Наборы скринера">
            {views.map((view) => (
              <div className={"fowi-screener-tab-wrap " + (activeView === view.id ? "active" : "")} key={view.id}>
                <button className="fowi-screener-tab" role="tab" aria-selected={activeView === view.id} onClick={() => chooseView(view)}>
                  {view.kind === "gainers" ? <ArrowUp size={14} /> : <Activity size={14} />}
                  <span>{view.label}</span>
                </button>
                {view.kind === "all" && <button className="fowi-screener-tab-remove" title="Удалить список" onClick={() => removeView(view)}><X size={12}/></button>}
              </div>
            ))}
            <button className="fowi-screener-add-view" title="Создать собственный список" onClick={addView}><Plus size={17}/></button>
          </div>
          <div className="fowi-screener-actions">
            <label className="fowi-screener-interval">
              <span>ПЕРИОД ГРАФИКА</span>
              <select value={interval} onChange={(event) => setInterval(event.target.value as Interval)}>
                {(["1m", "5m", "15m", "1h", "4h", "1d"] as Interval[]).map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
              <ChevronDown size={12}/>
            </label>
            <button className={"fowi-screener-action " + (filtersOpen ? "active" : "")} onClick={() => setFiltersOpen((value) => !value)}><SlidersHorizontal size={15}/> Фильтры</button>
            <button className="fowi-screener-action icon-only" title="Обновить рынок" onClick={refresh}><RefreshCw size={16}/></button>
          </div>
        </header>

        <section className="fowi-screener-content">
          <div className="fowi-screener-heading">
            <div>
              <span className="fowi-screener-eyebrow">BINANCE USD-M · ПУБЛИЧНЫЕ ДАННЫЕ</span>
              <h1>{selectedView.label}</h1>
              <p>Поиск и сортировка USDT perpetual-контрактов по текущей рыночной статистике.</p>
            </div>
            <div className={"fowi-screener-live " + (live ? "live" : "")}><i/>{live ? "LIVE · BINANCE" : connection === "reconnecting" ? "RECONNECTING" : connection === "connecting" ? "CONNECTING" : "OFFLINE"}</div>
          </div>

          <div className="fowi-screener-control-row">
            <label className="fowi-screener-search"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск монеты или тикера"/></label>
            <div className="fowi-screener-result-count"><ListFilter size={14}/><strong>{rows.length}</strong><span>из {tickers.length} инструментов</span></div>
            <span className="fowi-screener-updated">Обновлено {lastRefresh.toLocaleTimeString("ru-RU", { hour12: false })}</span>
          </div>

          {filtersOpen && (
            <div className="fowi-screener-filters">
              <label><span>НАПРАВЛЕНИЕ</span><select value={direction} onChange={(event) => setDirection(event.target.value as typeof direction)}><option value="all">Все монеты</option><option value="up">Только рост</option><option value="down">Только падение</option></select></label>
              <label><span>МИНИМАЛЬНЫЙ ОБЪЁМ 24Ч</span><select value={minimumVolume} onChange={(event) => setMinimumVolume(Number(event.target.value))}><option value={0}>Без ограничения</option><option value={100_000}>$100K</option><option value={1_000_000}>$1M</option><option value={10_000_000}>$10M</option><option value={50_000_000}>$50M</option></select></label>
              <label><span>ДИАПАЗОН 24Ч ОТ, %</span><input type="number" min="0" max="100" step="0.1" value={minimumRange} onChange={(event) => setMinimumRange(Math.max(0, Number(event.target.value) || 0))}/></label>
              <button onClick={() => { setDirection("all"); setMinimumVolume(0); setMinimumRange(0); setSearch(""); }}>Сбросить фильтры</button>
            </div>
          )}

          <div className="fowi-screener-table-panel">
            <div className="fowi-screener-table-head">
              <span className="center">АЛЕРТ</span>
              <span className="center">ИЗБР.</span>
              <button onClick={() => changeSort("symbol")}>МОНЕТА {sortBy === "symbol" ? (sortDescending ? "↓" : "↑") : ""}</button>
              <button onClick={() => changeSort("price")}>ЦЕНА {sortBy === "price" ? (sortDescending ? "↓" : "↑") : ""}</button>
              <button onClick={() => changeSort("change")}>ИЗМЕНЕНИЕ 24Ч {sortBy === "change" ? (sortDescending ? "↓" : "↑") : ""}</button>
              <button onClick={() => changeSort("volume")}>ОБЪЁМ 24Ч {sortBy === "volume" ? (sortDescending ? "↓" : "↑") : ""}</button>
              <button onClick={() => changeSort("range")}>ДИАПАЗОН 24Ч {sortBy === "range" ? (sortDescending ? "↓" : "↑") : ""}</button>
            </div>
            <div className="fowi-screener-table-body">
              {rows.map((ticker, index) => {
                const changeUp = ticker.changePercent >= 0;
                const change = ticker.changePercent;
                const range = rangePercent(ticker);
                return (
                  <div className="fowi-screener-row" key={ticker.symbol}>
                    <button className={"fowi-screen-row-icon " + (alertSymbols.has(ticker.symbol) ? "selected" : "")} title={alertSymbols.has(ticker.symbol) ? "Убрать алерт" : "Добавить алерт"} onClick={() => onToggleAlert(ticker.symbol)}><Bell size={14}/></button>
                    <button className={"fowi-screen-row-icon " + (favoriteSymbols.has(ticker.symbol) ? "selected favorite" : "")} title={favoriteSymbols.has(ticker.symbol) ? "Убрать из избранного" : "В избранное"} onClick={() => onToggleFavorite(ticker.symbol)}><Star size={14} fill={favoriteSymbols.has(ticker.symbol) ? "currentColor" : "none"}/></button>
                    <button className="fowi-screen-coin" onClick={() => onOpenChart(ticker.symbol, interval)}>
                      <span className={"fowi-screen-coin-mark mark-" + (index % 6)}>{ticker.symbol.slice(0, 1)}</span>
                      <span><strong>{ticker.symbol.replace(/USDT$/, "")}</strong><small>USDT · PERPETUAL</small></span>
                    </button>
                    <span className="fowi-screen-price">{price(ticker.price)}</span>
                    <span className={"fowi-screen-change " + (changeUp ? "positive" : "negative")}>{changeUp ? <ArrowUp size={12}/> : <ArrowDown size={12}/>} {changeUp ? "+" : ""}{change.toFixed(2)}%</span>
                    <span className="fowi-screen-volume">{usd(ticker.quoteVolume)}</span>
                    <span className="fowi-screen-range"><i><b style={{ width: Math.min(100, range * 5) + "%" }}/></i><strong>{range.toFixed(2)}%</strong></span>
                  </div>
                );
              })}
              {!rows.length && <div className="fowi-screener-empty"><Search size={22}/><strong>Ничего не найдено</strong><span>Измени поисковый запрос или сбрось фильтры.</span></div>}
            </div>
            <footer className="fowi-screener-table-footer"><span>Цены, объём, изменение и диапазон — за последние 24 часа.</span><span>Выбери монету, чтобы открыть график {interval} во вкладке «Монеты».</span></footer>
          </div>
        </section>
      </div>
    </main>
  );
}
