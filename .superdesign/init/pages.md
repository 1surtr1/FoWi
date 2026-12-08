# Page dependency trees

## Screener — `ScreenerPage`
Entry: `src/App.tsx`
- `src/App.tsx` (ScreenerPage, ScreenerToolbar, DashboardStats, MarketWatchPanel, MarketRibbon)
  - `src/components/MarketChart.tsx`
    - `src/lib/api.ts`
    - `src/lib/realtime.ts`
    - `src/lib/structure.ts`
    - `src/lib/structureSettings.ts`
    - `src/lib/structureStore.ts`
    - `src/types.ts`
  - `src/components/FormationBrowser.tsx` (compact preview)
    - `src/lib/formations.ts`
    - `src/types.ts`
  - `src/lib/api.ts`
  - `src/lib/realtime.ts`

## Coins — `CoinsPage`
Entry: `src/App.tsx`
- `src/App.tsx` (CoinsPage)
  - `src/lib/realtime.ts`
  - `src/types.ts`

## Formations — `FormationsPage`
Entry: `src/App.tsx`
- `src/App.tsx` (FormationsPage)
  - `src/components/FormationBrowser.tsx`
    - `src/lib/formations.ts`
    - `src/types.ts`
  - `src/lib/structure.ts`

## Levels — `LevelsPage`
Entry: `src/App.tsx`
- `src/App.tsx` (LevelsPage, StructureSettingsPanel, LevelSnapshot)
  - `src/lib/structureStore.ts`
  - `src/lib/structureSettings.ts`
  - `src/types.ts`

## Alerts — `AlertsPage`
Entry: `src/App.tsx`
- `src/App.tsx` (AlertsPage)
  - `src/types.ts`

## Shared styling and entry
- `src/styles.css`
- `src/main.tsx`
- `index.html`
