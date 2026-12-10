export type PriceAlertDirection = "above" | "below";

export interface PriceAlert {
  id: string;
  symbol: string;
  price: number;
  direction: PriceAlertDirection;
  createdAt: number;
  triggeredAt: number | null;
}

const STORAGE_KEY = "fowi.priceAlerts.v1";
const listeners = new Set<(alerts: PriceAlert[]) => void>();

function load(): PriceAlert[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as PriceAlert[];
    return Array.isArray(value) ? value.filter((item) => item && typeof item.symbol === "string" && Number.isFinite(item.price)) : [];
  } catch {
    return [];
  }
}

let alerts: PriceAlert[] = typeof window === "undefined" ? [] : load();

function publish() {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(alerts)); } catch { /* private browsing can disable storage */ }
  listeners.forEach((listener) => listener([...alerts]));
}

export function getPriceAlerts(): PriceAlert[] {
  return [...alerts];
}

export function subscribePriceAlerts(listener: (alerts: PriceAlert[]) => void): () => void {
  listeners.add(listener);
  listener([...alerts]);
  return () => listeners.delete(listener);
}

export function createPriceAlert(symbol: string, price: number, currentPrice: number): PriceAlert {
  const normalized = symbol.toUpperCase();
  const existing = alerts.find((item) => item.symbol === normalized && Math.abs(item.price - price) <= Math.max(price * 1e-8, 1e-10) && item.triggeredAt === null);
  if (existing) return existing;
  const alert: PriceAlert = {
    id: `${normalized}:${price.toPrecision(12)}:${Date.now()}`,
    symbol: normalized,
    price,
    direction: price >= currentPrice ? "above" : "below",
    createdAt: Date.now(),
    triggeredAt: null,
  };
  alerts = [alert, ...alerts].slice(0, 100);
  publish();
  return alert;
}

export function removePriceAlert(id: string) {
  const next = alerts.filter((item) => item.id !== id);
  if (next.length !== alerts.length) { alerts = next; publish(); }
}

export function checkPriceAlerts(symbol: string, currentPrice: number): PriceAlert[] {
  const normalized = symbol.toUpperCase();
  const triggered: PriceAlert[] = [];
  let changed = false;
  alerts = alerts.map((alert) => {
    if (alert.symbol !== normalized || alert.triggeredAt !== null) return alert;
    const hit = alert.direction === "above" ? currentPrice >= alert.price : currentPrice <= alert.price;
    if (!hit) return alert;
    const next = { ...alert, triggeredAt: Date.now() };
    triggered.push(next);
    changed = true;
    return next;
  });
  if (changed) publish();
  return triggered;
}
