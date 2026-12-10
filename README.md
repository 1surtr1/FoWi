# FoWi

FoWi is an independent, read-only crypto market-structure and formation scanner with a desktop-first chart workspace.

## Current implementation

- Binance USD-M Futures market ribbon, watchlist and four-panel chart workspace.
- Shared low-latency WebSocket candle feed with separate historical REST loading and reconnect/gap recovery.
- ATR-normalized automatic support/resistance clusters, wick-anchored active rays and continuous confirmed-pivot trendlines.
- Click-through Formation Browser with a saved source chart, structure rays, trendlines and trade-plan markers.
- Six active formation detectors: Level Breakout, Structure Break, Retest, Trendline, Consolidation and live Density reaction.
- Multi-coin Formation Browser: top-500 Binance USD-M universe, Top-20 / Top-50 / favourites / manual symbol sets, nine timeframe options and up to 50 selected contracts (450 symbol-timeframe streams).
- Price-only 2R target / 1R invalidation outcome tracking and per-detector statistics.
- A live radial liquidity map backed by the public Binance USD-M partial depth stream.
- One-click local price alerts, free drawing cursor, right-click horizontal rays and expanded chart zoom/history.

FoWi is read-only and submits no orders. Detector rules and their data limitations are documented in [`docs/design/FORMATION_DETECTORS.md`](docs/design/FORMATION_DETECTORS.md).

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173/`.

- UI: Vite on port 5173
- Data gateway: Express on `127.0.0.1:8787`
- Production check: `npm run build`
- Structure detector smoke test: `npm run test:structure`

See [`docs/implementation-stage-1.md`](docs/implementation-stage-1.md) for the initial architecture, [`docs/design/FORMATION_DETECTORS.md`](docs/design/FORMATION_DETECTORS.md) for the current six detector rules and limitations, and [`docs/research/digash-reference-index.md`](docs/research/digash-reference-index.md) for Digash research. Digash visual/functional research is indexed in [`docs/research/digash-reference-index.md`](docs/research/digash-reference-index.md).
## Research references

- [Digash UI audit and redesign brief](docs/research/digash-ui-audit/AUDIT.md) — captured screenshots, original Digash interaction notes and the proposed FoWi UI corrections
## Design direction

- [FoWi Clean Trading Terminal — design review](docs/design/FOWI_CLEAN_TRADING_TERMINAL.md) — current chart-first redesign draft and formation overlay rules
