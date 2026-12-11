# FoWi formation backtest baseline — 12 December 2026

## Method

- Source: Binance USDⓈ-M public historical klines; closed candles only.
- Contracts: BTCUSDT, ETHUSDT, SOLUSDT.
- Windows: 5m 30d (max holding 72 bars); 15m 90d (max holding 48 bars).
- Structure snapshot uses only candles before the signal candle; pivots must have right-side confirmation.
- Entry: signal candle close; exit on structural target/stop or time stop.
- If target and stop are both touched in one candle, stop wins. Gaps through a stop are filled at the worse candle open.
- Costs: 5 bps commission each side + 2 bps slippage each side; funding is not included.
- A single strategy/symbol/timeframe cannot open another test position until its prior simulated trade exits.
- Density reaction and Falling knife excluded: historical L2 wall snapshots are not available in this candle dataset. Market Structure and Volume splash are context-only.
- 24h turnover, trade count and change filters are reconstructed point-in-time from the preceding 24h of klines; they are not taken from today's ticker.
- Summary R values pool independent strategy-symbol-timeframe lanes; cross-formation positions can overlap, so pooled results are not a single portfolio or account-equity curve.

## Overall

| Trades | Net-positive | Win rate | Gross exp. | Net exp. | Slip/trade | Fees/trade | Total costs | Net PF | Σ Net R* | Worst lane DD | Worst lane streak |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3931 | 1169 | 29.7% | 0.015R | -0.493R | 0.145R | 0.363R | 0.508R | 0.53 | -1936.78R | 136.95R | 23 |

## By formation

| Formation | Trades | Win rate | Gross exp. (R) | Net exp. (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD | Worst lane streak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Level breakout | 239 | 24.3% | -0.217 | -1.101 | 0.252 | 0.631 | 0.884 | 0.23 | -263.17 | 68.60 | 12 |
| Level bounce | 1063 | 27.5% | -0.006 | -0.570 | 0.161 | 0.403 | 0.564 | 0.50 | -605.54 | 124.27 | 20 |
| Level fakeout | 850 | 29.2% | -0.015 | -0.419 | 0.115 | 0.288 | 0.403 | 0.58 | -355.87 | 100.69 | 23 |
| Retest | 1241 | 32.3% | 0.064 | -0.399 | 0.132 | 0.331 | 0.463 | 0.60 | -494.99 | 136.95 | 13 |
| Structure break | 81 | 32.1% | -0.134 | -0.320 | 0.053 | 0.133 | 0.186 | 0.57 | -25.95 | 12.06 | 9 |
| Trendline | 356 | 29.2% | 0.060 | -0.525 | 0.167 | 0.418 | 0.585 | 0.53 | -187.02 | 45.68 | 11 |
| Consolidation | 101 | 39.6% | 0.416 | -0.042 | 0.131 | 0.327 | 0.458 | 0.95 | -4.25 | 11.95 | 8 |

## By coin

| Contract | Trades | Win rate | Expectancy (R) | Net PF | Σ Net R* | Worst lane DD |
|---|---:|---:|---:|---:|---:|---:|
| BTCUSDT | 1296 | 29.3% | -0.540 | 0.52 | -699.42 | 136.95 |
| ETHUSDT | 1304 | 31.1% | -0.491 | 0.53 | -639.68 | 124.27 |
| SOLUSDT | 1331 | 28.9% | -0.449 | 0.56 | -597.67 | 105.26 |

## By timeframe

| Timeframe | Trades | Win rate | Gross expectancy (R) | Net expectancy (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5m | 1948 | 30.9% | 0.059 | -0.488 | 0.156 | 0.390 | 0.546 | 0.55 | -949.98 | 124.27 |
| 15m | 1983 | 28.6% | -0.027 | -0.498 | 0.134 | 0.336 | 0.471 | 0.52 | -986.80 | 136.95 |

* Σ Net R is the sum of individual trade R units across the reported sample, not the return of a deployable combined portfolio.

## Quality grade breakdown

| Grade | Trades | Win rate | Expectancy (R) |
|---|---:|---:|---:|
| A | 727 | 31.1% | -0.466 |
| B | 636 | 32.5% | -0.375 |
| C | 1228 | 30.0% | -0.435 |
| D | 1340 | 27.5% | -0.616 |

## Data coverage

| Contract | Timeframe | Requested days | Candles |
|---|---|---:|---:|
| BTCUSDT | 5m | 30 | 8639 |
| ETHUSDT | 5m | 30 | 8639 |
| SOLUSDT | 5m | 30 | 8639 |
| BTCUSDT | 15m | 90 | 8639 |
| ETHUSDT | 15m | 90 | 8639 |
| SOLUSDT | 15m | 90 | 8639 |

## Limitations

This is a first-pass historical replay, not an execution-grade backtest and not a prediction of future performance. Taker fees and slippage are stress assumptions rather than the user's negotiated fee tier. Funding, exchange outages, liquidation constraints, queue position, tick/lot rounding, and market impact are not modeled. A closing-price signal is assumed to fill, which may be optimistic in fast moves. Summed R values pool independent lanes and are not the return of a deployable portfolio; worst-lane drawdown is reported separately. These results must be repeated on longer regimes and genuinely held-out data before any detector is used as a prop-challenge rule.
