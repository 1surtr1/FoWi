import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";

const originalFetch = globalThis.fetch;
const upstreamCalls = [];
let signalIsolationCalls = 0;
let signalIsolationStartedResolve;
const signalIsolationStarted = new Promise((resolve) => { signalIsolationStartedResolve = resolve; });

globalThis.fetch = async (input) => {
  const url = new URL(String(input));
  upstreamCalls.push(url);
  if (url.pathname === "/futures/data/openInterestHist") {
    const period = url.searchParams.get("period");
    const limit = Number(url.searchParams.get("limit"));
    const periodMs = { "5m": 300_000, "1h": 3_600_000, "1d": 86_400_000 }[period];
    assert.ok(periodMs, "OI history period should be supported");
    assert.ok(limit > 0 && limit <= 500, "OI history limit should be within Binance bounds");
    const now = Math.floor(Date.now() / periodMs) * periodMs;
    const rows = Array.from({ length: limit }, (_, index) => {
      const openInterest = 100_000 + index * 100;
      return {
        symbol: url.searchParams.get("symbol"),
        sumOpenInterest: String(openInterest),
        sumOpenInterestValue: String(openInterest * 50_000),
        timestamp: now - (limit - 1 - index) * periodMs,
      };
    });
    return { ok: true, status: 200, json: async () => rows, text: async () => "" };
  }
  if (url.pathname === "/fapi/v1/fundingInfo") {
    return {
      ok: true,
      status: 200,
      json: async () => [
        { symbol: "BTCUSDT", fundingIntervalHours: 8 },
        { symbol: "ARKUSDT", fundingIntervalHours: 1 },
      ],
      text: async () => "",
    };
  }
  if (url.pathname === "/fapi/v1/fundingRate") {
    const symbol = url.searchParams.get("symbol");
    const intervalHours = symbol === "ARKUSDT" ? 1 : 8;
    const rate = symbol === "ARKUSDT" ? "-0.0002" : "0.0001";
    const now = Date.now();
    const rows = Array.from({ length: 3 }, (_, index) => ({
      symbol,
      fundingTime: now - (2 - index) * intervalHours * 3_600_000,
      fundingRate: rate,
    }));
    return { ok: true, status: 200, json: async () => rows, text: async () => "" };
  }
  assert.equal(url.pathname, "/fapi/v1/klines");
  if (url.searchParams.get("symbol") === "STRICTTESTUSDT") {
    signalIsolationCalls += 1;
    signalIsolationStartedResolve();
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const limit = Number(url.searchParams.get("limit"));
  const endTime = url.searchParams.has("endTime") ? Number(url.searchParams.get("endTime")) : undefined;
  const firstOpenTime = endTime === undefined ? 3000 : endTime - limit + 1;
  const rows = Array.from({ length: limit }, (_, index) => {
    const openTime = firstOpenTime + index;
    return [openTime, "1", "2", "0.5", "1.5", "10", openTime + 59_999, "15", 5, "4", "6", "0"];
  });
  return { ok: true, status: 200, json: async () => rows, text: async () => "" };
};

const portProbe = net.createServer();
const port = await new Promise((resolve, reject) => {
  portProbe.once("error", reject);
  portProbe.listen(0, "127.0.0.1", () => {
    const value = portProbe.address().port;
    portProbe.close((error) => error ? reject(error) : resolve(value));
  });
});

process.env.PORT = String(port);
const { server } = await import("../dist-electron/server.cjs");
try {
  if (!server.listening) {
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
  }
  assert.equal(server.listening, true, "gateway should start when imported");
  const getJson = (pathname) => new Promise((resolve, reject) => {
    http.get("http://127.0.0.1:" + port + pathname, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => {
        if (response.statusCode !== 200) return reject(new Error("Gateway returned HTTP " + response.statusCode + ": " + body));
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    }).on("error", reject);
  });
  // Simulate React StrictMode: one HTTP client disconnects while a second
  // component still awaits the same in-flight cached Binance request.
  const abandonedClient = http.get(`http://127.0.0.1:${port}/api/klines?symbol=STRICTTESTUSDT&interval=1m&limit=5`);
  abandonedClient.on("error", (error) => {
    if (error.code !== "ECONNRESET") throw error;
  });
  await signalIsolationStarted;
  abandonedClient.destroy();
  const recoveredPayload = await getJson("/api/klines?symbol=STRICTTESTUSDT&interval=1m&limit=5");
  assert.equal(recoveredPayload.length, 50, "a second client should receive the shared in-flight result after the first disconnects");
  assert.equal(signalIsolationCalls, 1, "concurrent clients should share one upstream request");

  const payload = await new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}/api/klines?symbol=BTCUSDT&interval=1m&limit=2000`, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => {
        if (response.statusCode !== 200) return reject(new Error(`Gateway returned HTTP ${response.statusCode}: ${body}`));
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    }).on("error", reject);
  });

  assert.equal(payload.length, 2000, "two pages should produce the requested bar count");
  assert.equal(payload[0][0], 2500, "older page must be first");
  assert.equal(payload.at(-1)[0], 4499, "latest page must be last");
  const btcKlineCalls = upstreamCalls.filter((url) => url.pathname === "/fapi/v1/klines" && url.searchParams.get("symbol") === "BTCUSDT");
  assert.equal(btcKlineCalls.length, 2, "2,000 BTC bars should use exactly two REST calls");
  assert.deepEqual(btcKlineCalls.map((url) => Number(url.searchParams.get("limit"))), [1500, 500]);
  assert.equal(Number(btcKlineCalls[1].searchParams.get("endTime")), 2999);

  const oiPayload = await new Promise((resolve, reject) => {
    http.get("http://127.0.0.1:" + port + "/api/open-interest?symbols=BTCUSDT,ETHUSDT", (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => {
        if (response.statusCode !== 200) return reject(new Error("OI gateway returned HTTP " + response.statusCode + ": " + body));
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    }).on("error", reject);
  });
  assert.equal(oiPayload.period, "5m");
  assert.equal(oiPayload.requested, 2);
  assert.equal(oiPayload.returned, 2);
  assert.ok(oiPayload.metrics.every((item) => item.openInterest > 0 && item.openInterestValue > 0));
  assert.ok(oiPayload.metrics.every((item) => item.change5m !== null && item.change15m !== null));
  assert.ok(oiPayload.metrics.every((item) => item.change1h !== null && item.change4h !== null && item.change24h !== null));
  assert.equal(upstreamCalls.filter((url) => url.pathname === "/futures/data/openInterestHist").length, 2);

  const btc24h = await getJson("/api/derivatives-history?symbol=BTCUSDT&range=24h");
  assert.equal(btc24h.openInterestPeriod, "5m");
  assert.equal(btc24h.openInterest.length, 289);
  assert.equal(btc24h.fundingIntervalHours, 8);
  assert.ok(Math.abs(btc24h.funding.at(-1).normalizedDailyPercent - 0.03) < 1e-8, "8h funding rate should normalize to 24h equivalent");

  const ark24h = await getJson("/api/derivatives-history?symbol=ARKUSDT&range=24h");
  assert.equal(ark24h.fundingIntervalHours, 1);
  assert.ok(Math.abs(ark24h.funding.at(-1).normalizedDailyPercent + 0.48) < 1e-8, "1h funding rate should normalize to 24h equivalent");

  const btc7d = await getJson("/api/derivatives-history?symbol=BTCUSDT&range=7d");
  assert.equal(btc7d.openInterestPeriod, "1h");
  assert.equal(btc7d.openInterest.length, 169);

  const btc30d = await getJson("/api/derivatives-history?symbol=BTCUSDT&range=30d");
  assert.equal(btc30d.openInterestPeriod, "1d");
  assert.equal(btc30d.openInterest.length, 30);

  const fundingIntervals = await getJson("/api/funding-intervals");
  assert.equal(fundingIntervals.intervals.BTCUSDT, 8);
  assert.equal(fundingIntervals.intervals.ARKUSDT, 1);

  console.log("DESKTOP_GATEWAY_SMOKE_OK", JSON.stringify({
    bars: payload.length,
    pages: upstreamCalls.filter((url) => url.pathname === "/fapi/v1/klines").map((url) => ({ limit: url.searchParams.get("limit"), endTime: url.searchParams.get("endTime") })),
    openInterestSymbols: oiPayload.metrics.map((item) => item.symbol),
    derivatives: {
      btc24h: { oi: btc24h.openInterest.length, funding: btc24h.funding.length, normalizedDailyPercent: btc24h.funding.at(-1).normalizedDailyPercent },
      ark24h: { intervalHours: ark24h.fundingIntervalHours, normalizedDailyPercent: ark24h.funding.at(-1).normalizedDailyPercent },
      btc7d: btc7d.openInterest.length,
      btc30d: btc30d.openInterest.length,
    },
  }));
} finally {
  globalThis.fetch = originalFetch;
  await new Promise((resolve) => server.close(resolve));
}
