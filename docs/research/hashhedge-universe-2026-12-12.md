# Hash Hedge universe filter — correlation and activity

Research cut-off: 12 December 2026
Primary FoWi formation universe rule: **Hash Hedge-listed crypto perpetual instrument + current 24h trade count >1,000,000 + abs(30d hourly Pearson correlation with BTC) <0.40**. BTC, ETH and SOL are unconditional exclusions.

## Important market-type correction

Hash Hedge does **not** offer spot crypto trading. Its official FAQ says crypto on a Crypto + TradFi Challenge is traded as futures, not spot. This analysis therefore uses the official Hash Hedge Crypto instrument list, not a fictional spot list. The public Hash Hedge guide lists 135 crypto instruments and explains their position limits.

Official sources:
- Hash Hedge instruments and position limits: https://hashhedge.gitbook.io/hashhedge-user-guide/rules/coins-limit.md
- Hash Hedge FAQ (spot availability): https://hashhedge.gitbook.io/hashhedge-user-guide/account-and-payouts/faq.md
- Hash Hedge homepage / markets: https://hashhedge.com/
- Hash Hedge public Terms and Conditions (correlated instrument policy): https://hashhedge.com/terms-and-conditions

The firm's correlation policy discusses 30-day Pearson correlation and an indicative 0.60 absolute correlation measure for related instruments. FoWi applies the stricter user-requested 0.40 threshold; this should not be described as the firm's official threshold.

## Universe funnel

| Stage | Contracts |
|---|---:|
| Hash Hedge official Crypto instrument list | 135 |
| After unconditionally excluding BTC, ETH, SOL | 132 |
| Matched to currently trading Binance USDⓈ-M USDT perpetual contracts | 127 |
| Current 24h trade count strictly above 1,000,000 | 6 |
| 30d hourly absolute Pearson correlation with BTC strictly below 0.40 | 3 |

The eligible Hash Hedge guide instruments must also be active Binance USDⓈ-M USDT perpetuals for this particular data collection. The Binance exchange-info/ticker and kline feeds are a public-market **proxy** for activity and price behaviour, not Hash Hedge's private execution feed or exact terminal data. Always verify that the exact contract is still available in the Hash Hedge terminal before placing a trade.

## Eligible by the primary filter

The correlation is calculated from aligned, fully closed 1-hour **log returns**, not price levels. The last incomplete 1-hour candle is removed.

| Contract | 24h trades at cut-off | 24h quote volume (USD) | Pearson 1h, trailing 30d | Return samples | Pass |
|---|---:|---:|---:|---:|---|
| STRKUSDT | 1,224,808 | $121.3m | +0.1974 | 718 | Yes |
| RIVERUSDT | 4,764,657 | $255.4m | +0.2758 | 718 | Yes |
| WOOUSDT | 2,162,092 | $187.0m | +0.3757 | 718 | Yes |

Strict inequality is used: a trade count of exactly 1,000,000 does not pass, and an absolute correlation of exactly 0.40 does not pass.

## Rejected despite sufficient activity

| Contract | 24h trades | Pearson 1h, trailing 30d | Reason |
|---|---:|---:|---|
| XRPUSDT | 1,041,927 | +0.8345 | Too correlated with BTC |
| HYPEUSDT | 2,009,459 | +0.7090 | Too correlated with BTC |
| ZECUSDT | 4,999,579 | +0.5892 | Too correlated with BTC |

BTCUSDT, ETHUSDT and SOLUSDT are not candidates and are not passed into the FoWi formation engine regardless of their trade count or correlation.

## Correlation horizon sensitivity

The primary universe rule uses the 30-day 1h Pearson calculation above. The following calculations are diagnostics, not substitutes for that predeclared filter:

| Contract | 1h returns | 4h returns | Daily returns | Interpretation |
|---|---:|---:|---:|---|
| STRKUSDT | +0.1974 | +0.0552 | −0.3156 | Passes all three horizons |
| RIVERUSDT | +0.2758 | +0.3196 | +0.4003 | Passes 1h and 4h; daily is marginally above 0.40 |
| WOOUSDT | +0.3757 | +0.4985 | +0.4090 | Passes only the primary 1h horizon; fails 4h and daily diagnostics |

The 30-day 4h calculation has 178 paired observations. The daily calculation has only 28 paired observations and is therefore much less stable. STRK is the only coin that passes the requested 0.40 bound across all three timeframes. RIVER and WOO are included in the requested primary 1h cohort, but their correlations are horizon-sensitive.

The raw Pearson correlation of nonstationary price levels is not used to select the universe. The meaningful selection series is return-to-return correlation. A negative return correlation would also pass the user rule if its absolute value were below 0.40; none of the three selected coins is negative on the primary 1h test.

## Point-in-time activity filter used by the backtest

The current ticker's 24h trade count is used only to discover today's candidate universe. During historical replay, FoWi reconstructs the preceding 24-hour trade count from the immediately preceding closed Binance kline bars at every signal timestamp. A signal is eligible only if that rolling total is **strictly greater than 1,000,000**. This prevents a coin that is active today but was illiquid during a historical period from slipping into the backtest.

## Backtest boundary

The corresponding formation run is documented separately in docs/research/backtest-hh-filtered-2026-12-12.md. The STRK-only correlation-robust sensitivity run is docs/research/backtest-hh-strk-robust-2026-12-12.md. It uses:
- STRKUSDT, RIVERUSDT and WOOUSDT only;
- 5m for 30 calendar days and 15m for 90 calendar days;
- a point-in-time >1m trade-count gate on every historical signal;
- BTC/ETH/SOL hard excluded;
- conservative same-candle stop-first handling;
- assumed 5 bps commission and 2 bps slippage per side.

The run excludes Density reaction and Falling knife because historical point-in-time L2 wall data is not available in the candle dataset. Context-only events are not trades.

This first pass is not a validated account backtest. The aggregate lanes are independent, may overlap across formations, and their pooled R is not a single account-equity curve. Funding, exact Hash Hedge fees, order queue, fill probability, market impact and liquidation constraints are not modelled. The public Binance price/trade-count proxy may differ from the Hash Hedge terminal. Results should not be used as evidence of a guaranteed profitable edge or a guaranteed prop-challenge pass.

## Reproducibility

Universe data snapshot: docs/research/hashhedge-eligible-universe-2026-12-12.json
Backtest engine: scripts/formation-backtest.ts
Command used:

SYMBOLS=STRKUSDT,RIVERUSDT,WOOUSDT MIN_TRADES_24H=1000000 DAYS_5M=30 DAYS_15M=90 OUTPUT=docs/research/backtest-hh-filtered-2026-12-12.md npm run backtest:formations

## Filtered formation backtests

### Three-coin primary 1h cohort

Across STRK, RIVER and WOO, the 5m/15m replay generated 629 trade-plan candidates (5m: 30d; 15m: 90d), with the rolling point-in-time activity gate of strictly more than 1m trades/24h at each signal:

| Metric | Result |
|---|---:|
| Signals | 629 |
| Win rate | 31.2% |
| Gross expectancy | +0.094R |
| Net expectancy after assumed costs | −0.002R |
| Net profit factor | 1.00 |
| Assumed costs per trade | 0.095R |
| Worst independent lane drawdown | 27.17R |
| Worst losing streak | 13 |

By coin:
- STRK: 322 trades, 33.9% win rate, +0.063R net expectancy, PF 1.09.
- RIVER: 284 trades, 27.1% win rate, −0.095R net expectancy, PF 0.88.
- WOO: 23 trades, 39.1% win rate, +0.228R net expectancy, PF 1.35. The 23-trade sample is too small to treat this as reliable evidence.

By formation, the stronger pooled candidates were:
- Retest: 190 trades, +0.024R net expectancy, PF 1.03.
- Trendline: 53 trades, +0.409R net expectancy, PF 1.55.
- Consolidation: 23 trades, +0.661R net expectancy, PF 2.16.

These samples are still limited. Consolidation has only 23 trades; the high averages should not be treated as a calibrated edge. Level breakout remained notably weak (35 trades; −0.617R net expectancy), and Level bounce was also negative (187 trades; −0.067R).

### STRK-only, correlation-robust subset

STRK was the only candidate that passed the 0.40 absolute-correlation bound on 1h, 4h and daily return series. A separate STRK-only replay (same 5m/15m windows and activity gate) produced:

| Metric | Result |
|---|---:|
| Signals | 322 |
| Win rate | 33.9% |
| Gross expectancy | +0.165R |
| Net expectancy after assumed costs | +0.063R |
| Net profit factor | 1.09 |
| Assumed costs per trade | 0.101R |
| Worst independent lane drawdown | 22.76R |
| Worst losing streak | 12 |

By formation on STRK:
- Retest: 97 trades, +0.182R net expectancy, PF 1.27.
- Trendline: 31 trades, +0.401R net expectancy, PF 1.56.
- Consolidation: 10 trades, +0.436R net expectancy, PF 1.80.
- Level fakeout: 61 trades, +0.048R net expectancy, PF 1.06.
- Level breakout and Level bounce were negative after costs.

The positive STRK result is a research candidate only. It is not out-of-sample validated, has a high worst-lane drawdown (22.76R), and its individual formation/timeframe samples remain modest. The pooled 322-trade total is not an executable account-equity curve because detector lanes can overlap.

Full calculation tables:
- Three-coin cohort: docs/research/backtest-hh-filtered-2026-12-12.md
- STRK-only subset: docs/research/backtest-hh-strk-robust-2026-12-12.md
