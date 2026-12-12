# FoWi formation backtest baseline — 12 December 2026

## Method

- Source: Binance USDⓈ-M public historical klines; closed candles only.
- Contracts: STRKUSDT, RIVERUSDT, WOOUSDT (intersection with Hash Hedge's official Crypto instrument list; BTC/ETH/SOL excluded).
- Universe snapshot: docs/research/hashhedge-eligible-universe-2026-12-12.json; symbols not in its saved eligible list are rejected before data retrieval.
- Universe pre-filter: current 24h trade count >1m and 30d Pearson correlation with BTC below |0.40| using 1h log returns.
- Activity gate: rolling preceding-24h trade count strictly > 1,000,000 at each historical signal time; bars without a complete 24h history are skipped.
- Historical bars skipped because the activity gate failed: 41,391.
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
| 629 | 195 | 31.0% | 0.093R | -0.002R | 0.027R | 0.068R | 0.095R | 1.00 | -1.28R | 27.17R | 13 |

## By formation

| Formation | Trades | Win rate | Gross exp. (R) | Net exp. (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD | Worst lane streak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Level breakout | 35 | 17.1% | -0.486 | -0.617 | 0.037 | 0.093 | 0.131 | 0.34 | -21.58 | 6.24 | 5 |
| Level bounce | 187 | 28.3% | 0.027 | -0.067 | 0.027 | 0.067 | 0.094 | 0.91 | -12.61 | 27.17 | 12 |
| Level fakeout | 133 | 30.1% | 0.054 | -0.039 | 0.027 | 0.067 | 0.093 | 0.95 | -5.20 | 14.57 | 10 |
| Retest | 190 | 34.7% | 0.115 | 0.024 | 0.026 | 0.065 | 0.091 | 1.03 | 4.59 | 24.81 | 13 |
| Structure break | 8 | 25.0% | -0.386 | -0.425 | 0.011 | 0.028 | 0.039 | 0.45 | -3.40 | 3.06 | 3 |
| Trendline | 53 | 32.1% | 0.512 | 0.409 | 0.029 | 0.074 | 0.103 | 1.55 | 21.69 | 8.44 | 7 |
| Consolidation | 23 | 47.8% | 0.752 | 0.661 | 0.026 | 0.065 | 0.090 | 2.16 | 15.21 | 3.22 | 3 |

## By coin

| Contract | Trades | Win rate | Expectancy (R) | Net PF | Σ Net R* | Worst lane DD |
|---|---:|---:|---:|---:|---:|---:|
| STRKUSDT | 322 | 33.9% | 0.063 | 1.09 | 20.39 | 22.76 |
| RIVERUSDT | 284 | 27.1% | -0.095 | 0.88 | -26.92 | 27.17 |
| WOOUSDT | 23 | 39.1% | 0.228 | 1.35 | 5.25 | 3.19 |

## By timeframe

| Timeframe | Trades | Win rate | Gross expectancy (R) | Net expectancy (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5m | 397 | 29.5% | 0.103 | -0.004 | 0.031 | 0.076 | 0.107 | 0.99 | -1.69 | 27.17 |
| 15m | 232 | 33.6% | 0.076 | 0.002 | 0.021 | 0.053 | 0.074 | 1.00 | 0.41 | 22.76 |

## Coin × timeframe × formation

| Contract | TF | Formation | Trades | Win rate | Gross exp. (R) | Net exp. (R) | Net PF | Lane DD (R) |
|---|---|---|---:|---:|---:|---:|---:|---:|
| RIVERUSDT | 5m | Retest | 65 | 29.2% | -0.016 | -0.123 | 0.84 | 24.81 |
| RIVERUSDT | 5m | Level bounce | 58 | 22.4% | -0.027 | -0.133 | 0.85 | 27.17 |
| RIVERUSDT | 5m | Level fakeout | 55 | 27.3% | -0.053 | -0.149 | 0.81 | 14.08 |
| STRKUSDT | 5m | Level bounce | 52 | 28.8% | 0.035 | -0.079 | 0.90 | 13.74 |
| STRKUSDT | 5m | Retest | 52 | 38.5% | 0.270 | 0.164 | 1.24 | 9.92 |
| STRKUSDT | 15m | Level bounce | 46 | 30.4% | -0.012 | -0.096 | 0.87 | 22.76 |
| STRKUSDT | 15m | Retest | 45 | 40.0% | 0.279 | 0.203 | 1.31 | 7.05 |
| STRKUSDT | 5m | Level fakeout | 31 | 35.5% | 0.496 | 0.377 | 1.52 | 11.31 |
| STRKUSDT | 15m | Level fakeout | 30 | 26.7% | -0.210 | -0.291 | 0.63 | 14.57 |
| RIVERUSDT | 15m | Level bounce | 25 | 36.0% | 0.093 | 0.040 | 1.06 | 5.32 |
| RIVERUSDT | 15m | Retest | 19 | 31.6% | -0.090 | -0.133 | 0.81 | 8.45 |
| STRKUSDT | 15m | Trendline | 17 | 47.1% | 1.117 | 1.025 | 2.77 | 4.54 |
| RIVERUSDT | 15m | Level fakeout | 15 | 26.7% | -0.195 | -0.261 | 0.67 | 7.38 |
| STRKUSDT | 5m | Trendline | 14 | 21.4% | -0.223 | -0.356 | 0.60 | 8.44 |
| RIVERUSDT | 5m | Trendline | 14 | 28.6% | 0.949 | 0.851 | 2.08 | 4.57 |
| STRKUSDT | 15m | Level breakout | 11 | 18.2% | -0.455 | -0.568 | 0.38 | 6.24 |
| STRKUSDT | 5m | Level breakout | 9 | 33.3% | 0.000 | -0.208 | 0.75 | 3.67 |
| RIVERUSDT | 5m | Consolidation | 9 | 33.3% | 0.620 | 0.528 | 1.73 | 3.22 |
| RIVERUSDT | 5m | Level breakout | 7 | 14.3% | -0.571 | -0.703 | 0.28 | 4.92 |
| WOOUSDT | 5m | Retest | 7 | 28.6% | -0.143 | -0.214 | 0.72 | 3.12 |
| STRKUSDT | 5m | Consolidation | 6 | 33.3% | 0.047 | -0.052 | 0.93 | 2.10 |
| RIVERUSDT | 15m | Trendline | 6 | 16.7% | -0.500 | -0.574 | 0.37 | 5.43 |
| RIVERUSDT | 15m | Level breakout | 5 | 0.0% | -1.000 | -1.074 | 0.00 | 5.37 |
| STRKUSDT | 5m | Structure break | 4 | 25.0% | -0.406 | -0.462 | 0.42 | 2.13 |
| STRKUSDT | 15m | Consolidation | 4 | 75.0% | 1.250 | 1.167 | 5.36 | 1.07 |
| WOOUSDT | 5m | Level bounce | 4 | 25.0% | 0.486 | 0.428 | 1.54 | 3.19 |
| RIVERUSDT | 5m | Structure break | 3 | 0.0% | -1.000 | -1.019 | 0.00 | 3.06 |
| RIVERUSDT | 15m | Consolidation | 3 | 66.7% | 0.888 | 0.839 | 3.28 | 1.10 |
| WOOUSDT | 5m | Level breakout | 2 | 0.0% | -1.000 | -1.066 | 0.00 | 2.13 |
| WOOUSDT | 5m | Level fakeout | 2 | 100.0% | 1.996 | 1.974 | — | 0.00 |
| WOOUSDT | 5m | Trendline | 2 | 50.0% | 0.500 | 0.396 | 1.77 | 1.03 |
| WOOUSDT | 15m | Level bounce | 2 | 50.0% | 0.500 | 0.455 | 1.88 | 1.03 |
| WOOUSDT | 15m | Retest | 2 | 50.0% | -0.469 | -0.516 | 0.01 | 1.04 |
| STRKUSDT | 15m | Structure break | 1 | 100.0% | 1.537 | 1.502 | — | 0.00 |
| WOOUSDT | 5m | Consolidation | 1 | 100.0% | 3.766 | 3.584 | — | 0.00 |
| WOOUSDT | 15m | Level breakout | 1 | 0.0% | -1.000 | -1.039 | 0.00 | 1.04 |

* Σ Net R is the sum of individual trade R units across the reported sample, not the return of a deployable combined portfolio.

## Quality grade breakdown

| Grade | Trades | Win rate | Expectancy (R) |
|---|---:|---:|---:|
| A | 121 | 33.9% | -0.004 |
| B | 112 | 34.8% | 0.015 |
| C | 210 | 31.9% | 0.107 |
| D | 186 | 25.8% | -0.134 |

## Data coverage

| Contract | Timeframe | Requested days | Candles |
|---|---|---:|---:|
| STRKUSDT | 5m | 30 | 8639 |
| RIVERUSDT | 5m | 30 | 8639 |
| WOOUSDT | 5m | 30 | 8639 |
| STRKUSDT | 15m | 90 | 8639 |
| RIVERUSDT | 15m | 90 | 8639 |
| WOOUSDT | 15m | 90 | 8639 |

## Limitations

This is a first-pass historical replay, not an execution-grade backtest and not a prediction of future performance. Taker fees and slippage are stress assumptions rather than the user's negotiated fee tier. Funding, exchange outages, liquidation constraints, queue position, tick/lot rounding, and market impact are not modeled. A closing-price signal is assumed to fill, which may be optimistic in fast moves. Summed R values pool independent lanes and are not the return of a deployable portfolio; worst-lane drawdown is reported separately. These results must be repeated on longer regimes and genuinely held-out data before any detector is used as a prop-challenge rule.
