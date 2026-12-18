# Digash pre-notification matched pseudo-controls — 1m/5m

- Positive notifications: **268**; unique symbol/TF/day groups: **257**; groups with controls: **226**.
- Positive publication range (UTC): **2026-11-25T21:33:30Z** to **2026-12-17T21:53:23Z**.
- Pre-notification pseudo-controls: **407** snapshots across **226** groups and **95** symbols. Threshold distributions use one median control per group.
- Excluded from the 307-post source because the pivot selector is only validated on 1m/5m: **39** posts (26 15m, 1 1d, 11 1h, 1 4h).
- Median control lead time before the first public post: **701 minutes**; by TF: 1m: 701 min, 5m: 3503 min.
- Control bar indices within each 1,500-bar pre-post context: **[399, 799, 1199]**.
- Matching stratum is symbol × timeframe × UTC date of the eventual first public post. Control timestamps themselves may fall on an earlier UTC date; median lead times above make this explicit.
- Each control is from a historical 400-bar block before the first post in its matched stratum; no public post for the symbol/timeframe within ±60 minutes of the control snapshot.
- These remain public-channel pseudo-controls, not verified detector backend non-events.

## Sample counts

| TF | Positive groups | Controls |
|---|---:|---:|
| 1m | 185 | 185 groups (320 snapshots) |
| 5m | 41 | 41 groups (87 snapshots) |

## Candidate pivot-pair selector parity

At each positive post's pre-notification snapshot, the 400-bar / radius-20 / pivot-age >=60m candidate selector chooses the nearest two same-side surviving pivots. Pair error is the best of direct/reversed ordering against the published pair.
| TF | Eligible posts | Pair returned | Within 25 bps | Within 5 bps | Pair match rate among returned |
|---|---:|---:|---:|---:|---:|
| 1m | 224 | 202 | 188 | 165 | 93.07% |
| 5m | 44 | 42 | 31 | 26 | 73.81% |
| Total | 268 | 244 | 219 | 191 | 89.75% |

## Threshold robustness on selector-confirmed groups

Restricting to **183** matched groups where the local positive pair selector is within 25 bps of the actual published levels:
| Feature | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr | 2.5 | 66.12% (n=183) | 3.83% (n=183) |
| approachSpeed5AtrPerHour | 1.0 | 89.07% (n=183) | 41.53% (n=183) |
| rvol20 | 1.5 | 55.19% (n=183) | 27.87% (n=183) |
| directionalDeltaRatio | 0.1 | 60.66% (n=183) | 28.96% (n=183) |

## Paired feature comparisons

Each first positive per symbol/TF/UTC-date-of-alert group is compared only with controls from that same matched stratum.
| Feature | Pair comparisons | Positive wins | Pooled win rate | Mean group win rate |
|---|---:|---:|---:|---:|
| nearDistanceAtr | 407 | 366 | 89.93% | 91.67% |
| farDistanceAtr | 407 | 392 | 96.31% | 96.98% |
| approachSpeed5AtrPerHour | 407 | 322 | 79.31% | 81.11% |
| approachSpeed15AtrPerHour | 407 | 327 | 80.34% | 80.09% |
| approachSpeed30AtrPerHour | 407 | 341 | 83.78% | 84.22% |
| rvol20 | 407 | 279 | 68.55% | 67.77% |
| tradesRvol20 | 407 | 277 | 68.06% | 66.89% |
| directionalDeltaRatio | 407 | 278 | 68.3% | 69.76% |
| rangeAtr | 407 | 273 | 67.08% | 66.3% |

## Threshold scan

| Test | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr_le | 0.5 | 1.33% (n=226) | 0.0% (n=226) |
| nearDistanceAtr_le | 1 | 7.52% (n=226) | 0.88% (n=226) |
| nearDistanceAtr_le | 1.5 | 22.57% (n=226) | 0.88% (n=226) |
| nearDistanceAtr_le | 2 | 42.92% (n=226) | 1.33% (n=226) |
| nearDistanceAtr_le | 2.5 | 63.72% (n=226) | 3.1% (n=226) |
| nearDistanceAtr_le | 3 | 78.32% (n=226) | 6.64% (n=226) |
| approachSpeed5AtrPerHour_ge | 0 | 90.71% (n=226) | 47.79% (n=226) |
| approachSpeed5AtrPerHour_ge | 0.25 | 88.94% (n=226) | 44.25% (n=226) |
| approachSpeed5AtrPerHour_ge | 0.5 | 88.94% (n=226) | 42.04% (n=226) |
| approachSpeed5AtrPerHour_ge | 1 | 88.05% (n=226) | 40.27% (n=226) |
| approachSpeed5AtrPerHour_ge | 2 | 85.4% (n=226) | 38.5% (n=226) |
| rvol20_ge | 1 | 72.57% (n=226) | 55.31% (n=226) |
| rvol20_ge | 1.5 | 56.64% (n=226) | 25.66% (n=226) |
| rvol20_ge | 2 | 45.13% (n=226) | 16.81% (n=226) |
| rvol20_ge | 3 | 30.53% (n=226) | 7.52% (n=226) |
| directionalDeltaRatio_ge | 0 | 73.89% (n=226) | 48.67% (n=226) |
| directionalDeltaRatio_ge | 0.1 | 58.41% (n=226) | 30.53% (n=226) |
| directionalDeltaRatio_ge | 0.2 | 44.69% (n=226) | 18.58% (n=226) |
| directionalDeltaRatio_ge | 0.3 | 28.32% (n=226) | 9.29% (n=226) |

## Threshold scan by timeframe

Each rate uses matched groups only; a single median is taken over each group's control snapshots.

### 1m

| Test | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr_le | 1 | 7.57% (n=185) | 1.08% (n=185) |
| nearDistanceAtr_le | 1.5 | 21.08% (n=185) | 1.08% (n=185) |
| nearDistanceAtr_le | 2 | 42.7% (n=185) | 1.62% (n=185) |
| nearDistanceAtr_le | 2.5 | 63.78% (n=185) | 3.24% (n=185) |
| nearDistanceAtr_le | 3 | 77.84% (n=185) | 5.41% (n=185) |
| approachSpeed5AtrPerHour_ge | 0 | 90.81% (n=185) | 50.27% (n=185) |
| approachSpeed5AtrPerHour_ge | 0.5 | 89.19% (n=185) | 47.03% (n=185) |
| approachSpeed5AtrPerHour_ge | 1 | 88.11% (n=185) | 45.41% (n=185) |
| approachSpeed5AtrPerHour_ge | 2 | 87.57% (n=185) | 43.78% (n=185) |
| rvol20_ge | 1 | 69.19% (n=185) | 56.76% (n=185) |
| rvol20_ge | 1.5 | 54.05% (n=185) | 25.95% (n=185) |
| rvol20_ge | 2 | 41.08% (n=185) | 17.84% (n=185) |
| rvol20_ge | 3 | 25.95% (n=185) | 7.57% (n=185) |

### 5m

| Test | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr_le | 1 | 7.32% (n=41) | 0.0% (n=41) |
| nearDistanceAtr_le | 1.5 | 29.27% (n=41) | 0.0% (n=41) |
| nearDistanceAtr_le | 2 | 43.9% (n=41) | 0.0% (n=41) |
| nearDistanceAtr_le | 2.5 | 63.41% (n=41) | 2.44% (n=41) |
| nearDistanceAtr_le | 3 | 80.49% (n=41) | 12.2% (n=41) |
| approachSpeed5AtrPerHour_ge | 0 | 90.24% (n=41) | 36.59% (n=41) |
| approachSpeed5AtrPerHour_ge | 0.5 | 87.8% (n=41) | 19.51% (n=41) |
| approachSpeed5AtrPerHour_ge | 1 | 87.8% (n=41) | 17.07% (n=41) |
| approachSpeed5AtrPerHour_ge | 2 | 75.61% (n=41) | 14.63% (n=41) |
| rvol20_ge | 1 | 87.8% (n=41) | 48.78% (n=41) |
| rvol20_ge | 1.5 | 68.29% (n=41) | 24.39% (n=41) |
| rvol20_ge | 2 | 63.41% (n=41) | 12.2% (n=41) |
| rvol20_ge | 3 | 51.22% (n=41) | 7.32% (n=41) |

## Median and interquartile range (one row per matched group)

| Feature | Positive median [P25, P75] | Control-group median [P25, P75] |
| nearDistanceAtr | 2.14 [1.564, 2.904] | 7.119 [4.881, 10.87] |
| farDistanceAtr | 2.997 [2.17, 3.687] | 11.96 [8.307, 15.48] |
| levelGapAtr | 0.6981 [0.3818, 1.089] | 3.28 [1.551, 5.445] |
| approachSpeed5AtrPerHour | 15.49 [4.943, 28.49] | -0.4797 [-7.664, 8.012] |
| approachSpeed15AtrPerHour | 9.235 [3.148, 14.87] | -0.09859 [-4.929, 4.366] |
| approachSpeed30AtrPerHour | 5.962 [2.049, 8.908] | -0.5852 [-3.398, 2.177] |
| rvol20 | 1.703 [0.9265, 3.489] | 1.066 [0.7497, 1.552] |
| tradesRvol20 | 1.532 [0.98, 2.502] | 1.02 [0.8137, 1.357] |
| directionalDeltaRatio | 0.1736 [-0.01119, 0.3263] | -0.007082 [-0.2121, 0.1349] |
| rangeAtr | 1.208 [0.8458, 1.72] | 0.9144 [0.7337, 1.15] |
| bodyAtr | 0.01917 [-0.558, 0.8008] | 0 [-0.3305, 0.3699] |

## Feature definitions

- `nearDistanceAtr` and `farDistanceAtr`: signed distance from the latest completed close to the nearest/farther same-side level, divided by Wilder ATR(14).
- `approachSpeed5/15/30AtrPerHour`: decrease in signed distance over the preceding 5/15/30 candles, normalized by ATR and elapsed hours; positive means moving toward the level.
- `rvol20`: current candle quote volume divided by the median of the previous 20 candles.
- `directionalDeltaRatio`: taker-buy quote volume minus taker-sell quote volume, divided by total quote volume, with sign oriented toward the expected break (buy aggression for resistance; sell aggression for support).
- Selector parity is a best pair match to the two published levels; it validates the local reconstruction used to form controls, not the private server implementation.
- Threshold rates use one median control snapshot per matched symbol/TF/event-date group; paired win rates compare each positive with its available raw controls and are clustered by group.
- The selector-confirmed sensitivity uses only first positive events whose reconstructed pair is within 25 bps of the published pair; results are reported separately from the full matched sample.

## Limitations

- Each control is sampled from a pre-notification historical context within a symbol/timeframe/UTC-date-of-event stratum that later has at least one public LevelBreak post. The control snapshot may lie on an earlier UTC date. This is an event-conditioned risk set, not a random sample of all Binance symbols or all no-alert days.
- A control is a candle snapshot with no public Telegram LevelBreak post for the same symbol/timeframe within +/-60 minutes. It cannot prove the private Digash backend had no candidate or suppressed no alert.
- Control snapshots are spaced at least 400 bars apart; their 400-bar lookback windows do not overlap.
- Control levels are reconstructed with the local 400-bar / radius-20 / pivot-age >=60m hypothesis, not verified private backend parity.
- Only 1m and 5m are included because the selector hypothesis is not validated on higher timeframes.
- Taker delta is approximated from candle taker_buy_quote_volume; it is not tick-level aggTrades delta and cannot reveal the exchange order book.

## Rebuilding the raw control contexts

The frozen sampling plan is `docs/research/digash-negative-controls-context-manifest-2026-12-19.json`. Raw Binance USD-M klines are intentionally kept out of Git; recreate them from the public endpoint with:

```bash
python3 scripts/fetch-digash-negative-control-contexts.py
```


## Reproduction

```bash
python3 scripts/analyse-digash-independent-negative-controls.py \
  --input docs/research/digash-free-breakout-exact-timestamps-2026-11-25-to-17.json \
  --context-dir data/research_sources/digash-negative-controls-context-2026-12-19 \
  --output-json docs/research/digash-independent-negative-controls-2026-12-19.json \
  --output-md docs/research/digash-independent-negative-controls-2026-12-19.md
```
