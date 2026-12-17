# FoWi — Digash workspace implementation

## Scope

This change replaces the former multi-chart dashboard shell with a chart-first workstation based on the installed Digash app and the repository's `docs/research/digash-ui-audit` evidence. The visual system uses Digash's Inter typography and core surfaces, while retaining FoWi's own ouroboros logo and emerald/market-data identity.

## Reference tokens and geometry

- Font family: Inter / system sans fallback.
- Base UI text: 14px; secondary labels: 10px; data tables use tabular figures.
- App background: `#08080A`.
- Panel surface: `#14141D`.
- Raised controls: `#1F1F28`.
- Borders: `#292A32`.
- Main text: `#F3F3F3`; secondary text: `#9FA1A4`.
- Accent: `#795CEB`; positive candle: `#0A9D61`; negative candle: `#D92646`.
- Spacing rhythm: 4 / 8 / 16 / 24 / 32px.
- Shell: compact double-row navigation; one compact chart toolbar below; chart and watchlist begin on the same baseline.
- Default workspace: one large chart at left and watchlist at right. One/two/four chart layouts are optional. Full-screen expands the chart and hides the watchlist.

## Implemented interactions

- Symbol picker, timeframes (1m / 5m / 15m / 1h / 4h / 1d), data refresh, chart appearance, indicator catalog, exchange selector, presets and layout controls.
- Candlestick appearance controls for body, wick, volume, background, grid and scale mode.
- RSI (14) lower pane; chart volume histogram; 24h market metrics from the same ticker feed as the watchlist.
- Watchlist rows are selectable and support local favorites, alert-watchlist membership, search, presets, blacklist, active-contract filter and show-hints option.
- Watchlist column configuration is grouped into multi-select chips and menus.
- Settings drawer contains Columns / Filters / Levels / Densities / Trendlines.
- Main chart structural levels and trendlines are opt-in and OFF by default.
- Drawing tools include horizontal level, line, trend ray, brush segments, rectangle, text note, ruler, Fibonacci levels, magnet snapping, and long/short 2R markup. Delete clears manually drawn objects.
- Visible-range volume profile is calculated from available candle OHLCV. It displays 48 bins, POC and a 70% value area. This is an estimate based on candle price ranges, not exact trade-at-price data.
- Full-screen chart mode removes the watchlist while retaining the chart toolbar.
- The chart/watchlist divider is draggable and keyboard-adjustable; its width is saved locally.
- Chart gestures support wheel zoom, drag-to-pan and price-axis drag scaling.
- The liquidation layer draws public Binance USD-M force-order snapshots as volume-scaled bubbles (green BUY, red SELL) with USD notional labels for larger events.
- Secondary pages follow Digash's page/panel structure: Alerts, Listings, free Density Map placeholder, Updates, Constructor and Documentation. There is no Premium or Arbitrage product surface in FoWi.

## Explicit data-source limitations

- Live Binance USD-M L2 is now streamed only while an Order Book panel is mounted (REST snapshot + public 100 ms diff stream, sequence validation and resync). The regular public feed excludes RPI orders. Historical L2 recording/replay is not implemented; Density Map and density filters remain separate future work.
- Open interest is not connected. Liquidations use the public Binance USD-M force-order stream, which only publishes the largest order snapshot per symbol within each 1,000 ms window; it is not a complete tape and has no historical backfill.
- Correlation is not yet calculated, so the chart overlay shows an em dash rather than a fabricated percentage.
- Sound/voice/Telegram delivery and server-side alert triggers are not connected. The Alerts page records a local watchlist only.
- New-listing announcements are not connected; the Listings page displays an honest empty state.

## Source changes

- `src/App.tsx`: Digash-style shell, chart toolbar, watchlist table, page navigation and local UI state.
- `src/components/MarketChart.tsx`: full-height chart sizing, Digash-like chart gestures, theme, RSI, visible-range volume profile, liquidation bubbles and drawing tools.
- `src/components/DigashPanels.tsx`: chart appearance, indicator catalog and watchlist settings surfaces.
- `src/components/DigashProductPages.tsx`: secondary pages matching the Digash page structure, with unsupported services clearly disabled.
- `src/styles.css`: Digash tokens, panel geometry, typography, table density, overlays and responsive rules.
- `public/fowi-ouroboros-logo.webp`: FoWi primary brand mark.

## Run and verify

```bash
npm run dev
npm run typecheck
npm run build
npm run test:structure
```
