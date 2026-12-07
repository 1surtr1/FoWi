# FoWi

FoWi is an independent, read-only crypto market-structure and formation scanner with a desktop-first chart workspace.

## Current implementation

- Binance USD-M Futures market ribbon, watchlist and four-panel chart workspace.
- Shared low-latency WebSocket candle feed with separate historical REST loading and reconnect/gap recovery.
- ATR-normalized automatic support/resistance clusters and confirmed-pivot trendline candidates.
- Formation Browser and a first active detector: confirmed horizontal-level breakout.
- Price-only 2R target / 1R invalidation outcome tracking and per-detector statistics.

Only Level Breakout is active in this stage. Other Formation Browser categories are planned and do not emit fake events. FoWi submits no orders.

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

See [`docs/implementation-stage-1.md`](docs/implementation-stage-1.md) for the architecture, data flow, detector rules and known limitations. Digash visual/functional research is indexed in [`docs/research/digash-reference-index.md`](docs/research/digash-reference-index.md).
