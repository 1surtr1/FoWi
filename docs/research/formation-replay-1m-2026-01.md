# FoWi offline formation replay

- Source: Binance Vision historical archives only. No live Binance API requests were made.
- Data: 1000PEPEUSDT 1m (2026-01-01T00:00:00.000Z to 2026-01-31T23:59:00.000Z); KAIAUSDT 1m (2026-01-01T00:00:00.000Z to 2026-01-31T23:59:00.000Z); PIPPINUSDT 1m (2026-01-01T00:00:00.000Z to 2026-01-31T23:59:00.000Z); ZECUSDT 1m (2026-01-01T00:00:00.000Z to 2026-01-31T23:59:00.000Z); ZKCUSDT 1m (2026-01-01T00:00:00.000Z to 2026-01-31T23:59:00.000Z)
- Closed candles only; no future candles used to build the structure snapshot for the evaluated candle.
- One position per formation/symbol/timeframe lane; the lane is blocked until the simulated position exits.
- Entry: signal candle close; stop/target checked on following candles. If both hit within one candle, stop wins.
- Costs: 5 bps fee and 2 bps slippage per side. These are assumptions, not exchange-specific fee facts.
- Holding horizon: 120 bars; structure window: 240 candles.
- Initial complete-24h warmup bars skipped: 5995.
- This is a detector-behaviour study, not a Digash parity test, not a deployed portfolio simulation and not evidence of future profitability.

## By formation

| Formation | Trades | Targets | Stops | Time exits | Win rate | Gross exp. R | Avg costs R | Net exp. R | PF | Net R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Level bounce | 3339 | 885 | 2419 | 35 | 27.1% | 0.021 | 0.793 | -0.772 | 0.41 | -2578.81 |
| Level fakeout | 1976 | 514 | 1412 | 50 | 28.0% | 0.060 | 0.538 | -0.478 | 0.57 | -944.34 |
| Retest | 4287 | 1246 | 3000 | 41 | 29.7% | -0.022 | 0.631 | -0.653 | 0.43 | -2798.88 |
| Structure break | 235 | 67 | 138 | 30 | 34.5% | 0.015 | 0.234 | -0.219 | 0.71 | -51.55 |
| Trendline | 308 | 102 | 206 | 0 | 32.8% | 0.102 | 0.896 | -0.794 | 0.38 | -244.62 |
| Consolidation | 409 | 118 | 287 | 4 | 29.1% | -0.037 | 0.624 | -0.661 | 0.42 | -270.29 |

## By symbol and interval

| Symbol | TF | Bars | Trades | Win rate | Net expectancy R | PF |
|---|---|---:|---:|---:|---:|---:|
| 1000PEPEUSDT | 1m | 44640 | 2848 | 29.5% | -0.806 | 0.38 |
| KAIAUSDT | 1m | 44640 | 975 | 27.3% | -0.602 | 0.47 |
| PIPPINUSDT | 1m | 44640 | 2749 | 28.6% | -0.437 | 0.57 |
| ZECUSDT | 1m | 44640 | 2982 | 28.3% | -0.777 | 0.39 |
| ZKCUSDT | 1m | 44640 | 1000 | 29.8% | -0.485 | 0.54 |

## Reproducibility

Raw candle files and SHA-256 checksums are listed in the JSON report. Re-run using npm run replay:formations:offline with the same CSV files and environment settings.
