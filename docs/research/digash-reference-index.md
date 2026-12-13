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
## Additional official strategy-video leads — 14 December 2026

The official Digash Telegram channel links four more focused strategy videos:

| Strategy | Video | What the channel says it covers | Research use |
|---|---|---|---|
| Level retest | https://youtu.be/B-pM6EURHL0 | Formation variants, entry points, stops and targets. | Extract distinct retest entry/confirmation variants; don't infer exact candle thresholds from the title. |
| Structure break | https://youtu.be/qG0xxQQ6Zcc | Formation appearance, entry, stop, target and position management. | Separate the formation trigger from the later trade-management plan. |
| Density bounce | https://youtu.be/fDetgd02llA | How to find setups, entry, stop, target and trade management. | Capture L2 wall lifecycle and distinguish a wall watch from a confirmed bounce. |
| Volume splash / active-coin selection | https://youtu.be/gZqCgTU7aRg | Finding active coins where volume and money are increasing. | Treat as a possible market-activity filter; do not assume it is a trade-entry signal. |

The official channel's related product update says volume-spike sorting/alerts can be configured from 5 minutes to 24 hours, with a spike multiplier filter and a price-change filter for direction. That is public evidence about the screener's activity filter and alert UX; it does **not** disclose the private Formation detector's exact multiplier or baseline. See the channel's post at https://t.me/s/DigashLive?before=72.

These links were verified from Digash's own Telegram channel. YouTube exposed Russian automatic-caption tracks for the videos, but direct timed-text retrieval returned empty bodies in this session; no transcript-derived technical rule is claimed here. The next visual/transcript pass should inspect these four videos and timestamp any concrete examples, entry/stop/target drawings and explicit invalidation statements.


## F. Public breakout alerts and chronological selector validation — 14 Dec 2026

A wider scrape of the free public channel now contains 231 unique level-break alert posts across two non-overlapping post-ID/time windows:

- Discovery window: 117 alerts, 4 Dec 2026 20:05 UTC through 13 Dec 2026 15:14 UTC.
- Earlier chronological holdout: 114 alerts, 25 Nov 2026 21:33 UTC through 4 Dec 2026 07:25 UTC.

The discovery and holdout sets have different post IDs. All 114 holdout events have exact-date Binance Vision USD-M archives plus preceding continuous candle history. In the discovery sample, seven alerts remain unavailable/stale and two SOL alerts conflict with FoWi's current symbol exclusion policy.

The chart-level generator reproduces published level prices with 207/218 individual levels within 25 bps in the discovery set and 225/231 in the earlier holdout. This is chart-geometry matching, not private detector parity.

A separate experimental selector uses 400 completed bars, a minimum pivot age of 60 minutes and nearest-two selection. It matches the published pair within 25 bps:
- Discovery: 81/95 eligible 1m/5m alerts (1m 69/78, 5m 12/17).
- Earlier holdout: 86/97 (1m 72/82, 5m 14/15).

The selector hypothesis is documented in `digash-formation-level-selector-hypothesis-2026-12-14.md` and implemented separately in `src/lib/digashFormationLevelSelector.ts`. It has not been wired into the production detector. The current detector, chart renderer and ATR engine remain unchanged.


## G. Price-to-level distance in volatility units — 14 Dec 2026

The public breakout audit now calculates Wilder ATR(14) from completed historical candles only. Distance from the previous completed close to the nearest published level was normalized by ATR:

- Discovery median: 1m 2.13 ATR (n=78), 5m 2.02 ATR (n=17), 15m 2.29 ATR (n=10).
- Earlier holdout median: 1m 1.90 ATR (n=82), 5m 1.66 ATR (n=15), 15m 2.52 ATR (n=12).
- A 2.5-ATR cap covers about 65–71% of 1m alerts and 65–73% of 5m alerts across the two samples. The 15m spread is wider and its sample remains small.

This is descriptive evidence that level distance is more comparable in volatility units than as a fixed price percentage. It is **not** evidence that Digash uses a 2.5-ATR threshold: the cap misses roughly one-third of 1m/5m public alerts, and Telegram time may lag the actual internal trigger. No distance gate has been added to the selector or production detector.


## H. Level-break lifecycle — official tutorials and historical follow-up (14 Dec 2026)

Three official Digash training videos were reviewed with Russian auto-captions:

- `LrktB-HyfDA` (https://youtu.be/LrktB-HyfDA): 00:55–01:44 describes three breakout trading modes; 01:46–02:01 states the impulse entry is the first-level crossing; 02:01–02:35 describes entering the first level and riding the cascade.
- `DfO9TygCTnc` (https://youtu.be/DfO9TygCTnc): 00:36–01:18 repeats the three modes; 05:14–05:20 describes a user-configured approach notification before the trader takes the impulse.
- `DZ9yhZfBa_4` (https://youtu.be/DZ9yhZfBa_4): 02:39–03:10 describes entry at/just before stops activate on the crossing; 04:35–04:46 describes exiting after the final levels are crossed and resistance appears.

The V2 historical lifecycle audit now separately records first near/far wick, far-level close, two/three consecutive far closes, same-bar near-wick rejection, retest back inside the band, and a full reclaim to the original side. At the one-hour horizon, among 1m alerts with two consecutive far closes, the first subsequent return was:
- Discovery: held beyond 8/29; returned inside the band 13/29; returned to the original side 8/29.
- Earlier holdout: held beyond 13/32; returned inside 12/32; returned to the original side 7/32.

The historical sample does not establish a universal Formation alert TTL. Do not confuse the tutorial's order-book density lifetime or visible level lifetime settings with the lifecycle of the public Formation alert.

Research-only state evaluator: `src/lib/digashLevelBreakoutLifecycle.ts`; smoke test: `scripts/digash-level-breakout-lifecycle-smoke.ts`; full spec: `digash-breakout-lifecycle-spec-2026-12-14.md`; V2 analysis: `digash-public-breakout-lifecycle-v2-2026-12-14.md`. This model is not connected to the production scanner.


## 10. Level Retest + Level Fakeout lifecycle — 14 December 2026

The next research phase separates the two catalogue labels from the preceding multi-level breakout lifecycle.

**Level Retest:** a confirmed break is already in place; price holds on the new side, returns to the broken level for the first meaningful touch, and the level holds in its new role. The official dedicated video is https://youtu.be/B-pM6EURHL0; the official channel says it covers variants, entries, stops and targets (https://t.me/s/DigashLive?before=76). The reviewed material distinguishes limit-at-level, rejection-candle, order-flow and micro-range entry styles. These are alternatives, not four mandatory confirmations. The KAIUSDT 5m chart at 09:38 in the formation walkthrough is retained as a labelled visual example, but exact OHLC event timing is unavailable.

**Level Fakeout / Закол:** price sweeps beyond an established level and reclaims the original side. Same-candle sweep/reclaim and delayed reclaim are separate timing patterns. A sweep without reclaim remains only a candidate. The official Digash channel links a dedicated video about trading level sweeps/заколы (https://youtu.be/QLysW0EsKmg; https://t.me/s/DigashLive?before=39). No public evidence establishes a universal wick ratio, penetration threshold or detector TTL.

Do not conflate standalone Level Retest with the `retesting` state in the previous multi-level breakout lifecycle: one is a separate trade formation after an established break; the other is a lifecycle observation after price returns inside a published breakout band.

New isolated evaluators and tests:
- `src/lib/digashRetestFakeoutLifecycle.ts`
- `scripts/digash-retest-fakeout-lifecycle-smoke.ts`
- `docs/research/digash-retest-fakeout-lifecycle-spec-2026-12-14.md`

The evaluators are research-only and are not connected to the production scanner. Existing `detectRetest` and `detectLevelFakeout` remain unchanged pending timestamp-aligned labelled examples and chronological holdout validation. In particular, the current production fakeout detector models same-candle reclaim; the research evaluator also models delayed reclaim. Existing production retest thresholds and its 20-bar search window remain FoWi hypotheses, not claimed Digash settings.


## 11. Level Bounce lifecycle — 14 December 2026

The official Digash video [Как торговать отскоки от уровней](https://youtu.be/x4AFfrvjjjM) covers the visible variants and execution workflow (official announcement: https://t.me/s/DigashLive?before=67). Russian auto-captions were reviewed at 00:44–10:07.

Key observations:
- Three contexts are demonstrated: horizontal level, swing high/low, and level with a density located at it.
- Both a two-touch horizontal level and a single swing extreme are shown as possible references. Repeated touches can build liquidity behind a level; the narrator says single highs/lows can sometimes be preferable. Touch count is context, not a hard minimum.
- A wall aligned with the level can support a direct-bounce thesis. A wall behind the level may instead require a sweep/закол interpretation.
- Entry can be pre-touch, limit-at-level, or after a reaction; the video shows both fast approach and slower approach with a pause/turn. These are execution variants, not mandatory conditions.
- A target is often the next opposing structural level. When price reaches that area rapidly and activity fades, the trader exits rather than forcing the full target.
- Sample settings (period 20, touch configuration, $200k/$400k wall examples, 5% distance and 5-minute wall life) are context-specific presets, not recovered private detector thresholds.

A new isolated lifecycle model was added in `src/lib/digashLevelBounceLifecycle.ts`, with synthetic tests in `scripts/digash-level-bounce-lifecycle-smoke.ts` and the detailed research spec `digash-level-bounce-lifecycle-spec-2026-12-14.md`.

States: `watching → approaching → touched → confirmed`, with `failed` and explicit optional `expired` branches. The evaluator preserves one-touch vs multi-touch context and density alignment (on-level / nearby / behind-level). A wall behind the level is flagged for possible sweep review, not silently counted as clean confluence.

The model also records optional post-confirmation cues for an opposing-level approach and fading activity; these request an exit review but never auto-close a trade. An explicit `asOf` timestamp prevents future/unfinished candles from entering point-in-time replay. The model is research-only. The existing production `detectLevelBounce`, ATR, structure engine, UI and event schema remain unchanged. No historical precision/recall or profitability claim is made because the public examples do not expose timestamp-aligned alert payloads and historical order-book snapshots.


## 12. Trendline bounce lifecycle — 14 December 2026

The official Digash channel announced a dedicated video about bouncing from inclined lines and pre-positioning from them ahead of a horizontal-level breakout: https://t.me/s/DigashLive?before=58 and https://youtu.be/8F90ETDB0hA.

A third-party VideoHighlight page provides a timestamped AI summary of the video (the page itself warns AI summaries may contain inaccuracies): https://videohighlight.com/v/8F90ETDB0hA. That summary reports a CHZ example with two initial slope contacts and an entry after the third contact plus a strong directional candle, targets at nearby liquidity/long-side levels, and a trade exit after a round-number area showed a pullback/weakening. This is treated as an example to verify, not a universal detector rule.

Digash's official update describes a trendline source selector: High/Low searches wick extrema; Close searches candle closing values, which changes how wick pokes are represented. It also exposes a trendline period setting (official channel post: https://t.me/s/DigashLive?before=18 and follow-up explanation https://t.me/s/DigashLive?before=31).

FoWi audit:
- The chart renderer uses `calculateDigashTrendLines`, which builds a line from three ordered, confirmed pivots and validates the whole wick path.
- Chart UI currently exposes period/history controls and High/Low source; Open/Close remains disabled as “soon”.
- Production `detectTrendlineReaction` hardcodes a 400-bar history and period 20, independently of chart controls, then waits for a new reaction candle after the three-pivot line is available.
- The CHZ example summary instead describes two initial contacts and a third-contact entry. This potential touch-count/latency mismatch needs point-in-time examples before any production change.

Added isolated evaluator `src/lib/digashTrendlineBounceLifecycle.ts`, tests `scripts/digash-trendline-bounce-lifecycle-smoke.ts` and spec `digash-trendline-bounce-lifecycle-spec-2026-12-14.md`. It begins from two confirmed anchors and tests a third contact; it records direct bounce separately from pre-positioning for a later horizontal breakout. It preserves anchor source metadata, rejects future/unconfirmed anchors, and uses explicit optional expiry/no-lookahead `asOf`.

This model is research-only. The existing chart builder, production `detectTrendlineReaction`, ATR, event schema and UI remain unchanged. The CHZ touch sequence is not yet independently verified from the original caption stream, and no precision or profitability claim is made.


## 13. Trendline break lifecycle — 14 December 2026

The public Digash channel confirms a dedicated `Трендовые уровни` formation/sort and a separate horizontal-level breakout hint feature, but the reviewed posts do not disclose the exact private trigger for breaking an inclined line:
- https://t.me/s/DigashLive?before=100
- https://t.me/s/DigashLive?before=87
- https://t.me/s/DigashLive?before=124

The public catalogue lists level breakout, level fakeout/закол, retest, trendline levels and structure break as distinct categories. The official trendline strategy clip reviewed in the previous phase focuses on bouncing from inclined lines and pre-positioning for a later horizontal breakout; it does not establish a universal trendline-break confirmation rule.

FoWi production currently draws three-pivot lines and has a trendline-reaction/bounce detector, but no dedicated trendline-break lifecycle detector. Horizontal-level breakout/fakeout/retest events are not substitutes for diagonal-line breaks.

Added isolated evaluator `src/lib/digashTrendlineBreakLifecycle.ts` and tests `scripts/digash-trendline-break-lifecycle-smoke.ts`. It distinguishes wick-pierce, first close candidate, optional later follow-through, accepted break, post-break retest, and reclaim/failure. Both first-close and follow-through confirmation modes are explicit test variants, not claimed Digash rules. Tolerances, optional body filter and expiry are caller-supplied; no arbitrary defaults or universal TTL are assumed.

The model requires three confirmed anchors, validates their chronology and line geometry, filters future/unclosed candles by `asOf`, and keeps diagonal break, horizontal breakout and line retest as separate events. It remains research-only; production scanner, chart builder, detector, ATR, UI and schema are unchanged. No historical precision or profitability claim is made. Full spec: `digash-trendline-break-lifecycle-spec-2026-12-14.md`.
