# FoWi Clean Trading Terminal — design review

**Status:** implemented in the React application; visual reference draft v4 retained for comparison.
**Superdesign project:** `bbeb590b-0fa5-44d1-9dd0-abb66c8469fb`
**Draft:** `04cb6957-fa62-4f1f-b935-b59c90c2a847`
**Current version:** 4
**Preview:** https://p.superdesign.dev/draft/04cb6957-fa62-4f1f-b935-b59c90c2a847

## Direction

A Digash-inspired, chart-first trading interface with FoWi's own emerald ouroboros identity:

- compact header with the snake-and-eye FoWi mark, core navigation, Binance Futures selector and live-data state;
- one large BTCUSDT chart by default, with a narrow market watchlist on the right;
- volume attached to the main chart, plus a small vertical drawing toolbar;
- no large redundant market-stat cards or horizontal ticker ribbon;
- a Formation Browser event inbox below the workspace with exchange, trading-horizon and formation-type filters, plus compact chart-first cards with miniature candlesticks.

## Visual defaults

Graphite/near-black surfaces, quiet borders and grid, emerald as the primary FoWi accent, muted red for negative price movement, and restrained amber for exchange metadata. The exact snake-eye logo is stored at `public/fowi-ouroboros-logo.webp` and registered as a Superdesign Brand Asset.

## Formation chart rule

Default charts must not be filled with automatically discovered geometry. The main chart shows only the current-price line unless the user enables an overlay. A formation preview uses miniature candlesticks and shows only its event-specific level/zone and one event marker. Other structure, trendlines, all active levels, trade plan and extra indicators are opt-in and OFF by default.

Event-specific geometry:

- Breakout: the broken level and event marker.
- Retest: the retested level/zone and retest marker.
- Structure break: the relevant broken swing point.
- Consolidation: range boundaries only.
- Trendline event: only the involved trendline.
- Density reaction: only the relevant density zone.

Do not automatically add Entry/SL/TP lines or unrelated pivot rays.

## Existing project constraints

This is a visual direction for the current Vite/React application. The current live chart feed, structure engine, formation snapshots and existing data contracts must be preserved during implementation. The visual draft remains a design reference; the running React application uses live public-market ticker/candle data where available and marks unavailable integrations explicitly.

## Implementation

See [DIGASH_WORKSPACE_IMPLEMENTATION.md](DIGASH_WORKSPACE_IMPLEMENTATION.md) for the actual React implementation, interactions, and data-source limitations.

## Assets and session state

- Logo: `public/fowi-ouroboros-logo.webp`
- Reusable design components: `.superdesign/components/`
- Source/design initialization bundle: `.superdesign/init/`
- Durable Superdesign resume state: `.superdesign/resume.json`
- Digash UI reconnaissance: `docs/research/digash-ui-audit/AUDIT.md`
