export type WorkspacePanelKind = "chart" | "orderbook" | "watchlist" | "formations";

export interface WorkspacePanelConfig {
  id: string;
  kind: WorkspacePanelKind;
  symbol: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SavedWorkspace {
  id: string;
  name: string;
  panels: WorkspacePanelConfig[];
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "fowi.savedWorkspaces.v1";

function createId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `ws-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createStarterWorkspace(name = "Моё рабочее место", symbol = "BTCUSDT"): SavedWorkspace {
  const now = Date.now();
  return {
    id: createId(),
    name,
    createdAt: now,
    updatedAt: now,
    panels: [
      { id: createId(), kind: "chart", symbol, x: 1, y: 1, w: 16, h: 9 },
      { id: createId(), kind: "orderbook", symbol, x: 17, y: 1, w: 8, h: 9 },
      { id: createId(), kind: "watchlist", symbol, x: 1, y: 10, w: 10, h: 8 },
      { id: createId(), kind: "formations", symbol, x: 11, y: 10, w: 14, h: 8 },
    ],
  };
}

function isPanel(value: unknown): value is WorkspacePanelConfig {
  if (!value || typeof value !== "object") return false;
  const panel = value as Partial<WorkspacePanelConfig>;
  return typeof panel.id === "string"
    && ["chart", "orderbook", "watchlist", "formations"].includes(String(panel.kind))
    && typeof panel.symbol === "string"
    && Number.isFinite(panel.x) && Number.isFinite(panel.y)
    && Number.isFinite(panel.w) && Number.isFinite(panel.h);
}

function isWorkspace(value: unknown): value is SavedWorkspace {
  if (!value || typeof value !== "object") return false;
  const workspace = value as Partial<SavedWorkspace>;
  return typeof workspace.id === "string"
    && typeof workspace.name === "string"
    && Array.isArray(workspace.panels)
    && workspace.panels.every(isPanel)
    && typeof workspace.createdAt === "number"
    && typeof workspace.updatedAt === "number";
}

function migrateLegacyStarterWorkspace(workspace: SavedWorkspace): SavedWorkspace {
  if (workspace.name !== "Стартовое рабочее место" || workspace.panels.length !== 4) return workspace;
  const expected: Record<WorkspacePanelKind, Pick<WorkspacePanelConfig, "x" | "y" | "w" | "h">> = {
    chart: { x: 1, y: 1, w: 16, h: 13 },
    orderbook: { x: 17, y: 1, w: 8, h: 13 },
    watchlist: { x: 1, y: 14, w: 10, h: 8 },
    formations: { x: 11, y: 14, w: 14, h: 8 },
  };
  const unchangedStarter = (Object.entries(expected) as Array<[WorkspacePanelKind, typeof expected[WorkspacePanelKind]]>)
    .every(([kind, geometry]) => {
      const panel = workspace.panels.find((item) => item.kind === kind);
      return panel && panel.x === geometry.x && panel.y === geometry.y && panel.w === geometry.w && panel.h === geometry.h;
    });
  if (!unchangedStarter) return workspace;

  return {
    ...workspace,
    updatedAt: Date.now(),
    panels: workspace.panels.map((panel) => {
      if (panel.kind === "chart" || panel.kind === "orderbook") return { ...panel, h: 9 };
      if (panel.kind === "watchlist" || panel.kind === "formations") return { ...panel, y: 10 };
      return panel;
    }),
  };
}

export function loadWorkspaces(symbol = "BTCUSDT"): SavedWorkspace[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createStarterWorkspace("Стартовое рабочее место", symbol)];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isWorkspace);
      if (valid.length) {
        const migrated = valid.map(migrateLegacyStarterWorkspace).slice(0, 20);
        if (migrated.some((workspace, index) => workspace.updatedAt !== valid[index]?.updatedAt)) persistWorkspaces(migrated);
        return migrated;
      }
    }
  } catch {
    // Local storage may be unavailable or contain an older invalid version.
  }
  return [createStarterWorkspace("Стартовое рабочее место", symbol)];
}

export function persistWorkspaces(workspaces: SavedWorkspace[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspaces.slice(0, 20)));
    return true;
  } catch {
    return false;
  }
}

export function cloneWorkspace(source: SavedWorkspace, name: string): SavedWorkspace {
  const now = Date.now();
  return {
    id: createId(),
    name: name.trim() || "Новое рабочее место",
    createdAt: now,
    updatedAt: now,
    panels: source.panels.map((panel) => ({ ...panel, id: createId() })),
  };
}

export function createPanel(kind: WorkspacePanelKind, symbol: string, panels: WorkspacePanelConfig[]): WorkspacePanelConfig {
  const maxY = panels.reduce((max, panel) => Math.max(max, panel.y + panel.h), 1);
  const x = kind === "orderbook" ? 17 : 1;
  const y = Math.max(1, maxY + 1);
  return {
    id: createId(),
    kind,
    symbol,
    x,
    y,
    w: kind === "chart" ? 16 : kind === "orderbook" ? 8 : kind === "watchlist" ? 10 : 14,
    h: 8,
  };
}
