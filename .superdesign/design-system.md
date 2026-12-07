# FoWi design system — research baseline

## Product context

FoWi is a desktop-first cryptocurrency market-formation scanner and chart workspace. Its primary users monitor many symbols and timeframes, configure workspaces, inspect formation cards, open the exact chart context behind a detection, and route alerts into Telegram/Desktop notifications.

## Visual direction

Use a dense, calm, professional trading-terminal interface. Prioritise chart area, scan speed, readable levels and compact metadata. Avoid marketing-page layouts, oversized hero sections, decorative gradients and excessive card padding. The Digash screenshots are layout/interaction references only; FoWi must use original branding, icons and copy.

## Color tokens

These are approximate starting tokens extracted from the public Digash site and observed screenshots. Adjust for FoWi contrast/accessibility after the first real UI prototype.

- Page: `#08080A`
- Main surface: `#14141D`
- Elevated surface: `#1F1F28`
- Border: `#292A32`
- Primary text: `#F3F3F3`
- Secondary text: `#9FA1A4`
- Purple interaction accent: `#937BEE`
- Positive / long: `#46B888`
- Negative / short: `#DB5F72`
- Exchange/attention accent: `#F0B90B`
- Info / selection: `#4C8BF5`

## Typography and density

- Primary font: Inter, with system sans-serif fallbacks.
- Base UI text: 12–14 px for tables, filters and chart metadata; 14–15 px for standard controls.
- Use tabular numerals for price, volume, percentage, timestamp and PnL fields.
- Typical compact radii: 4, 6, 8 and 10 px. Use tight 6–12 px internal gaps for tool panels.

## Application shell

- A single compact top navigation for Screener, Coins, Formations, Liquidity Map, Alerts, Psychology/Analytics, Listings and Desktop/Workspace.
- Main screener supports saved workspaces and a configurable chart grid (1, 2, 3 or more tiles, constrained by screen size).
- Right/secondary panels may show a sortable coin table; left/secondary panels may show formation feed or watchlists.
- Workspace editor has separate sections for general settings, formation selection, filters, sorting, chart settings and indicators.

## Formation browser

- Top row: exchange, market/period, strategy and formation-type filters.
- Results: compact chart-first cards with exchange/symbol/timeframe, strategy, detector title, relevant levels/range, short explanation and an open-chart action.
- Support grid/list density modes and sorting by recency, liquidity, volume, volatility and detector score.

## Charts and annotations

- Near-black plot background with low-contrast grid, red/green candles and a restrained volume histogram.
- Horizontal levels are thin and labelled at the right edge; trendlines use clear endpoints/angles; consolidation uses a subtle bounded rectangle.
- Preserve source annotations in an immutable formation snapshot. Opening a result must reconstruct the original level/line/zone state, not recalculate it silently from new market data.
- Keep labels concise; no large badges over candles or distracting on-chart prose.

## Liquidity and alerts

- Liquidity map has a separate full-page mode with distance rings and distinct bid/ask or long/short markers; expose size, distance, persistence and exchange/source in hover or detail panels.
- Alert settings include sound and Telegram connection, event categories, destination/chat and pause/edit/delete controls.
- Formation alerts include compact chart preview, detector, exchange, symbol, timeframe, detection time and relevant price levels.

## Interaction principles

- Filters are persistent per workspace and can be saved as named presets.
- Card click opens the associated immutable event/chart context.
- All major tables support sorting and search; all detection types can be individually enabled/disabled.
- Provide clear freshness, stale-data and invalidation states.
