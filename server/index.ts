import express from "express";
import { createServer } from "node:http";
import type { Request, Response } from "express";

const app = express();
const server = createServer(app);
const PORT = Number(process.env.PORT ?? 8787);
const BINANCE_FUTURES = "https://fapi.binance.com";

app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "fowi-data-gateway",
    exchange: "binance-usdm",
    timestamp: Date.now(),
  });
});

app.get("/api/klines", async (req: Request, res: Response) => {
  const symbol = String(req.query.symbol ?? "BTCUSDT").toUpperCase();
  const interval = String(req.query.interval ?? "1m");
  const limit = Math.min(Math.max(Number(req.query.limit ?? 500), 50), 2500);
  const allowedIntervals = new Set([
    "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d"
  ]);

  if (!/^[A-Z0-9]{3,30}$/.test(symbol) || !allowedIntervals.has(interval)) {
    res.status(400).json({ error: "Invalid symbol or interval" });
    return;
  }

  try {
    const fetchKlinePage = async (pageLimit: number, endTime?: number) => {
      const url = new URL("/fapi/v1/klines", BINANCE_FUTURES);
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("interval", interval);
      url.searchParams.set("limit", String(pageLimit));
      if (endTime !== undefined) url.searchParams.set("endTime", String(endTime));
      const upstream = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(9000),
      });
      if (!upstream.ok) {
        const body = await upstream.text();
        throw new Error(`Binance historical market data request failed (${upstream.status}): ${body.slice(0, 300)}`);
      }
      return await upstream.json() as Array<[number, ...unknown[]]>;
    };

    const latestLimit = Math.min(limit, 1500);
    const latest = await fetchKlinePage(latestLimit);
    let rows = latest;
    if (limit > latest.length && latest.length) {
      const remaining = limit - latest.length;
      const earlier = await fetchKlinePage(Math.min(1500, remaining), Number(latest[0][0]) - 1);
      rows = [...earlier, ...latest].slice(-limit);
    }

    res.setHeader("Cache-Control", "no-store");
    res.json(rows);
  } catch (error) {
    res.status(502).json({
      error: "Unable to load historical candles from Binance",
      detail: error instanceof Error ? error.message : "Unknown upstream error",
    });
  }
});

app.get("/api/tickers", async (req: Request, res: Response) => {
  const limit = Math.min(Math.max(Number(req.query.limit ?? 80), 10), 500);
  try {
    const upstream = await fetch(new URL("/fapi/v1/ticker/24hr", BINANCE_FUTURES), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(9000),
    });

    if (!upstream.ok) {
      res.status(upstream.status).json({ error: "Binance ticker request failed" });
      return;
    }

    const rows = await upstream.json() as Array<Record<string, string>>;
    const filtered = rows
      .filter((row) => row.symbol?.endsWith("USDT"))
      .sort((a, b) => Number(b.quoteVolume) - Number(a.quoteVolume))
      .slice(0, limit);

    res.setHeader("Cache-Control", "no-store");
    res.json(filtered);
  } catch (error) {
    res.status(502).json({
      error: "Unable to load 24h tickers from Binance",
      detail: error instanceof Error ? error.message : "Unknown upstream error",
    });
  }
});

app.get("/api/exchange-info", async (_req: Request, res: Response) => {
  try {
    const upstream = await fetch(new URL("/fapi/v1/exchangeInfo", BINANCE_FUTURES), {
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: "Binance exchangeInfo request failed" });
      return;
    }
    const data = await upstream.json() as { symbols?: unknown[] };
    res.json(data.symbols ?? []);
  } catch (error) {
    res.status(502).json({
      error: "Unable to load Binance exchange metadata",
      detail: error instanceof Error ? error.message : "Unknown upstream error",
    });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`FoWi data gateway listening on http://127.0.0.1:${PORT}`);
});