import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDown, ArrowUp, Bell, Bookmark, ChartNoAxesCombined,
  ChevronDown, Columns2, Grid2X2, Layers, LineChart, Lock, Magnet, Maximize2, Minus, MousePointer2, Paintbrush,
  Palette, RefreshCw, Ruler, SlidersHorizontal, Square, Trash2, Type, UserRound,
} from "lucide-react";
import { MarketChart, useMarketConnection } from "./components/MarketChart";
import { DensityMapPage, DocsPage, ListingsPage, NotificationsSettingsPage, UpdatesPage, WorkspaceConstructorPage } from "./components/DigashProductPages";
import { FormationBrowser } from "./components/FormationBrowser";
import { ScreenerPage } from "./components/ScreenerPage";
import { ChartAppearanceModal, IndicatorCatalogModal, WatchlistSettingsDrawer } from "./components/DigashPanels";
import { fetchKlines, fetchTopTickers } from "./lib/api";
import { marketStream } from "./lib/realtime";
import { checkPriceAlerts, createPriceAlert as createStoredPriceAlert, getPriceAlerts, removePriceAlert, subscribePriceAlerts } from "./lib/priceAlerts";
import type { PriceAlert } from "./lib/priceAlerts";
import { getStructureSnapshots, subscribeStructures } from "./lib/structureStore";
import { getStructureSettings, resetStructureSettings, subscribeStructureSettings, updateStructureSettings } from "./lib/structureSettings";
import type { Candle, ChartAppearance, ConnectionState, DrawingTool, Interval, MarketTicker, StructureSettings, StructureSnapshot } from "./types";
import "./styles.css";

type Page = "Screener" | "Coins" | "Density" | "Alerts" | "Formations" | "Levels" | "Constructor" | "Listings" | "Updates" | "Docs";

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

const navPrimary: Array<{ label: string; page: Page; badge?: string }> = [
  { label: "Скринер", page: "Screener" },
  { label: "Конструктор", page: "Constructor" },
  { label: "Монеты", page: "Coins", badge: "Новое" },
  { label: "Карта плотностей", page: "Density" },
  { label: "Оповещения", page: "Alerts" },
  { label: "Листинги", page: "Listings" },
  { label: "Формации", page: "Formations" },
];
const navSecondary: Array<{ label: string; page: Page; badge?: string }> = [
  { label: "Обновления", page: "Updates" },
  { label: "Документация", page: "Docs" },
];
const timeframes: Array<{ value: Interval; locked?: boolean }> = [
  { value: "1m" }, { value: "5m" }, { value: "15m" }, { value: "1h" }, { value: "4h" }, { value: "1d" },
];
const lockedTimeframes = ["1с", "5с", "15с"];

function priceText(value: number): string {
  if (value >= 10000) return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (value >= 100) return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (value >= 1) return value.toFixed(3);
  if (value >= 0.001) return value.toFixed(5);
  return value.toPrecision(5);
}
function compactVolume(value: number): string {
  if (value >= 1000000000) return (value / 1000000000).toFixed(2) + "B$";
  if (value >= 1000000) return (value / 1000000).toFixed(value >= 100000000 ? 0 : 1) + "M$";
  if (value >= 1000) return (value / 1000).toFixed(0) + "K$";
  return value.toFixed(0) + "$";
}
function correlationPercent(candles: Candle[], btcCandles: Candle[]): number | null {
  if (candles.length < 13 || btcCandles.length < 13) return null;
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

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const live = state === "live";
  return <span className={"digash-connection " + (live ? "live" : "") }><i />{live ? "LIVE" : state === "reconnecting" ? "RECONNECTING" : state === "connecting" ? "CONNECTING" : "OFFLINE"}</span>;
}

function DigashTopbar({ activePage, onNavigate, connection, onOpenChartSettings, onToggleLayout, alertCount, onOpenWatchSettings }: { activePage: Page; onNavigate: (page: Page) => void; connection: ConnectionState; onOpenChartSettings: () => void; onToggleLayout: () => void; alertCount: number; onOpenWatchSettings: () => void }) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  return (
    <header className="digash-topbar">
      <button className="digash-brand" onClick={() => onNavigate("Screener")} aria-label="FoWi — на главный экран">
        <img src="/fowi-cobra-logo.png" alt="FoWi — агрессивная кобра" />
        <span>FoWi<small>MARKET LAB</small></span>
      </button>
      <div className="digash-navigation">
        <nav className="digash-nav-row">
          {navPrimary.map((item) => <button key={item.page} className={activePage === item.page ? "active" : ""} onClick={() => onNavigate(item.page)}>{item.label}{item.badge && <i className="digash-new-badge">{item.badge}</i>}</button>)}
        </nav>
        <nav className="digash-nav-row secondary">
          {navSecondary.map((item) => <button key={item.page} className={activePage === item.page ? "active" : ""} onClick={() => onNavigate(item.page)}>{item.label}{item.badge && <i className="digash-new-badge">{item.badge}</i>}</button>)}
        </nav>
      </div>
      <div className="digash-top-actions">
        <button title="Оформление графика" aria-label="Оформление графика" onClick={onOpenChartSettings}><Palette size={17} /></button>
        <button title="Рабочее пространство" aria-label="Рабочее пространство" onClick={onToggleLayout}><Grid2X2 size={17} /></button>
        <button title="Оповещения" aria-label="Оповещения" onClick={() => onNavigate("Alerts")}><Bell size={17} /><i className="digash-notification-count">{alertCount}</i></button>
        <div className="digash-profile-wrap"><button title="Профиль" aria-label="Профиль" onClick={() => setProfileOpen(!profileOpen)}><UserRound size={17} /></button>{profileOpen && <div className="digash-dropdown digash-profile-menu"><strong>FoWi · Market Lab</strong><span>Публичные рыночные данные</span><button onClick={() => { setProfileOpen(false); onOpenWatchSettings(); }}>Настройки рабочего места</button></div>}</div>
        <div className="digash-profile-wrap"><button className="digash-language" onClick={() => setLanguageOpen(!languageOpen)}>Ru <ChevronDown size={13} /></button>{languageOpen && <div className="digash-dropdown digash-language-menu"><button className="selected" onClick={() => setLanguageOpen(false)}>Русский <span>✓</span></button><button disabled title="Перевод интерфейса ещё не подключён">English · скоро</button></div>}</div>
      </div>
      <div className="digash-live-corner"><ConnectionBadge state={connection} /></div>
    </header>
  );
}

function ToolbarButton({ children, onClick, title, active = false, disabled = false, className = "" }: { children: React.ReactNode; onClick?: () => void; title: string; active?: boolean; disabled?: boolean; className?: string }) {
  return <button type="button" title={title} aria-label={title} disabled={disabled} onClick={onClick} className={`digash-toolbar-icon ${active ? "active" : ""} ${className}`}>{children}</button>;
}

function ChartToolbar({
  symbol, onSymbolChange, interval, onIntervalChange, layout, onLayoutChange,
  onOpenIndicators, onOpenSettings, onOpenWatchSettings, onRefresh, search, onSearch,
  favorites, onToggleFavorite, onToggleLayers, levelsEnabled, exchangeOpen, setExchangeOpen,
  presetOpen, setPresetOpen, onPreset,
}: {
  symbol: string; onSymbolChange: (symbol: string) => void; interval: Interval; onIntervalChange: (interval: Interval) => void;
  layout: number; onLayoutChange: (layout: number) => void; onOpenIndicators: () => void; onOpenSettings: () => void;
  onOpenWatchSettings: () => void; onRefresh: () => void; search: string; onSearch: (value: string) => void;
  favorites: boolean; onToggleFavorite: () => void; onToggleLayers: () => void; levelsEnabled: boolean;
  exchangeOpen: boolean; setExchangeOpen: (value: boolean) => void; presetOpen: boolean; setPresetOpen: (value: boolean) => void;
  onPreset: (value: string) => void;
}) {
  const [symbolMenu, setSymbolMenu] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState("");
  const availableSymbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "DOGEUSDT", "ADAUSDT", "TRXUSDT"];
  const filteredSymbols = availableSymbols.filter((item) => item.includes(symbolQuery.toUpperCase()));
  return (
    <div className="digash-chart-toolbar">
      <div className="digash-toolbar-leading">
        <div className="digash-symbol-select-wrap">
          <button className="digash-symbol-select" onClick={() => setSymbolMenu(!symbolMenu)}><span className="digash-btc-mark">₿</span><strong>{symbol.replace("USDT", "")}.F</strong><ChevronDown size={13} /><span className="digash-symbol-check">◆</span></button>
          {symbolMenu && <div className="digash-dropdown digash-symbol-dropdown"><input placeholder="Поиск монеты" value={symbolQuery} onChange={(event) => setSymbolQuery(event.target.value)} autoFocus />{filteredSymbols.map((item) => <button key={item} onClick={() => { onSymbolChange(item); setSymbolMenu(false); setSymbolQuery(""); }}>{item}<span>{item === symbol ? "✓" : ""}</span></button>)}</div>}
        </div>
        <ToolbarButton title="Обновить свечи" onClick={onRefresh}><RefreshCw size={17} /></ToolbarButton>
        <ToolbarButton title="Индикаторы" onClick={onOpenIndicators}><ChartNoAxesCombined size={17} /></ToolbarButton>
        <ToolbarButton title="Оформление графика" onClick={onOpenSettings}><Palette size={16} /></ToolbarButton>
        <ToolbarButton title="Кинуть в избранное" active={favorites} onClick={onToggleFavorite}><Bookmark size={17} fill={favorites ? "currentColor" : "none"} /></ToolbarButton>
        <span className="digash-toolbar-divider" />
        {lockedTimeframes.map((value) => <button className="digash-timeframe locked" key={value} title="Секундные свечи пока не поддерживаются Binance USD-M"><span>{value}</span><Lock size={10} /></button>)}
        <span className="digash-toolbar-divider" />
        {timeframes.map((item) => <button key={item.value} className={`digash-timeframe ${interval === item.value ? "active" : ""}`} onClick={() => onIntervalChange(item.value)}>{item.value}</button>)}
        <ToolbarButton title="Список инструментов" onClick={onOpenWatchSettings}><SlidersHorizontal size={17} /></ToolbarButton>
      </div>
      <div className="digash-toolbar-trailing">
        <div className="digash-toolbar-dropdown-wrap">
          <button className="digash-exchange-select" onClick={() => setExchangeOpen(!exchangeOpen)}><span className="digash-binance-dot">✦</span>Бинанс Фьючерсы <ChevronDown size={14} /></button>
          {exchangeOpen && <div className="digash-dropdown"><button className="selected">Binance USD-M Futures <span>✓</span></button><button disabled>Binance Spot · скоро</button></div>}
        </div>
        <div className="digash-toolbar-dropdown-wrap">
          <button className="digash-preset-select" onClick={() => setPresetOpen(!presetOpen)}>Пресеты <ChevronDown size={13} /></button>
          {presetOpen && <div className="digash-dropdown"><button onClick={() => { onPreset("all"); setPresetOpen(false); }}>Все монеты</button><button onClick={() => { onPreset("favorites"); setPresetOpen(false); }}>Избранные</button><button onClick={() => { onPreset("gainers"); setPresetOpen(false); }}>Растущие</button><button onClick={() => { onPreset("losers"); setPresetOpen(false); }}>Падающие</button></div>}
        </div>
        <div className="digash-quick-search"><input placeholder="Поиск" value={search} onChange={(event) => onSearch(event.target.value)} /><ChevronDown size={13} /></div>
        <ToolbarButton title="Настройки списка монет" onClick={onOpenWatchSettings}><SlidersHorizontal size={18} /></ToolbarButton>
        <ToolbarButton title="Настройки слоёв графика" active={levelsEnabled} onClick={onToggleLayers}><Layers size={17} /></ToolbarButton>
        <ToolbarButton title="Перезагрузить данные" onClick={onRefresh}><RefreshCw size={17} /></ToolbarButton>
        <div className="digash-layout-switcher">
          <button className={layout === 1 ? "active" : ""} title="Один график" onClick={() => onLayoutChange(1)}><Square size={17} /></button>
          <button className={layout === 2 ? "active" : ""} title="Два графика" onClick={() => onLayoutChange(2)}><Columns2 size={17} /></button>
          <button className={layout === 4 ? "active" : ""} title="Четыре графика" onClick={() => onLayoutChange(4)}><Grid2X2 size={17} /></button>
        </div>
      </div>
    </div>
  );
}

const drawingTools: Array<{ id: DrawingTool; label: string; icon: typeof MousePointer2; group?: string }> = [
  { id: "cursor", label: "Курсор", icon: MousePointer2 },
  { id: "brush", label: "Кисть", icon: Paintbrush },
  { id: "line", label: "Линия", icon: Minus },
  { id: "horizontal-ray", label: "Горизонтальный луч", icon: LineChart },
  { id: "trend-ray", label: "Трендовый луч", icon: ChartNoAxesCombined },
  { id: "rectangle", label: "Прямоугольник", icon: Square },
  { id: "volume-profile", label: "Профиль объёма", icon: Activity },
  { id: "text", label: "Текст", icon: Type },
  { id: "ruler", label: "Линейка", icon: Ruler },
  { id: "fibonacci", label: "Сетка Фибоначчи", icon: Grid2X2 },
  { id: "magnet", label: "Магнит (привязка)", icon: Magnet },
  { id: "long-position", label: "Длинная позиция", icon: ArrowUp },
  { id: "short-position", label: "Короткая позиция", icon: ArrowDown },
  { id: "delete", label: "Удалить рисунки", icon: Trash2 },
];

function DrawingToolbar({ active, onChange, magnetEnabled, onMagnetToggle, volumeProfileEnabled, onVolumeProfileToggle }: { active: DrawingTool; onChange: (tool: DrawingTool) => void; magnetEnabled: boolean; onMagnetToggle: () => void; volumeProfileEnabled: boolean; onVolumeProfileToggle: () => void }) {
  return <aside className="digash-drawing-toolbar">{drawingTools.map((tool,index) => { const Icon=tool.icon; const selected = tool.id === "magnet" ? magnetEnabled : tool.id === "volume-profile" ? volumeProfileEnabled : active === tool.id; return <div className="digash-drawing-tool-wrap" key={tool.id}>{[1,6,10,13].includes(index) && index!==0 && <span className="digash-drawing-divider" />}<button className={selected ? "active" : ""} title={tool.id === "volume-profile" ? "Профиль видимого диапазона · приближённая оценка OHLCV" : tool.label} aria-label={tool.label} onClick={() => tool.id === "magnet" ? onMagnetToggle() : tool.id === "volume-profile" ? onVolumeProfileToggle() : onChange(tool.id)}><Icon size={16} /></button></div>; })}</aside>;
}

function MarketWatchTable({
  tickers, symbol, onPick, columns, search, preset, favoriteSymbols, onToggleFavorite, watchFilters, alertSymbols, onToggleAlert,
}: {
  tickers: MarketTicker[]; symbol: string; onPick: (value: string) => void; columns: string[]; search: string;
  preset: string; favoriteSymbols: Set<string>; onToggleFavorite: (symbol: string) => void;
  watchFilters: { blacklist: string; onlyFavorites: boolean; onlyActive: boolean; showHints: boolean }; alertSymbols: Set<string>; onToggleAlert: (symbol: string) => void;
}) {
  const blockedSymbols = watchFilters.blacklist.split(/[\s,;]+/).map((value) => value.trim().toUpperCase()).filter(Boolean);
  const rows = useMemo(() => tickers.filter((ticker) => ticker.symbol.toLowerCase().includes(search.toLowerCase()))
    .filter((ticker) => !blockedSymbols.some((blocked) => ticker.symbol.includes(blocked)))
    .filter((ticker) => !watchFilters.onlyFavorites || favoriteSymbols.has(ticker.symbol))
    .filter((ticker) => !watchFilters.onlyActive || ticker.quoteVolume > 0)
    .filter((ticker) => preset !== "favorites" || favoriteSymbols.has(ticker.symbol))
    .filter((ticker) => preset !== "gainers" || ticker.changePercent > 0)
    .filter((ticker) => preset !== "losers" || ticker.changePercent < 0), [tickers, search, preset, favoriteSymbols, watchFilters]);
  const [correlations, setCorrelations] = useState<Record<string, number | null>>({});
  const correlationKey = columns.includes("correlation") ? rows.slice(0, 15).map((ticker) => ticker.symbol).sort().join("|") : "";

  useEffect(() => {
    if (!correlationKey) return;
    let disposed = false;
    const symbols = correlationKey.split("|");
    const scan = async () => {
      const btcCandles = await fetchKlines("BTCUSDT", "1h", 25).catch(() => [] as Candle[]);
      if (disposed || !btcCandles.length) return;
      for (const coinSymbol of symbols) {
        if (disposed) return;
        if (coinSymbol === "BTCUSDT") {
          setCorrelations((current) => ({ ...current, [coinSymbol]: 100 }));
          continue;
        }
        const candles = await fetchKlines(coinSymbol, "1h", 25).catch(() => [] as Candle[]);
        if (disposed) return;
        const value = candles.length ? correlationPercent(candles, btcCandles) : null;
        setCorrelations((current) => ({ ...current, [coinSymbol]: value }));
      }
    };
    void scan();
    return () => { disposed = true; };
  }, [correlationKey]);

  const visible = (column: string) => columns.includes(column);
  const grid = [...(visible("alerts") ? ["22px"] : []), ...(visible("favorites") ? ["22px"] : []), "minmax(100px,1.3fr)", ...(visible("volume") ? ["minmax(88px,1fr)"] : []), ...(visible("change") ? ["minmax(82px,.85fr)"] : []), ...(visible("volatility") ? ["minmax(74px,.8fr)"] : []), ...(visible("correlation") ? ["minmax(72px,.8fr)"] : []), ...(visible("trades") ? ["minmax(60px,.7fr)"] : [])].join(" ");
  return (
    <aside className="digash-watchlist-panel">
      <div className="digash-watchlist-head" style={{ gridTemplateColumns: grid }}>
        {visible("alerts") && <span className="digash-watch-head-icons"><Bell size={14} /></span>}
        {visible("favorites") && <span className="digash-watch-head-icons"><Bookmark size={14} /></span>}
        <span className="digash-watch-column">Монета <span className="sort-caret">⌃</span></span>
        {visible("volume") && <span className="digash-watch-column">Объём 24ч</span>}
        {visible("change") && <span className="digash-watch-column">Цена 24ч</span>}
        {visible("volatility") && <span className="digash-watch-column">Вол 24ч</span>}
        {visible("correlation") && <span className="digash-watch-column">Корр 24ч</span>}
        {visible("trades") && <span className="digash-watch-column">Сделки</span>}
      </div>
      {watchFilters.showHints && <div className="digash-watch-hint">Показываются активные фьючерсные контракты Binance USD-M. Подсказки основаны на доступных рыночных данных.</div>}
      <div className="digash-watchlist-rows">
        {rows.map((ticker) => {
          const vol = (ticker.high - ticker.low) / Math.max(ticker.price, 0.00000001) * 100;
          const selected = ticker.symbol === symbol;
          return <div key={ticker.symbol} role="button" tabIndex={0} className={`digash-watch-row ${selected ? "selected" : ""}`} style={{ gridTemplateColumns: grid }} onClick={() => onPick(ticker.symbol)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPick(ticker.symbol); } }}>
            {visible("alerts") && <span className="digash-watch-row-icons"><button aria-label={`Переключить оповещение ${ticker.symbol}`} className={alertSymbols.has(ticker.symbol) ? "active" : ""} onClick={(event) => { event.stopPropagation(); onToggleAlert(ticker.symbol); }}><Bell size={13} fill={alertSymbols.has(ticker.symbol) ? "currentColor" : "none"} /></button></span>}
            {visible("favorites") && <span className="digash-watch-row-icons"><button aria-label={`Переключить избранное ${ticker.symbol}`} onClick={(event) => { event.stopPropagation(); onToggleFavorite(ticker.symbol); }}><Bookmark size={13} fill={favoriteSymbols.has(ticker.symbol) ? "currentColor" : "none"} /></button></span>}
            <strong className="digash-watch-coin">{ticker.symbol.replace("USDT", "")}</strong>
            {visible("volume") && <span className={ticker.quoteVolume >= 100000000 ? "digash-watch-volume high" : "digash-watch-volume"}>{compactVolume(ticker.quoteVolume)}</span>}
            {visible("change") && <span className={ticker.changePercent >= 0 ? "digash-watch-positive" : "digash-watch-negative"}>{ticker.changePercent >= 0 ? "+" : ""}{ticker.changePercent.toFixed(2)}%</span>}
            {visible("volatility") && <span className="digash-watch-neutral">{vol.toFixed(2)}%</span>}
            {visible("correlation") && <span className="digash-watch-neutral" title="Корреляция Пирсона по 24 последним часовым доходностям">{correlations[ticker.symbol] === null || correlations[ticker.symbol] === undefined ? "—" : correlations[ticker.symbol]!.toFixed(0)}</span>}
            {visible("trades") && <span className="digash-watch-neutral">{ticker.trades24h === undefined ? "—" : ticker.trades24h.toLocaleString("en-US")}</span>}
          </div>;
        })}
        {!rows.length && <div className="digash-empty-state">Нет монет по выбранному фильтру</div>}
      </div>
    </aside>
  );
}

function DigashChartWorkspace({
  symbol, setSymbol, interval, setInterval, tickers, layout, appearance,
  chartHistory, chartOffset, refreshKey, levelsEnabled, trendlinesEnabled, showRsi, drawingTool,
  columns, search, preset, favoriteSymbols, onToggleFavorite, watchFilters, alertSymbols, onToggleAlert, dailyHighLow, showTechnical, showMyTrades, showNotifications, magnetEnabled, onMagnetToggle, showVolumeProfile, onVolumeProfileToggle, showLiquidations, priceAlerts, onCreatePriceAlert,
}: {
  symbol: string; setSymbol: (value: string) => void; interval: Interval; setInterval: (value: Interval) => void;
  tickers: MarketTicker[]; layout: number; appearance: ChartAppearance;
  chartHistory: number; chartOffset: number; refreshKey: number; levelsEnabled: boolean; trendlinesEnabled: boolean; showRsi: boolean; drawingTool: DrawingTool;
  columns: string[]; search: string; preset: string; favoriteSymbols: Set<string>; onToggleFavorite: (symbol: string) => void;
  watchFilters: { blacklist: string; onlyFavorites: boolean; onlyActive: boolean; showHints: boolean }; alertSymbols: Set<string>; onToggleAlert: (symbol: string) => void; dailyHighLow: boolean; showTechnical: boolean; showMyTrades: boolean; showNotifications: boolean;
  magnetEnabled: boolean; onMagnetToggle: () => void; showVolumeProfile: boolean; onVolumeProfileToggle: () => void;
  showLiquidations: boolean; priceAlerts: PriceAlert[]; onCreatePriceAlert: (symbol: string, price: number) => void;
}) {
  const [fullScreen, setFullScreen] = useState(false);
  const [showWatchlist, setShowWatchlist] = useState(true);
  const [watchlistWidth, setWatchlistWidth] = useState(() => {
    try { const saved = Number(window.localStorage.getItem("fowi.watchlistWidth")); return Number.isFinite(saved) && saved >= 25 && saved <= 55 ? saved : 38; }
    catch { return 38; }
  });
  const separatorRef = useRef<HTMLDivElement>(null);
  const resizeStartRef = useRef<{ pointerId: number; width: number } | null>(null);
  const updateWatchlistWidth = (width: number) => {
    const next = Math.max(25, Math.min(55, width));
    setWatchlistWidth(next);
    try { window.localStorage.setItem("fowi.watchlistWidth", String(next)); } catch { /* local storage may be unavailable */ }
  };
  const handleResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    resizeStartRef.current = { pointerId: event.pointerId, width: watchlistWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const handleResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeStartRef.current || resizeStartRef.current.pointerId !== event.pointerId) return;
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    updateWatchlistWidth(((rect.right - event.clientX) / rect.width) * 100);
  };
  const handleResizePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (resizeStartRef.current?.pointerId !== event.pointerId) return;
    resizeStartRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const handleResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); updateWatchlistWidth(watchlistWidth - 2); }
    if (event.key === "ArrowRight") { event.preventDefault(); updateWatchlistWidth(watchlistWidth + 2); }
    if (event.key === "Home") { event.preventDefault(); updateWatchlistWidth(25); }
    if (event.key === "End") { event.preventDefault(); updateWatchlistWidth(55); }
  };
  const chartSymbols = [symbol, "ETHUSDT", "SOLUSDT", "BNBUSDT"];
  const configs = layout === 2 ? chartSymbols.slice(0, 2) : layout === 4 ? chartSymbols : [symbol];
  return (
    <div className={`digash-workspace ${fullScreen ? "fullscreen-chart" : ""} ${layout > 1 ? "multi-chart-mode" : ""}`} style={{ "--watchlist-width": `${watchlistWidth}%` } as React.CSSProperties}>
      <div className="digash-workspace-main">
        <div className="digash-chart-and-tools">
          <button className="digash-floating-fullscreen" title="Полноэкранный график" aria-label="Полноэкранный график" onClick={() => { setFullScreen(!fullScreen); setShowWatchlist(fullScreen); }}><Maximize2 size={16} /></button>
          <DrawingToolbar active={drawingTool} onChange={(tool) => window.dispatchEvent(new CustomEvent("fowi-drawing-tool", { detail: tool }))} magnetEnabled={magnetEnabled} onMagnetToggle={onMagnetToggle} volumeProfileEnabled={showVolumeProfile} onVolumeProfileToggle={onVolumeProfileToggle} />
          <div className={`digash-chart-container layout-${layout}`}>
            {configs.map((chartSymbol, index) => <MarketChart key={`${chartSymbol}:${interval}:${index}`} symbol={chartSymbol} interval={interval} compact={layout > 1} levelsEnabled={levelsEnabled} trendlinesEnabled={trendlinesEnabled} digashMode appearance={appearance} chartHistory={layout > 1 ? 300 : chartHistory} chartOffset={layout > 1 ? 20 : chartOffset} refreshKey={refreshKey} showRsi={layout === 1 && showRsi} drawingTool={drawingTool} magnetEnabled={magnetEnabled} dailyHighLow={dailyHighLow && layout === 1} showTechnical={showTechnical} showMyTrades={showMyTrades} showNotifications={showNotifications} showVolumeProfile={showVolumeProfile} showLiquidations={showLiquidations} priceAlerts={priceAlerts} onCreatePriceAlert={onCreatePriceAlert} marketVolume24h={tickers.find((ticker) => ticker.symbol === chartSymbol)?.quoteVolume ?? null} marketTrades24h={tickers.find((ticker) => ticker.symbol === chartSymbol)?.trades24h ?? null} marketChangePercent={tickers.find((ticker) => ticker.symbol === chartSymbol)?.changePercent ?? null} dailyRange={(() => { const item = tickers.find((ticker) => ticker.symbol === chartSymbol); return item ? { high: item.high, low: item.low } : null; })()} onIntervalChange={setInterval} />)}
          </div>
        </div>
      </div>
      {!fullScreen && showWatchlist && <>
        <div
          ref={separatorRef}
          className="digash-workspace-resizer"
          role="separator"
          aria-label="Изменить ширину списка монет"
          aria-orientation="vertical"
          aria-valuemin={25}
          aria-valuemax={55}
          aria-valuenow={Math.round(watchlistWidth)}
          tabIndex={0}
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerUp}
          onKeyDown={handleResizeKeyDown}
          title="Перетащите, чтобы изменить ширину списка монет"
        ><span /></div>
        <MarketWatchTable tickers={tickers} symbol={symbol} onPick={setSymbol} columns={columns} search={search} preset={preset} favoriteSymbols={favoriteSymbols} onToggleFavorite={onToggleFavorite} watchFilters={watchFilters} alertSymbols={alertSymbols} onToggleAlert={onToggleAlert} />
      </>}
      {fullScreen && <button className="digash-exit-fullscreen" onClick={() => { setFullScreen(false); setShowWatchlist(true); }}>Вернуть список монет</button>}
    </div>
  );
}


function StructureSettingsPanel() {
  const [settings, setSettings] = useState<StructureSettings>(() => getStructureSettings());
  useEffect(() => subscribeStructureSettings(setSettings), []);

  const patch = (value: Partial<StructureSettings>) => updateStructureSettings(value);
  return (
    <section className="structure-settings-panel">
      <div className="structure-settings-heading">
        <div><span className="eyebrow"><SlidersHorizontal size={12} /> SHARED PARAMETERS</span><h3>Level detection settings</h3></div>
        <button className="reset-settings-button" onClick={() => resetStructureSettings()}>Reset defaults</button>
      </div>
      <div className="structure-settings-grid">
        <label><span>Visual level model</span><select value={settings.visualLevelMode} onChange={(event) => patch({ visualLevelMode: event.target.value as StructureSettings["visualLevelMode"] })}><option value="fowi-atr">FoWi · ATR clusters</option><option value="digash">Digash · swing levels</option></select></label>
        {settings.visualLevelMode === "digash" ? <>
          <label><span>Pivot radius · left / right</span><select value={settings.digashLevelPeriod} onChange={(event) => patch({ digashLevelPeriod: Number(event.target.value) })}>{[10,15,20,25,30,40,50,60,80].map((value) => <option key={value} value={value}>{value} + {value}</option>)}</select></label>
          <label><span>Price tolerance <strong>{settings.digashLevelTolerancePercent.toFixed(2)}%</strong></span><input type="number" min="0.05" max="5" step="0.05" value={settings.digashLevelTolerancePercent} onChange={(event) => patch({ digashLevelTolerancePercent: Number(event.target.value) })} /></label>
          <label><span>Digash visual history</span><select value={settings.digashLevelHistoryBars} onChange={(event) => patch({ digashLevelHistoryBars: Number(event.target.value) })}>{[200,400,600,800,1000].map((value) => <option key={value} value={value}>{value} bars</option>)}</select></label>
          <label><span>Minimum neighbouring touches</span><select value={settings.digashLevelMinimumTouches} onChange={(event) => patch({ digashLevelMinimumTouches: Number(event.target.value) })}>{[0,1,2,3,4,5].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label><span>Minimum level age · hours</span><input type="number" min="0" max="1000" step="0.1" value={settings.digashLevelMinimumAgeHours} onChange={(event) => patch({ digashLevelMinimumAgeHours: Number(event.target.value) })} /></label>
        </> : <>
          <label><span>Lookback candles</span><select value={settings.lookbackBars} onChange={(event) => patch({ lookbackBars: Number(event.target.value) })}><option value={120}>120 bars</option><option value={240}>240 bars</option><option value={360}>360 bars</option><option value={600}>600 bars</option><option value={800}>800 bars</option></select></label>
          <label><span>Pivot confirmation · left / right</span><select value={settings.pivotRightBars} onChange={(event) => patch({ pivotLeftBars: Number(event.target.value), pivotRightBars: Number(event.target.value) })}><option value={2}>2 + 2 candles</option><option value={3}>3 + 3 candles</option><option value={4}>4 + 4 candles</option><option value={5}>5 + 5 candles</option><option value={6}>6 + 6 candles</option></select></label>
          <label><span>Minimum touches</span><select value={settings.minimumTouches} onChange={(event) => patch({ minimumTouches: Number(event.target.value) })}><option value={2}>2 touches</option><option value={3}>3 touches</option><option value={4}>4 touches</option><option value={5}>5 touches</option><option value={6}>6 touches</option></select></label>
          <label><span>Maximum levels per side</span><select value={settings.levelsPerSide} onChange={(event) => patch({ levelsPerSide: Number(event.target.value) })}><option value={2}>2 levels</option><option value={3}>3 levels</option><option value={4}>4 levels</option><option value={6}>6 levels</option><option value={8}>8 levels</option></select></label>
          <label className="tolerance-setting"><span>Clustering tolerance <strong>{settings.toleranceAtr.toFixed(2)} × ATR</strong></span><input type="range" min="0.1" max="1.2" step="0.05" value={settings.toleranceAtr} onChange={(event) => patch({ toleranceAtr: Number(event.target.value) })} /></label>
        </>}
        <label><span>Trendline history</span><select value={settings.trendlineHistoryBars} onChange={(event) => patch({ trendlineHistoryBars: Number(event.target.value) })}>{[200,400,600,800,1000].map((value) => <option key={value} value={value}>{value} bars</option>)}</select></label>
        <label><span>Trendline pivot radius</span><select value={settings.trendlinePeriod} onChange={(event) => patch({ trendlinePeriod: Number(event.target.value) })}>{[10,15,20,25,30,40,50,60,80].map((value) => <option key={value} value={value}>{value} + {value}</option>)}</select></label>
      </div>
      <div className="settings-footnote">The visual mode does not change FoWi's ATR-based detector structure. Trendlines use three confirmed pivots and a wick-path validation; the tolerance is selected by timeframe.</div>
    </section>
  );
}

function LevelsPage() {
  const [snapshots, setSnapshots] = useState(() => getStructureSnapshots());
  useEffect(() => subscribeStructures(() => setSnapshots(getStructureSnapshots())), []);
  return (
    <div className="page-content">
      <div className="page-heading-row"><div><span className="eyebrow">SEPARATE VISUAL + DETECTOR MODELS</span><h1>Automatic Levels</h1><p>Chart overlays can use Digash-style swing levels; FoWi alerts retain the independent ATR structure.</p></div><div className="engine-pill"><span className="status-dot good" /> ENGINE ACTIVE</div></div>
      <div className="engine-explainer"><div className="engine-icon"><LineChart size={20} /></div><div><strong>Separate chart and detector calculations</strong><p>The original FoWi ATR snapshot remains the source for formation alerts and its two-pivot trend context. The chart-only Digash mode uses exact wick levels from a configurable 400-candle window. Visible trendlines use three confirmed pivots and a timeframe-specific wick-path filter; they can be enabled separately in the “Наклонки” settings.</p></div></div>
      <StructureSettingsPanel />
      <div className="level-snapshot-grid">
        {snapshots.map(({ key, snapshot }) => <LevelSnapshot key={key} label={key} snapshot={snapshot} />)}
        {!snapshots.length && <div className="empty-panel">Waiting for the first chart history to load.</div>}
      </div>
    </div>
  );
}

function LevelSnapshot({ label, snapshot }: { label: string; snapshot: StructureSnapshot }) {
  const [symbol, interval] = label.split(":");
  return (
    <div className="level-snapshot-card">
      <div className="level-card-head"><strong>{symbol}</strong><span>{interval}</span><small>LAST {priceText(snapshot.lastPrice)}</small></div>
      <div className="level-columns">
        <div><span className="level-column-title support-title">SUPPORT RAYS</span>{(snapshot.rays ?? snapshot.support).filter((level) => level.side === "support").map((level) => <div key={level.id} className="level-entry"><strong>{priceText(level.price)}</strong><small>{level.touches} touches · {Math.abs(level.distancePercent).toFixed(2)}% away</small></div>)}</div>
        <div><span className="level-column-title resistance-title">RESISTANCE RAYS</span>{(snapshot.rays ?? snapshot.resistance).filter((level) => level.side === "resistance").map((level) => <div key={level.id} className="level-entry"><strong>{priceText(level.price)}</strong><small>{level.touches} touches · {Math.abs(level.distancePercent).toFixed(2)}% away</small></div>)}</div>
      </div>
      <div className="level-card-foot">ATR {snapshot.atr.toPrecision(5)} · updated {new Date(snapshot.updatedAt).toLocaleTimeString("ru-RU", { hour12: false })}</div>
    </div>
  );
}

function FormationsPage({ tickers, favoriteSymbols }: { tickers: MarketTicker[]; favoriteSymbols: Set<string> }) {
  const [universe, setUniverse] = useState<MarketTicker[]>(tickers);
  useEffect(() => {
    const controller = new AbortController();
    fetchTopTickers(500, controller.signal)
      .then(setUniverse)
      .catch(() => setUniverse((current) => current.length ? current : tickers));
    return () => controller.abort();
  }, []);
  return (
    <div className="digash-secondary-page digash-formations-page">
      <div className="page-heading-row"><div><span className="eyebrow">FORMATION DETECTORS</span><h1>Formation Browser</h1><p>Live scan of selected Binance USD-M contracts · multi-stage formation lifecycles</p></div><div className="engine-pill"><span className="status-dot good" /> 15 LIVE FORMATION TYPES</div></div>
      <FormationBrowser tickers={universe.length ? universe : tickers} favoriteSymbols={[...favoriteSymbols]} />
    </div>
  );
}

export default function App() {
  const isElectronMac = typeof navigator !== "undefined" && /Electron/i.test(navigator.userAgent) && /Macintosh/i.test(navigator.userAgent);
  const [activePage, setActivePage] = useState<Page>("Screener");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState<Interval>("1m");
  const [layout, setLayout] = useState(1);
  const [tickers, setTickers] = useState<MarketTicker[]>([]);
  const [appearance, setAppearance] = useState<ChartAppearance>(defaultAppearance);
  const [chartHistory, setChartHistory] = useState(2000);
  const [chartOffset, setChartOffset] = useState(50);
  const [refreshKey, setRefreshKey] = useState(0);
  const [levelsEnabled, setLevelsEnabled] = useState(false);
  const [trendlinesEnabled, setTrendlinesEnabled] = useState(false);
  const [activeIndicators, setActiveIndicators] = useState<string[]>(["technical", "rsi", "liquidations"]);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>("cursor");
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [columns, setColumns] = useState(["alerts", "favorites", "volume", "change", "volatility", "correlation"]);
  const [watchFilters, setWatchFilters] = useState({ blacklist: "", onlyFavorites: false, onlyActive: false, showHints: false });
  const [alertSymbols, setAlertSymbols] = useState<Set<string>>(new Set());
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>(() => getPriceAlerts());
  const [dailyHighLow, setDailyHighLow] = useState(false);
  const [densityVisible] = useState(false);
  const [densityWidget] = useState(false);
  const [trendlineSource, setTrendlineSource] = useState("High/Low");
  const [watchSearch, setWatchSearch] = useState("");
  const [preset, setPreset] = useState("all");
  const [favoriteSymbols, setFavoriteSymbols] = useState<Set<string>>(new Set());
  const [showChartSettings, setShowChartSettings] = useState(false);
  const [showIndicatorCatalog, setShowIndicatorCatalog] = useState(false);
  const [showWatchSettings, setShowWatchSettings] = useState(false);
  const [showExchangeMenu, setShowExchangeMenu] = useState(false);
  const [showPresetMenu, setShowPresetMenu] = useState(false);
  const [structureSettings, setStructureSettings] = useState<StructureSettings>(() => getStructureSettings());
  const connection = useMarketConnection();
  const showRsi = activeIndicators.includes("rsi");
  const showVolumeProfile = activeIndicators.includes("volume-profile");
  const showLiquidations = activeIndicators.includes("liquidations");
  const showMyTrades = activeIndicators.includes("trades");
  const showNotifications = activeIndicators.includes("alerts");

  useEffect(() => {
    const controller = new AbortController();
    fetchTopTickers(150, controller.signal).then(setTickers).catch(() => undefined);
    const unsubscribe = marketStream.subscribeTickers((updates) => {
      setTickers((current) => {
        if (!current.length) return updates.sort((a, b) => b.quoteVolume - a.quoteVolume).slice(0, 150);
        const map = new Map(updates.map((ticker) => [ticker.symbol, ticker]));
        return current.map((ticker) => map.get(ticker.symbol) ?? ticker).sort((a, b) => b.quoteVolume - a.quoteVolume);
      });
    });
    return () => { controller.abort(); unsubscribe(); };
  }, []);
  useEffect(() => subscribeStructureSettings(setStructureSettings), []);
  useEffect(() => subscribePriceAlerts(setPriceAlerts), []);
  useEffect(() => {
    for (const ticker of tickers) {
      const triggered = checkPriceAlerts(ticker.symbol, ticker.price);
      if (triggered.length && typeof Notification !== "undefined" && Notification.permission === "granted") {
        for (const alert of triggered) {
          new Notification(`FoWi · ${alert.symbol}`, { body: `Цена достигла ${alert.price.toLocaleString("en-US", { maximumFractionDigits: 8 })} USDT` });
        }
      }
    }
  }, [tickers]);
  useEffect(() => {
    const level = (event: Event) => setLevelsEnabled((event as CustomEvent<boolean>).detail);
    const trend = (event: Event) => setTrendlinesEnabled((event as CustomEvent<boolean>).detail);
    const drawing = (event: Event) => setDrawingTool((event as CustomEvent<DrawingTool>).detail);
    const magnet = () => setMagnetEnabled((current) => !current);
    const technical = (event: Event) => {
      const enabled = (event as CustomEvent<boolean>).detail;
      setActiveIndicators((current) => enabled ? (current.includes("technical") ? current : [...current, "technical"]) : current.filter((value) => value !== "technical"));
    };
    const liquidations = (event: Event) => {
      const enabled = (event as CustomEvent<boolean>).detail;
      setActiveIndicators((current) => enabled ? (current.includes("liquidations") ? current : [...current, "liquidations"]) : current.filter((value) => value !== "liquidations"));
    };
    const trades = (event: Event) => {
      const enabled = (event as CustomEvent<boolean>).detail;
      setActiveIndicators((current) => enabled ? (current.includes("trades") ? current : [...current, "trades"]) : current.filter((value) => value !== "trades"));
    };
    const notifications = (event: Event) => {
      const enabled = (event as CustomEvent<boolean>).detail;
      setActiveIndicators((current) => enabled ? (current.includes("alerts") ? current : [...current, "alerts"]) : current.filter((value) => value !== "alerts"));
    };
    const openAlerts = () => setActivePage("Alerts");
    window.addEventListener("fowi-levels", level);
    window.addEventListener("fowi-trendlines", trend);
    window.addEventListener("fowi-drawing-tool", drawing);
    window.addEventListener("fowi-magnet-toggle", magnet);
    window.addEventListener("fowi-technical-toggle", technical);
    window.addEventListener("fowi-liquidations-toggle", liquidations);
    window.addEventListener("fowi-trades-toggle", trades);
    window.addEventListener("fowi-notifications-toggle", notifications);
    window.addEventListener("fowi-open-alerts", openAlerts);
    return () => { window.removeEventListener("fowi-levels", level); window.removeEventListener("fowi-trendlines", trend); window.removeEventListener("fowi-drawing-tool", drawing); window.removeEventListener("fowi-magnet-toggle", magnet); window.removeEventListener("fowi-technical-toggle", technical); window.removeEventListener("fowi-liquidations-toggle", liquidations); window.removeEventListener("fowi-trades-toggle", trades); window.removeEventListener("fowi-notifications-toggle", notifications); window.removeEventListener("fowi-open-alerts", openAlerts); };
  }, []);

  const onPickSymbol = useCallback((value: string, selectedInterval?: Interval) => { setSymbol(value); if (selectedInterval) setInterval(selectedInterval); setActivePage("Coins"); }, []);
  const toggleIndicator = (id: string) => setActiveIndicators((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const toggleFavorite = (value: string) => setFavoriteSymbols((current) => { const next = new Set(current); if (next.has(value)) next.delete(value); else next.add(value); return next; });
  const toggleAlert = (value: string) => setAlertSymbols((current) => { const next = new Set(current); if (next.has(value)) next.delete(value); else next.add(value); return next; });
  const addPriceAlert = useCallback((alertSymbol: string, price: number) => {
    const currentPrice = tickers.find((ticker) => ticker.symbol === alertSymbol)?.price ?? price;
    createStoredPriceAlert(alertSymbol, price, currentPrice);
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission();
    }
  }, [tickers]);
  const deletePriceAlert = useCallback((id: string) => removePriceAlert(id), []);
  const updateSettings = (patch: Partial<StructureSettings>) => updateStructureSettings(patch);
  const onNav = (page: Page) => setActivePage(page);

  return (
    <div className={`app-shell digash-fowi-shell ${isElectronMac ? "electron-mac" : ""}`}>
      <DigashTopbar activePage={activePage} onNavigate={onNav} connection={connection} onOpenChartSettings={() => setShowChartSettings(true)} onToggleLayout={() => setLayout((value) => value === 1 ? 4 : 1)} alertCount={alertSymbols.size} onOpenWatchSettings={() => setShowWatchSettings(true)} />
      {activePage === "Coins" && (
        <>
          <ChartToolbar
            symbol={symbol} onSymbolChange={setSymbol} interval={interval} onIntervalChange={setInterval}
            layout={layout} onLayoutChange={setLayout}
            onOpenIndicators={() => setShowIndicatorCatalog(true)} onOpenSettings={() => setShowChartSettings(true)}
            onOpenWatchSettings={() => setShowWatchSettings(true)} onRefresh={() => setRefreshKey((value) => value + 1)}
            search={watchSearch} onSearch={setWatchSearch}
            favorites={favoriteSymbols.has(symbol)} onToggleFavorite={() => toggleFavorite(symbol)}
            onToggleLayers={() => setLevelsEnabled((value) => !value)} levelsEnabled={levelsEnabled}
            exchangeOpen={showExchangeMenu} setExchangeOpen={setShowExchangeMenu} presetOpen={showPresetMenu} setPresetOpen={setShowPresetMenu} onPreset={setPreset}
          />
          <DigashChartWorkspace
            symbol={symbol} setSymbol={setSymbol} interval={interval} setInterval={setInterval} tickers={tickers}
            layout={layout} appearance={appearance} chartHistory={chartHistory} chartOffset={chartOffset} refreshKey={refreshKey}
            levelsEnabled={levelsEnabled} trendlinesEnabled={trendlinesEnabled} showRsi={showRsi} drawingTool={drawingTool}
            columns={columns} search={watchSearch} preset={preset} favoriteSymbols={favoriteSymbols} onToggleFavorite={toggleFavorite}
            watchFilters={watchFilters} alertSymbols={alertSymbols} onToggleAlert={toggleAlert} dailyHighLow={dailyHighLow} showTechnical={activeIndicators.includes("technical")} showMyTrades={showMyTrades} showNotifications={showNotifications} magnetEnabled={magnetEnabled} onMagnetToggle={() => setMagnetEnabled((value) => !value)} showVolumeProfile={showVolumeProfile} onVolumeProfileToggle={() => toggleIndicator("volume-profile")}
            showLiquidations={showLiquidations} priceAlerts={priceAlerts} onCreatePriceAlert={addPriceAlert}
          />
        </>
      )}
      {activePage === "Screener" && <ScreenerPage tickers={tickers} connection={connection} favoriteSymbols={favoriteSymbols} alertSymbols={alertSymbols} onToggleFavorite={toggleFavorite} onToggleAlert={toggleAlert} onOpenChart={onPickSymbol} onRefresh={() => { setRefreshKey((value) => value + 1); void fetchTopTickers(150).then(setTickers).catch(() => undefined); }} />}
      {activePage === "Formations" && <FormationsPage tickers={tickers} favoriteSymbols={favoriteSymbols} />}
      {activePage === "Levels" && <LevelsPage />}
      {activePage === "Density" && <DensityMapPage tickers={tickers} onOpenDocs={() => setActivePage("Docs")} onOpenScreener={() => setActivePage("Coins")} />}
      {activePage === "Constructor" && <WorkspaceConstructorPage onApply={(value, preset) => {
        setLayout(value);
        if (preset === "Scalping 1m–5m") setInterval("1m");
        else if (preset === "Intraday 15m–1h") setInterval("15m");
        else if (preset === "Higher Timeframes") setInterval("1h");
        else setInterval("1m");
        setActivePage("Coins");
      }} />}
      {activePage === "Listings" && <ListingsPage onOpenAlerts={() => setActivePage("Alerts")} />}
      {activePage === "Updates" && <UpdatesPage />}
      {activePage === "Docs" && <DocsPage />}
      {activePage === "Alerts" && <NotificationsSettingsPage alertSymbols={alertSymbols} onRemoveSymbol={toggleAlert} onAddSymbol={() => setActivePage("Coins")} priceAlerts={priceAlerts} onRemovePriceAlert={deletePriceAlert} />}
      {activePage !== "Screener" && activePage !== "Coins" && <footer className="app-footer"><span>FoWi <b>0.2.0</b></span><span><i className={connection === "live" ? "status-dot good" : "status-dot"} />{connection === "live" ? "Market stream operational" : "Waiting for Binance stream"}</span><span>PUBLIC MARKET DATA · READ ONLY</span></footer>}

      {showChartSettings && <ChartAppearanceModal appearance={appearance} onClose={() => setShowChartSettings(false)} onSave={(value) => { setAppearance(value); setShowChartSettings(false); }} onReset={() => setAppearance(defaultAppearance)} />}
      {showIndicatorCatalog && <IndicatorCatalogModal active={activeIndicators} onToggle={toggleIndicator} onClose={() => setShowIndicatorCatalog(false)} />}
      {showWatchSettings && <WatchlistSettingsDrawer
        columns={columns} onColumnsChange={setColumns} chartHistory={chartHistory} onChartHistoryChange={setChartHistory}
        chartOffset={chartOffset} onChartOffsetChange={setChartOffset} settings={structureSettings} onSettingsChange={updateSettings}
        levelsEnabled={levelsEnabled} onLevelsEnabledChange={setLevelsEnabled} trendlinesEnabled={trendlinesEnabled} onTrendlinesEnabledChange={setTrendlinesEnabled}
        filters={watchFilters} onFiltersChange={setWatchFilters} dailyHighLow={dailyHighLow} onDailyHighLowChange={setDailyHighLow}
        densityVisible={densityVisible} densityWidget={densityWidget} source={trendlineSource} onSourceChange={setTrendlineSource}
        onClose={() => setShowWatchSettings(false)}
      />}
    </div>
  );
}
