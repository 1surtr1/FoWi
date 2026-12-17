import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Copy, Eye, Grip, LayoutGrid, Maximize2, Minimize2, Plus, Save, Trash2, X } from "lucide-react";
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

type InteractionMode = "move" | "resize-x" | "resize-y" | "resize-both";

interface ActiveInteraction {
  panelId: string;
  mode: InteractionMode;
  pointerId: number;
  startX: number;
  startY: number;
  panel: WorkspacePanelConfig;
  captureTarget: HTMLElement;
  lastDX: number;
  lastDY: number;
  onPointerMove: (event: PointerEvent) => void;
  onPointerEnd: (event: PointerEvent) => void;
}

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
  const [manualFullscreen, setManualFullscreen] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<ActiveInteraction | null>(null);
  const isFullscreen = manualFullscreen || nativeFullscreen;

  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? workspaces[0] ?? createStarterWorkspace("Рабочее место", symbol);

  useEffect(() => {
    const onFullscreenChange = () => setNativeFullscreen(document.fullscreenElement === pageRef.current);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    if (!manualFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [manualFullscreen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && manualFullscreen) setManualFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [manualFullscreen]);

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

  const applyInteractionMove = (event: PointerEvent) => {
    const interaction = interactionRef.current;
    if (!interaction || interaction.pointerId !== event.pointerId) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const computed = window.getComputedStyle(canvas);
    const columnTracks = computed.gridTemplateColumns.split(" ").map((value) => Number.parseFloat(value)).filter(Number.isFinite);
    const rowTracks = computed.gridTemplateRows.split(" ").map((value) => Number.parseFloat(value)).filter(Number.isFinite);
    const columnGap = Number.parseFloat(computed.columnGap) || 0;
    const rowGap = Number.parseFloat(computed.rowGap) || 0;
    const columnStep = (columnTracks[0] || 1) + columnGap;
    const rowStep = (rowTracks[0] || Number.parseFloat(computed.gridAutoRows) || GRID_ROW_HEIGHT) + rowGap;
    const dx = Math.round((event.clientX - interaction.startX) / columnStep);
    const dy = Math.round((event.clientY - interaction.startY) / rowStep);

    if (dx === interaction.lastDX && dy === interaction.lastDY) return;
    interaction.lastDX = dx;
    interaction.lastDY = dy;

    const panel = interaction.panel;
    const minWidth = panel.kind === "chart" ? 8 : panel.kind === "orderbook" ? 6 : 7;
    const maxWidth = GRID_COLUMNS - panel.x + 1;
    const patch: Partial<WorkspacePanelConfig> = {};

    if (interaction.mode === "move") {
      patch.x = clamp(panel.x + dx, 1, GRID_COLUMNS - panel.w + 1);
      patch.y = clamp(panel.y + dy, 1, 200);
    } else {
      if (interaction.mode === "resize-x" || interaction.mode === "resize-both") {
        patch.w = clamp(panel.w + dx, minWidth, maxWidth);
      }
      if (interaction.mode === "resize-y" || interaction.mode === "resize-both") {
        patch.h = clamp(panel.h + dy, 5, 80);
      }
    }

    if (Object.keys(patch).length) updatePanel(interaction.panelId, patch);
  };

  const finishInteraction = (event: PointerEvent) => {
    const interaction = interactionRef.current;
    if (!interaction || interaction.pointerId !== event.pointerId) return;
    interactionRef.current = null;
    window.removeEventListener("pointermove", interaction.onPointerMove);
    window.removeEventListener("pointerup", interaction.onPointerEnd);
    window.removeEventListener("pointercancel", interaction.onPointerEnd);
    try {
      if (interaction.captureTarget.hasPointerCapture(event.pointerId)) {
        interaction.captureTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Pointer capture may already have been released by the browser.
    }
  };

  const startInteraction = (event: React.PointerEvent<HTMLElement>, panel: WorkspacePanelConfig, interactionMode: InteractionMode) => {
    if (mode !== "builder" || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (interactionMode === "move" && (event.target as HTMLElement).closest("button,select,input")) return;

    event.preventDefault();
    event.stopPropagation();

    const captureTarget = event.currentTarget;
    try {
      captureTarget.setPointerCapture(event.pointerId);
    } catch {
      // The window-level listeners below also work when pointer capture is unavailable.
    }

    const onPointerMove = (moveEvent: PointerEvent) => applyInteractionMove(moveEvent);
    const onPointerEnd = (endEvent: PointerEvent) => finishInteraction(endEvent);
    interactionRef.current = {
      panelId: panel.id,
      mode: interactionMode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panel: { ...panel },
      captureTarget,
      lastDX: Number.NaN,
      lastDY: Number.NaN,
      onPointerMove,
      onPointerEnd,
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
  };

  useEffect(() => () => {
    const interaction = interactionRef.current;
    if (!interaction) return;
    window.removeEventListener("pointermove", interaction.onPointerMove);
    window.removeEventListener("pointerup", interaction.onPointerEnd);
    window.removeEventListener("pointercancel", interaction.onPointerEnd);
    try {
      if (interaction.captureTarget.hasPointerCapture(interaction.pointerId)) {
        interaction.captureTarget.releasePointerCapture(interaction.pointerId);
      }
    } catch {
      // Cleanup only.
    }
    interactionRef.current = null;
  }, []);

  const toggleFullscreen = async () => {
    if (isFullscreen) {
      setManualFullscreen(false);
      if (document.fullscreenElement === pageRef.current) {
        try {
          await document.exitFullscreen();
        } catch {
          setSaveMessage("Не удалось выйти из системного полноэкранного режима");
        }
      }
      return;
    }

    const page = pageRef.current;
    if (!page) return;
    if (typeof page.requestFullscreen === "function") {
      try {
        await page.requestFullscreen();
        return;
      } catch {
        // Electron/webview may deny native fullscreen; fall back to a fixed viewport.
      }
    }
    setManualFullscreen(true);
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

  return (
    <div ref={pageRef} className={`workspace-builder-page ${mode === "viewer" ? "viewer-mode" : "editor-mode"} ${isFullscreen ? "workspace-is-fullscreen" : ""} ${manualFullscreen ? "workspace-manual-fullscreen" : ""}`}>
      <div className="workspace-page-head">
        <div>
          <span className="workspace-eyebrow"><LayoutGrid size={13} /> РАБОЧЕЕ ПРОСТРАНСТВО</span>
          <h1>{mode === "builder" ? "Конструктор рабочего места" : activeWorkspace.name}</h1>
          <p>{mode === "builder" ? "Перетаскивай окна за шапку · растягивай за правую и нижнюю границы · сохраняй свои раскладки." : "Режим просмотра · живые данные Binance USD-M"}</p>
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
            <button className="workspace-action-button primary" onClick={() => void toggleFullscreen()}>
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              {isFullscreen ? "Выйти из полного экрана" : "Во весь экран"}
            </button>
          </>}
          {mode === "builder" && <button className="workspace-action-button" onClick={() => void toggleFullscreen()}>
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {isFullscreen ? "Свернуть" : "Во весь экран"}
          </button>}
        </div>
      </div>

      {mode === "builder" && <div className="workspace-editor-toolbar">
        <span><Grip size={13} /> СЕТКА 24 × ∞</span>
        <span>{panelCount} окон</span>
        <span>{saveMessage || "Перетаскивание: заголовок · размер: правая грань, нижняя грань или угол"}</span>
        {workspaces.length > 1 && <button onClick={deleteWorkspace}><Trash2 size={12} /> Удалить пресет</button>}
      </div>}

      <div
        ref={canvasRef}
        className="workspace-canvas"
        style={{ gridTemplateRows: `repeat(${canvasRows}, ${GRID_ROW_HEIGHT}px)` }}
      >
        {activeWorkspace.panels.map((panel) => (
          <section
            key={panel.id}
            className={`workspace-window workspace-window-${panel.kind}`}
            style={{
              gridColumn: `${panel.x} / span ${panel.w}`,
              gridRow: `${panel.y} / span ${panel.h}`,
            }}
          >
            <header className="workspace-window-head" onPointerDown={(event) => startInteraction(event, panel, "move")}>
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
            {mode === "builder" && <>
              <button type="button" className="workspace-resize-handle resize-right" aria-label="Изменить ширину окна" title="Потяни, чтобы изменить ширину" onPointerDown={(event) => startInteraction(event, panel, "resize-x")} />
              <button type="button" className="workspace-resize-handle resize-bottom" aria-label="Изменить высоту окна" title="Потяни, чтобы изменить высоту" onPointerDown={(event) => startInteraction(event, panel, "resize-y")} />
              <button type="button" className="workspace-resize-handle resize-corner" aria-label="Изменить ширину и высоту окна" title="Потяни угол, чтобы изменить размер" onPointerDown={(event) => startInteraction(event, panel, "resize-both")}><Grip size={12} /></button>
            </>}
          </section>
        ))}
        {!activeWorkspace.panels.length && <div className="workspace-canvas-empty">Добавь на полотно график, стакан, список монет или формации.</div>}
      </div>

      {mode === "builder" && <div className="workspace-save-bar">
        <input value={saveName} onChange={(event) => setSaveName(event.target.value)} placeholder="Название нового пресета…" onKeyDown={(event) => { if (event.key === "Enter") saveAsWorkspace(); }} />
        <button className="workspace-action-button primary" onClick={saveAsWorkspace}><Save size={14} /> Сохранить как новый пресет</button>
        <span>Пресеты хранятся локально на этом устройстве.</span>
        {saveMessage && <span className="workspace-save-status">{saveMessage}</span>}
      </div>}
    </div>
  );
}
