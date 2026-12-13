# FoWi offline formation replay

- Source: Binance Vision historical archives only. No live Binance API requests were made.
- Data: 1000PEPEUSDT 5m (2026-02-01T00:00:00.000Z to 2026-02-28T23:55:00.000Z); KAIAUSDT 5m (2026-02-01T00:00:00.000Z to 2026-02-28T23:55:00.000Z); PIPPINUSDT 5m (2026-02-01T00:00:00.000Z to 2026-02-28T23:55:00.000Z); ZECUSDT 5m (2026-02-01T00:00:00.000Z to 2026-02-28T23:55:00.000Z); ZKCUSDT 5m (2026-02-01T00:00:00.000Z to 2026-02-28T23:55:00.000Z)
- Closed candles only; no future candles used to build the structure snapshot for the evaluated candle.
- One position per formation/symbol/timeframe lane; the lane is blocked until the simulated position exits.
- Entry: signal candle close; stop/target checked on following candles. If both hit within one candle, stop wins.
- Costs: 5 bps fee and 2 bps slippage per side. These are assumptions, not exchange-specific fee facts.
- Holding horizon: 72 bars; structure window: 240 candles.
- Initial complete-24h warmup bars skipped: 235.
- This is a detector-behaviour study, not a Digash parity test, not a deployed portfolio simulation and not evidence of future profitability.

## By formation

| Formation | Trades | Targets | Stops | Time exits | Win rate | Gross exp. R | Avg costs R | Net exp. R | PF | Net R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Level bounce | 613 | 131 | 469 | 13 | 23.3% | -0.185 | 0.308 | -0.493 | 0.51 | -302.44 |
| Level fakeout | 466 | 115 | 331 | 20 | 27.9% | -0.023 | 0.273 | -0.296 | 0.68 | -137.79 |
| Retest | 786 | 221 | 547 | 18 | 29.9% | 0.005 | 0.263 | -0.258 | 0.71 | -202.83 |
| Structure break | 69 | 13 | 42 | 14 | 29.0% | -0.142 | 0.100 | -0.242 | 0.66 | -16.73 |
| Trendline | 31 | 10 | 20 | 1 | 35.5% | 0.288 | 0.404 | -0.116 | 0.87 | -3.59 |
| Consolidation | 91 | 23 | 67 | 1 | 26.4% | -0.093 | 0.257 | -0.351 | 0.62 | -31.90 |

## By symbol and interval

| Symbol | TF | Bars | Trades | Win rate | Net expectancy R | PF |
|---|---|---:|---:|---:|---:|---:|
| 1000PEPEUSDT | 5m | 8064 | 519 | 25.4% | -0.482 | 0.53 |
| KAIAUSDT | 5m | 8064 | 174 | 25.9% | -0.412 | 0.58 |
| PIPPINUSDT | 5m | 8064 | 493 | 26.2% | -0.253 | 0.70 |
| ZECUSDT | 5m | 8064 | 541 | 31.8% | -0.229 | 0.74 |
| ZKCUSDT | 5m | 8064 | 329 | 25.8% | -0.379 | 0.59 |

## Reproducibility

Raw candle files and SHA-256 checksums are listed in the JSON report. Re-run using npm run replay:formations:offline with the same CSV files and environment settings.
