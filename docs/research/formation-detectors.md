# FoWi formation detector research requirements

Updated: 12 December 2026

This document records the externally visible formation taxonomy, evidence quality and research-derived design constraints. The YouTube study and the public-site taxonomy comparison are in docs/research/digash-youtube-study-2026-12.md; concrete code rules and thresholds are specified in docs/design/FORMATION_DETECTORS.md.

## Taxonomy and evidence boundary

The public Digash YouTube tutorial explains ten core labels:
1. Level breakout — confirmed close outside a repeatedly defended horizontal level.
2. Level bounce — wick interaction and rejection from a horizontal level or confirmed swing.
3. Level fakeout — sweep beyond a level followed by reclaim/close back through it.
4. Retest — previously broken level holds in its new role and rejects price.
5. Structure break / MSS — prior trend, countertrend correction and confirmed break of the last corrective swing.
6. Market structure — HH/HL or LH/LL market state.
7. Trendline — reaction from a pivot-built rising support or falling resistance line.
8. Consolidation — ATR-compressed box followed by confirmed close and participation expansion.
9. Density bounce/reaction — meaningful wall in the order book and reaction at/around that wall.
10. Volume splash — abnormal activity / relative-volume expansion, not a directional entry.

The public Digash landing page exposes a different 13-label taxonomy: Breakout, LimitOrderBounce, StructureBreak, MarketStructure, TrendLine, LevelBounce, LevelBreak, LevelRetest, Impulse, VolumeSplash, SmartMoney, FallingKnife and Consolidation. The two lists do not line up exactly: LevelFakeout appears in the video tutorial but not in the landing-page list; SmartMoney and generic Breakout appear on the page but their exact standalone server-side detection criteria have not been found in the reviewed public material.

FoWi currently exposes 13 categories: the ten core YouTube-guide categories plus Falling knife, Limit order bounce and Impulse. Limit order bounce is modeled as a pre-touch wall watch; Density reaction is the later candle-confirmed rejection. Impulse is active-coin/price-momentum context. This is an evidence-led practical mapping, not a claim of 1:1 parity with Digash's private source code. SmartMoney remains unresolved rather than guessed.

## Hard formation exclusions

BTCUSDT, ETHUSDT and SOLUSDT are unconditionally excluded from FoWi formation scanning. The coin selector hides them, the scanner removes them before creating WebSocket subscriptions or loading history, the main chart skips formation detection for these symbols, and the event store refuses their events and purges old persisted formation entries. Their normal price charts remain available. This restriction is separate from the dynamic activity/correlation universe used in a particular research run.

## Candidate and context categories

Nine types may emit trade-plan candidates:
- Level breakout, Level bounce, Level fakeout, Retest, Structure break, Trendline, Consolidation, Density reaction and Falling knife.

Four are context-only and must never be treated as trades or included in win-rate denominators:
- Market structure — HH/HL or LH/LL directional market state.
- Volume splash — abnormal quote-volume activity.
- Limit order bounce — an ahead-of-price wall watch; no limit order is submitted and no fill is assumed.
- Impulse — active-coin and short-term momentum context for a later slope break, level breakout or retest.

## Shared event contract

Trade-plan events store:
- stable event ID, detector/version, exchange, market type, symbol, timeframe and direction;
- trigger/confirmation timestamp and closed-candle source;
- geometry: level, range, line, sweep, retest zone, entry, invalidation and target;
- component scores/reasons: level quality, volume, trade count, candle body/close location, taker delta, short-term trend, ATR regime, 24-hour turnover, structure/density confluence and reward space;
- immutable source-candle and structure snapshots;
- lifecycle and outcome: target, invalidation, expiration, outcome in R.

Context-only events have no entry, stop or target and are excluded from simulated trade outcomes.

## Market-data integrity

- Binance USD-M REST and kline WebSocket fields preserve quote volume, trade count and taker-buy quote volume.
- Candle taker delta is only an aggregated approximation; it is not true transaction-by-transaction signed flow.
- Public top-20 depth does not expose the complete book or exact queue/cancellation history. Wall age in FoWi is local observation age, not exchange queue age.
- A wall is not proof of stop clusters; do not describe inferred liquidity as confirmed hidden stop orders.
- Confirm pivots only after required right-side bars; never use future pivots to label earlier entries.
- Detect only on closed candles. Preserve prior structural snapshot separately from the trigger candle.
- When a single OHLC bar touches target and stop, choose the adverse outcome because intrabar ordering is unavailable.
- History of candles cannot reconstruct order-book walls after the fact. Wall-based historical performance requires captured point-in-time L2/depth and cancellation data.

## Independent research references

- Kavajecz and Odders-White, Review of Financial Studies (2004), found that support/resistance levels in their studied markets coincide with peaks in limit-order-book depth. This gives a microstructure explanation for why some levels matter, but does not validate any FoWi threshold or prove a crypto strategy profitable: https://doi.org/10.1093/rfs/hhg057
- Carol Osler, Federal Reserve Bank of New York Staff Report 125, links clustered take-profit and stop-loss orders around predictable levels to reversals and momentum after breaks. The evidence is from FX, not Binance Futures: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=923370
- Do and Putnins (2023), on detecting layering and spoofing, identify order-book imbalance, order activity and abnormal cancellations as useful spoof indicators. This supports treating large walls as potentially deceptive, not as guaranteed support/resistance: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4525036

## Evaluation and statistics

Do not collapse all evidence into a probability. Keep score components visible and label the aggregate rating as heuristic until calibrated. Report results by formation, market, timeframe, long/short, volatility regime and liquidity cohort.

Historical tests must include commissions/fees, funding, spread, slippage, latency/market-impact assumptions and conservative limit fills. Use point-in-time signal time, rolling out-of-sample and walk-forward splits. Include expectancy in R, profit factor, drawdown, losing streak, MAE/MFE, sample size and time-in-trade.

The present OHLC tracker and first-pass replay are not a validated execution-grade backtest. The Hash Hedge research universe, correlation horizon sensitivity and filtered backtests are documented in docs/research/hashhedge-universe-2026-12-12.md, docs/research/backtest-hh-filtered-2026-12-12.md and docs/research/backtest-hh-strk-robust-2026-12-12.md. The replay adds independent strategy-symbol-timeframe R streams; aggregate R/drawdown is not an account-equity curve. It cannot establish a profitable edge or guarantee a prop challenge outcome.
