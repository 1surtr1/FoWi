# Binance USD-M L2 and user-defined workspaces

## Scope

This implementation adds a read-only, Binance USD-M Futures order-book feed and a first usable workspace builder. It does not place orders, request account data, or require exchange API credentials.

## Order-book source

- REST snapshot: `GET https://fapi.binance.com/fapi/v1/depth?symbol=BTCUSDT&limit=1000`.
- Diff stream: `wss://fstream.binance.com/public/stream`, with per-symbol `<symbol>@depth@100ms` subscriptions.
- Executed trades for the bubble-flow layer: `wss://fstream.binance.com/market/stream`, with per-symbol `<symbol>@aggTrade` subscriptions. Binance routes high-frequency depth to `/public` and regular aggregate trades to `/market`, so FoWi deliberately uses two separate public WebSocket connections.
- Each service shares its connection between mounted panels of the same symbol/type and subscribes/unsubscribes symbols as panels mount/unmount.
- Stream events are buffered while the REST snapshot is loading. The book is initialized from the snapshot, stale deltas are discarded, and the first usable delta must bridge the snapshot update ID. Subsequent futures events are chained with `pu`; when a gap is detected, the local book is cleared and rebuilt from a new REST snapshot.
- Reconnect uses bounded exponential backoff. An order-book panel with no active subscribers is unsubscribed, and the socket closes when no order-book panels remain.
- Each side is retained and rendered up to 1,000 price levels; the panel UI allows 10/25/50/100/250 visible rows per side.
- The panel uses a DOM-style ladder: orange notional-volume bars on the left of the price column, red ask prices above the spread, and blue bid prices below it.
- A separate flow field displays the latest executed aggregate trades as green aggressive-buy and red aggressive-sell bubbles. Bubble size scales with trade notional; the label shows traded quantity. These are executed trades, not resting limit orders.
- The panel reports spread, notional depth within ±0.1%, bid/ask notional skew within ±0.25%, update ID, connection state and local update age.
- Binance RPI orders are not represented in the regular diff-depth feed.
- The app makes no user-data or order-entry requests. API keys are not used.

Official documentation:
- [USD-M Futures public diff-depth stream](https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams/Diff-Book-Depth-Streams)
- [USD-M Futures market aggregate-trade stream](https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams/Aggregate-Trade-Streams)
- [USD-M Futures WebSocket routing](https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams/Connect)
- [USD-M Futures REST market depth](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Order-Book)

## Workspace builder

The Constructor now hosts a responsive 24-column, vertically scrollable grid canvas. Panels can be moved by dragging their title bars and resized independently from the right edge, bottom edge, or both axes from the lower-right corner. Pointer tracking is attached to the active window interaction at the browser window level, with pointer capture on the dragged handle, so moving the cursor outside a panel/canvas does not cancel the resize. The grid step is read from the browser's computed CSS track sizes and gaps rather than approximated from the outer canvas width.

The workspace can enter the native Fullscreen API mode. If the host webview denies that API, it falls back to a fixed viewport overlay that covers the app shell and exits with Escape or the fullscreen button. The starter layout uses a more compact 9-row chart/order-book area with watchlist and formations starting at row 10. An unchanged legacy starter preset using the old 13-row geometry is migrated automatically; customized presets are left untouched.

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
- The market futures WebSocket returned `aggTrade` events; a combined run received both streams on their respective routed connections.
- `npm run typecheck` passed and `npm run build` passed.
- The Vite bundle still emits the pre-existing >500 KB minified chunk advisory (679.61 KB, gzip 204.02 KB).
