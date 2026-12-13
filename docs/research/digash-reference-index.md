# Digash research: interface and formation references

Research target: reproduce the observable formation-scanner workflow in FoWi with an original implementation and brand. This document records what is visible in the public videos and installed Digash desktop application; it does **not** claim access to Digash's private source code or exact internal detector formulas.

## Reference sources

| Source | Video | Duration observed | Purpose |
|---|---|---:|---|
| Complete guide 2025 | [СКРИНЕР DIGASH | Полная инструкция 2025](https://www.youtube.com/watch?v=_q7FfV9bIWc) | 72:30 | Workspaces, filters, chart settings, density map, alerts |
| Formation walkthrough | [Как я отбираю ЛУЧШИЕ ФОРМАЦИИ для торговли](https://www.youtube.com/watch?v=MWGTl0QC2y0) | 16:59 | Formation types, cards, structure levels, retest, density reaction, consolidation |
| User-provided trading session | [Я РАЗГОНЯЛ 100$ — 24 часа!](https://www.youtube.com/watch?v=9RqRLD5ruao) | 44:39 | Actual chart usage, trendlines, level context, order book and trade-result visuals |
| Installed desktop application | Local screenshot | 8 Dec 2026 | Current desktop shell, coin list and chart layout |

## Capture method and verification

The selected YouTube frames were opened in a dedicated Chrome window on the Mac and captured from the actual fullscreen player. Every retained video capture was checked before saving:

- YouTube player fullscreen state was `true`.
- Browser tab visibility was `visible`.
- The video stream was 1920×1080 (`hd1080`).
- The player was paused at the requested timestamp.
- The resulting Mac screenshots are 2560×1664 PNGs; compact JPEG previews sit beside them.

This removes the earlier low-resolution/non-fullscreen captures from the reference set. The currently retained set has 20 video frames (17 section-anchor captures plus three cleaner follow-up frames) and one local desktop-app screenshot.

## A. Complete Guide 2025 — interface references

| Time | FoWi evidence file | What is visible / why it matters |
|---:|---|---|
| 00:25 | `evidence/digash-guide-00-main-overview-fullscreen.png` | Main screen and global navigation |
| 04:20 | `evidence/digash-guide-04-chart-grid-fullscreen.png` | Workspace editor; formation mode choices, density/level relation and “show only formations” control |
| 13:10 | `evidence/digash-guide-13-workspace-filters-fullscreen.png` | Workspace filters; volume and BTC-correlation filter ranges with selectable measurement windows |
| 20:45 | `evidence/digash-guide-20-auto-level-settings-fullscreen.png` | Chart workspace grid, per-chart timeframe controls and auto-drawn technical levels |
| 33:00 | `evidence/digash-guide-33-workspaces-fullscreen.png` | Workspace organisation and saved chart layouts |
| 46:00 | `evidence/digash-guide-46-liquidity-map-fullscreen.png` | Circular liquidity/depth map; distance rings and long/short density markers |
| 55:05 | `evidence/digash-guide-55-alerts-fullscreen.png` | Alert settings, Telegram integration, alert categories and individual alert cards |

## B. Formation walkthrough — detector and card references

| Time | FoWi evidence file | What is visible / why it matters |
|---:|---|---|
| 01:39 | `evidence/digash-formations-01-39-market-filters-fullscreen.png` | Exchange/market, period and strategy filters |
| 02:54 | `evidence/digash-formations-02-54-formation-cards-fullscreen.png` | Formation results in a multi-card grid; each card contains a chart, symbol, exchange, timeframe, strategy and explanation |
| 03:35 | `evidence/digash-formations-03-35-structure-levels-fullscreen.png` | A structure-break example with a cascade of three horizontal price levels |
| 08:51 | `evidence/digash-formations-08-51-trend-volume-fullscreen.png` | A trend/level example with a chart and annotated price levels |
| 09:30 | `evidence/digash-formations-09-30-retest-fullscreen.png` | Retest section transition frame (the title overlay is still visible) |
| 09:38 | `evidence/digash-formations-09-38-retest-clean-fullscreen.png` | Cleaner follow-up frame: retest chart/card without the title overlay |
| 12:12 | `evidence/digash-formations-12-12-density-reaction-fullscreen.png` | Density-reaction section transition frame |
| 12:22 | `evidence/digash-formations-12-22-density-clean-fullscreen.png` | Cleaner Telegram-style density messages with exchange, symbol, size, distance, side/strength and lifetime context |
| 13:19 | `evidence/digash-formations-13-19-consolidation-fullscreen.png` | Consolidation section transition frame |
| 13:27 | `evidence/digash-formations-13-27-consolidation-clean-fullscreen.png` | Clean chart showing an impulse, sharp reaction and a compact consolidation range box |

## C. User-provided trading video — actual chart context

| Time | FoWi evidence file | What is visible / why it matters |
|---:|---|---|
| 07:00 | `evidence/digash-original-07m-fullscreen.png` | Multiple order-book/depth panels alongside a chart with a descending trendline |
| 20:00 | `evidence/digash-original-20m-fullscreen.png` | ACE/EPIC-style chart: descending trendline, horizontal support levels, volume histogram and market-stat panel |
| 40:00 | `evidence/digash-original-40m-fullscreen.png` | Trade-result presentation: entry/exit markers, price levels and PnL labels |

The 00:00 introduction and sampled unrelated interludes were intentionally excluded from the final reference set.

## D. Installed desktop app

`evidence/digash-desktop-app-current.png` is a direct screenshot of the installed Mac application on 8 Dec 2026. It shows the top navigation, main chart with horizontal levels and RSI, and a right-side coin table with 24h volume, price change and volatility.

## Observable application structure

### Global navigation

The interface exposes dedicated sections for Screener, Coins, Liquidity Map, Alerts, Psychology, Premium, Listings, Formations, Arbitrage, Updates and Desktop. FoWi should use a similarly shallow navigation hierarchy, but with FoWi branding and a responsive layout.

### Screener / workspaces

A workspace can contain several synchronized chart tiles (the guide shows a three-column grid), saved filters and sorting. The editor uses separate areas for:

- General/start settings
- Formation selection
- Filters
- Sorting
- Chart configuration
- Indicators

The formation selector visibly includes: no formations, horizontal level with confirmed density, active coins, coins with densities, horizontal levels and trend levels. It also exposes a density-to-level placement condition, a distance percentage, and a “show only formations” option.

### Formation browser

The Formation section has filters for exchange, time period, strategy and formation type. Visible formation types include level breakout, consolidation, structure break and trendlines. Results are chart-first cards rather than plain text rows. Cards show the symbol, exchange, timeframe, strategy, formation name, relevant levels/range, short explanation and an “open chart” action. There is also a Telegram-integration entry point.

### Formation chart / snapshot

Opening a result should restore the **original detection context**: symbol, exchange, timeframe, formation boundaries, horizontal levels, trendline, range box, density context and detection timestamp. Recomputing a fresh chart from current market data must not silently replace the source snapshot used for the alert.

### Density map

The map uses concentric distance rings and distinct long/short density markers. Visible context includes liquidation/density size, distance from spread, density side and time/age. In FoWi, the map should support filtering and opening a symbol's chart from a marker.

### Alerts and Telegram

The alert page supports sound notifications and Telegram notifications, a Telegram chat connection, alert-type filters, and editable/pause/delete controls on individual alert cards. Visible categories include new limit orders, price changes, BTC correlation, volatility, volume spikes and listings. Formation messages also appear as a separate feed with mini-chart and formation details.

## FoWi implementation implications

1. Keep the **detector**, **chart annotation snapshot**, **result card**, **notification** and **outcome tracker** as separate entities connected by a stable event ID.
2. Build the Formation browser and the chart/detail view around the same persisted `FormationEvent` so opening a card always reconstructs the original lines/levels.
3. Share structural-level and trendline primitives between all detectors rather than implementing a separate drawing engine per formation.
4. Store exchange, market type, symbol, timeframe, strategy, detector version, detection time, boundaries, levels, context metrics, screenshot/serialized chart state, and lifecycle status on every event.
5. Track subsequent outcomes (invalidated, target reached, timed out) to calculate detector-level hit rates and avoid evaluating only visually attractive examples.
6. Treat stop clusters as **inferred liquidity zones**. Public order books do not reveal every participant's stop orders; do not label inferred zones as confirmed hidden stops.

## Scope and implementation boundary

FoWi will reproduce the user-visible workflow, interaction patterns and chart annotations using independently written, testable algorithms. It will not copy Digash's private code, assets or branding, and it will not claim to know undisclosed threshold formulas. Where the source only shows an output, FoWi's initial rule will be documented as an explicit hypothesis and then tuned against historical data.


## E. First structured labelled reference set — 14 Dec 2026

The first six manually transcribed public-video references are now stored in `digash-reference-examples-v1.json`, with the companion human-readable review in `digash-reference-examples-v1.md` and a set schema in `digash-reference-examples-v1.schema.json`.

The set currently contains two Structure Break cards (KAIAUSDT 5m and ZKCUSDT 1m), one Level Retest chart (KAIUSDT 5m), one Consolidation chart (PIPPINUSDT 1m), and two pre-touch density-wall watch messages (1000PEPEUSDT Futures and ZECUSDT Spot). Source screenshots remain in `evidence/`.

Important: these are visual references, not raw OHLCV or event payloads. Exact event timestamps and trade outcomes are not exposed. The density messages are watch candidates, not confirmed bounces. The ZKC level transcription is partly occluded and flagged for manual review. Do not use this set to claim precision/recall or detector parity.
