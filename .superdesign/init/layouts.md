# Shared layouts

## App shell and page layout
- File: `src/App.tsx`
- Description: Top navigation, market ribbon, page switcher, global connection status, chart workspace, watchlist, and footer.
- Current page routing is React state (`Page`), not a URL router.

```tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CandlestickChart,
  ChevronDown,
  CircleHelp,
  Coins,
  Grid2X2,
  LayoutGrid,
  LineChart,
  Maximize2,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Wifi,
  WifiOff,
} from "lucide-react";
import { MarketChart, useMarketConnection } from "./components/MarketChart";
import { FormationBrowser } from "./components/FormationBrowser";
import { fetchTopTickers } from "./lib/api";
import { marketStream } from "./lib/realtime";
import { getStructureSnapshots, subscribeStructures } from "./lib/structureStore";
import { getStructureSettings, resetStructureSettings, subscribeStructureSettings, updateStructureSettings } from "./lib/structureSettings";
import type { ConnectionState, Interval, MarketTicker, StructureSettings, StructureSnapshot } from "./types";
import "./styles.css";

type Page = "Screener" | "Coins" | "Formations" | "Levels" | "Alerts";
type ChartConfig = { symbol: string; interval: Interval };

const initialCharts: ChartConfig[] = [
  { symbol: "BTCUSDT", interval: "1m" },
  { symbol: "ETHUSDT", interval: "5m" },
  { symbol: "SOLUSDT", interval: "15m" },
  { symbol: "BNBUSDT", interval: "1h" },
];

const workspacePresets: Record<string, ChartConfig[]> = {
  "Market Structure": initialCharts,
  "Scalping 1m–5m": [
    { symbol: "BTCUSDT", interval: "1m" },
    { symbol: "ETHUSDT", interval: "1m" },
    { symbol: "SOLUSDT", interval: "1m" },
    { symbol: "BNBUSDT", interval: "5m" },
  ],
  "Intraday 15m–1h": [
    { symbol: "BTCUSDT", interval: "15m" },
    { symbol: "ETHUSDT", interval: "15m" },
    { symbol: "SOLUSDT", interval: "1h" },
    { symbol: "BNBUSDT", interval: "1h" },
  ],
  "Higher Timeframes": [
    { symbol: "BTCUSDT", interval: "1h" },
    { symbol: "ETHUSDT", interval: "1h" },
    { symbol: "SOLUSDT", interval: "4h" },
    { symbol: "BNBUSDT", interval: "4h" },
  ],
};

const navigation: Array<{ label: Page; icon: typeof CandlestickChart }> = [
  { label: "Screener", icon: CandlestickChart },
  { label: "Coins", icon: Coins },
  { label: "Formations", icon: Target },
  { label: "Levels", icon: LineChart },
  { label: "Alerts", icon: Bell },
];

function priceText(value: number): string {
  if (value >= 10000) return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (value >= 100) return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (value >= 1) return value.toFixed(3);
  if (value >= 0.001) return value.toFixed(5);
  return value.toPrecision(5);
}

function compactVolume(value: number): string {
  if (value >= 1000000000) return "$" + (value / 1000000000).toFixed(2) + "B";
  if (value >= 1000000) return "$" + (value / 1000000).toFixed(1) + "M";
  if (value >= 1000) return "$" + (value / 1000).toFixed(0) + "K";
  return "$" + value.toFixed(0);
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const live = state === "live";
  return (
    <div className={"connection-badge " + (live ? "live" : state)}>
      {live ? <Wifi size={12} /> : <WifiOff size={12} />}
      <span>{live ? "LIVE DATA" : state === "reconnecting" ? "RECONNECTING" : state === "connecting" ? "CONNECTING" : "OFFLINE"}</span>
    </div>
  );
}

function MarketRibbon({ tickers }: { tickers: MarketTicker[] }) {
  const priority = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"];
  const items = priority.map((symbol) => tickers.find((ticker) => ticker.symbol === symbol)).filter(Boolean) as MarketTicker[];
  return (
    <div className="market-ribbon">
      {items.map((ticker) => (
        <div className="ribbon-item" key={ticker.symbol}>
          <div className="ribbon-symbol">{ticker.symbol.replace("USDT", "")}<span>/USDT</span></div>
          <strong>{priceText(ticker.price)}</strong>
          <span className={ticker.changePercent >= 0 ? "positive" : "negative"}>
            {ticker.changePercent >= 0 ? "+" : ""}{ticker.changePercent.toFixed(2)}%
          </span>
        </div>
      ))}
      {!items.length && <div className="ribbon-loading">Loading market overview…</div>}
      <div className="ribbon-tail"><span className="ribbon-dot" /> Binance USD-M</div>
    </div>
  );
}

function MarketWatchPanel({
  tickers,
  onPick,
  query,
  onQueryChange,
}: {
  tickers: MarketTicker[];
  onPick: (symbol: string) => void;
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const filtered = useMemo(() => tickers
    .filter((ticker) => ticker.symbol.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 14), [tickers, query]);

  return (
    <aside className="watch-panel">
      <div className="panel-title-row">
        <div><span className="eyebrow">MARKET SCANNER</span><h3>Watchlist</h3></div>
        <button className="icon-button" aria-label="Watchlist settings"><SlidersHorizontal size={14} /></button>
      </div>
      <div className="watch-search"><Search size={13} /><input placeholder="Find symbol…" value={query} onChange={(event) => onQueryChange(event.target.value)} /><kbd>/</kbd></div>
      <div className="watch-table-head"><span>SYMBOL</span><span>LAST PRICE</span><span>24H</span></div>
      <div className="watch-rows">
        {filtered.map((ticker, index) => (
          <button className="watch-row" key={ticker.symbol} onClick={() => onPick(ticker.symbol)}>
            <span className="watch-symbol">
              <span className={"coin-initial coin-" + (index % 5)}>{ticker.symbol.slice(0, 1)}</span>
              <span><strong>{ticker.symbol.replace("USDT", "")}</strong><small>USDT · PERP</small></span>
            </span>
            <strong className="watch-price">{priceText(ticker.price)}</strong>
            <span className={"watch-change " + (ticker.changePercent >= 0 ? "positive" : "negative")}>
              {ticker.changePercent >= 0 ? "+" : ""}{ticker.changePercent.toFixed(2)}%
            </span>
          </button>
        ))}
        {!filtered.length && <div className="watch-empty">No symbols match the search</div>}
      </div>
      <div className="watch-panel-foot"><span>24H QUOTE VOLUME</span><strong>{tickers[0] ? compactVolume(tickers[0].quoteVolume) : "—"}</strong></div>
    </aside>
  );
}

function ScreenerToolbar({
  layout,
  setLayout,
  levelsEnabled,
  setLevelsEnabled,
  workspace,
  onWorkspaceSelect,
  onSearch,
}: {
  layout: number;
  setLayout: (layout: number) => void;
  levelsEnabled: boolean;
  setLevelsEnabled: (enabled: boolean) => void;
  workspace: string;
  onWorkspaceSelect: (workspace: string) => void;
  onSearch: (value: string) => void;
}) {
  return (
    <div className="workspace-toolbar">
      <div className="toolbar-leading">
        <div className="workspace-selector">
          <span className="workspace-color" />
          <select value={workspace} onChange={(event) => onWorkspaceSelect(event.target.value)}>
            <option>Market Structure</option>
            <option>Scalping 1m–5m</option>
            <option>Intraday 15m–1h</option>
            <option>Higher Timeframes</option>
          </select>
          <ChevronDown size={12} />
        </div>
        <span className="toolbar-divider" />
        <div className="toolbar-search"><Search size={13} /><input placeholder="Search market…" onChange={(event) => onSearch(event.target.value)} /></div>
      </div>
      <div className="toolbar-trailing">
        <button className={"toolbar-toggle " + (levelsEnabled ? "active" : "")} onClick={() => setLevelsEnabled(!levelsEnabled)}>
          <LineChart size={13} /><span>Auto levels</span><span className="toggle-dot" />
        </button>
        <span className="toolbar-divider" />
        <div className="layout-switcher" aria-label="Chart layout">
          <button className={layout === 1 ? "active" : ""} onClick={() => setLayout(1)} title="One chart"><Maximize2 size={13} /></button>
          <button className={layout === 2 ? "active" : ""} onClick={() => setLayout(2)} title="Two charts"><Grid2X2 size={13} /></button>
          <button className={layout === 4 ? "active" : ""} onClick={() => setLayout(4)} title="Four charts"><LayoutGrid size={13} /></button>
        </div>
      </div>
    </div>
  );
}

function DashboardStats({ tickers, connection }: { tickers: MarketTicker[]; connection: ConnectionState }) {
  const btc = tickers.find((ticker) => ticker.symbol === "BTCUSDT");
  const eth = tickers.find((ticker) => ticker.symbol === "ETHUSDT");
  return (
    <div className="dashboard-stats">
      <div className="dash-stat"><span>MARKET STATUS</span><strong><i className={connection === "live" ? "status-dot good" : "status-dot"} /> {connection === "live" ? "Streaming" : "Awaiting feed"}</strong><small>Binance USD-M</small></div>
      <div className="dash-stat"><span>BTC 24H CHANGE</span><strong className={btc && btc.changePercent >= 0 ? "positive" : "negative"}>{btc ? (btc.changePercent >= 0 ? "+" : "") + btc.changePercent.toFixed(2) + "%" : "—"}</strong><small>BTCUSDT perpetual</small></div>
      <div className="dash-stat"><span>ETH 24H CHANGE</span><strong className={eth && eth.changePercent >= 0 ? "positive" : "negative"}>{eth ? (eth.changePercent >= 0 ? "+" : "") + eth.changePercent.toFixed(2) + "%" : "—"}</strong><small>ETHUSDT perpetual</small></div>
      <div className="dash-stat"><span>ACTIVE DETECTORS</span><strong>02 <span className="stat-muted">/ 06</span></strong><small>Level + structure break · v0.1.0</small></div>
    </div>
  );
}

function ScreenerPage({
  charts,
  setCharts,
  layout,
  setLayout,
  levelsEnabled,
  setLevelsEnabled,
  tickers,
  connection,
  onPickSymbol,
}: {
  charts: ChartConfig[];
  setCharts: (charts: ChartConfig[]) => void;
  layout: number;
  setLayout: (layout: number) => void;
  levelsEnabled: boolean;
  setLevelsEnabled: (enabled: boolean) => void;
  tickers: MarketTicker[];
  connection: ConnectionState;
  onPickSymbol: (symbol: string) => void;
}) {
  const [workspace, setWorkspace] = useState("Market Structure");
  const [marketSearch, setMarketSearch] = useState("");

  const visibleCharts = charts.slice(0, layout);
  const gridClass = layout === 1 ? "chart-grid single" : "chart-grid multi";

  return (
    <div className="page-content">
      <div className="page-heading-row">
        <div><span className="eyebrow">WORKSPACE / BINANCE USD-M</span><h1>Market Screener</h1><p>Live structure monitoring · automatic price levels · formation detection</p></div>
        <div className="page-heading-actions">
          <ConnectionBadge state={connection} />
          <button className="icon-button"><Settings2 size={15} /></button>
        </div>
      </div>

      <DashboardStats tickers={tickers} connection={connection} />

      <ScreenerToolbar
        layout={layout}
        setLayout={setLayout}
        levelsEnabled={levelsEnabled}
        setLevelsEnabled={setLevelsEnabled}
        workspace={workspace}
        onWorkspaceSelect={(nextWorkspace) => {
          const preset = workspacePresets[nextWorkspace];
          setWorkspace(nextWorkspace);
          if (preset) {
            setCharts(preset.map((chart) => ({ ...chart })));
            setLayout(4);
          }
        }}
        onSearch={setMarketSearch}
      />

      <div className="screener-columns">
        <div className="screener-main">
          <div className="chart-grid-heading">
            <div className="chart-grid-title"><span className="eyebrow">CHART WORKSPACE</span><strong>{workspace}</strong><span className="chart-count">{visibleCharts.length} PANELS</span></div>
            <div className="chart-grid-actions"><span className="small-muted">Live WebSocket · ~250ms kline updates</span><button className="add-chart-button" onClick={() => setLayout(layout === 4 ? 1 : 4)}>Toggle grid</button></div>
          </div>
          <div className={gridClass}>
            {visibleCharts.map((chart, index) => (
              <MarketChart
                key={index}
                symbol={chart.symbol}
                interval={chart.interval}
                compact={layout !== 1}
                levelsEnabled={levelsEnabled}
                onFocus={() => {
                  setCharts([chart, ...charts.filter((_, itemIndex) => itemIndex !== index)]);
                  setLayout(1);
                }}
                onIntervalChange={(interval) => setCharts(charts.map((item, itemIndex) => itemIndex === index ? { ...item, interval } : item))}
              />
            ))}
          </div>
          <div className="formation-preview-wrap"><FormationBrowser compact /></div>
        </div>
        <MarketWatchPanel tickers={tickers} onPick={onPickSymbol} query={marketSearch} onQueryChange={setMarketSearch} />
      </div>
      <div className="workspace-footer"><span><ShieldCheck size={12} /> Read-only public market feed · No order execution</span><span>FoWi build 0.1.0 · {new Date().toLocaleDateString("ru-RU")}</span></div>
    </div>
  );
}

function CoinsPage({ tickers, onPick }: { tickers: MarketTicker[]; onPick: (symbol: string) => void }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"volume" | "change" | "symbol">("volume");
  const rows = useMemo(() => tickers
    .filter((ticker) => ticker.symbol.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => sort === "change" ? b.changePercent - a.changePercent : sort === "symbol" ? a.symbol.localeCompare(b.symbol) : b.quoteVolume - a.quoteVolume), [tickers, query, sort]);

  return (
    <div className="page-content">
      <div className="page-heading-row"><div><span className="eyebrow">BINANCE USD-M</span><h1>Markets</h1><p>Perpetual USDT contracts · live 24-hour market statistics</p></div><ConnectionBadge state={marketStream.getState()} /></div>
      <div className="market-page-toolbar">
        <div className="formation-search"><Search size={14} /><input placeholder="Search symbols…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="sort-tabs"><button className={sort === "volume" ? "active" : ""} onClick={() => setSort("volume")}>Volume</button><button className={sort === "change" ? "active" : ""} onClick={() => setSort("change")}>24h change</button><button className={sort === "symbol" ? "active" : ""} onClick={() => setSort("symbol")}>Symbol</button></div>
      </div>
      <div className="market-table">
        <div className="market-table-head"><span>CONTRACT</span><span>LAST PRICE</span><span>24H CHANGE</span><span>24H HIGH</span><span>24H LOW</span><span>QUOTE VOLUME</span><span>VOLATILITY RANGE</span></div>
        {rows.map((ticker, index) => (
          <button className="market-table-row" key={ticker.symbol} onClick={() => onPick(ticker.symbol)}>
            <span className="market-contract"><i className={"coin-initial coin-" + (index % 5)}>{ticker.symbol.slice(0, 1)}</i><strong>{ticker.symbol}</strong><small>PERPETUAL</small></span>
            <strong>{priceText(ticker.price)}</strong>
            <span className={ticker.changePercent >= 0 ? "positive" : "negative"}>{ticker.changePercent >= 0 ? "+" : ""}{ticker.changePercent.toFixed(2)}%</span>
            <span>{priceText(ticker.high)}</span><span>{priceText(ticker.low)}</span><span>{compactVolume(ticker.quoteVolume)}</span>
            <span className="volatility-cell">{((ticker.high - ticker.low) / Math.max(ticker.price, 0.00000001) * 100).toFixed(2)}%</span>
          </button>
        ))}
      </div>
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
        <label><span>Lookback candles</span><select value={settings.lookbackBars} onChange={(event) => patch({ lookbackBars: Number(event.target.value) })}><option value={120}>120 bars</option><option value={240}>240 bars</option><option value={360}>360 bars</option><option value={600}>600 bars</option><option value={800}>800 bars</option></select></label>
        <label><span>Pivot confirmation · left / right</span><select value={settings.pivotRightBars} onChange={(event) => patch({ pivotLeftBars: Number(event.target.value), pivotRightBars: Number(event.target.value) })}><option value={2}>2 + 2 candles</option><option value={3}>3 + 3 candles</option><option value={4}>4 + 4 candles</option><option value={5}>5 + 5 candles</option><option value={6}>6 + 6 candles</option></select></label>
        <label><span>Minimum touches</span><select value={settings.minimumTouches} onChange={(event) => patch({ minimumTouches: Number(event.target.value) })}><option value={2}>2 touches</option><option value={3}>3 touches</option><option value={4}>4 touches</option><option value={5}>5 touches</option><option value={6}>6 touches</option></select></label>
        <label><span>Maximum levels per side</span><select value={settings.levelsPerSide} onChange={(event) => patch({ levelsPerSide: Number(event.target.value) })}><option value={2}>2 levels</option><option value={3}>3 levels</option><option value={4}>4 levels</option><option value={6}>6 levels</option><option value={8}>8 levels</option></select></label>
        <label className="tolerance-setting"><span>Clustering tolerance <strong>{settings.toleranceAtr.toFixed(2)} × ATR</strong></span><input type="range" min="0.1" max="1.2" step="0.05" value={settings.toleranceAtr} onChange={(event) => patch({ toleranceAtr: Number(event.target.value) })} /></label>
      </div>
      <div className="settings-footnote">Changes are applied to all open charts immediately. Pivot points are only considered after the configured right-side confirmation candles have closed.</div>
    </section>
  );
}

function LevelsPage() {
  const [snapshots, setSnapshots] = useState(() => getStructureSnapshots());
  useEffect(() => subscribeStructures(() => setSnapshots(getStructureSnapshots())), []);
  return (
    <div className="page-content">
      <div className="page-heading-row"><div><span className="eyebrow">SHARED STRUCTURAL ENGINE</span><h1>Automatic Levels</h1><p>Confirmed swing clusters, strength, touch count and trendline context</p></div><div className="engine-pill"><span className="status-dot good" /> ENGINE ACTIVE</div></div>
      <div className="engine-explainer"><div className="engine-icon"><LineChart size={20} /></div><div><strong>Structure Engine v0.1.0</strong><p>One shared pivot and clustering engine powers all visible charts. Horizontal rays start at exact, still-valid pivot wicks; a later candle taking out that wick removes the old ray. Trendlines use confirmed pivot pairs and are rendered as continuous solid lines.</p></div></div>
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

function AlertsPage() {
  return (
    <div className="page-content">
      <div className="page-heading-row"><div><span className="eyebrow">NOTIFICATIONS</span><h1>Alerts</h1><p>Formation events and market-state notifications</p></div><div className="engine-pill"><span className="status-dot good" /> LOCAL EVENT LOG</div></div>
      <div className="alerts-coming">
        <div className="alerts-icon"><Bell size={20} /></div>
        <h2>Notification routing is next</h2>
        <p>FoWi is currently recording confirmed level-break and structure-break events in the local Formation Browser. Telegram delivery, per-detector alert rules and quiet-hour controls will be connected after detector validation.</p>
      </div>
    </div>
  );
}

function FormationsPage() {
  return (
    <div className="page-content">
      <div className="page-heading-row"><div><span className="eyebrow">FORMATION DETECTORS</span><h1>Formation Browser</h1><p>Confirmed events, invalidation and historical outcomes</p></div><div className="engine-pill"><span className="status-dot good" /> 2 DETECTORS ACTIVE</div></div>
      <FormationBrowser />
    </div>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState<Page>("Screener");
  const [charts, setCharts] = useState<ChartConfig[]>(initialCharts);
  const [layout, setLayout] = useState(4);
  const [levelsEnabled, setLevelsEnabled] = useState(true);
  const [tickers, setTickers] = useState<MarketTicker[]>([]);
  const connection = useMarketConnection();

  useEffect(() => {
    const controller = new AbortController();
    fetchTopTickers(100, controller.signal)
      .then(setTickers)
      .catch(() => undefined);

    const unsubscribe = marketStream.subscribeTickers((updates) => {
      setTickers((current) => {
        if (!current.length) return updates.sort((a, b) => b.quoteVolume - a.quoteVolume).slice(0, 100);
        const updateMap = new Map(updates.map((ticker) => [ticker.symbol, ticker]));
        return current
          .map((ticker) => updateMap.get(ticker.symbol) ?? ticker)
          .sort((a, b) => b.quoteVolume - a.quoteVolume);
      });
    });

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, []);

  const onPickSymbol = useCallback((symbol: string) => {
    setCharts((current) => current.map((chart, index) => index === 0 ? { ...chart, symbol } : chart));
    setActivePage("Screener");
  }, []);


  return (
    <div className="app-shell">
      <header className="app-topbar">
        <button className="brand-lockup" onClick={() => setActivePage("Screener")}>
          <span className="brand-mark"><i /><i /><i /><i /></span>
          <span className="brand-name">FoWi<span>MARKET LAB</span></span>
        </button>
        <nav className="main-nav">
          {navigation.map((item) => {
            const Icon = item.icon;
            return <button key={item.label} className={activePage === item.label ? "nav-item active" : "nav-item"} onClick={() => setActivePage(item.label)}><Icon size={14} />{item.label}</button>;
          })}
        </nav>
        <div className="topbar-actions">
          <div className="exchange-selector"><span className="exchange-dot" /> BINANCE USD-M <ChevronDown size={12} /></div>
          <ConnectionBadge state={connection} />
          <button className="icon-button topbar-icon" aria-label="Help"><CircleHelp size={15} /></button>
          <button className="icon-button topbar-icon" aria-label="Notifications"><Bell size={15} /><i className="notification-dot" /></button>
        </div>
      </header>

      <MarketRibbon tickers={tickers} />

      <div className={activePage === "Screener" ? "page-view active" : "page-view hidden"}>
        <ScreenerPage
          charts={charts}
          setCharts={setCharts}
          layout={layout}
          setLayout={setLayout}
          levelsEnabled={levelsEnabled}
          setLevelsEnabled={setLevelsEnabled}
          tickers={tickers}
          connection={connection}
          onPickSymbol={onPickSymbol}
        />
      </div>
      {activePage === "Coins" && <CoinsPage tickers={tickers} onPick={onPickSymbol} />}
      {activePage === "Formations" && <FormationsPage />}
      {activePage === "Levels" && <LevelsPage />}
      {activePage === "Alerts" && <AlertsPage />}

      <footer className="app-footer">
        <span>FoWi <b>0.1.0</b></span>
        <span><i className={connection === "live" ? "status-dot good" : "status-dot"} /> {connection === "live" ? "Market stream operational" : "Waiting for Binance stream"}</span>
        <span>PUBLIC MARKET DATA · READ ONLY</span>
      </footer>
    </div>
  );
}
```

## React entry point
- File: `src/main.tsx`

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
```
