import type { Candle, DerivativesHistoryPayload, DerivativesRange, Interval, MarketTicker, OpenInterestMetric } from "../types";

type RawKline = [
  number, string, string, string, string, string,
  number, string, number, string, string, string
];

interface RawTicker {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  count?: string;
}

export function toCandle(row: RawKline): Candle {
  return {
    time: Math.floor(row[0] / 1000),
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
    quoteVolume: Number(row[7]),
    trades: Number(row[8]),
    takerBuyVolume: Number(row[9]),
    takerBuyQuoteVolume: Number(row[10]),
    closed: row[6] < Date.now(),
  };
}

export async function fetchKlines(
  symbol: string,
  interval: Interval,
  limit = 500,
  signal?: AbortSignal,
): Promise<Candle[]> {
  const params = new URLSearchParams({
    symbol: symbol.toUpperCase(),
    interval,
    limit: String(limit),
  });
  const response = await fetch(`/api/klines?${params}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string; detail?: string } | null;
    throw new Error(payload?.detail || payload?.error || `Kline request failed: HTTP ${response.status}`);
  }
  const rows = await response.json() as RawKline[];
  return rows.map(toCandle);
}

export async function fetchTopTickers(limit = 80, signal?: AbortSignal): Promise<MarketTicker[]> {
  const response = await fetch(`/api/tickers?limit=${limit}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string; detail?: string } | null;
    throw new Error(payload?.detail || payload?.error || `Ticker request failed: HTTP ${response.status}`);
  }
  const rows = await response.json() as RawTicker[];
  return rows.map((row) => ({
    symbol: row.symbol,
    price: Number(row.lastPrice),
    changePercent: Number(row.priceChangePercent),
    quoteVolume: Number(row.quoteVolume),
    high: Number(row.highPrice),
    low: Number(row.lowPrice),
    baseVolume: Number(row.volume),
    trades24h: Number(row.count ?? 0),
    updatedAt: Date.now(),
  }));
}

export async function fetchOpenInterestMetrics(
  symbols: string[],
  signal?: AbortSignal,
): Promise<OpenInterestMetric[]> {
  const unique = [...new Set(symbols.map((symbol) => symbol.toUpperCase()))]
    .filter((symbol) => /^[A-Z0-9]{3,30}$/.test(symbol));
  if (!unique.length) return [];
  const params = new URLSearchParams({ symbols: unique.join(",") });
  const response = await fetch(`/api/open-interest?${params}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string; detail?: string } | null;
    throw new Error(payload?.detail || payload?.error || `Open-interest request failed: HTTP ${response.status}`);
  }
  const payload = await response.json() as { metrics?: OpenInterestMetric[] };
  return Array.isArray(payload.metrics) ? payload.metrics : [];
}

export async function fetchFundingIntervals(signal?: AbortSignal): Promise<Record<string, number>> {
  const response = await fetch("/api/funding-intervals", { cache: "no-store", signal });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string; detail?: string } | null;
    throw new Error(payload?.detail || payload?.error || `Funding interval request failed: HTTP ${response.status}`);
  }
  const payload = await response.json() as { intervals?: Record<string, number> };
  return payload.intervals && typeof payload.intervals === "object" ? payload.intervals : {};
}

export async function fetchDerivativesHistory(
  symbol: string,
  range: DerivativesRange = "24h",
  signal?: AbortSignal,
): Promise<DerivativesHistoryPayload> {
  const params = new URLSearchParams({ symbol: symbol.toUpperCase(), range });
  const response = await fetch(`/api/derivatives-history?${params}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string; detail?: string } | null;
    throw new Error(payload?.detail || payload?.error || `Derivatives history request failed: HTTP ${response.status}`);
  }
  return response.json() as Promise<DerivativesHistoryPayload>;
}

export async function checkGateway(): Promise<boolean> {
  try {
    const response = await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
}