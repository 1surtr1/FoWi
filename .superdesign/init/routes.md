# Routes and page map

The app is a Vite React SPA. It does not use a URL router; `activePage` in `src/App.tsx` controls the visible page.

| Page key | Rendered component | Purpose |
|---|---|---|
| `Screener` | `ScreenerPage` | Market workspace with charts and watchlist |
| `Coins` | `CoinsPage` | Searchable market-contract table |
| `Formations` | `FormationsPage` → `FormationBrowser` | Filter and inspect detected events |
| `Levels` | `LevelsPage` | Structural levels and shared level settings |
| `Alerts` | `AlertsPage` | Alert configuration / placeholder |

The app shell, navigation, market stream connection, ticker loading and page switcher are all in `src/App.tsx`.

## Configuration

- `package.json`: Vite, React, TypeScript, Lightweight Charts 5, Express API, WebSocket.
- `vite.config.ts`: Vite React plugin, web server on port 5173, `/api` proxy to `127.0.0.1:8787`.
- `tsconfig.json`: strict TypeScript, React JSX, ES2022 target.
