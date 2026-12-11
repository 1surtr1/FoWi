import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";

const originalFetch = globalThis.fetch;
const upstreamCalls = [];

globalThis.fetch = async (input) => {
  const url = new URL(String(input));
  upstreamCalls.push(url);
  assert.equal(url.pathname, "/fapi/v1/klines");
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
  assert.equal(upstreamCalls.length, 2, "2,000 bars should use exactly two REST calls");
  assert.deepEqual(upstreamCalls.map((url) => Number(url.searchParams.get("limit"))), [1500, 500]);
  assert.equal(Number(upstreamCalls[1].searchParams.get("endTime")), 2999);
  console.log("DESKTOP_GATEWAY_SMOKE_OK", JSON.stringify({ bars: payload.length, pages: upstreamCalls.map((url) => ({ limit: url.searchParams.get("limit"), endTime: url.searchParams.get("endTime") })) }));
} finally {
  globalThis.fetch = originalFetch;
  await new Promise((resolve) => server.close(resolve));
}
