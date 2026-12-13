# Digash formation inventory and independent FoWi specification

**Research date:** 13 December 2026
**Target:** independently reproduce observable formation behaviour, not Digash's private source or protected backend.
**Status:** inventory v1; rules below are FoWi hypotheses unless explicitly marked as publicly observable.

## Executive summary

There are two public taxonomies, not one:

1. The current Digash landing page lists 13 type keys: `Breakout`, `LimitOrderBounce`, `StructureBreak`, `MarketStructure`, `TrendLine`, `LevelBounce`, `LevelBreak`, `LevelRetest`, `Impulse`, `VolumeSplash`, `SmartMoney`, `FallingKnife`, `Consolidation`.
2. An earlier official Telegram announcement lists ten strategy labels: level breakout, level bounce, level fakeout, level retest, market structure, structure break, density bounce, trendline levels, consolidation/protorgovka and volume splash.

These lists overlap but are not proven to be one-to-one aliases. Product labels, strategy labels and internal detector IDs must remain separate fields in FoWi.

The installed Digash client's Formation Browser is a backend-fed feature. The current account's normal request received `403 PREMIUM_REQUIRED`; no formation payloads or server-side detector formulas were obtained. The client exposes the type names, card fields and chart-annotation payload shape, not the actual detector rules.

## 1. Catalog inventory and evidence confidence

Confidence labels:
- **Public label:** name appears in Digash's public product/announcement material.
- **Visual example:** a public video/screenshot demonstrates at least part of the setup.
- **Rule hypothesis:** a reasonable independent mathematical definition, not a claim about Digash's private threshold.
- **Unverified:** no adequate public example/rule yet.

| Digash public type key | Public/legacy wording | FoWi current mapping | Evidence / gap |
|---|---|---|---|
| `LevelBreak` | Пробой уровня | `Level breakout` | Public label. Exact level construction, buffer and whether alert is pre-break or post-close are unknown. |
| `Breakout` | Вероятный аналог «закола уровня» / ложного пробоя | `Level fakeout` (mapping hypothesis) | Public label + legacy «закол». Exact semantics need a clean example; do not assume alias is confirmed. |
| `LevelBounce` | Отскок от уровня | `Level bounce` | Public label. Public video shows level-based chart context; exact wick/close thresholds unknown. |
| `LevelRetest` | Ретест уровня | `Retest` | Public label and video chapter/example. Need exact first-retest and invalidation semantics. |
| `StructureBreak` | Слом структуры | `Structure break` | Public label. Sequence requirements and swing definition unknown. |
| `MarketStructure` | Структура рынка | `Market structure` | Public label. HH/HL, LH/LL interpretation is a FoWi model, not confirmed private logic. |
| `TrendLine` | Трендовые уровни | `Trendline` | Public label and chart example. Anchor selection, minimum touches and pierce tolerance unknown. |
| `Consolidation` | Проторговка | `Consolidation` | Public label and a clean visual example showing impulse followed by compact range. |
| `VolumeSplash` | Всплеск объёмов | `Volume splash` | Public label. Baseline, threshold and whether volume must be paired with price response unknown. |
| `LimitOrderBounce` | Лимитный отскок / отскок от лимитной плотности | `Limit order bounce` | Public label. Requires point-in-time order-book observations; wall persistence and cancellation handling matter. |
| `FallingKnife` | Ножи / ловля ножей | `Falling knife` | Public label; Digash has a public tutorial on the strategy. Need exact impulse, liquidity, wall and reversal conditions. |
| `Impulse` | Импульс | `Impulse` | Public label. Exact definition and whether it is a standalone setup or context alert are unknown. |
| `SmartMoney` | Smart Money | **Not implemented as a dedicated detector** | Public label only. Too ambiguous to implement honestly without examples/rules. |

### Legacy strategy taxonomy

The earlier Telegram list contains ten names: level breakout, level bounce, level fakeout, level retest, market structure, structure break, density bounce, trendline levels, protorgovka and volume splash. FoWi's `Density reaction` is retained as a separate legacy-compatible category even though it is not one of the 13 current landing-page type keys.

### Public visual evidence already indexed in this repository

See `docs/research/digash-reference-index.md`:
- Formation walkthrough: cards and filters around 01:39–02:54.
- Structure-break level cascade around 03:35.
- Trend/level example around 08:51.
- Retest example around 09:38.
- Density reaction message examples around 12:22.
- Consolidation range example around 13:27.
- Complete 2025 guide and user-provided trading session for chart/workspace context.

These captures support the visible workflow and broad pattern classes. They do not reveal hidden numeric thresholds.

## 2. Common mathematical vocabulary

All FoWi detectors must consume point-in-time data only.

For candle (i):
- (O_i,H_i,L_i,C_i,V_i,Q_i,N_i): open, high, low, close, base volume, quote volume and trade count.
- (ATR_n(i)): ATR computed only from candles available by time (i).
- Candle body ratio: (B_i=|C_i-O_i|/\max(H_i-L_i,\epsilon)).
- Close location: (CL_i=(C_i-L_i)/\max(H_i-L_i,\epsilon)).
- Quote-volume expansion: (VR_i=Q_i/\operatorname{mean}(Q_{i-n},...,Q_{i-1})).
- Taker delta proxy, when available: (D_i=(2Q^{buy}_i-Q_i)/Q_i). This is a candle aggregate, not tick-level aggressor reconstruction.
- A price zone around level (P): ([P-w,P+w]), where (w=\max(k_{ATR}\cdot ATR, k_{tick}\cdot tickSize, k_{pct}\cdot P)).

Every event must persist:
- candidate time, confirmation time, publication time and resolution time separately;
- detector ID and semantic version;
- symbol, venue/market, timeframe and data source;
- exact source candles and point-in-time structural snapshot;
- setup geometry (levels, trendline anchors, range boundaries, order-book observations);
- explicit invalidation and expiry;
- whether it is context-only or a trade candidate.

A detector must never use a future candle to choose a pivot, level, target or score at the historical decision time.

## 3. Independent FoWi rule specifications

The rules in this section are proposed FoWi baselines. They are not asserted to be Digash's private algorithms. Thresholds are starting parameters for later calibration, not immutable truths.

### 3.1 LevelBreak — level breakout

**Geometry:** identify a pre-existing support/resistance level (P) using only bars before the trigger candle. Require a confirmed swing or multi-touch structural level.
**Candidate:** price approaches (P) from the expected side; optionally emit a separate pre-break watch state.
**Confirmation:** a closed candle crosses the level by a volatility/tick buffer and closes on the far side. A stronger version also requires body ratio, close location and participation expansion.
**Invalidation:** price closes back through the level before a successful continuation, or the setup expires after a bounded number of bars.
**Filters:** minimum turnover/trade activity; avoid chasing when distance from the level exceeds a maximum ATR fraction; reject if the next opposing level leaves insufficient reward space.
**Critical semantic split:** `approaching`, `wick_crossed`, `close_confirmed` and `retest_confirmed` are distinct states. FoWi's current `Level breakout` path is a pre-breakout watch on a forming candle; it must not be scored as an already confirmed breakout.

### 3.2 Breakout — probable level fakeout / sweep (mapping hypothesis)

**Geometry:** a known support/resistance zone (P\pm w).
**Candidate:** wick trades beyond the zone by at least a minimum penetration, but the candle closes back inside or across the level.
**Confirmation:** close reclaim plus rejection wick/body evidence; optionally require next-bar hold/reclaim for a stricter variant.
**Invalidation:** subsequent close accepts beyond the swept extreme/zone, or the setup expires without follow-through.
**Filters:** exclude tiny penetrations within tick noise; compare wick size with ATR; require meaningful liquidity/turnover.
**Unknown:** the public label `Breakout` may mean something other than «закол». Keep the alias provisional until a Digash card or video clearly ties the name to the setup.

### 3.3 LevelBounce — level bounce

**Geometry:** a pre-existing horizontal level/zone, not a level created by the reaction candle itself.
**Candidate:** candle range intersects the zone.
**Confirmation:** close exits the zone in the rejection direction; rejection wick and close location must support the direction.
**Invalidation:** close through the opposite edge of the zone or through the reaction wick plus buffer.
**Filters:** require level freshness/strength, sufficient distance to the next opposing level and no immediate conflicting structure.
**Variants to test separately:** first touch, repeated touch, support/resistance flip, and bounce with a visible depth wall.

### 3.4 LevelRetest — retest after breakout

**Geometry:** level (P) was broken and confirmed using only prior data.
**Candidate:** price returns to (P\pm w) from the new side.
**Confirmation:** the first eligible return closes with rejection back in the breakout direction. The close must not have accepted back through the level between break and retest.
**Invalidation:** close back through the level, breach of the retest swing extreme, or expiry.
**Filters:** only first retest by default; track later retests as a separate class; require minimum breakout displacement and a maximum delay from breakout.
**Entry variants:** limit touch, rejection-candle close and micro-range break must be separate labels. Do not combine their statistics.

### 3.5 StructureBreak — break of market structure / shift

**Geometry:** confirmed swing sequence with an established directional progression and a countertrend corrective leg.
**Bullish candidate:** prior bearish correction has a lower-high/lower-low sequence; close breaks the last meaningful corrective swing high.
**Bearish candidate:** prior bullish correction has a higher-high/higher-low sequence; close breaks the last meaningful corrective swing low.
**Confirmation:** close beyond the swing by a volatility buffer; optional retest is a separate event.
**Invalidation:** close beyond the corrective base in the wrong direction or expiry.
**Filters:** minimum swing separation and displacement; avoid treating every minor pivot as a structural swing.
**Open questions:** exact Digash swing hierarchy, required prior trend length and whether it uses close or wick breaks.

### 3.6 MarketStructure — market state

**Geometry:** at least two confirmed swing highs and two confirmed swing lows.
**Bullish state:** latest high and latest low both exceed their preceding counterparts by a noise tolerance.
**Bearish state:** latest high and latest low both fall below preceding counterparts by a noise tolerance.
**Otherwise:** range/mixed/insufficient.
**Lifecycle:** state changes only when a newly confirmed swing changes the classification. This is context, not a standalone entry.
**Filters:** swing spacing, ATR-scaled noise threshold and timeframe-specific pivot radius.
**No look-ahead:** pivot becomes available only after its right-side confirmation bars close.

### 3.7 TrendLine — trendline level/reaction

**Geometry:** fit a line through at least three confirmed same-side pivots. Support requires rising lows; resistance requires falling highs.
**Candidate:** price approaches/intersects the projected line within an ATR/percentage tolerance.
**Confirmation:** closed candle rejects the line in its expected direction. A line break is a separate event, not a bounce.
**Invalidation:** candle wick/close pierces the line beyond the configured tolerance, or the line expires.
**Filters:** anchor spacing, middle-pivot fit error, total path-pierce test, minimum line age and confluence with horizontal structure.
**Reference:** the Digash *local chart drawing* trendline algorithm recovered from the client uses three same-side pivots and timeframe-specific tolerances. That is evidence about chart overlays only, not proof of the Formation Browser's TrendLine detector.

### 3.8 Consolidation — protorgovka/range

**Geometry:** rolling range ([min(L),max(H)]) over (N) closed bars. Normalize width by ATR.
**Candidate:** range width contracts and recent volume/true range falls versus an earlier baseline; preceding impulse may be stored as context.
**Confirmation:** close beyond range boundary by a buffer with directional body/close location and expanding activity.
**Invalidation:** price returns and accepts inside the range before follow-through, or range ages out.
**Filters:** minimum range duration, maximum ATR width, minimum pre-range impulse and minimum breakout activity.
**Separate outcomes:** upside and downside breakout; failed breakout; range rotation. Do not count them as one label.

### 3.9 Density bounce — legacy category / FoWi Density reaction

**Geometry:** visible bid/ask wall from a timestamped order-book feed, optionally aligned with a pre-existing structural level.
**Candidate:** wall persists for a minimum local observation duration and lies within a volatility-aware distance.
**Confirmation:** price touches the wall/zone and rejects away from it.
**Invalidation:** wall disappears before touch, price accepts through it, or the observation expires.
**Filters:** notional scaled to turnover and recent traded volume; distance; spread; wall persistence; repeated snapshot presence; price/level confluence.
**Data caveat:** Binance partial depth is not the full order book. Local first-seen age is not exchange queue age. A visible wall can be cancelled and does not prove stops or passive fill.

### 3.10 VolumeSplash — volume spike

**Geometry:** latest closed candle's quote volume compared with a trailing baseline that excludes the current candle.
**Candidate:** (VR_i\geq r_{min}), with sufficient absolute liquidity.
**Classification:** price expansion in the same candle, or high volume with limited displacement (possible absorption/auction) must be different subtypes.
**Invalidation/expiry:** context alert expires after a small fixed number of bars; it is not a directional trade unless another detector confirms.
**Filters:** minimum quote turnover, baseline length, session/timeframe normalization and robust median option to reduce outlier sensitivity.
**Public gap:** exact Digash multiplier and baseline length are not known.

### 3.11 LimitOrderBounce — pre-touch limit-order setup

**Geometry:** persistent bid/ask wall ahead of current price, preferably aligned with a structural level.
**Candidate:** wall remains ahead and within configured distance; no touch has yet occurred.
**Confirmation:** this category should remain a watch alert until a later touch/rejection. The subsequent reaction is a separate density-bounce event.
**Invalidation:** wall cancellation/disappearance, price trades through it, or expiry.
**Filters:** local observed persistence, notional relative to turnover, spread, distance, level alignment and wall stability across snapshots.
**Execution rule:** FoWi must not infer that a limit order was filled or that queue priority was obtained.

### 3.12 FallingKnife — catching a fast move reversal

**Geometry:** unusually fast one-sided displacement over a short rolling window, measured in percent and ATR, with sufficient contract liquidity.
**Candidate:** price is extended after a pump/dump; an opposing wall or structural zone is near the extreme.
**Confirmation:** closed reversal candle plus follow-through/flow confirmation.
**Invalidation:** new extreme beyond the impulse high/low plus buffer, wall cancellation before reaction, or expiry.
**Filters:** strict timeframe and liquidity constraints, displacement threshold, spread, wall persistence and no blind countertrend entry.
**Data requirement:** historical OHLCV alone is insufficient to validate the wall component. Capture point-in-time L2 snapshots or label candle-only variant separately.

### 3.13 Impulse — momentum context

**Geometry:** aligned displacement across a short bar window, normalized by ATR and accompanied by expanding activity.
**Candidate:** price/trade activity crosses a configurable threshold.
**Confirmation:** a second phase of continuation or a controlled pause may qualify; chasing the initial impulse candle is not the intended setup.
**Invalidation:** impulse retraces beyond a defined fraction or loses its structural base.
**Filters:** turnover, trade count, spread, ATR, relative volume and timeframe.
**Unknown:** whether Digash's Impulse is a standalone strategy, an active-coin filter or a context alert.

### 3.14 SmartMoney — unresolved

Do not ship a detector under this label yet. “Smart Money” can refer to materially different concepts (liquidity sweep, displacement, order block, fair-value gap, accumulation/distribution, or combinations). Without a specific public Digash example and observable event geometry, any implementation would be invented. First collect at least three labelled examples and identify what exact chart objects and lifecycle transitions are shown.

## 4. Current FoWi implementation mapping

The repository's current `FormationKind` and detector module already include:
- Level breakout
- Level bounce
- Level fakeout
- Retest
- Structure break
- Market structure
- Trendline
- Consolidation
- Density reaction
- Volume splash
- Limit order bounce
- Falling knife
- Impulse

This is broad category coverage, not evidence of parity. In particular:
- `SmartMoney` is not a dedicated detector.
- `Breakout` → `Level fakeout` is only a mapping hypothesis.
- `Density reaction` is a legacy ten-strategy category, not a current landing-page type key.
- The current `Level breakout` live path is a pre-breakout watch state. It must be represented separately from a close-confirmed breakout.
- The current generic quality score is heuristic, not a probability and not a validated detector edge.
- Existing detector formulas are FoWi-owned hypotheses; never describe them as recovered Digash formulas.

Do not change `calculateStructure()`, the ATR engine, chart-level renderer or existing event schema as part of catalog documentation. Detector refactors should be separate, versioned changes with regression tests.

## 5. Stage 4 validation protocol

### 5.1 Build a labelled reference set

For every public Digash example record:
- source URL and exact timestamp/frame;
- visible Digash label as displayed (do not translate/normalize away the original);
- symbol, venue, market type and timeframe;
- screenshot and chart crop;
- OHLCV window ending at the observation time;
- where visible: candidate, alert, confirmation, invalidation, target and expiry;
- confidence: confirmed label / inferred label / ambiguous;
- whether the example is positive, negative, failed or censored.

Never infer a hidden price or time from an unreadable screenshot. Do not count a video narrator's later trade outcome as information available at the alert time.

### 5.2 Measure detection quality separately from trade outcome

For each detector:
- Precision = TP/(TP+FP) against labelled reference events.
- Recall = TP/(TP+FN) against the same labelled universe.
- F1 = harmonic mean of precision and recall.
- False alerts per symbol-timeframe-day.
- Detection delay from first objectively eligible bar to emitted event.
- Repaint/revision count after publication.
- Coverage by timeframe, volatility regime and liquidity bucket.

Matching rules must be fixed before evaluating: event type, direction, symbol, timeframe and a time tolerance window. One Digash event must not match unlimited FoWi alerts.

### 5.3 Outcome testing

For trade-plan detectors, report:
- win rate, expectancy in R, profit factor and maximum drawdown by independent lane;
- target/stop ordering with adverse resolution when both touch in one OHLC candle;
- fees, slippage, spread, funding and gap assumptions;
- holding-time distribution and expiry rate;
- sample count and confidence intervals.

Context-only events (MarketStructure, VolumeSplash, Impulse where configured as context) must not be counted as wins/losses.

### 5.4 Prevent overfitting

Use chronological train/validation/test splits and walk-forward evaluation. Freeze thresholds before the held-out segment. Report per-symbol and per-timeframe results, not only pooled totals. Avoid selecting thresholds on the same examples used to claim parity. Keep a separate negative-example set.

### 5.5 Data requirements and present limits

- Candle-only historical replay can test level, structure, retest, trendline, consolidation, volume and some impulse/fakeout hypotheses.
- Density reaction, LimitOrderBounce and the wall-dependent FallingKnife variant require historical order-book snapshots. Current public partial-depth streams do not reconstruct past queue state.
- No true Digash parity score can be calculated until enough labelled Digash reference events are collected.
- Existing FoWi backtest reports are FoWi strategy tests, not a comparison against Digash ground truth.

## 6. Next implementation sequence

1. Freeze this catalog as v1 and attach the source evidence for every example.
2. Add explicit event lifecycle states: watch → candidate → confirmed → invalidated/expired; preserve legacy event rendering.
3. Split LevelBreak watch alerts from confirmed breakouts in the event schema and UI.
4. Add deterministic synthetic fixtures for each lifecycle transition, including negative examples.
5. Collect and label real public Digash examples before tuning thresholds.
6. Add SmartMoney only after its observable definition is established.
7. Run held-out replay and compare both detection quality and trading outcome; do not merge experimental detector changes into the stable branch until tests pass.

## Sources and provenance

- Digash public landing page and its 13 type keys: https://digash.live/
- Official Digash Telegram public channel: https://t.me/s/DigashLive
- Public Digash Formation announcement describing ten strategies: https://t.me/s/DigashLive?before=113
- Public Digash post announcing the 10-strategy bot and the free breakout channel: https://t.me/s/DigashLive?before=124
- Public Digash YouTube tutorial on level breakouts: https://www.youtube.com/watch?v=DZ9yhZfBa_4
- Public Digash YouTube tutorial on “knives”: https://www.youtube.com/watch?v=u2gEoa6CBEQ
- Repository reference index: `docs/research/digash-reference-index.md`
- Repository client analysis: `docs/research/digash-client-re-analysis-2026-12-13.md`

The Digash public sources support names, broad feature descriptions and selected visual examples. They do not publish private server-side detector formulas or thresholds.


## Additional public product evidence found on 2026-12-13

The official Digash launch announcement describes ten core trading strategies and explicitly groups them into scalping, medium-term and long-term timeframe categories. This is stronger evidence for the original strategy taxonomy than the broader 13-key website taxonomy; the two should remain separate in FoWi's data model.

The official channel later described:
- a market replay/simulator that hides future candles and steps through history, including historical order-book density snapshots and second-based intervals;
- per-strategy performance statistics over 24h, 7d and 30d, filterable by exchange, timeframe and strategy;
- a broad algorithm refresh, but without publishing numeric detector thresholds.

These features are potential sources for manual ground-truth capture if the user has access. They do not disclose private detector formulas.

Additional public sources:
- Official launch announcement with ten strategy labels and three timeframe groups: https://t.me/s/DigashLive?before=130
- Official simulator and historical density replay announcement: https://t.me/s/DigashLive
- Official formation statistics announcement: https://t.me/s/DigashLive

Reference capture schema: docs/research/digash-reference-event.schema.json. It records source, exact Digash label, timeframe, event lifecycle, visible geometry, OHLCV availability and whether historical order-book replay is available.


## 6. Additional public strategy-video leads — 14 December 2026

The official Digash Telegram channel links dedicated videos for Level Retest (https://youtu.be/B-pM6EURHL0), Structure Break (https://youtu.be/qG0xxQQ6Zcc), Density Bounce (https://youtu.be/fDetgd02llA) and Volume Splash/active-coin selection (https://youtu.be/gZqCgTU7aRg). The channel descriptions specifically say the Retest video covers formation variants, entries, stops and targets; Structure Break covers formation appearance and trade management; Density Bounce covers setup selection, entry, stop, target and trade management; Volume Splash covers finding active coins where volume and money increase.

A separate public Digash product update says volume-spike sorting/alerts are configurable over 5m–24h and expose a spike multiplier filter plus a price-change filter for direction. This is a confirmed public activity-filter capability, not a confirmed private Formation detector threshold. Preserve that distinction. The direct YouTube timed-text endpoint returned empty bodies in this research run, so no additional private numerical rule is claimed from those videos yet.


## 7. Formation-level selector hypothesis — 14 December 2026

A new independent chronological validation adds 114 earlier public level-break alerts (25 Nov 2026 through 4 Dec 2026 07:25 UTC) as a holdout to the 117-alert discovery sample (4 Dec 2026 evening through 13 Dec 2026). The post IDs do not overlap. The V2 audit uses completed Binance Vision candles and verifies the last 400 bars are continuous.

A candidate 1m/5m alert-level selector is now implemented separately in `src/lib/digashFormationLevelSelector.ts`: require at least 400 completed candles, build recovered Digash visual pivots, filter pivots to age >=60 minutes, then select the two nearest same-side pivots to the last completed close. The age is derived from the pivot candle timestamp, not from observed repeated touches.

Results at a 25 bps mean pair-error threshold:
- Discovery: 81/95 (85.3%) across 1m/5m; 1m 69/78 and 5m 12/17.
- Earlier holdout: 86/97 (88.7%); 1m 72/82 and 5m 14/15.
- No-age nearest-two baseline: discovery 53/95; holdout 65/97.

This is evidence that a one-hour minimum *pivot age* helps select the published 1m/5m alert levels. It does not disclose or prove Digash's private backend rule. 15m/1h are deliberately unvalidated; public post time can lag the actual internal signal time; 3-level cards are evaluated by matching any pair of their listed levels. The selector is research-only and is not connected to the production scanner. No changes were made to `detectLevelBreakout`, `calculateStructure()`, ATR settings, chart-level rendering or the event lifecycle.


## 8. Volatility-normalized approach distance — 14 December 2026

The two public-alert windows were also checked using Wilder ATR(14), computed only from completed candles before the post. Median distance from previous close to the nearest published level was about 2.13/1.90 ATR on 1m and 2.02/1.66 ATR on 5m (discovery/earlier holdout). A 2.5-ATR cap includes only 65–71% of 1m alerts and 65–73% of 5m alerts, so this is not a robust hard cutoff. It is useful context for defining an approach/watch zone in future lifecycle research, but it is not implemented as a detector condition. The 15m sample is small and the 1h sample is too small to generalize.


## 9. Level-break alert lifecycle — 14 December 2026

Official Digash training distinguishes three ways to trade the break: impulse at the first-level crossing, a ride through the level cascade, and a pre-position from another formation. The public impulse example does not wait for two candle closes beyond the farthest level. The research model therefore treats first intrabar crossing as `triggered` and stores close acceptance separately (`one-close`, `two-consecutive-closes`, `three-consecutive-closes`).

After full range traversal, a close inside the published band is a retest/reclaim, not an automatic failure. A return to the original side of the nearest boundary is a stronger failed-break candidate. A same-candle wick through the nearest boundary that closes back to the original side is recorded separately as a level-poke/rejection candidate.

Public videos reviewed:
- https://youtu.be/LrktB-HyfDA — 00:55–02:35 (three breakout modes, first-level entry, cascade ride).
- https://youtu.be/DfO9TygCTnc — 00:36–01:18 (three modes) and 05:14–05:20 (approach notification before an impulse entry).
- https://youtu.be/DZ9yhZfBa_4 — 02:39–03:10 (entry at/just before stop activation during the crossing), 04:35–04:46 (exit when resistance appears after the final level).

The historical V2 lifecycle analysis covers 231 public alerts, with post-publication candle history for 224. See `digash-public-breakout-lifecycle-v2-2026-12-14.md` and `digash-breakout-lifecycle-spec-2026-12-14.md`.

A universal Formation-alert TTL remains unproven. The tutorial's 60-minute order-book density lifetime and visible level-retention settings are different controls and must not be used as evidence for an alert TTL. The research evaluator accepts only an explicit optional expiry and is not wired to production.
