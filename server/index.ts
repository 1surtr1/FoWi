import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import type { Request, Response } from "express";

type CacheEntry = { value: unknown; expiresAt: number };
const app = express();
const server = createServer(app);
const PORT = Number(process.env.PORT ?? 8787);
const BINANCE_FUTURES = "https://fapi.binance.com";
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();
const MIN_UPSTREAM_GAP_MS = 1_100; // <= ~55 REST requests/minute, shared by every route.
let nextUpstreamAt = 0;
let upstreamQueue: Promise<void> = Promise.resolve();
let binanceBlockedUntil = 0;
let lastRateLimitReason = "";

app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));

function getCached<T>(key: string): T | undefined {
  const entry = cache.get(key);
  return entry ? entry.value as T : undefined;
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

async function enqueueUpstream<T>(task: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const turn = new Promise<void>((resolve) => { release = resolve; });
  const previous = upstreamQueue;
  upstreamQueue = previous.then(() => turn, () => turn);
  await previous.catch(() => undefined);
  try {
    if (Date.now() < binanceBlockedUntil) {
      throw new Error(`Binance rate-limit cooldown active until ${new Date(binanceBlockedUntil).toISOString()}`);
    }
    const delay = Math.max(nextUpstreamAt - Date.now(), 0);
    if (delay > 0) await wait(delay);
    // A previous queued request may have hit 418/429 while this one waited.
    if (Date.now() < binanceBlockedUntil) {
      throw new Error(`Binance rate-limit cooldown active until ${new Date(binanceBlockedUntil).toISOString()}`);
    }
    nextUpstreamAt = Date.now() + MIN_UPSTREAM_GAP_MS;
    return await task();
  } finally {
    release();
  }
}

async function cachedBinance<T>(
  key: string,
  url: URL,
  ttlMs: number,
  _signal?: AbortSignal,
  skipRateQueue = false,
): Promise<T> {
  const existing = cache.get(key);
  if (existing && existing.expiresAt > Date.now()) return existing.value as T;
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;

  const fetchValue = async () => {
    if (Date.now() < binanceBlockedUntil) {
      if (existing) return existing.value as T;
      throw new Error(`Binance rate-limit cooldown active until ${new Date(binanceBlockedUntil).toISOString()}`);
    }
    // The upstream fetch belongs to the shared cache key, not to one HTTP
    // client. React StrictMode and simultaneous chart cards can disconnect one
    // waiter while another still needs the same in-flight Binance result.
    // Keep only the bounded upstream timeout; response handlers still avoid
    // writing to disconnected clients.
    const upstream = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12_000),
    });
    if (upstream.status === 418 || upstream.status === 429) {
      const body = await upstream.text();
      const retryHeader = Number(upstream.headers.get("retry-after") ?? 0);
      const bodyData = (() => { try { return JSON.parse(body) as { retryAfter?: number; msg?: string }; } catch { return {}; } })();
      const retryValue = Number(bodyData.retryAfter ?? 0);
      const retryAt = retryValue > 1e12 ? retryValue : retryValue > 0 ? Date.now() + retryValue * 1000 : 0;
      const retryDelay = Math.max(retryHeader * 1000, retryAt - Date.now(), upstream.status === 418 ? 120_000 : 60_000);
      binanceBlockedUntil = Math.max(binanceBlockedUntil, Date.now() + retryDelay);
      lastRateLimitReason = `Binance HTTP ${upstream.status}; cooldown until ${new Date(binanceBlockedUntil).toISOString()}`;
      console.error(`[FoWi] ${lastRateLimitReason}. Further upstream REST requests are paused.`);
      if (existing) return existing.value as T;
      throw new Error(lastRateLimitReason);
    }
    if (!upstream.ok) {
      const body = await upstream.text();
      throw new Error(`Binance HTTP ${upstream.status}: ${body.slice(0, 240)}`);
    }
    const value = await upstream.json() as T;
    cache.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  };
  // Open Interest Statistics has Binance IP weight 0 (separate 1,000 requests / 5 min limit).
  // It uses its own small-concurrency batch below, not the conservative candle REST queue.
  const request = skipRateQueue ? fetchValue() : enqueueUpstream(fetchValue);
  inFlight.set(key, request);
  try {
    return await request;
  } finally {
    if (inFlight.get(key) === request) inFlight.delete(key);
  }
}

function sendUpstreamError(res: Response, error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown upstream error";
  const rateLimited = message.includes("rate-limit") || message.includes("HTTP 418") || message.includes("HTTP 429");
  res.status(rateLimited ? 503 : 502).json({
    error: rateLimited ? "Binance REST temporarily paused to protect this IP" : "Unable to load Binance market data",
    detail: message,
    retryAfter: binanceBlockedUntil > Date.now() ? binanceBlockedUntil : undefined,
  });
}

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "fowi-data-gateway",
    exchange: "binance-usdm",
    timestamp: Date.now(),
    restPaused: Date.now() < binanceBlockedUntil,
    restResumeAt: binanceBlockedUntil || null,
    lastRateLimitReason: lastRateLimitReason || null,
    upstreamQueueGapMs: MIN_UPSTREAM_GAP_MS,
  });
});

app.get("/api/klines", async (req: Request, res: Response) => {
  const symbol = String(req.query.symbol ?? "BTCUSDT").toUpperCase();
  const interval = String(req.query.interval ?? "1m");
  const limit = Math.min(Math.max(Number(req.query.limit ?? 500), 50), 2500);
  const allowedIntervals = new Set(["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d"]);
  if (!/^[A-Z0-9]{3,30}$/.test(symbol) || !allowedIntervals.has(interval)) {
    res.status(400).json({ error: "Invalid symbol or interval" });
    return;
  }
  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });
  try {
    const fetchKlinePage = async (pageLimit: number, endTime?: number) => {
      const key = `klines:${symbol}:${interval}:${pageLimit}:${endTime ?? "latest"}`;
      const url = new URL("/fapi/v1/klines", BINANCE_FUTURES);
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("interval", interval);
      url.searchParams.set("limit", String(pageLimit));
      if (endTime !== undefined) url.searchParams.set("endTime", String(endTime));
      return cachedBinance<Array<[number, ...unknown[]]>>(key, url, 10 * 60_000, controller.signal);
    };

    // USD-M Futures accepts at most 1,500 klines per REST call. Larger chart
    // histories are paginated backwards and merged oldest-to-newest. The shared
    // upstream queue still spaces the two requests to protect the user's IP.
    const latestCount = Math.min(limit, 1500);
    const latestRows = await fetchKlinePage(latestCount);
    let rows = latestRows;
    if (limit > latestRows.length && latestRows.length > 0) {
      const olderCount = Math.min(1500, limit - latestRows.length);
      const olderRows = await fetchKlinePage(olderCount, Number(latestRows[0][0]) - 1);
      rows = [...olderRows, ...latestRows].slice(-limit);
    }

    if (res.destroyed) return;
    res.setHeader("Cache-Control", "private, max-age=30");
    res.json(rows);
  } catch (error) {
    if (res.destroyed) return;
    sendUpstreamError(res, error);
  }
});

app.get("/api/tickers", async (req: Request, res: Response) => {
  const limit = Math.min(Math.max(Number(req.query.limit ?? 80), 10), 500);
  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });
  try {
    const url = new URL("/fapi/v1/ticker/24hr", BINANCE_FUTURES);
    const rows = await cachedBinance<Array<Record<string, string>>>("tickers:all", url, 60_000, controller.signal);
    if (res.destroyed) return;
    const filtered = rows
      .filter((row) => row.symbol?.endsWith("USDT"))
      .sort((a, b) => Number(b.quoteVolume) - Number(a.quoteVolume))
      .slice(0, limit);
    res.setHeader("Cache-Control", "private, max-age=15");
    res.json(filtered);
  } catch (error) {
    if (res.destroyed) return;
    sendUpstreamError(res, error);
  }
});

app.get("/api/open-interest", async (req: Request, res: Response) => {
  const rawSymbols = String(req.query.symbols ?? "");
  const symbols = [...new Set(rawSymbols.split(",").map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))];
  if (!symbols.length || symbols.length > 200 || symbols.some((symbol) => !/^[A-Z0-9]{3,30}$/.test(symbol))) {
    res.status(400).json({ error: "Provide 1-200 valid USD-M futures symbols" });
    return;
  }

  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });

  type OpenInterestRow = {
    symbol: string;
    sumOpenInterest: string;
    sumOpenInterestValue: string;
    timestamp: number;
  };

  const changeFrom = (rows: OpenInterestRow[], latestValue: number, latestTime: number, lookbackMs: number) => {
    const targetTime = latestTime - lookbackMs;
    let baseline: OpenInterestRow | undefined;
    for (const row of rows) {
      if (row.timestamp <= targetTime) baseline = row;
      else break;
    }
    if (!baseline) return null;
    if (targetTime - baseline.timestamp > 30 * 60_000) return null;
    const value = Number(baseline.sumOpenInterest);
    if (!Number.isFinite(value) || value <= 0) return null;
    return (latestValue / value - 1) * 100;
  };

  const loadSymbol = async (symbol: string) => {
    const url = new URL("/futures/data/openInterestHist", BINANCE_FUTURES);
    url.searchParams.set("symbol", symbol);
    url.searchParams.set("period", "5m");
    url.searchParams.set("limit", "289"); // 24h plus the current 5m observation.
    const rows = await cachedBinance<OpenInterestRow[]>(`open-interest:${symbol}:5m:289`, url, 4 * 60_000, controller.signal, true);
    if (!rows.length) return null;
    const ordered = [...rows].sort((a, b) => a.timestamp - b.timestamp);
    const latest = ordered[ordered.length - 1];
    const openInterest = Number(latest.sumOpenInterest);
    const openInterestValue = Number(latest.sumOpenInterestValue);
    if (!Number.isFinite(openInterest) || !Number.isFinite(openInterestValue) || openInterestValue <= 0) return null;
    return {
      symbol,
      openInterest,
      openInterestValue,
      change5m: changeFrom(ordered, openInterest, latest.timestamp, 5 * 60_000),
      change15m: changeFrom(ordered, openInterest, latest.timestamp, 15 * 60_000),
      change1h: changeFrom(ordered, openInterest, latest.timestamp, 60 * 60_000),
      change4h: changeFrom(ordered, openInterest, latest.timestamp, 4 * 60 * 60_000),
      change24h: changeFrom(ordered, openInterest, latest.timestamp, 24 * 60 * 60_000),
      timestamp: latest.timestamp,
    };
  };

  try {
    const metrics: Array<NonNullable<Awaited<ReturnType<typeof loadSymbol>>>> = [];
    // Eight concurrent weight-0 history requests; cache entries are shared across clients.
    for (let index = 0; index < symbols.length; index += 8) {
      if (controller.signal.aborted) return;
      const batch = await Promise.all(symbols.slice(index, index + 8).map(async (symbol) => {
        try { return await loadSymbol(symbol); }
        catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (message.includes("HTTP 418") || message.includes("HTTP 429")) throw error;
          return null;
        }
      }));
      metrics.push(...batch.filter((item): item is NonNullable<typeof item> => item !== null));
    }
    if (res.destroyed) return;
    res.setHeader("Cache-Control", "private, max-age=60");
    res.json({ period: "5m", requested: symbols.length, returned: metrics.length, metrics });
  } catch (error) {
    if (res.destroyed) return;
    sendUpstreamError(res, error);
  }
});

app.get("/api/funding-intervals", async (_req: Request, res: Response) => {
  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });
  try {
    const url = new URL("/fapi/v1/fundingInfo", BINANCE_FUTURES);
    const rows = await cachedBinance<Array<{ symbol: string; fundingIntervalHours: number | string }>>(
      "funding-info:usdm", url, 6 * 60 * 60_000, controller.signal,
    );
    if (res.destroyed) return;
    const intervals = Object.fromEntries(rows
      .map((row) => [row.symbol, Number(row.fundingIntervalHours)] as const)
      .filter((entry) => Number.isFinite(entry[1]) && entry[1] >= 1 && entry[1] <= 24));
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.json({ defaultIntervalHours: 8, intervals, updatedAt: Date.now() });
  } catch (error) {
    if (res.destroyed) return;
    sendUpstreamError(res, error);
  }
});

app.get("/api/derivatives-history", async (req: Request, res: Response) => {
  const symbol = String(req.query.symbol ?? "").trim().toUpperCase();
  const range = String(req.query.range ?? "24h");
  if (!/^[A-Z0-9]{3,30}$/.test(symbol) || !["24h", "7d", "30d"].includes(range)) {
    res.status(400).json({ error: "Provide a valid USD-M futures symbol and range (24h, 7d, 30d)" });
    return;
  }

  const rangeConfig = range === "7d"
    ? { period: "1h", limit: 169, durationMs: 7 * 24 * 60 * 60_000 }
    : range === "30d"
      ? { period: "1d", limit: 30, durationMs: 30 * 24 * 60 * 60_000 }
      : { period: "5m", limit: 289, durationMs: 24 * 60 * 60_000 };

  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });

  type OpenInterestRow = {
    symbol: string;
    sumOpenInterest: string;
    sumOpenInterestValue: string;
    timestamp: number;
  };
  type FundingRateRow = { symbol: string; fundingTime: number; fundingRate: string };
  type FundingInfoRow = { symbol: string; fundingIntervalHours: number | string };

  const oiUrl = new URL("/futures/data/openInterestHist", BINANCE_FUTURES);
  oiUrl.searchParams.set("symbol", symbol);
  oiUrl.searchParams.set("period", rangeConfig.period);
  oiUrl.searchParams.set("limit", String(rangeConfig.limit));

  const fundingUrl = new URL("/fapi/v1/fundingRate", BINANCE_FUTURES);
  fundingUrl.searchParams.set("symbol", symbol);
  fundingUrl.searchParams.set("limit", "1000");

  const fundingInfoUrl = new URL("/fapi/v1/fundingInfo", BINANCE_FUTURES);

  try {
    const [oiResult, fundingResult, intervalResult] = await Promise.allSettled([
      cachedBinance<OpenInterestRow[]>(`open-interest-history:${symbol}:${rangeConfig.period}:${rangeConfig.limit}`, oiUrl, 4 * 60_000, controller.signal, true),
      cachedBinance<FundingRateRow[]>(`funding-history:${symbol}:1000`, fundingUrl, 5 * 60_000, controller.signal),
      cachedBinance<FundingInfoRow[]>("funding-info:usdm", fundingInfoUrl, 6 * 60 * 60_000, controller.signal),
    ]);
    if (res.destroyed || controller.signal.aborted) return;

    const warnings: string[] = [];
    const oiRows = oiResult.status === "fulfilled" ? oiResult.value : [];
    const fundingRows = fundingResult.status === "fulfilled" ? fundingResult.value : [];
    if (oiResult.status === "rejected") warnings.push("OI: " + (oiResult.reason instanceof Error ? oiResult.reason.message : String(oiResult.reason)));
    if (fundingResult.status === "rejected") warnings.push("Funding: " + (fundingResult.reason instanceof Error ? fundingResult.reason.message : String(fundingResult.reason)));
    if (oiResult.status === "rejected" && fundingResult.status === "rejected") {
      throw new Error(warnings.join(" · "));
    }

    const intervalRows = intervalResult.status === "fulfilled" ? intervalResult.value : [];
    if (intervalResult.status === "rejected") warnings.push("Funding interval metadata unavailable; using observed settlement spacing.");
    const intervalFromInfo = Number(intervalRows.find((row) => row.symbol === symbol)?.fundingIntervalHours);
    const validInterval = (value: number) => Number.isFinite(value) && value >= 1 && value <= 24;

    const orderedFunding = [...fundingRows]
      .filter((row) => Number.isFinite(Number(row.fundingRate)) && Number.isFinite(Number(row.fundingTime)))
      .sort((a, b) => a.fundingTime - b.fundingTime);
    let observedInterval = 8;
    for (let index = orderedFunding.length - 1; index > 0; index -= 1) {
      const hours = (orderedFunding[index].fundingTime - orderedFunding[index - 1].fundingTime) / 3_600_000;
      if (validInterval(hours)) { observedInterval = hours; break; }
    }
    const fundingIntervalHours = validInterval(intervalFromInfo) ? intervalFromInfo : observedInterval;
    const funding = orderedFunding.map((row, index) => {
      const observedHours = index > 0
        ? (row.fundingTime - orderedFunding[index - 1].fundingTime) / 3_600_000
        : fundingIntervalHours;
      const intervalHours = validInterval(observedHours) ? observedHours : fundingIntervalHours;
      const fundingRate = Number(row.fundingRate);
      return {
        time: Math.floor(row.fundingTime / 1000),
        fundingRate,
        intervalHours,
        // Linear 24h equivalent: settlement rate × 24 / actual settlement interval.
        normalizedDailyPercent: fundingRate * 100 * (24 / intervalHours),
      };
    }).filter((point) => point.time >= Math.floor((Date.now() - rangeConfig.durationMs) / 1000));

    const openInterest = [...oiRows]
      .sort((a, b) => a.timestamp - b.timestamp)
      .map((row) => ({
        time: Math.floor(row.timestamp / 1000),
        openInterest: Number(row.sumOpenInterest),
        openInterestValue: Number(row.sumOpenInterestValue),
      }))
      .filter((point) => Number.isFinite(point.openInterestValue) && point.openInterestValue > 0);

    res.setHeader("Cache-Control", "private, max-age=60");
    res.json({
      symbol,
      range,
      openInterestPeriod: rangeConfig.period,
      openInterest,
      funding,
      fundingIntervalHours,
      updatedAt: Date.now(),
      warnings,
    });
  } catch (error) {
    if (res.destroyed) return;
    sendUpstreamError(res, error);
  }
});

app.get("/api/exchange-info", async (_req: Request, res: Response) => {
  try {
    const url = new URL("/fapi/v1/exchangeInfo", BINANCE_FUTURES);
    const data = await cachedBinance<{ symbols?: unknown[] }>("exchange-info", url, 6 * 60 * 60_000);
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.json(data.symbols ?? []);
  } catch (error) {
    sendUpstreamError(res, error);
  }
});

const webDist = process.env.FOWI_WEB_DIST;
if (webDist) {
  app.use(express.static(webDist, { index: false, maxAge: "1h" }));
  // SPA fallback for packaged desktop routes, while leaving /api/* to Express.
  app.use((req: Request, res: Response, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api/")) {
      res.sendFile(path.join(webDist, "index.html"));
      return;
    }
    next();
  });
}

server.listen(PORT, "127.0.0.1", () => {
  console.log(`FoWi data gateway listening on http://127.0.0.1:${PORT}`);
});

export { server };
