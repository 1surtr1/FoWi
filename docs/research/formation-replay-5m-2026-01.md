# FoWi offline formation replay

- Source: Binance Vision historical archives only. No live Binance API requests were made.
- Data: 1000PEPEUSDT 5m (2026-01-01T00:00:00.000Z to 2026-01-31T23:55:00.000Z); KAIAUSDT 5m (2026-01-01T00:00:00.000Z to 2026-01-31T23:55:00.000Z); PIPPINUSDT 5m (2026-01-01T00:00:00.000Z to 2026-01-31T23:55:00.000Z); ZECUSDT 5m (2026-01-01T00:00:00.000Z to 2026-01-31T23:55:00.000Z); ZKCUSDT 5m (2026-01-01T00:00:00.000Z to 2026-01-31T23:55:00.000Z)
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
| Level bounce | 615 | 158 | 443 | 14 | 27.6% | 0.007 | 0.341 | -0.335 | 0.66 | -205.72 |
| Level fakeout | 469 | 105 | 335 | 29 | 26.9% | -0.115 | 0.274 | -0.389 | 0.58 | -182.43 |
| Retest | 813 | 233 | 561 | 19 | 30.4% | -0.038 | 0.299 | -0.337 | 0.63 | -273.85 |
| Structure break | 54 | 18 | 27 | 9 | 46.3% | 0.265 | 0.112 | 0.153 | 1.26 | 8.28 |
| Trendline | 31 | 9 | 21 | 1 | 29.0% | -0.032 | 0.439 | -0.471 | 0.50 | -14.60 |
| Consolidation | 112 | 33 | 77 | 2 | 31.3% | -0.080 | 0.277 | -0.357 | 0.60 | -39.94 |

## By symbol and interval

| Symbol | TF | Bars | Trades | Win rate | Net expectancy R | PF |
|---|---|---:|---:|---:|---:|---:|
| 1000PEPEUSDT | 5m | 8928 | 542 | 31.4% | -0.398 | 0.58 |
| KAIAUSDT | 5m | 8928 | 191 | 30.4% | -0.290 | 0.67 |
| PIPPINUSDT | 5m | 8928 | 564 | 30.0% | -0.159 | 0.81 |
| ZECUSDT | 5m | 8928 | 570 | 26.5% | -0.467 | 0.53 |
| ZKCUSDT | 5m | 8928 | 227 | 28.2% | -0.358 | 0.60 |

## Reproducibility

Raw candle files and SHA-256 checksums are listed in the JSON report. Re-run using npm run replay:formations:offline with the same CSV files and environment settings.
