# FoWi Desktop App Architecture

## Runtime

- Electron main process owns the window and single-instance lock.
- Renderer is the existing Vite-built React application.
- Packaged mode starts the bundled Express gateway from `dist-electron/server.cjs` on a free loopback port.
- The gateway serves `dist/` and `/api/*` from the same origin. Binance WebSocket feeds remain browser WebSockets; REST is routed through the existing cache/rate-limit gateway.
- Renderer has no Node integration; context isolation and Chromium sandbox are enabled. External links are allowed only for HTTPS and open in the system browser.

## Artifacts

- macOS: tested DMG build for Apple Silicon (`arm64`). Intel Mac packaging is not included in this first beta.
- Windows: x64 NSIS installer with optional install directory and shortcuts.
- Cobra artwork is used by the app UI and the platform icon assets (`icon.icns`, `icon.ico`, `icon.png`).

## Release qualification

Initial builds are not code-signed or notarized. macOS Gatekeeper and Windows SmartScreen may show unsigned-app warnings. Configure Apple Developer ID + notarization and an Authenticode certificate before public distribution.

## Local validation

- `npm run typecheck`
- `npm run test:structure`
- `npm run build`
- `npm run build:server`
- Launch packaged app and verify its local `/api/health`, `/`, and cobra image endpoints.

Installer builds explicitly disable electron-builder auto-publishing. CI uploads the DMG/NSIS installer as workflow artifacts; release publishing is a separate, deliberate step.

GitHub Actions uploads only the final installer files (`*.dmg` for macOS and `*.exe` for Windows), not the unpacked application directories. This keeps download artifacts smaller and easier to distribute.

## Cobra artwork

The application header uses a white cobra PNG with a transparent alpha background (no black rectangle). The macOS ICNS and Windows ICO use the same cobra centered on a fully opaque black square. Both are derived reproducibly from `assets/brand/cobra-source.png` with `python3 scripts/prepare-cobra-assets.py`.

## Chart controls

The on-chart switches for My Trades, Coin Technical Data, Liquidations and Notifications are interactive and share state with the Indicator Catalog. Notifications reveal active price alerts for the selected symbol and link to the alert management page. My Trades currently exposes a working visibility toggle and a clear no-source state; private account history is not fabricated or requested until a read-only source is configured.
