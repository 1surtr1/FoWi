import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowUp, Bell, ChevronDown, Plus, RefreshCw,
  Search, SlidersHorizontal, Star, X, ChartNoAxesCombined,
} from "lucide-react";
import type { Candle, ConnectionState, Interval, MarketTicker } from "../types";
import { MiniMarketChart } from "./MiniMarketChart";
import { fetchKlines } from "../lib/api";

type SortKey = "trades" | "change" | "volume" | "range" | "symbol" | "natr" | "splash" | "correlation";
type Direction = "all" | "up" | "down";
type Workspace = {
  id: string;
  name: string;
  kind: "deals" | "gainers" | "custom";
  interval: Interval;
  columns: number;
  rows: number;
  sortBy: SortKey;
  descending: boolean;
  direction: Direction;
  minVolume: number;
  minRange: number;
  onlyFavorites: boolean;
  onlyAlerts: boolean;
};

const DEFAULT_WORKSPACES: Workspace[] = [
  {
    id: "deals", name: "Сделки", kind: "deals", interval: "1m",
    columns: 3, rows: 3, sortBy: "trades", descending: true,
    direction: "all", minVolume: 0, minRange: 0,
    onlyFavorites: false, onlyAlerts: false,
  },
  {
    id: "gainers", name: "Топ роста", kind: "gainers", interval: "5m",
    columns: 3, rows: 3, sortBy: "change", descending: true,
    direction: "up", minVolume: 0, minRange: 0,
    onlyFavorites: false, onlyAlerts: false,
  },
];

const STORAGE_KEY = "fowi.screener.workspaces.v2";

function isWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Workspace>;
  return typeof item.id === "string"
    && typeof item.name === "string"
    && (item.kind === "custom" || item.kind === "deals" || item.kind === "gainers")
    && typeof item.columns === "number"
    && typeof item.rows === "number"
    && typeof item.minVolume === "number"
    && typeof item.minRange === "number";
}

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

type CandleMetrics = {
  natr: number | null;
  volumeSplash: number | null;
  correlation: number | null;
};

function calculateCandleMetrics(candles: Candle[]): Omit<CandleMetrics, "correlation"> | null {
  if (candles.length < 16) return null;
  const last = candles[candles.length - 1];
  const start = Math.max(1, candles.length - 14);
  const trueRanges: number[] = [];
  for (let index = start; index < candles.length; index += 1) {
    const candle = candles[index];
    const previousClose = candles[index - 1].close;
    trueRanges.push(Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    ));
  }
  const atr = trueRanges.reduce((sum, value) => sum + value, 0) / trueRanges.length;
  const averageVolume = candles.slice(-21, -1).reduce((sum, candle) => sum + candle.quoteVolume, 0) / Math.max(1, candles.slice(-21, -1).length);
  return {
    natr: last.close > 0 ? atr / last.close * 100 : null,
    volumeSplash: averageVolume > 0 ? last.quoteVolume / averageVolume : null,
  };
}

function correlationToBtc(candles: Candle[], btcCandles: Candle[]): number | null {
  if (candles.length < 16 || btcCandles.length < 16) return null;
  const btcByTime = new Map(btcCandles.map((candle) => [candle.time, candle.close]));
  const coinReturns: number[] = [];
  const btcReturns: number[] = [];
  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];
    const btcPrevious = btcByTime.get(previous.time);
    const btcCurrent = btcByTime.get(current.time);
    if (!btcPrevious || !btcCurrent || previous.close <= 0 || current.close <= 0 || btcPrevious <= 0 || btcCurrent <= 0) continue;
    coinReturns.push(Math.log(current.close / previous.close));
    btcReturns.push(Math.log(btcCurrent / btcPrevious));
  }
  if (coinReturns.length < 12) return null;
  const meanCoin = coinReturns.reduce((sum, value) => sum + value, 0) / coinReturns.length;
  const meanBtc = btcReturns.reduce((sum, value) => sum + value, 0) / btcReturns.length;
  let covariance = 0;
  let varianceCoin = 0;
  let varianceBtc = 0;
  for (let index = 0; index < coinReturns.length; index += 1) {
    const coinDelta = coinReturns[index] - meanCoin;
    const btcDelta = btcReturns[index] - meanBtc;
    covariance += coinDelta * btcDelta;
    varianceCoin += coinDelta * coinDelta;
    varianceBtc += btcDelta * btcDelta;
  }
  const denominator = Math.sqrt(varianceCoin * varianceBtc);
  return denominator > 0 ? Math.max(-1, Math.min(1, covariance / denominator)) * 100 : null;
}

function loadWorkspaces(): Workspace[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(saved)) {
      const valid = saved.filter(isWorkspace);
      const builtins = DEFAULT_WORKSPACES.map((base) => valid.find((item) => item.id === base.id) ?? base);
      return [...builtins, ...valid.filter((item) => item.kind === "custom")];
    }
  } catch {
    // Use safe defaults if browser storage is unavailable or malformed.
  }
  return DEFAULT_WORKSPACES;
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
  const [workspaces, setWorkspaces] = useState<Workspace[]>(loadWorkspaces);
  const [activeId, setActiveId] = useState("deals");
  const [search, setSearch] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [draftName, setDraftName] = useState("Мой скринер");
  const [draftColumns, setDraftColumns] = useState(3);
  const [draftRows, setDraftRows] = useState(3);
  const [draftInterval, setDraftInterval] = useState<Interval>("1m");
  const [lastRefresh, setLastRefresh] = useState(() => Date.now());
  const [historyBySymbol, setHistoryBySymbol] = useState<Record<string, { interval: Interval; candles: Candle[] }>>({});
  const historyRef = useRef(historyBySymbol);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);

  const handleCandlesChange = useCallback((symbol: string, interval: Interval, candles: Candle[]) => {
    const next = { ...historyRef.current, [symbol]: { interval, candles } };
    historyRef.current = next;
    setHistoryBySymbol(next);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspaces));
    } catch {
      // Workspace edits remain active for this session when storage is unavailable.
    }
  }, [workspaces]);

  const active = workspaces.find((item) => item.id === activeId) ?? workspaces[0] ?? DEFAULT_WORKSPACES[0];
  const scanKey = tickers.slice(0, 30).map((ticker) => ticker.symbol).join("|");
  const scanCandidates = useMemo(() => scanKey ? scanKey.split("|") : [], [scanKey]);
  const needsCandleScan = active.sortBy === "natr" || active.sortBy === "splash" || active.sortBy === "correlation";

  useEffect(() => {
    if (!needsCandleScan || !scanCandidates.length) {
      setScanProgress(null);
      return;
    }
    let disposed = false;
    let done = 0;
    setScanProgress({ done: 0, total: scanCandidates.length });

    const scan = async () => {
      for (const symbol of scanCandidates) {
        if (disposed) return;
        const existing = historyRef.current[symbol];
        if (existing?.interval === active.interval && existing.candles.length >= 16) {
          done += 1;
          setScanProgress({ done, total: scanCandidates.length });
          continue;
        }
        try {
          const candles = await fetchKlines(symbol, active.interval, 100);
          if (disposed) return;
          if (candles.length) handleCandlesChange(symbol, active.interval, candles);
        } catch {
          // A symbol that has no available candles remains unranked for candle metrics.
        }
        done += 1;
        if (!disposed) setScanProgress({ done, total: scanCandidates.length });
      }
      if (!disposed) setScanProgress(null);
    };

    void scan();
    return () => { disposed = true; };
  }, [needsCandleScan, active.interval, scanKey, scanCandidates, handleCandlesChange]);

  const updateWorkspace = (patch: Partial<Workspace>) => {
    setWorkspaces((current) => current.map((item) => item.id === active.id ? { ...item, ...patch } : item));
  };

  const btcCandles = historyBySymbol.BTCUSDT?.interval === active.interval
    ? historyBySymbol.BTCUSDT.candles
    : [];
  const metricsBySymbol = useMemo(() => {
    const result: Record<string, CandleMetrics> = {};
    for (const ticker of tickers) {
      const history = historyBySymbol[ticker.symbol];
      if (!history || history.interval !== active.interval) {
        result[ticker.symbol] = { natr: null, volumeSplash: null, correlation: null };
        continue;
      }
      const derived = calculateCandleMetrics(history.candles);
      result[ticker.symbol] = {
        natr: derived?.natr ?? null,
        volumeSplash: derived?.volumeSplash ?? null,
        correlation: ticker.symbol === "BTCUSDT"
          ? 100
          : btcCandles.length ? correlationToBtc(history.candles, btcCandles) : null,
      };
    }
    return result;
  }, [tickers, historyBySymbol, active.interval, btcCandles.length]);

  const rows = useMemo(() => {
    const filtered = tickers
      .filter((ticker) => ticker.symbol.toLowerCase().includes(search.trim().toLowerCase()))
      .filter((ticker) => ticker.quoteVolume >= active.minVolume)
      .filter((ticker) => rangePercent(ticker) >= active.minRange)
      .filter((ticker) => active.direction === "all" || (active.direction === "up" ? ticker.changePercent > 0 : ticker.changePercent < 0))
      .filter((ticker) => !active.onlyFavorites || favoriteSymbols.has(ticker.symbol))
      .filter((ticker) => !active.onlyAlerts || alertSymbols.has(ticker.symbol));

    const multiplier = active.descending ? -1 : 1;
    filtered.sort((a, b) => {
      if (active.sortBy === "symbol") return multiplier * a.symbol.localeCompare(b.symbol);
      if (active.sortBy === "change") return multiplier * (a.changePercent - b.changePercent);
      if (active.sortBy === "range") return multiplier * (rangePercent(a) - rangePercent(b));
      if (active.sortBy === "trades") return multiplier * ((a.trades24h ?? -1) - (b.trades24h ?? -1));
      if (active.sortBy === "volume") return multiplier * (a.quoteVolume - b.quoteVolume);
      const field = active.sortBy === "natr" ? "natr" : active.sortBy === "splash" ? "volumeSplash" : "correlation";
      const left = metricsBySymbol[a.symbol]?.[field] ?? null;
      const right = metricsBySymbol[b.symbol]?.[field] ?? null;
      if (left === null && right !== null) return 1;
      if (right === null && left !== null) return -1;
      return left === null || right === null ? 0 : multiplier * (left - right);
    });
    return filtered;
  }, [tickers, search, active, favoriteSymbols, alertSymbols, metricsBySymbol]);

  const visibleRows = rows.slice(0, active.columns * active.rows);
  const live = connection === "live";

  const createWorkspace = () => {
    const name = draftName.trim() || "Мой скринер";
    const workspace: Workspace = {
      id: "custom-" + Date.now(),
      name,
      kind: "custom",
      interval: draftInterval,
      columns: draftColumns,
      rows: draftRows,
      sortBy: "volume",
      descending: true,
      direction: "all",
      minVolume: 0,
      minRange: 0,
      onlyFavorites: false,
      onlyAlerts: false,
    };
    setWorkspaces((current) => [...current, workspace]);
    setActiveId(workspace.id);
    setCreateOpen(false);
    setSettingsOpen(true);
  };

  const removeWorkspace = (workspace: Workspace) => {
    if (workspace.kind !== "custom") return;
    setWorkspaces((current) => current.filter((item) => item.id !== workspace.id));
    if (activeId === workspace.id) setActiveId("deals");
  };

  const refresh = () => {
    setLastRefresh(Date.now());
    onRefresh();
  };

  return (
    <main className="fowi-screener-page">
      <div className="fowi-screener-workspace">
        <header className="fowi-screener-toolbar">
          <div className="fowi-screener-tabs" role="tablist" aria-label="Рабочие пространства скринера">
            {workspaces.map((workspace) => (
              <div className={"fowi-screener-tab-wrap " + (activeId === workspace.id ? "active" : "")} key={workspace.id}>
                <button className="fowi-screener-tab" role="tab" aria-selected={activeId === workspace.id} onClick={() => { setActiveId(workspace.id); setSettingsOpen(false); }}>
                  {workspace.kind === "gainers" ? <ArrowUp size={14}/> : <Activity size={14}/>}
                  <span>{workspace.name}</span>
                </button>
                {workspace.kind === "custom" && <button className="fowi-screener-tab-remove" title="Удалить рабочее пространство" onClick={() => removeWorkspace(workspace)}><X size={12}/></button>}
              </div>
            ))}
            <button className="fowi-screener-add-view" title="Создать рабочее пространство" onClick={() => setCreateOpen(true)}><Plus size={17}/></button>
          </div>

          <div className="fowi-screener-actions">
            <label className="fowi-screener-interval">
              <span>ТАЙМФРЕЙМ</span>
              <select value={active.interval} onChange={(event) => updateWorkspace({ interval: event.target.value as Interval })}>
                {(["1m", "5m", "15m", "1h", "4h", "1d"] as Interval[]).map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
              <ChevronDown size={12}/>
            </label>
            <label className="fowi-screener-grid-size">
              <span>СЕТКА</span>
              <select value={active.columns} onChange={(event) => updateWorkspace({ columns: Number(event.target.value) })}>
                {[2, 3, 4, 6].map((value) => <option key={value} value={value}>{value} кол.</option>)}
              </select>
            </label>
            <button className={"fowi-screener-action " + (settingsOpen ? "active" : "")} onClick={() => setSettingsOpen((value) => !value)}><SlidersHorizontal size={15}/> Фильтры и сортировка</button>
            <button className="fowi-screener-action icon-only" title="Обновить рынок" onClick={refresh}><RefreshCw size={16}/></button>
          </div>
        </header>

        <section className="fowi-screener-content">
          <div className="fowi-screener-heading">
            <div>
              <span className="fowi-screener-eyebrow">BINANCE USD-M · РАБОЧЕЕ ПРОСТРАНСТВО</span>
              <h1>{active.name}</h1>
              <p>Живая сетка мини-графиков. Выбери монету, чтобы перейти к подробному графику.</p>
            </div>
            <div className={"fowi-screener-live " + (live ? "live" : "")}><i/>{live ? "LIVE · BINANCE" : connection === "reconnecting" ? "RECONNECTING" : connection === "connecting" ? "CONNECTING" : "OFFLINE"}</div>
          </div>

          <div className="fowi-screener-control-row">
            <label className="fowi-screener-search"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск монеты или тикера"/></label>
            <div className="fowi-screener-result-count"><ChartNoAxesCombined size={14}/><strong>{rows.length}</strong><span>инструментов после фильтра</span></div>
            {scanProgress && <span className="fowi-screener-scan-progress">Скан свечей {scanProgress.done}/{scanProgress.total}</span>}
            <span className="fowi-screener-updated">Обновлено {new Date(lastRefresh).toLocaleTimeString("ru-RU", { hour12: false })}</span>
          </div>

          {settingsOpen && (
            <div className="fowi-screener-filters">
              <label><span>СОРТИРОВКА</span><select value={active.sortBy} onChange={(event) => updateWorkspace({ sortBy: event.target.value as SortKey })}>
                <option value="trades">Количество сделок 24ч</option>
                <option value="change">Изменение цены 24ч</option>
                <option value="volume">Объём 24ч</option>
                <option value="range">Диапазон 24ч</option>
                <option value="natr">NATR 14 · выбранный ТФ</option>
                <option value="splash">Всплеск объёма · выбранный ТФ</option>
                <option value="correlation">Корреляция с BTC · выбранный ТФ</option>
                <option value="symbol">По алфавиту</option>
              </select></label>
              <label><span>ПОРЯДОК</span><select value={active.descending ? "desc" : "asc"} onChange={(event) => updateWorkspace({ descending: event.target.value === "desc" })}>
                <option value="desc">По убыванию</option><option value="asc">По возрастанию</option>
              </select></label>
              <label><span>НАПРАВЛЕНИЕ</span><select value={active.direction} onChange={(event) => updateWorkspace({ direction: event.target.value as Direction })}>
                <option value="all">Рост и падение</option><option value="up">Только рост</option><option value="down">Только падение</option>
              </select></label>
              <label><span>МИН. ОБЪЁМ 24Ч</span><select value={active.minVolume} onChange={(event) => updateWorkspace({ minVolume: Number(event.target.value) })}>
                <option value={0}>Без ограничения</option><option value={100_000}>$100K</option><option value={1_000_000}>$1M</option><option value={10_000_000}>$10M</option><option value={50_000_000}>$50M</option>
              </select></label>
              <label><span>МИН. ДИАПАЗОН 24Ч</span><input type="number" min="0" max="300" step="0.1" value={active.minRange} onChange={(event) => updateWorkspace({ minRange: Math.max(0, Number(event.target.value) || 0) })}/></label>
              <label className="fowi-screener-check"><input type="checkbox" checked={active.onlyFavorites} onChange={(event) => updateWorkspace({ onlyFavorites: event.target.checked })}/><span>Только избранные</span></label>
              <label className="fowi-screener-check"><input type="checkbox" checked={active.onlyAlerts} onChange={(event) => updateWorkspace({ onlyAlerts: event.target.checked })}/><span>Только с алертами</span></label>
              <label><span>СТРОК В СЕТКЕ</span><select value={active.rows} onChange={(event) => updateWorkspace({ rows: Number(event.target.value) })}>{[2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
              <button onClick={() => updateWorkspace({ direction: "all", minVolume: 0, minRange: 0, onlyFavorites: false, onlyAlerts: false })}>Сбросить фильтры</button>
            </div>
          )}

          <div className="fowi-screener-grid" style={{ gridTemplateColumns: "repeat(" + active.columns + ", minmax(0, 1fr))" }}>
            {visibleRows.map((ticker, index) => {
              const up = ticker.changePercent >= 0;
              return (
                <article className="fowi-screener-coin-card" key={ticker.symbol}>
                  <header className="fowi-screener-coin-head">
                    <button className="fowi-screener-coin-open" onClick={() => onOpenChart(ticker.symbol, active.interval)}>
                      <span className={"fowi-screen-coin-mark mark-" + (index % 6)}>{ticker.symbol.slice(0, 1)}</span>
                      <span><strong>{ticker.symbol.replace(/USDT$/, "")}</strong><small>USDT PERPETUAL · {active.interval}</small></span>
                    </button>
                    <div className="fowi-screener-coin-actions">
                      <button className={alertSymbols.has(ticker.symbol) ? "selected" : ""} title="Переключить ценовой алерт" onClick={() => onToggleAlert(ticker.symbol)}><Bell size={13}/></button>
                      <button className={favoriteSymbols.has(ticker.symbol) ? "favorite selected" : ""} title="Переключить избранное" onClick={() => onToggleFavorite(ticker.symbol)}><Star size={13} fill={favoriteSymbols.has(ticker.symbol) ? "currentColor" : "none"}/></button>
                    </div>
                  </header>
                  <MiniMarketChart symbol={ticker.symbol} interval={active.interval} onOpen={() => onOpenChart(ticker.symbol, active.interval)} onCandlesChange={handleCandlesChange} />
                  <footer className="fowi-screener-coin-stats">
                    <div><small>ЦЕНА</small><strong>{price(ticker.price)}</strong></div>
                    <div><small>ИЗМ. 24Ч</small><strong className={up ? "positive" : "negative"}>{up ? "+" : ""}{ticker.changePercent.toFixed(2)}%</strong></div>
                    <div><small>ОБЪЁМ 24Ч</small><strong>{usd(ticker.quoteVolume)}</strong></div>
                    <div><small>NATR 14</small><strong>{metricsBySymbol[ticker.symbol]?.natr === null || metricsBySymbol[ticker.symbol]?.natr === undefined ? "—" : metricsBySymbol[ticker.symbol].natr!.toFixed(2) + "%"}</strong></div>
                    <div><small>ВСПЛЕСК</small><strong>{metricsBySymbol[ticker.symbol]?.volumeSplash === null || metricsBySymbol[ticker.symbol]?.volumeSplash === undefined ? "—" : metricsBySymbol[ticker.symbol].volumeSplash!.toFixed(2) + "x"}</strong></div>
                    <div><small>КОРР. BTC</small><strong>{metricsBySymbol[ticker.symbol]?.correlation === null || metricsBySymbol[ticker.symbol]?.correlation === undefined ? "—" : metricsBySymbol[ticker.symbol].correlation!.toFixed(0)}</strong></div>
                  </footer>
                </article>
              );
            })}
            {!visibleRows.length && <div className="fowi-screener-empty"><Search size={22}/><strong>Нет монет по выбранным условиям</strong><span>Ослабь фильтры или очисти поисковый запрос.</span></div>}
          </div>

          <footer className="fowi-screener-bottom-note">
            <span>NATR, всплеск и корреляция — по 100 последним свечам; глубокая сортировка сканирует 30 самых ликвидных контрактов.</span>
            <span>{visibleRows.length} / {rows.length} монет · сетка {active.columns} × {active.rows}</span>
          </footer>
        </section>
      </div>

      {createOpen && (
        <div className="fowi-screener-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
          <section className="fowi-screener-create-modal">
            <header><div><span className="fowi-screener-eyebrow">НОВОЕ РАБОЧЕЕ ПРОСТРАНСТВО</span><h2>Создать скринер</h2></div><button onClick={() => setCreateOpen(false)} aria-label="Закрыть"><X size={17}/></button></header>
            <label>Название<input value={draftName} onChange={(event) => setDraftName(event.target.value)} maxLength={32} placeholder="Например, Моментум"/></label>
            <div className="fowi-screener-create-grid">
              <label>Колонки<select value={draftColumns} onChange={(event) => setDraftColumns(Number(event.target.value))}>{[2, 3, 4, 6].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
              <label>Строки<select value={draftRows} onChange={(event) => setDraftRows(Number(event.target.value))}>{[2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
              <label>Таймфрейм<select value={draftInterval} onChange={(event) => setDraftInterval(event.target.value as Interval)}>{(["1m", "5m", "15m", "1h", "4h", "1d"] as Interval[]).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            </div>
            <p>Рабочее пространство сохраняется локально на этом устройстве. После создания настройки можно изменить в панели фильтров.</p>
            <footer><button className="secondary" onClick={() => setCreateOpen(false)}>Отмена</button><button className="primary" onClick={createWorkspace}><Plus size={14}/> Создать</button></footer>
          </section>
        </div>
      )}
    </main>
  );
}
