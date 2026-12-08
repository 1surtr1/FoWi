# Extractable component catalog

## Layout Components

### AppShell
- Source: `src/App.tsx`
- Category: `layout`
- Description: Main trading workspace shell with brand navigation, connection status, active page and footer.
- Extractable props: `activePage`, `onNavigate`, `connection`.
- Hardcoded: FoWi brand treatment, navigation labels, icon set, dark theme.

### MarketWorkspace
- Source: `src/App.tsx` (`ScreenerPage`)
- Category: `layout`
- Description: Chart-first workspace with responsive right-side market watchlist.
- Extractable props: `charts`, `layout`, `tickers`, `connection`, `onPickSymbol`.
- Hardcoded: Exchange, chart styling, toolbar labels and market column labels.

## Feature Components

### MarketChart
- Source: `src/components/MarketChart.tsx`
- Category: `basic`
- Description: Live candlestick chart with structure overlays and chart-specific controls.
- Extractable props: `symbol`, `interval`, `compact`, `levelsEnabled`, `onFocus`, `onIntervalChange`.
- Hardcoded: Chart color palette, series style, timeframe choices, layer labels.

### FormationBrowser
- Source: `src/components/FormationBrowser.tsx`
- Category: `basic`
- Description: Formation filter feed with card/list variants and a detailed event chart modal.
- Extractable props: `compact`, selected event callback if extracted.
- Hardcoded: Formation labels, status labels, event metadata layout, chart marker semantics.
