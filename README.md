# FoWi

FoWi is an independent, read-only crypto market-structure and formation scanner with a desktop-first chart workspace.

## Current implementation

- Binance USD-M Futures market ribbon, watchlist and four-panel chart workspace.
- Shared low-latency WebSocket candle feed with separate historical REST loading and reconnect/gap recovery.
- ATR-normalized automatic support/resistance clusters, wick-anchored active rays and confirmed-pivot trendlines.
- Live Formation Browser with multi-stage lifecycles: horizontal level breakout, bounce, delayed/same-bar fakeout, first retest, MSS, BOS, trendline bounce/break, consolidation, density reaction, falling knife and context alerts.
- MSS is shown first as **waiting for the first retest**. It becomes a trade candidate only after a closed retest holds; BOS is a separate trend-continuation event.
- Level breakouts progress from first crossed level through later levels; wick rejection, return to the original side and retesting are distinct states. Trendline breaks keep their confirmed anchors and continue tracking the first retest / failed reclaim.
- Multi-coin Formation Browser: top-500 Binance USD-M universe, Top-20 / Top-50 / favourites / manual symbol sets, nine timeframe options and up to 50 selected contracts (450 symbol-timeframe streams).
- Price-only 2R target / 1R invalidation outcome tracking and per-detector statistics.
- A live radial liquidity map backed by the public Binance USD-M partial depth stream.
- One-click local price alerts, free drawing cursor, right-click horizontal rays and expanded chart zoom/history.

FoWi is read-only and submits no orders. Detector rules and their data limitations are documented in [`docs/design/FORMATION_DETECTORS.md`](docs/design/FORMATION_DETECTORS.md). The five integrated Digash lifecycle modules and their source boundaries are summarised in [`docs/research/digash-formation-finder-integration-2026-12-14.md`](docs/research/digash-formation-finder-integration-2026-12-14.md).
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

See [`docs/implementation-stage-1.md`](docs/implementation-stage-1.md) for the initial architecture, [`docs/design/FORMATION_DETECTORS.md`](docs/design/FORMATION_DETECTORS.md) for the current detector rules and limitations, and [`docs/research/digash-reference-index.md`](docs/research/digash-reference-index.md) for Digash research. Digash visual/functional research is indexed in [`docs/research/digash-reference-index.md`](docs/research/digash-reference-index.md).
## Research references

- [Digash UI audit and redesign brief](docs/research/digash-ui-audit/AUDIT.md) — captured screenshots, original Digash interaction notes and the proposed FoWi UI corrections
## Design direction

- [FoWi Clean Trading Terminal — design review](docs/design/FOWI_CLEAN_TRADING_TERMINAL.md) — current chart-first redesign draft and formation overlay rules


## Desktop app (macOS and Windows)

FoWi is packaged with Electron and runs its React interface and local Express market-data gateway inside a single desktop application. The macOS DMG targets Apple Silicon; the Windows x64 NSIS installer is built on a native GitHub Actions Windows runner. The packaged gateway binds only to `127.0.0.1` on a dynamically selected port; it does not expose a LAN server.

### Development

```bash
npm run dev:desktop
```

This starts the local API, Vite renderer and Electron window together.

### Build installers

```bash
npm run dist:mac   # macOS DMG for Apple Silicon (M-series)
npm run dist:win   # Windows x64 NSIS installer
```

The macOS DMG and Windows NSIS installer are unsigned until the respective signing and notarization credentials are configured. Release artifacts are built by `.github/workflows/desktop-build.yml` on native macOS and Windows runners.


## Cobra assets

Regenerate the transparent header PNG and opaque-black macOS/Windows app icons from the approved original artwork:

```bash
python3 scripts/prepare-cobra-assets.py
```
