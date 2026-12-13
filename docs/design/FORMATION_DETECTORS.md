# FoWi Formation Detector Rules

Updated: 14 December 2026
Detector module: fowi-formation-v2.2

## Architecture and evidence boundary

The main chart and Formation Browser call the same detector module: `src/lib/formationDetectors.ts`. The Formation Scanner and the selected main chart feed the same detector functions and call the same outcome lifecycle manager in `src/lib/formations.ts`. Detectors use closed candles for confirmed events; the Level breakout alert is deliberately emitted before the touch while the candle is live.

Each event stores its detector version, symbol, timeframe, direction, trigger time, reference level, entry close (for trade candidates), structural invalidation, available target, R multiple, quality grade/reasons, source-candle snapshot and structure snapshot. Multi-stage events also store their lifecycle state. MSS events save the broken level and first-retest zone. Trendline events retain the exact confirmed anchor points and source used to construct the line, so the detail chart can reproduce the trigger line and follow-up checks.

**Evidence boundary:** public Digash material describes strategy sequence and some chart settings, but not every server-side threshold. FoWi implements the public sequence where it can be observed and keeps local engineering thresholds labelled as FoWi choices. It does not claim to reproduce Digash's private source code or undisclosed scoring formula. The five research lifecycle modules from commits `72211c9`, `2d6c081`, `8a3bb13`, `b9e9224` and `991043b` are now connected to the live scanner, chart and event store rather than remaining isolated research utilities.

## Live event taxonomy

The live scanner exposes 15 current formation variants:

1. Level breakout
2. Level bounce
3. Level fakeout
4. Retest
5. MSS (Market Structure Shift)
6. BOS (Break of Structure)
7. Market structure context
8. Trendline bounce
9. Trendline break
10. Consolidation / protorgovka
11. Density reaction
12. Falling knife
13. Volume splash
14. Limit order bounce
15. Impulse context

`Structure break` remains a legacy filter for previously saved events and compatibility tests; the live scanner now emits the more precise `MSS` and `BOS` event kinds instead.

## Event groups and lifecycle semantics

**Trade-plan candidates** can be produced by Level bounce, Level fakeout, Retest, BOS, Trendline bounce, Trendline break, Consolidation, Density reaction and Falling knife. MSS starts as context-only and becomes a trade-plan candidate only after the first retest holds and the risk/reward check passes. A Level breakout alert is context-only: it is a pre-breakout watch and does not invent an entry, stop or target.

**Context / watch events** include the pre-breakout Level breakout, MSS before its retest, Market structure, Volume splash, Limit order bounce, Impulse and wick-only Trendline break. They are not counted as completed trade outcomes. A wick-only trendline probe is labelled separately from a candle-close break.

The lifecycle stages shown in the Formation Browser include `watch`, `triggered`, `progressing`, `completed`, `waiting-for-retest`, `touched`, `retesting`, `wick-pierce`, `confirmed`, `failed`, `broken` and `expired`. These states describe the observed price sequence; they are not probability or profitability estimates. A price touch is not an assumed limit-order fill.

## Shared quality checklist

The displayed score is a heuristic 0–100 checklist, not a probability or a validated edge. It includes:
- Level touches / structural confirmation.
- Current candle quote-volume and trade-count ratios versus the previous 20 bars.
- Candle body size and close location within the candle range.
- Taker delta estimated from Binance kline taker-buy quote volume.
- Short-term price direction and ATR as a percentage of price.
- 24-hour quote turnover, trade count and daily move, when available.
- Extra level/density confluence and reward space to target.

Grades: A ≥82, B ≥72, C ≥60, D below 60. Grade is explanatory only; it does not determine position size and does not prove a probability of success. Historical replay found no meaningful expectancy separation between these grades in the tested sample.

A trade candidate is rejected when there is no valid structural stop or the nearest opposing level offers less than 1.35R. Where no opposing structure level is present in the visible snapshot, the model uses a provisional 2R target and labels its reason. These are FoWi hypotheses, not Digash's disclosed private thresholds.

## Trade-plan detectors

### 1. Level breakout

The detector publishes a pre-touch watch when price approaches the two selected swing levels. The first intrabar crossing is the trigger; crossing the second level is a later progression / completion event, not a prerequisite for recognising the first break. The lifecycle tracks which levels were crossed, candle-close acceptance separately, re-entry into the level band (`retesting`) and a full reclaim of the original side (`failed`). A same-candle wick rejection is distinct from a break that later gets reclaimed. There is no universal hard-coded TTL. The watch remains context-only and does not generate an assumed fill or trade plan.

### 2. Level bounce

A single swing extreme and a multi-touch horizontal cluster can both be candidates. The evaluator distinguishes approach, first touch, directional reaction, failure and optional explicit expiry. The scanner emits a trade candidate only after a completed candle confirms the rejection. A multi-touch level is labelled as such; it is not treated as a mandatory minimum. Density on the level, near it or behind it remains a separate context signal. Stop goes beyond the observed reaction wick; target prefers the nearest opposing structure level.

### 3. Level fakeout

A sweep beyond support/resistance is only a candidate. One completed close back through the level marks the reclaim; it may happen on the sweep candle (`same-candle`) or a later candle (`delayed-close`). A sweep without reclaim remains unconfirmed and is not labelled a successful fakeout. No two-close rule is imposed. If the level is subsequently lost again, the fakeout lifecycle fails.

### 4. Retest

Require a completed breakout close, then the first return to an explicit level zone. A closed candle must hold the broken level in its new role and reject back toward the breakout direction. A close through the old level fails the retest; a later loss after confirmation invalidates it. Limit-at-level, rejection-candle, order-flow and micro-range entries are separate execution variants. A touch does not imply queue priority or a filled order. The live detector emits only after a confirmed rejection candle; only the first return is eligible.

### 5. MSS — Market Structure Shift

MSS is a reversal of the local corrective structure after an established primary trend. In a bullish trend, the model looks for a countertrend lower-high / lower-low correction, then a completed close above the last corrective lower high. In a bearish trend, the inverse sequence is required. The break itself creates a **context-only `waiting-for-retest` event**, not an entry. The first retest zone is stored and drawn on the source chart. If the first retest touches and then closes on the post-break side, the event becomes a trade candidate; its stop is placed behind the retest base and its target is the nearest opposing structure (or a labelled 2R fallback). If the first retest closes through the broken level, MSS is invalidated. An R/R below 1.35 remains context-only.

The public Digash video for the structure-break strategy describes a strong trend, a countertrend correction, a break of the local corrective extreme and an entry on its retest; it also discusses a version following a sweep of the opposing level. That sequence is the basis for separating MSS detection from retest execution. The exact private pivot filters remain unknown.

### 6. BOS — Break of Structure

BOS is kept separate from MSS. It is a continuation break in the direction of an established swing sequence: bullish HH/HL context with a close above the latest confirmed swing high, or bearish LH/LL context with a close below the latest confirmed swing low. It does not require the countertrend correction used by MSS. The current BOS detector uses confirmed pivots and a closed-candle cross; thresholds are local FoWi rules, not claimed Digash defaults.

### 7. Trendline bounce

The live detector uses the selected chart/screener trendline period and history. Two already-confirmed anchors define the line; the next valid contact is the third touch. The line's anchor source is currently High/Low (the public chart exposes Close as another source, but the Close control remains disabled in this build). The evaluator distinguishes approach, touch, directional rejection, broken line and explicit expiry. The exact anchor points and source are stored on the event and drawn in the Formation Browser detail chart. A horizontal level match can add confluence but is not mandatory. A later horizontal breakout after a pre-positioned bounce is a distinct event, not the trendline reaction itself.

### 8. Trendline break

A previously respected three-pivot rising support or falling resistance line is monitored for a break. A wick through and close back on the original side is `wick-pierce`, not a confirmed break. A completed close beyond the line (using a small price/ATR buffer) is accepted as the break; a two-close confirmation is not silently required. The event stores the three confirmed anchors and continues tracking the first retest from the new side. If price later closes back on the original side, the break is marked failed/invalidated. Trendline bounce and trendline break are separate formation types. No universal expiry is assumed.

### 9. Consolidation / protorgovka

Use the preceding 24 closed bars as the candidate box, capped at 3.6 ATR. Recent base volume must contract versus the earlier portion of the box; current close must break the boundary with an expanding activity measure and a directional candle. The breakout is an event only after the closed candle, not while price is still inside the box.

### 10. Density reaction

Use Binance USD-M partial top-20 depth only. Candidate wall notional is compared with the contract's 24h turnover using local turnover-scaled approximations, and with recent candle quote volume. The wall must be observed for at least 3 minutes, be within a volatility-aware distance (capped at 0.6%), and align with a structural ray/level. The current candle must touch and reject the wall. Wall age is local time since FoWi first observed that price in the top-20 snapshot, not exchange queue age. A wall may be cancelled; the feed is not a complete order book. The public Digash client also exposes size, distance, visible-life and corrosion filters, but the server-side detector formula and defaults are not public.

### 11. Falling knife

Only inspect 1m/3m/5m candidates. Require a pump/dump of at least about 4% in the preceding 10 minutes, a liquid contract with at least $70m 24h quote turnover (a creator-specific example preset, not a universal rule), an opposing wall close to the impulse extreme, a closed reversal candle and taker delta aligned with the reversal. The trade stop is beyond the reaction/wall; target is the nearest opposing structure. This detector must never catch a falling/rising candle blindly. It is omitted from candle-only historical backtests because historical L2 wall snapshots are unavailable.

## Context-only detectors

### 12. Market structure

Compare confirmed swing highs and lows. Rising highs and rising lows give bullish context; falling highs and falling lows give bearish context. Mixed / insufficient pivots yield no directional context. This is not a standalone entry.

### 13. Volume splash

Compare the latest closed candle's quote volume with the average of the preceding 24 bars on the selected timeframe. Ratio ≥2 is an activity alert; a 24h turnover filter of $5m is applied when ticker context is available. The description distinguishes price expansion from high volume with limited movement (possible absorption/auction). It is a prompt to inspect another formation, not a long/short signal.

### 14. Limit order bounce

This is a pre-touch alert when a suitably sized/persistent bid/ask wall is ahead of current price, sufficiently close, and aligned with a horizontal structure level. FoWi does not submit the limit, assume queue priority or record a fill. A later touch and rejection is a separate Density reaction candidate. This models Digash's described "limit before density" execution variant without pretending an unfilled order was a trade.

### 15. Impulse

Use active-coin context (creator examples include at least 2% daily movement and more than one million trades in 24h) plus a short, aligned price push to flag a market worth inspecting. This is an alert to look for a slope break, local level breakout or retest, not an instruction to chase the momentum candle. The exact private Impulse metric in Digash is not publicly documented; the current three-bar continuation gate is a FoWi hypothesis.

## Universe and live scan

**Hard exclusion policy:** BTCUSDT, ETHUSDT and SOLUSDT are never passed to any FoWi formation detector, regardless of trade count, correlation or current user selection. They are filtered from Formation Browser's selectable universe, excluded before scanner WebSocket subscriptions/history loads, skipped by the main chart's formation-detection path, rejected by the event store, and removed from previously persisted formation history. The ordinary chart remains available for these three instruments; this restriction applies to formations only.

Formation Browser scans selected Binance USD-M USDT perpetual contracts outside that exclusion list. It loads 600 history bars, listens to closed kline WebSocket candles and keeps the max 50 symbols × 9 timeframes. Current ticker quote turnover, change and trade count are passed to quality scoring and activity filters. Candle taker delta is derived from Binance kline taker-buy quote volume; it is an aggregate proxy, not tick-by-tick signed flow. The density radar is still a partial top-20 public feed.

## Outcome tracking and replay

Trade-plan events are followed candle by candle. If one OHLC candle touches both target and invalidation, the tracker assumes the adverse outcome (invalidation) because intrabar ordering is unknown. Context-only events are not outcome-tracked. Multi-stage Level breakout, MSS and Trendline break events have their own lifecycle state and are not reduced to a simple target/stop result until a trade candidate exists.

The Hash Hedge-filtered replay tests seven trade-plan detectors (level breakout, level bounce, level fakeout, retest, structure break, trendline, consolidation) on STRK/RIVER/WOO 5m and 15m candles. BTC/ETH/SOL are excluded before data retrieval and detector invocation. It excludes Density reaction and Falling knife because historical L2 wall data is unavailable, and excludes context-only events. It uses point-in-time 24h trade-count reconstructed from preceding klines (strictly >1m at each signal), a 30d hourly return-correlation universe filter, structural stop/target, adverse same-candle resolution, and explicit fee/slippage assumptions. A separate STRK-only replay is also recorded. Independent strategy-symbol-timeframe lanes may overlap: aggregate R and max drawdown are not a single account-equity curve or Hash Hedge risk simulation. See docs/research/hashhedge-universe-2026-12-12.md and the two Hash Hedge-filtered backtest reports.

This replay does not model actual order fills, maker/taker fees at the user's tier, funding, spread variations, order queue position, latency, market impact, tick/lot rounding or liquidation constraints. A close-price signal is assumed to fill, which can be optimistic. No current result establishes a profitable edge.

## Verification

- `scripts/structure-smoke.ts` preserves pivot, ray, event snapshot and legacy outcome regression checks.
- `scripts/formation-v2-smoke.ts` tests all live detector variants with deterministic fixtures, MSS retest conversion, BOS, delayed fakeout, first-touch retest, third-touch trendline, trendline break / retest / failed reclaim, context-only/statistics behaviour, structural reward/risk rejection and hard BTC/ETH/SOL exclusion.
- The five research lifecycle smoke suites run as part of `npm run test:structure`.
- `npm run typecheck`
- `npm run test:structure`
- `npm run build`
- `npm run test:gateway`

Do not rank or tune detectors using a single in-sample hit rate. The next validation phase is longer multi-regime replay, genuinely held-out and walk-forward testing, realistic execution-cost modeling and (for wall-based strategies) captured historical L2/order-book data.
