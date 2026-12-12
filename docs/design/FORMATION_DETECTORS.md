# FoWi Formation Detector Rules

Updated: 12 December 2026
Detector module: fowi-formation-v2.1

## Architecture and evidence boundary

The main chart and Formation Browser call the same detector module: src/lib/formationDetectors.ts. Detectors evaluate closed candles only. The structural snapshot for a trigger is calculated from candles preceding that trigger, so the signal candle cannot create the level it claims to have broken. Pivot freshness is measured against the latest candle in the historical window, not the current wall-clock time.

Each event stores its detector version, symbol, timeframe, direction, trigger time, reference level, entry close (for trade candidates), structural invalidation, available target, actual R multiple, quality grade/reasons, a source-candle snapshot and a structure snapshot.

The public Digash YouTube tutorial shows ten primary strategy labels. The public website exposes a different 13-label product taxonomy. These are not a proven 1:1 list of server-side detection algorithms. FoWi currently has 13 visible categories: the ten core YouTube-guide categories plus Falling knife, Limit order bounce and Impulse. The exact SmartMoney rule and the generic website Breakout label remain unresolved; they have not been fabricated as live detectors.

## Event groups

Nine categories can produce a trade-plan candidate:
- Level breakout
- Level bounce
- Level fakeout
- Retest
- Structure break
- Trendline
- Consolidation
- Density reaction
- Falling knife

Four categories are context-only and deliberately do not create an entry, stop, target or simulated outcome:
- Market structure — HH/HL or LH/LL market-state bias.
- Volume splash — abnormal quote-volume activity.
- Limit order bounce — pre-touch watch alert for a limit order near a visible wall; no order is submitted and no fill is assumed.
- Impulse — active-coin/price-momentum context for finding a subsequent slope break, level breakout or retest.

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
Require a multi-touch horizontal support/resistance cluster. A closed candle must move from the pre-break side to beyond the level by an ATR/tick-size buffer, with a meaningful body and close location. Participation must expand through quote volume, trade count or aligned taker flow. Do not generate the event after price has travelled too far from the level. Stop is beyond the broken level; target prefers the next opposing structural level.

### 2. Level bounce
Require a touch of a horizontal cluster or a confirmed swing extreme followed by a directional rejection and close away from the level. Stop goes beyond the actual reaction wick with a volatility buffer. Prefer the nearest opposing structure level for target.

### 3. Level fakeout
Require a wick to penetrate beyond a relevant support/resistance zone and a close back through the zone, with a meaningful rejection wick. Long is a sweep below support and reclaim; short is a sweep above resistance and rejection. This is separate from a successful breakout. Depth-wall presence can add context but is not mandatory and never proves stop orders.

### 4. Retest
Search for a confirmed break within the previous 20 closed bars, rather than restricting the test to the next candle. The breakout bar itself must show a meaningful body/close and participation or aligned taker flow. Between break and retest, closes must hold on the new side of the level. Only the first return is eligible: a prior tag after the break disqualifies later fourth/fifth touches. The current candle must revisit the level zone and close with a rejection in the break direction. Limit-at-level, rejection-candle and micro-consolidation entries are distinct execution choices; FoWi's confirmed event is emitted only after a close-confirmed reaction.

### 5. Structure break / Market Structure Shift
Require a prior swing progression in the main direction, then an identifiable countertrend corrective sequence (lower highs/lower lows during bullish trend, or higher highs/higher lows during bearish trend). A close through the last corrective opposing swing confirms the shift. Stop is behind the corrective base. A later retest is a separate Retest event. A random close through the latest swing is not enough.

### 6. Trendline
Use confirmed swing pivots to construct the line. Require at least three confirmed touches before a reaction candidate; a single line drawn through noise is not enough. The line must be reasonably close to a horizontal structural level, and the recent candle cluster should show price has actually respected it. The signal requires a current touch and a close/rejection away in the line's expected direction. Stop is beyond the reaction wick. A line break is not conflated with a line bounce.

### 7. Consolidation / protorgovka
Use the preceding 24 closed bars as the candidate box, capped at 3.6 ATR. Recent base volume must contract versus the earlier portion of the box; current close must break the boundary with an expanding activity measure and a directional candle. The breakout is an event only after the closed candle, not while price is still inside the box.

### 8. Density reaction
Use Binance USD-M partial top-20 depth only. Candidate wall notional is compared with the contract's 24h turnover using local turnover-scaled approximations, and with recent candle quote volume. The wall must be observed for at least 3 minutes, be within a volatility-aware distance (capped at 0.6%), and align with a structural ray/level. The current candle must touch and reject the wall. Wall age is local time since FoWi first observed that price in the top-20 snapshot, not exchange queue age. A wall may be cancelled; the feed is not a complete order book. The public Digash client also exposes size, distance, visible-life and corrosion filters, but the server-side detector formula and defaults are not public.

### 9. Falling knife
Only inspect 1m/3m/5m candidates. Require a pump/dump of at least about 4% in the preceding 10 minutes, a liquid contract with at least $70m 24h quote turnover (a creator-specific example preset, not a universal rule), an opposing wall close to the impulse extreme, a closed reversal candle and taker delta aligned with the reversal. The trade stop is beyond the reaction/wall; target is the nearest opposing structure. This detector must never catch a falling/rising candle blindly. It is omitted from candle-only historical backtests because historical L2 wall snapshots are unavailable.

## Context-only detectors

### 10. Market structure
Compare confirmed swing highs and lows. Rising highs and rising lows give bullish context; falling highs and falling lows give bearish context. Mixed / insufficient pivots yield no directional context. This is not a standalone entry.

### 11. Volume splash
Compare the latest closed candle's quote volume with the average of the preceding 24 bars on the selected timeframe. Ratio ≥2 is an activity alert; a 24h turnover filter of $5m is applied when ticker context is available. The description distinguishes price expansion from high volume with limited movement (possible absorption/auction). It is a prompt to inspect another formation, not a long/short signal.

### 12. Limit order bounce
This is a pre-touch alert when a suitably sized/persistent bid/ask wall is ahead of current price, sufficiently close, and aligned with a horizontal structure level. FoWi does not submit the limit, assume queue priority or record a fill. A later touch and rejection is a separate Density reaction candidate. This models Digash's described "limit before density" execution variant without pretending an unfilled order was a trade.

### 13. Impulse
Use active-coin context (creator examples include at least 2% daily movement and more than one million trades in 24h) plus a short, aligned price push to flag a market worth inspecting. This is an alert to look for a slope break, local level breakout or retest, not an instruction to chase the momentum candle. The exact private Impulse metric in Digash is not publicly documented; the current three-bar continuation gate is a FoWi hypothesis.

## Universe and live scan

**Hard exclusion policy:** BTCUSDT, ETHUSDT and SOLUSDT are never passed to any FoWi formation detector, regardless of trade count, correlation or current user selection. They are filtered from Formation Browser's selectable universe, excluded before scanner WebSocket subscriptions/history loads, skipped by the main chart's formation-detection path, rejected by the event store, and removed from previously persisted formation history. The ordinary chart remains available for these three instruments; this restriction applies to formations only.

Formation Browser scans selected Binance USD-M USDT perpetual contracts outside that exclusion list. It loads 240 history bars, listens to closed kline WebSocket candles and keeps the max 50 symbols × 9 timeframes. Current ticker quote turnover, change and trade count are passed to quality scoring and activity filters. Candle taker delta is derived from Binance kline taker-buy quote volume; it is an aggregate proxy, not tick-by-tick signed flow. The density radar is still a partial top-20 public feed.

## Outcome tracking and replay

Trade-plan events are followed candle by candle. If one OHLC candle touches both target and invalidation, the tracker assumes the adverse outcome (invalidation) because intrabar ordering is unknown. Context-only events are not outcome-tracked.

The Hash Hedge-filtered replay tests seven trade-plan detectors (level breakout, level bounce, level fakeout, retest, structure break, trendline, consolidation) on STRK/RIVER/WOO 5m and 15m candles. BTC/ETH/SOL are excluded before data retrieval and detector invocation. It excludes Density reaction and Falling knife because historical L2 wall data is unavailable, and excludes context-only events. It uses point-in-time 24h trade-count reconstructed from preceding klines (strictly >1m at each signal), a 30d hourly return-correlation universe filter, structural stop/target, adverse same-candle resolution, and explicit fee/slippage assumptions. A separate STRK-only replay is also recorded. Independent strategy-symbol-timeframe lanes may overlap: aggregate R and max drawdown are not a single account-equity curve or Hash Hedge risk simulation. See docs/research/hashhedge-universe-2026-12-12.md and the two Hash Hedge-filtered backtest reports.

This replay does not model actual order fills, maker/taker fees at the user's tier, funding, spread variations, order queue position, latency, market impact, tick/lot rounding or liquidation constraints. A close-price signal is assumed to fill, which can be optimistic. No current result establishes a profitable edge.

## Verification

- scripts/structure-smoke.ts preserves pivot, ray, event snapshot and legacy outcome regression checks.
- scripts/formation-v2-smoke.ts tests all 13 event categories with deterministic fixtures, context-only/statistics behaviour, structural reward/risk rejection and the hard BTC/ETH/SOL formation exclusion.
- scripts/formation-backtest.ts runs the point-in-time candle replay.
- npm run typecheck
- npm run test:structure
- npm run build
- npm run test:gateway

Do not rank or tune detectors using a single in-sample hit rate. The next validation phase is longer multi-regime replay, genuinely held-out and walk-forward testing, realistic execution-cost modeling and (for wall-based strategies) captured historical L2/order-book data.
