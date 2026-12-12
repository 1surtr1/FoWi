# FoWi formation backtest baseline — 12 December 2026

## Method

- Source: Binance USDⓈ-M public historical klines; closed candles only.
- Contracts: STRKUSDT (intersection with Hash Hedge's official Crypto instrument list; BTC/ETH/SOL excluded).
- Universe snapshot: docs/research/hashhedge-eligible-universe-2026-12-12.json; symbols not in its saved eligible list are rejected before data retrieval.
- Universe pre-filter: current 24h trade count >1m and 30d Pearson correlation with BTC below |0.40| using 1h log returns.
- Activity gate: rolling preceding-24h trade count strictly > 1,000,000 at each historical signal time; bars without a complete 24h history are skipped.
- Historical bars skipped because the activity gate failed: 11,926.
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
| 322 | 109 | 33.9% | 0.165R | 0.063R | 0.029R | 0.072R | 0.101R | 1.09 | 20.39R | 22.76R | 12 |

## By formation

| Formation | Trades | Win rate | Gross exp. (R) | Net exp. (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD | Worst lane streak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Level breakout | 20 | 25.0% | -0.250 | -0.406 | 0.044 | 0.111 | 0.156 | 0.53 | -8.11 | 6.24 | 4 |
| Level bounce | 98 | 29.6% | 0.013 | -0.087 | 0.029 | 0.072 | 0.100 | 0.89 | -8.54 | 22.76 | 12 |
| Level fakeout | 61 | 31.1% | 0.149 | 0.048 | 0.029 | 0.072 | 0.100 | 1.06 | 2.95 | 14.57 | 10 |
| Retest | 97 | 39.2% | 0.274 | 0.182 | 0.026 | 0.066 | 0.092 | 1.27 | 17.63 | 9.92 | 8 |
| Structure break | 5 | 40.0% | -0.018 | -0.069 | 0.015 | 0.037 | 0.051 | 0.89 | -0.34 | 2.13 | 2 |
| Trendline | 31 | 35.5% | 0.512 | 0.401 | 0.032 | 0.079 | 0.111 | 1.56 | 12.44 | 8.44 | 7 |
| Consolidation | 10 | 50.0% | 0.528 | 0.436 | 0.026 | 0.066 | 0.093 | 1.80 | 4.36 | 2.10 | 2 |

## By coin

| Contract | Trades | Win rate | Expectancy (R) | Net PF | Σ Net R* | Worst lane DD |
|---|---:|---:|---:|---:|---:|---:|
| STRKUSDT | 322 | 33.9% | 0.063 | 1.09 | 20.39 | 22.76 |

## By timeframe

| Timeframe | Trades | Win rate | Gross expectancy (R) | Net expectancy (R) | Slip (R) | Fees (R) | Total costs (R) | Net PF | Σ Net R* | Worst lane DD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5m | 168 | 32.7% | 0.159 | 0.042 | 0.034 | 0.084 | 0.117 | 1.06 | 7.09 | 13.74 |
| 15m | 154 | 35.1% | 0.170 | 0.086 | 0.024 | 0.060 | 0.084 | 1.12 | 13.30 | 22.76 |

## Coin × timeframe × formation

| Contract | TF | Formation | Trades | Win rate | Gross exp. (R) | Net exp. (R) | Net PF | Lane DD (R) |
|---|---|---|---:|---:|---:|---:|---:|---:|
| STRKUSDT | 5m | Level bounce | 52 | 28.8% | 0.035 | -0.079 | 0.90 | 13.74 |
| STRKUSDT | 5m | Retest | 52 | 38.5% | 0.270 | 0.164 | 1.24 | 9.92 |
| STRKUSDT | 15m | Level bounce | 46 | 30.4% | -0.012 | -0.096 | 0.87 | 22.76 |
| STRKUSDT | 15m | Retest | 45 | 40.0% | 0.279 | 0.203 | 1.31 | 7.05 |
| STRKUSDT | 5m | Level fakeout | 31 | 35.5% | 0.496 | 0.377 | 1.52 | 11.31 |
| STRKUSDT | 15m | Level fakeout | 30 | 26.7% | -0.210 | -0.291 | 0.63 | 14.57 |
| STRKUSDT | 15m | Trendline | 17 | 47.1% | 1.117 | 1.025 | 2.77 | 4.54 |
| STRKUSDT | 5m | Trendline | 14 | 21.4% | -0.223 | -0.356 | 0.60 | 8.44 |
| STRKUSDT | 15m | Level breakout | 11 | 18.2% | -0.455 | -0.568 | 0.38 | 6.24 |
| STRKUSDT | 5m | Level breakout | 9 | 33.3% | 0.000 | -0.208 | 0.75 | 3.67 |
| STRKUSDT | 5m | Consolidation | 6 | 33.3% | 0.047 | -0.052 | 0.93 | 2.10 |
| STRKUSDT | 5m | Structure break | 4 | 25.0% | -0.406 | -0.462 | 0.42 | 2.13 |
| STRKUSDT | 15m | Consolidation | 4 | 75.0% | 1.250 | 1.167 | 5.36 | 1.07 |
| STRKUSDT | 15m | Structure break | 1 | 100.0% | 1.537 | 1.502 | — | 0.00 |

* Σ Net R is the sum of individual trade R units across the reported sample, not the return of a deployable combined portfolio.

## Quality grade breakdown

| Grade | Trades | Win rate | Expectancy (R) |
|---|---:|---:|---:|
| A | 65 | 33.8% | -0.020 |
| B | 58 | 34.5% | -0.052 |
| C | 103 | 35.9% | 0.221 |
| D | 96 | 31.3% | 0.021 |

## Data coverage

| Contract | Timeframe | Requested days | Candles |
|---|---|---:|---:|
| STRKUSDT | 5m | 30 | 8639 |
| STRKUSDT | 15m | 90 | 8639 |

## Limitations

This is a first-pass historical replay, not an execution-grade backtest and not a prediction of future performance. Taker fees and slippage are stress assumptions rather than the user's negotiated fee tier. Funding, exchange outages, liquidation constraints, queue position, tick/lot rounding, and market impact are not modeled. A closing-price signal is assumed to fill, which may be optimistic in fast moves. Summed R values pool independent lanes and are not the return of a deployable portfolio; worst-lane drawdown is reported separately. These results must be repeated on longer regimes and genuinely held-out data before any detector is used as a prop-challenge rule.
