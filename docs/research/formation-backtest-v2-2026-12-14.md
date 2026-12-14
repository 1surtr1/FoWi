# FoWi formation backtest v2 — 14 December 2026

## Method

- Structure snapshot is calculated from bars strictly before the signal bar.
- Signal is detected after the signal candle has closed; simulated market entry is the next candle open.
- Stops/targets are checked from the entry candle onward; if stop and target touch in one candle, stop wins.
- Gaps are filled at the worse open for stops and the better open for targets; a gap that invalidates the entry before fill is skipped.
- Each formation kind is blocked for a symbol/timeframe until its simulated trade exits; different formation types are evaluated as independent strategies.
- Costs are fixed stress assumptions: commission and slippage each side; funding, queue position and market impact are not modeled.
- Chronological holdout begins on 2026-09-01 UTC; no parameters were optimized on either split.
- MSS is context-only until its first retest confirms; the trade is simulated only from the retest confirmation candle.
- BOS is a separate continuation candidate. Trendline break retests are counted separately from the breakout trade outcome.
- Level breakout is not replayed because it requires a live, unfinished candle; historical OHLC close-only archives cannot reconstruct its intrabar alert timestamp.
- Depth-dependent Density reaction, Falling knife and Limit order bounce are excluded because historical L2/order-book wall snapshots are unavailable.
- Market structure, Impulse and Volume splash are context labels, not independent entry strategies; their unique event counts are reported separately.
- This is a research replay of FoWi's current detector rules, not a Digash parity test or a deployable portfolio simulation.
- At the next-open fill, executable geometric R/R is rechecked; entries below 1.35R are excluded.
- Dataset: 12 symbol/timeframe lanes; 769,536 candles across six USD-M contracts, 5m and 15m, January–November 2026.
- Data split: train through 2026-08-31; holdout from 2026-09-01 UTC.
- Baseline costs per side: 5 bps commission + 2 bps slippage.
- Stress costs per side: 10 bps commission + 4 bps slippage (modeled by doubling observed execution-cost R).
- Horizon: 72 bars. Entries use the next candle open after signal/retest confirmation.
- Skipped for incomplete 24h context: 0 bars; gap / executable R/R entries skipped: 610.
- MSS candidates blocked by an already-open MSS position: 16.
- Boundary-crossing trades excluded from train-only statistics: 18.

## By formation — net R expectancy (baseline)

| Formation | Train trades | Train WR | Train exp. | Train PF | Holdout trades | Holdout WR | Holdout exp. | Holdout PF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Level bounce | 12295 | 27.9% | -0.384R | 0.61 | 4910 | 27.7% | -0.343R | 0.64 |
| Level fakeout | 16201 | 25.9% | -0.456R | 0.58 | 6511 | 25.8% | -0.418R | 0.60 |
| Retest | 35833 | 28.3% | -0.590R | 0.48 | 13884 | 28.6% | -0.501R | 0.53 |
| MSS | 608 | 34.2% | -0.337R | 0.65 | 173 | 28.9% | -0.456R | 0.53 |
| BOS | 3678 | 37.5% | -0.109R | 0.83 | 1496 | 37.0% | -0.136R | 0.78 |
| Trendline | 2424 | 27.9% | -0.447R | 0.57 | 1004 | 25.9% | -0.494R | 0.53 |
| Trendline break | 326 | 41.1% | -0.033R | 0.95 | 100 | 40.0% | -0.069R | 0.89 |
| Consolidation | 1791 | 27.4% | -0.493R | 0.51 | 736 | 28.4% | -0.424R | 0.56 |

## Whole sample — cost-aware

| Formation | Trades | WR | Gross exp. | Net exp. | Avg cost | PF | Net R | Target | Stop | Time |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Level bounce | 17212 | 27.9% | -0.027R | -0.372R | 0.345R | 0.62 | -6401.12R | 4306 | 12326 | 580 |
| Level fakeout | 22712 | 25.9% | 0.006R | -0.445R | 0.452R | 0.59 | -10115.76R | 5324 | 16752 | 636 |
| Retest | 49721 | 28.4% | -0.011R | -0.565R | 0.553R | 0.49 | -28085.80R | 13717 | 35520 | 484 |
| MSS | 781 | 33.0% | 0.073R | -0.363R | 0.436R | 0.62 | -283.55R | 247 | 523 | 11 |
| BOS | 5180 | 37.4% | 0.000R | -0.117R | 0.117R | 0.81 | -606.25R | 1136 | 2690 | 1354 |
| Trendline | 3428 | 27.3% | -0.023R | -0.461R | 0.438R | 0.56 | -1579.44R | 884 | 2479 | 65 |
| Trendline break | 427 | 40.7% | 0.119R | -0.042R | 0.161R | 0.93 | -17.76R | 115 | 214 | 98 |
| Consolidation | 2527 | 27.7% | -0.112R | -0.473R | 0.361R | 0.52 | -1195.29R | 668 | 1815 | 44 |

## Cost stress — 10 bps fee + 4 bps slippage per side

| Scope | Trades | Net exp. | PF | Net R |
|---|---:|---:|---:|---:|
| All | 101988 | -0.936R | 0.33 | -95434.11R |
| Train | 73156 | -0.971R | 0.32 | -71030.82R |
| Holdout | 28814 | -0.847R | 0.36 | -24409.93R |

## Stress by formation — holdout

| Formation | Holdout trades | Baseline exp. | Stress exp. | Stress PF |
|---|---:|---:|---:|---:|
| Level bounce | 4910 | -0.343R | -0.647R | 0.44 |
| Level fakeout | 6511 | -0.418R | -0.822R | 0.39 |
| Retest | 13884 | -0.501R | -1.001R | 0.31 |
| MSS | 173 | -0.456R | -0.811R | 0.34 |
| BOS | 1496 | -0.136R | -0.244R | 0.65 |
| Trendline | 1004 | -0.494R | -0.888R | 0.34 |
| Trendline break | 100 | -0.069R | -0.195R | 0.72 |
| Consolidation | 736 | -0.424R | -0.760R | 0.37 |

## By timeframe — baseline

| TF | Trades | WR | Gross exp. | Net exp. | PF | Train exp. | Holdout exp. |
|---|---:|---:|---:|---:|---:|---:|---:|
| 5m | 76703 | 28.2% | -0.013R | -0.530R | 0.51 | -0.549R | -0.483R |
| 15m | 25285 | 28.5% | -0.004R | -0.301R | 0.68 | -0.311R | -0.278R |

## Context and lifecycle checks

| Metric | Count |
|---|---:|
| Market structure | 80048 |
| Impulse | 16297 |
| Volume splash | 71072 |
| mssDetected | 1344 |
| mssFirstRetestCandidates | 810 |
| mssFirstRetestFailed | 463 |
| mssRetestHeldButRejectedByRr | 63 |
| mssStillWaitingAtEnd | 8 |
| trendlineBreakConfirmed | 444 |
| trendlineWickRejected | 551 |
| trendlineRetestedFromNewSide | 252 |
| trendlineBreakFailed | 393 |

## Per symbol/timeframe

| Symbol | TF | Bars | Trades | Net exp. | PF |
|---|---|---:|---:|---:|---:|
| 1000PEPEUSDT | 15m | 32064 | 4344 | -0.361R | 0.62 |
| 1000PEPEUSDT | 5m | 96192 | 13129 | -0.581R | 0.48 |
| ARBUSDT | 15m | 32064 | 4386 | -0.334R | 0.64 |
| ARBUSDT | 5m | 96192 | 12208 | -0.513R | 0.53 |
| HYPEUSDT | 15m | 32064 | 4405 | -0.336R | 0.65 |
| HYPEUSDT | 5m | 96192 | 13417 | -0.599R | 0.47 |
| INJUSDT | 15m | 32064 | 4248 | -0.270R | 0.70 |
| INJUSDT | 5m | 96192 | 13257 | -0.527R | 0.51 |
| STRKUSDT | 15m | 32064 | 3759 | -0.269R | 0.70 |
| STRKUSDT | 5m | 96192 | 11230 | -0.467R | 0.56 |
| ZECUSDT | 15m | 32064 | 4143 | -0.227R | 0.74 |
| ZECUSDT | 5m | 96192 | 13462 | -0.483R | 0.54 |

## Data coverage

| Symbol | TF | Bars | From | To |
|---|---|---:|---|---|
| 1000PEPEUSDT | 15m | 32064 | 2026-01-01 | 2026-11-30 |
| 1000PEPEUSDT | 5m | 96192 | 2026-01-01 | 2026-11-30 |
| ARBUSDT | 15m | 32064 | 2026-01-01 | 2026-11-30 |
| ARBUSDT | 5m | 96192 | 2026-01-01 | 2026-11-30 |
| HYPEUSDT | 15m | 32064 | 2026-01-01 | 2026-11-30 |
| HYPEUSDT | 5m | 96192 | 2026-01-01 | 2026-11-30 |
| INJUSDT | 15m | 32064 | 2026-01-01 | 2026-11-30 |
| INJUSDT | 5m | 96192 | 2026-01-01 | 2026-11-30 |
| STRKUSDT | 15m | 32064 | 2026-01-01 | 2026-11-30 |
| STRKUSDT | 5m | 96192 | 2026-01-01 | 2026-11-30 |
| ZECUSDT | 15m | 32064 | 2026-01-01 | 2026-11-30 |
| ZECUSDT | 5m | 96192 | 2026-01-01 | 2026-11-30 |

## Holdout robustness — 7-day moving-block bootstrap

- 91 UTC calendar days; 12,000 replicates; 7-day moving blocks.
- All contracts and both timeframes are resampled together by day to preserve same-day cross-asset dependence.
- Confidence intervals are for mean R per trade; P(net > 0) is the share of bootstrap replicates with positive net expectancy, not a p-value.

| Formation | Trades | Net exp. | Net 95% CI | Gross exp. | Gross 95% CI | P(net > 0) |
|---|---:|---:|---:|---:|---:|---:|
| ALL | 28814 | -0.433R | [-0.452, -0.412] | -0.018R | [-0.036, -0.001] | 0.000 |
| Level bounce | 4910 | -0.343R | [-0.389, -0.300] | -0.039R | [-0.082, +0.002] | 0.000 |
| Level fakeout | 6511 | -0.418R | [-0.459, -0.370] | -0.013R | [-0.055, +0.031] | 0.000 |
| Retest | 13884 | -0.501R | [-0.543, -0.464] | -0.001R | [-0.045, +0.033] | 0.000 |
| MSS | 173 | -0.456R | [-0.669, -0.239] | -0.100R | [-0.323, +0.124] | 0.000 |
| BOS | 1496 | -0.136R | [-0.205, -0.042] | -0.028R | [-0.093, +0.063] | 0.001 |
| Trendline | 1004 | -0.494R | [-0.597, -0.403] | -0.099R | [-0.202, -0.002] | 0.000 |
| Trendline break | 100 | -0.069R | [-0.289, +0.151] | +0.057R | [-0.164, +0.281] | 0.234 |
| Consolidation | 736 | -0.424R | [-0.551, -0.308] | -0.089R | [-0.217, +0.025] | 0.000 |

The block bootstrap accounts for some serial and cross-asset clustering. It does not make the trades independent and cannot correct for the restricted six-contract universe, the one-year sample, or unobserved execution conditions.
## Limitations

OHLCV cannot reproduce historical DOM walls, intrabar level-breakout alerts, funding payments, spread changes, queue priority or market impact. Density reaction, falling knife and limit-order bounce are not trade-tested without historical L2 data. The level-breakout warning requires an unfinished candle, so monthly close-only klines cannot reconstruct its true intrabar alert timestamp. Context-only labels are counted but not assigned PnL. Results test FoWi's current public-rule implementations, not Digash's private/proprietary logic. Six symbols and one year are a research sample, not proof of a universal edge.
