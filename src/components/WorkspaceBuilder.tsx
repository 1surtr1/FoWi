import { useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ChevronDown, Copy, Eye, Grip, LayoutGrid, Maximize2, Plus, Save, Trash2, X } from "lucide-react";
import { MarketChart } from "./MarketChart";
import { OrderBookPanel } from "./OrderBookPanel";
import { FormationBrowser } from "./FormationBrowser";
import type { ChartAppearance, Interval, MarketTicker } from "../types";
import { cloneWorkspace, createPanel, createStarterWorkspace, loadWorkspaces, persistWorkspaces } from "../lib/workspaces";
import type { SavedWorkspace, WorkspacePanelConfig, WorkspacePanelKind } from "../lib/workspaces";

const GRID_COLUMNS = 24;
const GRID_ROW_HEIGHT = 52;
const DEFAULT_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "INJUSDT", "LTCUSDT", "DOTUSDT", "SEIUSDT"];
const kindLabels: Record<WorkspacePanelKind, string> = {
  chart: "График",
  orderbook: "Стакан Binance",
  watchlist: "Список монет",
  formations: "Формации",
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function WorkspaceWatchlist({ tickers, onSelect }: { tickers: MarketTicker[]; onSelect: (symbol: string) => void }) {
  return (
    <div className="workspace-watchlist">
      <div className="workspace-mini-table-head"><span>ИНСТРУМЕНТ</span><span>ЦЕНА</span><span>24Ч</span><span>ОБЪЁМ</span></div>
      {tickers.slice(0, 30).map((ticker) => (
        <button key={ticker.symbol} className="workspace-mini-row" onClick={() => onSelect(ticker.symbol)}>
          <strong>{ticker.symbol.replace("USDT", "")}</strong>
          <span>{ticker.price.toLocaleString("en-US", { maximumFractionDigits: 6 })}</span>
          <span className={ticker.changePercent >= 0 ? "positive" : "negative"}>{ticker.changePercent >= 0 ? "+" : ""}{ticker.changePercent.toFixed(2)}%</span>
          <span>{ticker.quoteVolume >= 1e6 ? `${(ticker.quoteVolume / 1e6).toFixed(1)}M` : `${(ticker.quoteVolume / 1e3).toFixed(0)}K`}</span>
        </button>
      ))}
      {!tickers.length && <div className="workspace-panel-empty">Загружаем рынок Binance…</div>}
    </div>
  );
}

function PanelContent({ panel, tickers, interval, appearance, onSelectSymbol, onIntervalChange }: {
  panel: WorkspacePanelConfig;
  tickers: MarketTicker[];
  interval: Interval;
  appearance: ChartAppearance;
  onSelectSymbol: (symbol: string) => void;
  onIntervalChange: (interval: Interval) => void;
}) {
  if (panel.kind === "chart") {
    return (
      <div className="workspace-chart-frame">
        <MarketChart
          symbol={panel.symbol}
          interval={interval}
          onIntervalChange={onIntervalChange}
          digashMode
          compact={false}
          appearance={appearance}
          chartHistory={1200}
          chartOffset={24}
          showRsi={false}
          showTechnical={false}
          showMyTrades={false}
          showNotifications={false}
          showLiquidations={false}
          showVolumeProfile={false}
          levelsEnabled={false}
          trendlinesEnabled={false}
        />
      </div>
    );
  }
  if (panel.kind === "orderbook") return <OrderBookPanel symbol={panel.symbol} onSymbolChange={onSelectSymbol} levels={50} compact />;
  if (panel.kind === "watchlist") return <WorkspaceWatchlist tickers={tickers} onSelect={onSelectSymbol} />;
  return (
    <div className="workspace-formations-frame">
      <FormationBrowser compact tickers={tickers} favoriteSymbols={[]} />
    </div>
  );
}

export function WorkspaceBuilder({ tickers, symbol, interval, appearance, onSymbolChange, onIntervalChange }: {
  tickers: MarketTicker[];
  symbol: string;
  interval: Interval;
  appearance: ChartAppearance;
  onSymbolChange: (symbol: string) => void;
  onIntervalChange: (interval: Interval) => void;
}) {
  const [workspaces, setWorkspaces] = useState<SavedWorkspace[]>(() => loadWorkspaces(symbol));
  const [activeId, setActiveId] = useState(() => workspaces[0]?.id ?? "");
  const [mode, setMode] = useState<"builder" | "viewer">("builder");
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    panelId: string;
    mode: "move" | "resize";
    pointerId: number;
    startX: number;
    startY: number;
    panel: WorkspacePanelConfig;
  } | null>(null);

  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? workspaces[0] ?? createStarterWorkspace("Рабочее место", symbol);
  const updateWorkspace = (update: (workspace: SavedWorkspace) => SavedWorkspace) => {
    setWorkspaces((current) => current.map((workspace) => workspace.id === activeWorkspace.id ? update(workspace) : workspace));
    setSaveMessage("Есть несохранённые изменения");
  };

  const updatePanel = (panelId: string, patch: Partial<WorkspacePanelConfig>) => {
    updateWorkspace((workspace) => ({
      ...workspace,
      updatedAt: Date.now(),
      panels: workspace.panels.map((panel) => panel.id === panelId ? { ...panel, ...patch } : panel),
    }));
  };

  const selectSymbol = (value: string) => {
    onSymbolChange(value);
    updateWorkspace((workspace) => ({
      ...workspace,
      updatedAt: Date.now(),
      panels: workspace.panels.map((panel) => panel.kind === "chart" || panel.kind === "orderbook" ? { ...panel, symbol: value } : panel),
    }));
  };

  const startInteraction = (event: React.PointerEvent<HTMLElement>, panel: WorkspacePanelConfig, modeValue: "move" | "resize") => {
    if (mode !== "builder" || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (modeValue === "move" && (event.target as HTMLElement).closest("button,select,input")) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget.closest(".workspace-window") as HTMLElement | null;
    const canvas = target?.closest(".workspace-canvas") as HTMLDivElement | null;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    dragRef.current = {
      panelId: panel.id,
      mode: modeValue,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panel: { ...panel },
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const cellWidth = rect.width / GRID_COLUMNS;
    const dx = Math.round((event.clientX - drag.startX) / cellWidth);
    const dy = Math.round((event.clientY - drag.startY) / GRID_ROW_HEIGHT);
    const minWidth = drag.panel.kind === "chart" ? 8 : drag.panel.kind === "orderbook" ? 6 : 6;
    if (drag.mode === "move") {
      updatePanel(drag.panelId, {
        x: clamp(drag.panel.x + dx, 1, GRID_COLUMNS - drag.panel.w + 1),
        y: clamp(drag.panel.y + dy, 1, 50),
      });
    } else {
      updatePanel(drag.panelId, {
        w: clamp(drag.panel.w + dx, minWidth, GRID_COLUMNS - drag.panel.x + 1),
        h: clamp(drag.panel.h + dy, 5, 40),
      });
    }
  };

  const finishInteraction = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* pointer may have been released by the browser */ }
  };

  const saveWorkspace = () => {
    const next = workspaces.map((workspace) => workspace.id === activeWorkspace.id ? { ...workspace, updatedAt: Date.now() } : workspace);
    const ok = persistWorkspaces(next);
    if (ok) {
      setWorkspaces(next);
      setSaveMessage("Сохранено локально");
    } else {
      setSaveMessage("Не удалось сохранить: хранилище браузера недоступно");
    }
  };

  const saveAsWorkspace = () => {
    const name = saveName.trim();
    if (!name) {
      setSaveMessage("Укажи название рабочего места");
      return;
    }
    const next = cloneWorkspace(activeWorkspace, name);
    const updated = [next, ...workspaces].slice(0, 20);
    const ok = persistWorkspaces(updated);
    if (ok) {
      setWorkspaces(updated);
      setActiveId(next.id);
      setSaveName("");
      setSaveMessage("Новый пресет сохранён");
    } else setSaveMessage("Не удалось сохранить: хранилище браузера недоступно");
  };

  const newWorkspace = () => {
    const workspace = createStarterWorkspace("Новое рабочее место", symbol);
    setWorkspaces((current) => [workspace, ...current]);
    setActiveId(workspace.id);
    setMode("builder");
    setSaveMessage("Новая раскладка не сохранена");
  };

  const addPanel = (kind: WorkspacePanelKind) => {
    updateWorkspace((workspace) => ({
      ...workspace,
      updatedAt: Date.now(),
      panels: [...workspace.panels, createPanel(kind, symbol, workspace.panels)],
    }));
    setAddMenuOpen(false);
  };

  const removePanel = (panelId: string) => {
    updateWorkspace((workspace) => ({ ...workspace, updatedAt: Date.now(), panels: workspace.panels.filter((panel) => panel.id !== panelId) }));
  };

  const deleteWorkspace = () => {
    if (workspaces.length <= 1) return;
    const next = workspaces.filter((workspace) => workspace.id !== activeWorkspace.id);
    persistWorkspaces(next);
    setWorkspaces(next);
    setActiveId(next[0].id);
    setSaveMessage("Пресет удалён");
  };

  const panelCount = activeWorkspace.panels.length;
  const canvasRows = useMemo(() => Math.max(22, ...activeWorkspace.panels.map((panel) => panel.y + panel.h + 1)), [activeWorkspace.panels]);
  const handleCanvasPointerMove = handlePointerMove;

  return (
    <div className={`workspace-builder-page ${mode === "viewer" ? "viewer-mode" : "editor-mode"}`}>
      <div className="workspace-page-head">
        <div>
          <span className="workspace-eyebrow"><LayoutGrid size={13} /> РАБОЧЕЕ ПРОСТРАНСТВО</span>
          <h1>{mode === "builder" ? "Конструктор рабочего места" : activeWorkspace.name}</h1>
          <p>{mode === "builder" ? "Собери терминал из окон: перетаскивай панели за заголовок, меняй размер за угол и сохраняй раскладки." : "Режим просмотра · живые данные Binance USD-M"}</p>
        </div>
        <div className="workspace-page-actions">
          <select aria-label="Сохранённые рабочие места" value={activeWorkspace.id} onChange={(event) => { setActiveId(event.target.value); setSaveMessage(""); }}>
            {workspaces.map((workspace) => <option value={workspace.id} key={workspace.id}>{workspace.name}</option>)}
          </select>
          {mode === "builder" ? <>
            <div className="workspace-add-wrap">
              <button className="workspace-action-button" onClick={() => setAddMenuOpen((value) => !value)}><Plus size={14} /> Добавить окно <ChevronDown size={12} /></button>
              {addMenuOpen && <div className="workspace-add-menu">
                {(Object.keys(kindLabels) as WorkspacePanelKind[]).map((kind) => <button key={kind} onClick={() => addPanel(kind)}>{kindLabels[kind]}</button>)}
              </div>}
            </div>
            <button className="workspace-action-button" onClick={newWorkspace}><Copy size={14} /> Новый</button>
            <button className="workspace-action-button primary" onClick={saveWorkspace}><Save size={14} /> Сохранить</button>
            <button className="workspace-action-button primary" onClick={() => { saveWorkspace(); setMode("viewer"); }}><Eye size={14} /> Открыть</button>
          </> : <>
            <button className="workspace-action-button" onClick={() => setMode("builder")}><Grip size={14} /> Изменить</button>
            <button className="workspace-action-button primary" onClick={() => setMode("viewer")}><Maximize2 size={14} /> Просмотр</button>
          </>}
        </div>
      </div>

      {mode === "builder" && <div className="workspace-editor-toolbar">
        <span><Grip size={13} /> СЕТКА 24 × ∞</span>
        <span>{panelCount} окон</span>
        <span>{saveMessage || "Перемещай окно за шапку · растягивай за правый нижний угол"}</span>
        {workspaces.length > 1 && <button onClick={deleteWorkspace}><Trash2 size={12} /> Удалить пресет</button>}
      </div>}

      <div
        ref={canvasRef}
        className="workspace-canvas"
        style={{ gridTemplateRows: `repeat(${canvasRows}, ${GRID_ROW_HEIGHT}px)` }}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={finishInteraction}
        onPointerCancel={finishInteraction}
      >
        {activeWorkspace.panels.map((panel) => (
          <section
            key={panel.id}
            className={`workspace-window workspace-window-${panel.kind}`}
            style={{
              gridColumn: `${panel.x} / span ${panel.w}`,
              gridRow: `${panel.y} / span ${panel.h}`,
            }}
            onPointerDown={(event) => {
              const target = event.target as HTMLElement;
              if (target.closest(".workspace-resize-handle")) startInteraction(event, panel, "resize");
              else if (target.closest(".workspace-window-head")) startInteraction(event, panel, "move");
            }}
          >
            <header className="workspace-window-head">
              <div className="workspace-window-title">
                <Grip size={13} />
                <strong>{kindLabels[panel.kind]}</strong>
                {(panel.kind === "chart" || panel.kind === "orderbook") && <span>{panel.symbol}</span>}
              </div>
              <div className="workspace-window-tools">
                {panel.kind === "chart" && <select value={interval} aria-label="Таймфрейм графика" onChange={(event) => onIntervalChange(event.target.value as Interval)}><option value="1m">1m</option><option value="5m">5m</option><option value="15m">15m</option><option value="1h">1h</option><option value="4h">4h</option><option value="1d">1d</option></select>}
                {(panel.kind === "chart" || panel.kind === "orderbook") && <select value={panel.symbol} aria-label="Инструмент панели" onChange={(event) => updatePanel(panel.id, { symbol: event.target.value })}>{[panel.symbol, ...DEFAULT_SYMBOLS].filter((value, index, list) => list.indexOf(value) === index).map((value) => <option value={value} key={value}>{value}</option>)}</select>}
                {mode === "builder" && <button aria-label="Закрыть окно" title="Удалить окно" onClick={() => removePanel(panel.id)}><X size={13} /></button>}
              </div>
            </header>
            <div className="workspace-panel-content">
              <PanelContent
                panel={panel}
                tickers={tickers}
                interval={interval}
                appearance={appearance}
                onSelectSymbol={selectSymbol}
                onIntervalChange={onIntervalChange}
              />
            </div>
            {mode === "builder" && <div className="workspace-resize-handle" title="Изменить размер окна"><ArrowDownToLine size={13} /></div>}
          </section>
        ))}
        {!activeWorkspace.panels.length && <div className="workspace-canvas-empty">Добавь на полотно график, стакан, список монет или формации.</div>}
      </div>

      {mode === "builder" && <div className="workspace-save-bar">
        <input value={saveName} onChange={(event) => setSaveName(event.target.value)} placeholder="Название нового пресета…" onKeyDown={(event) => { if (event.key === "Enter") saveAsWorkspace(); }} />
        <button className="workspace-action-button primary" onClick={saveAsWorkspace}><Save size={14} /> Сохранить как новый пресет</button>
        <span>Пресеты хранятся локально на этом устройстве.</span>
      </div>}
    </div>
  );
}
