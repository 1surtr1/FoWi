# Binance USD-M L2 and user-defined workspaces

## Scope

This implementation adds a read-only, Binance USD-M Futures order-book feed and a first usable workspace builder. It does not place orders, request account data, or require exchange API credentials.

## Order-book source

- REST snapshot: `GET https://fapi.binance.com/fapi/v1/depth?symbol=BTCUSDT&limit=1000`.
- Diff stream: `wss://fstream.binance.com/public/stream`, with per-symbol `<symbol>@depth@100ms` subscriptions.
- A single public WebSocket connection is shared between mounted order-book panels; the service subscribes and unsubscribes symbols as panels mount/unmount.
- Stream events are buffered while the REST snapshot is loading. The book is initialized from the snapshot, stale deltas are discarded, and the first usable delta must bridge the snapshot update ID. Subsequent futures events are chained with `pu`; when a gap is detected, the local book is cleared and rebuilt from a new REST snapshot.
- Reconnect uses bounded exponential backoff. An order-book panel with no active subscribers is unsubscribed, and the socket closes when no order-book panels remain.
- Each side is retained and rendered up to 1,000 price levels; the panel UI allows 10/25/50/100/250 visible rows per side.
- The panel reports spread, notional depth within ±0.1%, bid/ask notional skew within ±0.25%, update ID, connection state and local update age.
- Binance RPI orders are not represented in the regular diff-depth feed.
- The app makes no user-data or order-entry requests. API keys are not used.

Official documentation:
- [USD-M Futures public diff-depth stream](https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams/Diff-Book-Depth-Streams)
- [USD-M Futures REST market depth](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Order-Book)

## Workspace builder

The Constructor now hosts a 24-column, vertically scrollable grid canvas. Panels can be moved by dragging their title bars and resized from their lower-right handles.

Supported panel kinds:
- Chart (existing FoWi Lightweight Charts renderer)
- Binance USD-M Order Book (public live L2)
- Watchlist (Binance USD-M tickers)
- Formation Browser (existing FoWi formations)

Up to 20 named layouts can be stored in browser/Electron local storage under `fowi.savedWorkspaces.v1`. Users can switch between edit mode and viewing mode, create a new workspace, clone the current workspace into a named preset, and delete a preset. Layout storage is device-local; it is not synchronized to a server or another computer.

At this stage, chart timeframe and visual settings are shared application settings rather than independent per-chart saved settings. Individual chart/order-book panels can choose their symbols. No historical L2 recording, replay, or export is included yet.

## Runtime verification (18 Dec 2026)

On the connected Mac, a live smoke check succeeded:
- REST snapshot returned HTTP 200 and 1,000 bid plus 1,000 ask levels for BTCUSDT.
- The public futures WebSocket returned consecutive `depthUpdate` messages containing `U`, `u`, and `pu`.
- `npm run typecheck` passed and `npm run build` passed.
- The Vite bundle still emits the pre-existing >500 KB minified chunk advisory (679.61 KB, gzip 204.02 KB).
