# Digash UI audit and FoWi redesign brief

**Inspected:** 8 December 2026, Digash macOS app, using the access currently available on this machine.  
**Scope:** main market/chart screen, chart settings, indicator catalog, manual drawing tools, watchlist settings tabs, level/density/trendline settings previews, notifications, listings, updates, and the public Formation introduction/demo.  
**Not inspected:** live premium formation events, live density map, full screener, constructor workspaces, premium custom level/column/filter settings. These screens displayed subscription/access-code gates.

## Executive finding

The current FoWi chart/detail UI is too noisy. Digash's main screen is chart-first and restrained: one large chart dominates, a narrow market/watchlist panel sits on the right, and optional analytical layers are switched on deliberately. Tools for drawing, indicators, levels, densities and trendlines live in separate compact panels. The formation view shown in the public demo is a filtered event browser with chart cards and an explicit **Open chart** action — not a chart covered in every level and trendline the scanner knows about.

**FoWi should stop drawing all available structure by default.** A formation chart should open with only the lines that explain that particular event. Everything else should be optional and off by default.

## 1. Main Digash layout observed

The `Монеты` screen has a clear hierarchy:

1. A narrow top navigation bar for Screener, Coins, Density Map, Alerts, Premium, Listings, Formations and secondary pages.
2. A chart toolbar with symbol, timeframe chips, chart utilities, settings and layout.
3. One dominant candlestick chart occupying most of the working area.
4. A compact right-hand market table with symbol, 24-hour volume, price change and volatility.
5. Volume attached to the main chart and a separate RSI panel below it.
6. A small stack of enabled chart-data readouts in the chart's upper-left corner.

The initial chart is not surrounded by four competing equal-sized cards. One chart is the primary focus; multi-chart layouts are a separate optional mode. The watchlist is a compact table, not a row of large cards.

Reference: `evidence/01-main-workspace.png`.

## 2. Chart appearance and indicator model

### Chart appearance

The chart settings modal has two tabs:

- **Instrument:** candle type (classic candles / bars), up/down candle body colors, up/down wick colors, volume visibility and volume colors.
- **Chart:** background, grid visibility/color, trend-level colors, horizontal-level color, daily high/low color, and normal/logarithmic scale.

This is a focused per-chart settings surface. It does not expose a dozen unrelated detector controls in the chart header.

References: `evidence/02-chart-instrument-settings.png`, `evidence/03-chart-appearance-settings.png`.

### Searchable indicator catalog

The chart has a separate searchable **Indicators** catalog. Each indicator is a card with a name, one-line explanation and selected/unselected state. Visible entries included:

- My trades;
- coin technical data (volume, volatility, correlation, price change over a selectable period);
- Open Interest;
- RSI, ADX and ATR;
- alerts;
- liquidations;
- session zones;
- visible-range Volume Profile;
- SMA, EMA and Bollinger Bands.

Several cards in the screenshot had an active-state border. This is the key interaction pattern: add only the overlays the trader needs. Avoid showing every available metric or drawing layer on every chart by default.

References: `evidence/04-indicator-catalog-top.png`, `evidence/05-indicator-catalog-lower.png`.

## 3. Manual drawing toolbar

A slim vertical toolbar sits at the left edge of the chart. Hover labels identified:

- Cursor;
- Brush;
- Line;
- Horizontal ray;
- Trend ray;
- Rectangle;
- Volume Profile;
- Text;
- Ruler;
- Fibonacci grid;
- Magnet (snap);
- Long Position;
- Short Position;
- Delete.

This is a manual drawing toolset. It is separate from auto-detected structure and should not be confused with the scanner's generated levels. The user can draw the exact line they need without the application filling the screen with automatically discovered geometry.

Reference: `evidence/06-manual-drawing-toolbar.png`.

## 4. Watchlist and structural settings

The right-side settings drawer is split into distinct tabs:

`Columns | Filters | Levels | Densities | Trendlines`

This is much clearer than mixing these settings into one generic panel.

### Columns

The visible column controls cover:

- coins with alerts;
- favorites;
- 24-hour volume;
- volume spikes;
- price change;
- BTC correlation;
- volatility.

Custom column setup is marked Premium.

### Filters

The screen exposes a blacklist, active-coin toggles and exchange exclusions. Full coin-filter configuration is marked Premium.

### Levels

The visible settings layout contains:

- chart history: **800 candles**;
- right-side chart offset: **50 candles**;
- show horizontal levels;
- show daily lows/highs;
- level search period in candles;
- required number of touches;
- touch tolerance in percent;
- level lifetime in hours;
- cross-timeframe levels below the visible section.

The horizontal-level configuration itself is marked Premium, but these labels and the separation of parameters are visible.

### Densities

The visible configuration separates display from filters:

- show densities on the chart;
- show a density widget;
- minimum density volume (the visible field showed **$50K**);
- distance to density in percent;
- density lifetime in the order book, minutes;
- disappearance time, minutes.

The map and its detailed configuration are Premium.

### Trendlines

The visible configuration separates display from parameters:

- show trend levels;
- lookback period in candles;
- source selector, shown as High/Low.

Detailed configuration is Premium.

References: `evidence/07-watchlist-columns.png` through `evidence/11-trendline-settings.png`.

## 5. Formation Browser — what is actually visible

The live Formations navigation opens an access screen. It explains that a separate access code is issued through `@Digash_Formations_bot`; I did not enter a code or attempt to access the paid feed.

The public introduction and demo media nevertheless reveal several concrete UI facts:

- formations are grouped into three trading horizons: **Scalping**, **Medium-term** and **Long-term**;
- filters are compact chips/selectors for exchange, horizon and formation types;
- multiple formation types can be selected at once;
- the demo shows the exchange `Binance Futures`, the `Scalping` horizon and selected chips for Level Breakout, Retest and Structure Break;
- the type selector visibly includes: all types, level fakeout/rejection, consolidation, market structure, trendlines, density rejection and volume spike;
- results are presented as chart-first event cards, with a chart preview, instrument/exchange metadata and an **Open chart** button.

The introduction screen also lists these detector families:

- Level breakout;
- Level rejection / fakeout;
- Level retest;
- Market structure;
- Structure break;
- Density reaction;
- Trend levels;
- Consolidation;
- Volume spike.

This is from a public demo image/video shown inside the introduction, not from the inaccessible live feed. Therefore, the internal detection rules, precise card fields and actual live chart behavior remain unknown.

References: `evidence/12-formations-access-gate.png`, `evidence/13-formations-public-demo.png`.

## 6. Other accessible pages and access boundaries

- **Screener:** the full coin view is marked Premium in the current account.
- **Density Map:** explicitly Premium.
- **Constructor:** explicitly Premium; its intro describes linked chart/navigation/order-book/density/signal widgets and multiple saved workspaces.
- **Alerts:** the basic preferences page is visible (pop-up, sound, voice and Telegram settings), but creating advanced alerts triggers a Premium gate.
- **Listings:** available; page has total / daily / weekly listing counts, search and a table by coin, exchange and listing date.
- **Updates:** available, displayed as editorial update cards.
- **Arbitrage:** separate paid product, not part of the free screener; the visible description mentions cross-exchange futures spreads with commissions, funding and order-book depth.

References: `evidence/14-density-map-paywall.png` through `evidence/20-updates-page.png`.

## 7. Specific FoWi changes recommended

### A. Formation Browser — rebuild before adding more detectors

1. Replace the current oversized summary/statistics-first arrangement with a compact filter bar at the top: exchange, horizon (Scalp / Medium / Long) and multi-select formation chips.
2. Present results as a dense grid/list of chart-first cards. Each card should show one miniature chart, symbol, timeframe/horizon, formation name, direction, detection time and a single **Open chart** action.
3. Remove repeated blocks of verbose descriptions and four large price boxes from every card. Put details in the opened chart view.
4. Keep detector statistics secondary, in a compact section or dedicated tab. Do not let empty statistics cards dominate the page.
5. Never draw every active pivot ray, every clustered level and both trendlines into every formation preview.

### B. Formation detail chart — minimal by default

Default drawing policy by event type:

- **Level Breakout:** one exact broken level ray, a subtle event marker, and the trade plan only if its display is enabled.
- **Retest:** the retested level plus the retest/confirmation marker; no unrelated structure rays.
- **Structure Break:** the broken swing high/low and the immediately relevant prior structural point. Do not render every other pivot.
- **Trendline:** only the trendline involved in the event and the break/rejection marker.
- **Consolidation:** only the range boundaries and breakout marker.
- **Density reaction:** only the relevant density zone and reaction marker.

Add a small optional overlay control with separate toggles for: event geometry, trade plan, nearby structure, all active levels, trendlines, volume and indicators. Default to the event-specific geometry only. Keep the chart itself visually clean; detailed prices can sit in a compact footer/side readout instead of stacking labels on the right price scale.

### C. Main chart workspace

- Make one large chart the default workspace. Keep 2/4-chart grid as an explicit layout choice, not the dominant first impression.
- Keep watchlist narrow and table-like on the right.
- Keep volume attached to the main chart and optional oscillators in separate lower panes.
- Make an indicator catalog searchable and opt-in.
- Add a dedicated manual drawing toolbar; manual drawings must remain separate from auto-generated structure.
- Move columns, filters, levels, densities and trendline controls into distinct tabs in one right-side settings drawer.

### D. Level and trendline engine settings

The current FoWi engine's generic ATR tolerance is not enough as the only exposed control. Give the user separate and understandable settings for lookback bars, pivot confirmation, number of touches, tolerance, lifetime, daily highs/lows and cross-timeframe visibility. Density settings should be separate (minimum notional, distance, order-book residence time, disappearance time) and must only become active when a real data source exists.

## 8. Prioritized implementation order

1. Redesign Formation Browser filters and cards to match the public Digash demo pattern.
2. Refactor formation detail rendering so only the relevant event lines are shown by default; add opt-in overlay toggles.
3. Reduce main workspace visual density and make one chart the default.
4. Add the separate indicator catalog and compact manual drawing toolbar.
5. Split the settings drawer into Columns / Filters / Levels / Densities / Trendlines.
6. Continue detectors and historical testing only after the presentation is stable. Preserve the same detector event model and test outcomes while changing the UI.

## 9. Important constraints and confidence

- No premium account was purchased.
- No access code was entered.
- No premium screen, live detector feed, full screener results, live density map, custom level settings, custom column/filter settings or constructor workflow was bypassed.
- No settings, presets, drawings or alerts were saved/changed in Digash during this audit.
- The Digash app was returned to the original `Монеты` / `BTC.F` / `1m` main chart view after inspection.
- Public demo images establish the broad Formation Browser layout and visible taxonomy, but not the exact live card/overlay rules.
