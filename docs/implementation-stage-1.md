# FoWi implementation — Stage 1

Status: implemented locally and smoke-tested on MacBook Air, 8 Dec 2026.

## What is included

### Main market workspace

- Desktop-first terminal shell with Screener, Coins, Formations, Levels and Alerts pages.
- Persistent market overview ribbon and a sortable/searchable Binance USD-M watchlist.
- Four-panel chart grid, plus 1 / 2 / 4 panel layouts, per-chart timeframe switching and a focus-chart action.
- Screener workspace selector and global automatic-levels switch.
- The chart grid remains mounted while other pages are open, so visible chart subscriptions, formation monitoring and structural-level updates continue in the background.

### Chart/data path

- Vite + React/TypeScript UI; Lightweight Charts 5.x renders candles and volume.
- Express gateway on `127.0.0.1:8787` proxies public Binance USD-M REST data. The Vite dev server proxies `/api` requests to it.
- Historical candles load separately from the live feed (500 bars per chart initially).
- One shared browser WebSocket connects to `wss://fstream.binance.com/market/stream` and multiplexes per-chart `symbol@kline_interval` streams plus the `!ticker@arr` market ticker stream.
- The chart subscribes as soon as it mounts. Live candle updates arriving while historical bars are loading are buffered and merged into the history before rendering.
- The current candle is updated with Lightweight Charts `series.update()` instead of replacing all history. Price text is batched to the next animation frame; candle and volume series receive every incoming market update.
- On socket loss, the client reconnects with exponential backoff and jitter, restores desired subscriptions and requests the most recent bars to reconcile gaps.
- The source candle interval controls the update cadence: Binance USD-M kline streams publish updates approximately every 250 ms. UI state is not driven by a 250 ms REST polling timer.

### Shared structural-level engine

- ATR-based volatility measurement over a rolling candle window.
- Confirmed swing pivots (configurable candles on the left and right; defaults to 3 + 3).
- Similar pivot prices are clustered into horizontal support/resistance levels using an ATR-scaled tolerance.
- Chart rays start at the exact wick extreme of the latest still-active pivot in a cluster; standalone active pivots can also provide a one-touch ray.
- When a later candle takes out a pivot wick (higher high for resistance, lower low for support), that pivot is marked inactive and its old ray is removed. A newly confirmed high/low becomes the new ray anchor.
- Levels include touch count, strength/freshness metadata and distance from the latest price.
- Two candidate trendlines are drawn from confirmed pivot pairs using continuous solid lines and extend with the live candle.
- Per-chart settings allow horizontal levels and trendlines to be shown/hidden; a global switch controls horizontal levels across the chart grid.
- The Levels page exposes shared settings for lookback bars, pivot confirmation, minimum touches, levels per side and ATR tolerance. Settings persist in localStorage and recalculate every mounted chart without fetching candle history again.
- The engine never uses a pivot before the required right-side confirmation candles have closed.

### Formation Browser and first detector

- Formation Browser includes filters for event type, symbol and lifecycle state, chart-first cards on the full page and a compact list preview under the screener grid. Clicking an event opens a large source chart with the captured wick rays, trendlines and level/entry/invalidation/target markers. Each event stores up to 240 source candles and a frozen structure snapshot.
- Events are stored locally (localStorage) with a stable ID, detector version, exchange, symbol, interval, detection timestamp, direction, level/entry/invalidation/target prices and a frozen source structure snapshot.
- **Level breakout v0.1.0** requires a closed candle to cross a previously confirmed multi-touch cluster; an intrabar touch alone does not create an event.
- **Structure break v0.1.0** independently detects a closed candle crossing the latest still-active confirmed swing high/low. It is not the same rule as a multi-touch cluster breakout.
- The initial outcome model records a price-only 2R target and 1R invalidation. Subsequent candles resolve the event when target or invalidation is reached; if both are touched in one candle, the result is conservatively counted as invalidated.
- Detector statistics are calculated from resolved local events only. They are not broker fills and do not yet include commissions, spread, slippage or execution latency.
- Retest, trendline, consolidation and density reaction remain visible as planned categories, not active detectors.

## Run locally

```bash
cd ~/Projects/FoWi
npm install
npm run dev
```

Open `http://localhost:5173/`.

The dev command starts the Vite UI on port 5173 and the Express data gateway on port 8787.

Useful verification commands:

```bash
npm run build
npm run typecheck
npm run test:structure
```

## Current limitations

- Binance USD-M Futures is the only connected venue at this stage.
- Formation detection runs on symbols currently in the chart grid (up to four visible chart slots in the default layout), not yet on the entire exchange universe.
- Level breakout and structure break are active. Retest, trendline, consolidation and density reaction remain planned and intentionally do not generate fake events or placeholder win rates.
- Event history and detector statistics are local to this browser profile; there is no remote database or cross-device sync yet.
- Telegram delivery, alert rules, density/liquidation feeds and order execution are not implemented. FoWi is read-only and submits no orders.
- Density/stop clusters must be described as inferred/observed liquidity, not confirmed hidden stop orders.

## Stage 2 candidates

1. Add the retest detector using the shared structure snapshot.
2. Add trendline-break/rejection and consolidation-box detectors.
3. Add point-in-time replay/backtests with spread, fees and slippage assumptions before treating detector hit rates as tradable performance.
4. Extend monitoring beyond the chart grid into a configurable market-universe scanner.
5. Add density/order-book feeds and Telegram alerts after the price/structure detectors are validated.
