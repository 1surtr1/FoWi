# Frozen FoWi breakout filter — independent case-control evaluation

**Date:** 19 December 2026  
**Status:** Complete descriptive evaluation; no profitability claim.

## QA and cohort

- 55/55 unique observations calculated; 55/55 feature rows valid.
- Digash reference: 28 posts on 5m/15m; 27 are eligible under FoWi's existing symbol policy and one 15m SOLUSDT post is policy-ineligible.
- Controls: 27 random control points, each evaluated in both long and short directions; acceptance is counted if either direction passes.
- 5m: 17 eligible posts / 17 controls. 15m: 10 eligible posts / 10 controls.
- Positive observations use the last fully closed chart bar before the Telegram post. All 28 event anchors were checked against the source audit's `previousClosedBarTime`.
- All 55 observations have complete confirmation bars, preceding 20 bars, valid UTC-day VWAP and BTC 4h regime context.

## Primary results — policy-eligible events only

| Filter | TP/FN | FP/TN | Specificity | FPR | Sensitivity | Sample precision* |
|---|---:|---:|---:|---:|---:|---:|
| volume_RVOL_ge_1_2 | 16/11 | 9/18 | 66.7% | 33.3% | 59.3% | 64.0% |
| volume_RVOL_ge_1_5 | 15/12 | 4/23 | 85.2% | 14.8% | 55.6% | 78.9% |
| taker_delta_aligned_ge_0 | 20/7 | 27/0 | 0.0% | 100.0% | 74.1% | 42.6% |
| taker_delta_aligned_ge_0_10 | 9/18 | 19/8 | 29.6% | 70.4% | 33.3% | 32.1% |
| taker_delta_aligned_ge_0_20 | 4/23 | 14/13 | 48.1% | 51.9% | 14.8% | 22.2% |
| VWAP_direction_aligned | 23/4 | 27/0 | 0.0% | 100.0% | 85.2% | 46.0% |
| BTC_4H_regime_aligned | 17/10 | 27/0 | 0.0% | 100.0% | 63.0% | 38.6% |
| volume1_2_plus_delta0 | 12/15 | 9/18 | 66.7% | 33.3% | 44.4% | 57.1% |
| volume1_2_plus_delta0_10 | 5/22 | 5/22 | 81.5% | 18.5% | 18.5% | 50.0% |
| flow_plus_VWAP | 5/22 | 2/25 | 92.6% | 7.4% | 18.5% | 71.4% |
| flow_VWAP_BTC_regime | 3/24 | 0/27 | 100.0% | 0.0% | 11.1% | 100.0% |

### 5m only

| Filter | TP/FN | FP/TN | Specificity | FPR | Sensitivity | Sample precision* |
|---|---:|---:|---:|---:|---:|---:|
| volume_RVOL_ge_1_2 | 11/6 | 5/12 | 70.6% | 29.4% | 64.7% | 68.8% |
| volume_RVOL_ge_1_5 | 10/7 | 2/15 | 88.2% | 11.8% | 58.8% | 83.3% |
| taker_delta_aligned_ge_0 | 14/3 | 17/0 | 0.0% | 100.0% | 82.4% | 45.2% |
| taker_delta_aligned_ge_0_10 | 5/12 | 12/5 | 29.4% | 70.6% | 29.4% | 29.4% |
| taker_delta_aligned_ge_0_20 | 3/14 | 10/7 | 41.2% | 58.8% | 17.6% | 23.1% |
| VWAP_direction_aligned | 16/1 | 17/0 | 0.0% | 100.0% | 94.1% | 48.5% |
| BTC_4H_regime_aligned | 11/6 | 17/0 | 0.0% | 100.0% | 64.7% | 39.3% |
| volume1_2_plus_delta0 | 9/8 | 5/12 | 70.6% | 29.4% | 52.9% | 64.3% |
| volume1_2_plus_delta0_10 | 3/14 | 3/14 | 82.4% | 17.6% | 17.6% | 50.0% |
| flow_plus_VWAP | 3/14 | 1/16 | 94.1% | 5.9% | 17.6% | 75.0% |
| flow_VWAP_BTC_regime | 1/16 | 0/17 | 100.0% | 0.0% | 5.9% | 100.0% |

### 15m only

| Filter | TP/FN | FP/TN | Specificity | FPR | Sensitivity | Sample precision* |
|---|---:|---:|---:|---:|---:|---:|
| volume_RVOL_ge_1_2 | 5/5 | 4/6 | 60.0% | 40.0% | 50.0% | 55.6% |
| volume_RVOL_ge_1_5 | 5/5 | 2/8 | 80.0% | 20.0% | 50.0% | 71.4% |
| taker_delta_aligned_ge_0 | 6/4 | 10/0 | 0.0% | 100.0% | 60.0% | 37.5% |
| taker_delta_aligned_ge_0_10 | 4/6 | 7/3 | 30.0% | 70.0% | 40.0% | 36.4% |
| taker_delta_aligned_ge_0_20 | 1/9 | 4/6 | 60.0% | 40.0% | 10.0% | 20.0% |
| VWAP_direction_aligned | 7/3 | 10/0 | 0.0% | 100.0% | 70.0% | 41.2% |
| BTC_4H_regime_aligned | 6/4 | 10/0 | 0.0% | 100.0% | 60.0% | 37.5% |
| volume1_2_plus_delta0 | 3/7 | 4/6 | 60.0% | 40.0% | 30.0% | 42.9% |
| volume1_2_plus_delta0_10 | 2/8 | 2/8 | 80.0% | 20.0% | 20.0% | 50.0% |
| flow_plus_VWAP | 2/8 | 1/9 | 90.0% | 10.0% | 20.0% | 66.7% |
| flow_VWAP_BTC_regime | 2/8 | 0/10 | 100.0% | 0.0% | 20.0% | 100.0% |

## What the results say

- The best balanced accuracy among the available pre-set non-DOM filters is `volume_RVOL_ge_1.5`: specificity 85.2%, FPR 14.8%, sensitivity 55.6%. That is a useful trade-off to investigate, not proof of a strategy edge.
- `flow_plus_VWAP` is more selective: specificity 92.6%, FPR 7.4%, but sensitivity only 18.5% (5 of 27 eligible Digash examples retained).
- `flow_VWAP_BTC_regime` had 0/27 control acceptances (observed specificity 100%, FPR 0%), but retained only 3/27 eligible alerts (sensitivity 11.1%). For 0/27 false acceptances, the one-sided 95% exact binomial upper bound is approximately 10.5%, assuming independent controls. Zero observed false accepts is not evidence that the true rate is zero.
- VWAP-only and BTC-regime-only rules have 100% background acceptance in this directionless control test: one can almost always select whichever direction happens to align. They are not selective enough on their own.
- The stricter taker-delta thresholds suppress both controls and true Digash examples; they lose too many positives.
- 5m and 15m results differ materially. The 15m subgroup has only 10 eligible alerts and 10 controls, so its percentages are unstable.

## Unavailable filters

The previously train-selected `depth_0.2pct_aligned` filter, as well as `depth_1.0pct_aligned` and `flow_VWAP_BTC_depth0.2`, require historical Binance bookDepth snapshots. Those were not available for these 55 observations. No present-day order book was substituted for historical depth.

## Interpretation limits

- **Sample precision is not operational precision/PPV.** The evaluation is a deliberately balanced case-control sample (27 eligible positives and 27 controls); real-world prevalence of valid candidates is unknown.
- The 27 controls are random timestamps in six-hour windows without a matching timestamp in the captured Digash alert JSON. They are not candidate-level matched breakouts. The reported FPR is a background acceptance rate, not a fully calibrated production scanner FPR.
- The 117-message source is an event snapshot, not a proven complete Telegram export. All 10 dates in the source period contain at least one known event; the controls are quiet six-hour windows, not verified zero-alert days.
- Repeated Digash posts for the same symbol/day are not independent positives.
- This is not a forward-outcome or profitability test. It only measures how often the frozen feature filters accept observed Digash examples versus random background points.
- The test covers 5m and 15m only, matching the timeframe scope of the original frozen filter experiment. 1m, 1h and 1d posts were excluded from primary metrics.

## Frozen definitions

All thresholds and feature definitions were taken from `docs/research/level-breakout-filter-experiment-2026-12-14.md`: RVOL 1.2/1.5; direction-adjusted taker delta 0/0.10/0.20; UTC-day VWAP; BTC 4h EMA50/EMA200 regime. No threshold was tuned on this new sample.

*Sample precision = TP/(TP+FP), reported only as a descriptive within-sample statistic.
