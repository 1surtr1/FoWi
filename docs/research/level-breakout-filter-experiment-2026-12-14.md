# FoWi breakout-quality filters — 14 December 2026

## Baseline and experiment design

- Baseline: close-confirmed, stop 1 ATR, target 1R; 7,390 train / 2,865 holdout trades.
- Entry, stop, target, 72-bar watch TTL, execution horizon, fees and slippage are unchanged; only candidate acceptance is filtered.
- Filters are computed from information available at the completed confirmation candle, before the next 1m entry fill.
- Rejected candidates do not occupy a trade; the next candidate in that symbol/timeframe lane may become eligible. Cooldown is replayed for every filtered strategy.
- Costs: 5 bps commission + 2 bps slippage per side. Train Jan–Aug 2026 UTC; holdout Sep–Nov 2026 UTC.

## Feature rules

| Feature | Definition |
|---|---|
| Volume | Confirmation candle quote volume / mean quote volume of preceding 20 completed candles. Thresholds: 1.2x and 1.5x. |
| Taker delta | 2 x taker-buy quote volume / quote volume - 1, direction-adjusted. Thresholds: 0, 0.10, 0.20. |
| VWAP | UTC-day cumulative quote/base volume through confirmation candle; long above, short below. |
| Market regime | BTC 4H: bull = close above EMA200 and EMA50 above EMA200; bear inverse. Only aligned directions pass. |
| Depth-band imbalance | Binance bookDepth cumulative notional at +/-0.2% and +/-1%; latest snapshot before entry, <=60s old. Not full L2. |

## Results

| Filter | Train n | Train exp. | Train PF | Holdout n | Holdout exp. | Holdout PF | Holdout net R | Delta vs baseline |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | 7390 | -0.405R | 0.43 | 2865 | -0.353R | 0.48 | -1010.553R | 0.000R |
| volume_RVOL_ge_1.2 | 4983 | -0.411R | 0.42 | 1909 | -0.356R | 0.48 | -679.358R | -0.003R |
| volume_RVOL_ge_1.5 | 4116 | -0.399R | 0.43 | 1593 | -0.365R | 0.47 | -582.213R | -0.013R |
| taker_delta_aligned_ge_0 | 6709 | -0.405R | 0.43 | 2628 | -0.356R | 0.48 | -936.785R | -0.004R |
| taker_delta_aligned_ge_0.10 | 5865 | -0.411R | 0.42 | 2287 | -0.364R | 0.47 | -833.087R | -0.012R |
| taker_delta_aligned_ge_0.20 | 4451 | -0.415R | 0.42 | 1741 | -0.378R | 0.46 | -658.464R | -0.025R |
| VWAP_direction_aligned | 5715 | -0.393R | 0.44 | 2182 | -0.331R | 0.50 | -721.660R | 0.022R |
| BTC_4H_regime_aligned | 2986 | -0.399R | 0.43 | 1304 | -0.327R | 0.50 | -426.916R | 0.025R |
| depth_0.2pct_aligned | 3383 | -0.382R | 0.45 | 1285 | -0.354R | 0.48 | -454.552R | -0.001R |
| depth_1.0pct_aligned | 2750 | -0.451R | 0.39 | 961 | -0.364R | 0.47 | -349.525R | -0.011R |
| volume1.2_plus_delta0 | 4589 | -0.415R | 0.42 | 1762 | -0.357R | 0.48 | -628.360R | -0.004R |
| volume1.2_plus_delta0.10 | 4069 | -0.422R | 0.41 | 1550 | -0.366R | 0.47 | -567.380R | -0.013R |
| flow_plus_VWAP | 3375 | -0.412R | 0.42 | 1281 | -0.360R | 0.47 | -461.451R | -0.008R |
| flow_VWAP_BTC_regime | 1360 | -0.409R | 0.42 | 573 | -0.297R | 0.53 | -170.238R | 0.056R |
| flow_VWAP_BTC_depth0.2 | 704 | -0.380R | 0.45 | 300 | -0.293R | 0.54 | -87.997R | 0.059R |

## Depth availability and matched baseline

- Fresh depth snapshots: 9,842/10,455 candidates (94.1%).
- Unique symbol/day archives requested: 1,972; missing/empty archives: 82.
- Baseline on same depth-available sample: train 6854 trades, -0.408R; holdout 2799 trades, -0.353R.

## Train-selected filter


- Selected by train only: **depth_0.2pct_aligned**.
- Train expectancy: baseline -0.405R vs selected -0.382R.
- Holdout: baseline 2865 trades / -0.353R; selected 1285 trades / -0.354R.
- Selected holdout moving-block 95% CI: -0.413R to -0.298R.
- Baseline holdout moving-block 95% CI: -0.400R to -0.311R.


## Interpretation

- No tested filter produced positive holdout expectancy.
- The filter selected using train data only was `depth_0.2pct_aligned`. Its holdout expectancy was -0.353R versus -0.353R for baseline, a difference of -0.001R per trade. It did not improve out of sample.
- VWAP-only and BTC 4H-regime-only filters had better holdout expectancy by +0.022R and +0.025R per trade, respectively, but both remained negative. Because 15 filters were examined, these are descriptive findings rather than proof of an edge.
- Flow + VWAP + BTC regime had 1,360 train / 573 holdout trades and -0.297R holdout expectancy. Adding the 0.2% depth condition had 704 / 300 trades and -0.293R. Both combined filters failed the pre-set train-sample requirement of 1,847 trades, so they were not selected. Treat these as hypotheses for a new, pre-registered test, not successful strategies.
- The highest train expectancy among all rows was -0.380R for flow_VWAP_BTC_depth0.2, but it had only 704 train trades and failed the sample-size cutoff. Among filters meeting the cutoff, depth_0.2pct_aligned was least-bad on train and slightly worse than baseline on holdout. RVOL and taker-delta-only filters did not improve holdout expectancy; the 1.0% depth filter was worse on both splits.
- The baseline and train-selected-filter holdout bootstrap intervals overlap substantially and both remain below zero. This does not establish a statistically reliable improvement.

## By timeframe

| TF | Baseline train n/exp | Filter train n/exp | Baseline holdout n/exp | Filter holdout n/exp |
|---|---:|---:|---:|---:|
| 5m | 5450 / -0.458R | 2407 / -0.440R | 2172 / -0.397R | 906 / -0.407R |
| 15m | 1940 / -0.255R | 976 / -0.240R | 693 / -0.213R | 379 / -0.227R |

## Limitations

- Binance bookDepth is periodic cumulative depth by percentage bands, not a reconstructed price-level DOM. It does not show exact queue position or every wall movement.
- Kline taker delta is aggregated per-candle aggressive volume, not tick-by-tick order-flow sequencing.
- VWAP uses UTC-day boundaries; another session definition may differ.
- BTC 4H EMA regime is one transparent regime proxy, not a complete market-state model.
- Six contracts and one calendar year are a limited sample. The selected filter needs untouched forward validation; results are not a universal trading edge.

## Reproduction

1. Generate the fixed close-confirmed candidate set with `CANDIDATES_OUTPUT=/tmp/fowi-filter-experiment/candidates.json OUTPUT=/tmp/fowi-filter-experiment/baseline.md JSON_OUTPUT=/tmp/fowi-filter-experiment/baseline.json npx tsx scripts/formation-level-breakout-backtest.ts`.
2. Ensure the baseline 1m and 5m/15m Binance Vision archives are present under `data/historical/`.
3. Run `python3 scripts/formation-level-breakout-filter-experiment.py`. It downloads the missing BTCUSDT 4h context and retrieves daily bookDepth archives from Binance Vision on demand; unavailable depth archives are excluded and reported.
