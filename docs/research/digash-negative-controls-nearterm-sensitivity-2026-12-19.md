# Digash pre-notification matched pseudo-controls — 1m/5m

- Positive notifications: **268**; unique symbol/TF/day groups: **257**; groups with controls: **188**.
- Positive publication range (UTC): **2026-11-25T21:33:30Z** to **2026-12-17T21:53:23Z**.
- Pre-notification pseudo-controls: **305** snapshots across **188** groups and **80** symbols. Threshold distributions use one median control per group.
- Excluded from the 307-post source because the pivot selector is only validated on 1m/5m: **39** posts (26 15m, 1 1d, 11 1h, 1 4h).
- Median control lead time before the first public post: **200 minutes**; by TF: 1m: 101 min, 5m: 504 min.
- Control bar indices within each 1,500-bar pre-post context: **[1299, 1399]**.
- Matching stratum is symbol × timeframe × UTC date of the eventual first public post. Control timestamps themselves may fall on an earlier UTC date; median lead times above make this explicit.
- Each control is from a historical 400-bar block before the first post in its matched stratum; no public post for the symbol/timeframe within ±60 minutes of the control snapshot.
- These remain public-channel pseudo-controls, not verified detector backend non-events.

## Sample counts

| TF | Positive groups | Controls |
|---|---:|---:|
| 1m | 150 | 150 groups (242 snapshots) |
| 5m | 38 | 38 groups (63 snapshots) |

## Candidate pivot-pair selector parity

At each positive post's pre-notification snapshot, the 400-bar / radius-20 / pivot-age >=60m candidate selector chooses the nearest two same-side surviving pivots. Pair error is the best of direct/reversed ordering against the published pair.
| TF | Eligible posts | Pair returned | Within 25 bps | Within 5 bps | Pair match rate among returned |
|---|---:|---:|---:|---:|---:|
| 1m | 224 | 202 | 188 | 165 | 93.07% |
| 5m | 44 | 42 | 31 | 26 | 73.81% |
| Total | 268 | 244 | 219 | 191 | 89.75% |

## Threshold robustness on selector-confirmed groups

Restricting to **147** matched groups where the local positive pair selector is within 25 bps of the actual published levels:
| Feature | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr | 2.5 | 70.07% (n=147) | 6.12% (n=147) |
| approachSpeed5AtrPerHour | 1.0 | 89.12% (n=147) | 46.26% (n=147) |
| rvol20 | 1.5 | 51.7% (n=147) | 20.41% (n=147) |
| directionalDeltaRatio | 0.1 | 59.18% (n=147) | 40.14% (n=147) |

## Paired feature comparisons

Each first positive per symbol/TF/UTC-date-of-alert group is compared only with controls from that same matched stratum.
| Feature | Pair comparisons | Positive wins | Pooled win rate | Mean group win rate |
|---|---:|---:|---:|---:|
| nearDistanceAtr | 305 | 278 | 91.15% | 90.43% |
| farDistanceAtr | 305 | 294 | 96.39% | 96.28% |
| approachSpeed5AtrPerHour | 305 | 253 | 82.95% | 82.98% |
| approachSpeed15AtrPerHour | 305 | 254 | 83.28% | 83.78% |
| approachSpeed30AtrPerHour | 305 | 263 | 86.23% | 86.44% |
| rvol20 | 305 | 228 | 74.75% | 73.67% |
| tradesRvol20 | 305 | 234 | 76.72% | 75.0% |
| directionalDeltaRatio | 305 | 191 | 62.62% | 62.23% |
| rangeAtr | 305 | 216 | 70.82% | 69.15% |

## Threshold scan

| Test | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr_le | 0.5 | 1.6% (n=188) | 0.53% (n=188) |
| nearDistanceAtr_le | 1 | 8.51% (n=188) | 0.53% (n=188) |
| nearDistanceAtr_le | 1.5 | 25.0% (n=188) | 0.53% (n=188) |
| nearDistanceAtr_le | 2 | 44.68% (n=188) | 2.66% (n=188) |
| nearDistanceAtr_le | 2.5 | 67.55% (n=188) | 5.85% (n=188) |
| nearDistanceAtr_le | 3 | 80.85% (n=188) | 12.23% (n=188) |
| approachSpeed5AtrPerHour_ge | 0 | 90.43% (n=188) | 52.13% (n=188) |
| approachSpeed5AtrPerHour_ge | 0.25 | 89.36% (n=188) | 50.53% (n=188) |
| approachSpeed5AtrPerHour_ge | 0.5 | 89.36% (n=188) | 49.47% (n=188) |
| approachSpeed5AtrPerHour_ge | 1 | 88.3% (n=188) | 46.81% (n=188) |
| approachSpeed5AtrPerHour_ge | 2 | 85.11% (n=188) | 40.43% (n=188) |
| rvol20_ge | 1 | 72.87% (n=188) | 47.87% (n=188) |
| rvol20_ge | 1.5 | 53.19% (n=188) | 23.94% (n=188) |
| rvol20_ge | 2 | 41.49% (n=188) | 12.23% (n=188) |
| rvol20_ge | 3 | 28.72% (n=188) | 3.72% (n=188) |
| directionalDeltaRatio_ge | 0 | 72.87% (n=188) | 52.13% (n=188) |
| directionalDeltaRatio_ge | 0.1 | 56.91% (n=188) | 35.64% (n=188) |
| directionalDeltaRatio_ge | 0.2 | 42.55% (n=188) | 24.47% (n=188) |
| directionalDeltaRatio_ge | 0.3 | 27.66% (n=188) | 14.89% (n=188) |

## Threshold scan by timeframe

Each rate uses matched groups only; a single median is taken over each group's control snapshots.

### 1m

| Test | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr_le | 1 | 8.67% (n=150) | 0.0% (n=150) |
| nearDistanceAtr_le | 1.5 | 24.67% (n=150) | 0.0% (n=150) |
| nearDistanceAtr_le | 2 | 45.33% (n=150) | 2.0% (n=150) |
| nearDistanceAtr_le | 2.5 | 68.67% (n=150) | 4.0% (n=150) |
| nearDistanceAtr_le | 3 | 80.67% (n=150) | 8.0% (n=150) |
| approachSpeed5AtrPerHour_ge | 0 | 90.67% (n=150) | 51.33% (n=150) |
| approachSpeed5AtrPerHour_ge | 0.5 | 90.0% (n=150) | 50.0% (n=150) |
| approachSpeed5AtrPerHour_ge | 1 | 88.67% (n=150) | 48.67% (n=150) |
| approachSpeed5AtrPerHour_ge | 2 | 88.0% (n=150) | 44.67% (n=150) |
| rvol20_ge | 1 | 70.0% (n=150) | 50.0% (n=150) |
| rvol20_ge | 1.5 | 51.33% (n=150) | 26.0% (n=150) |
| rvol20_ge | 2 | 38.0% (n=150) | 12.67% (n=150) |
| rvol20_ge | 3 | 25.33% (n=150) | 4.67% (n=150) |

### 5m

| Test | Threshold | Positive rate | Control rate |
|---|---:|---:|---:|
| nearDistanceAtr_le | 1 | 7.89% (n=38) | 2.63% (n=38) |
| nearDistanceAtr_le | 1.5 | 26.32% (n=38) | 2.63% (n=38) |
| nearDistanceAtr_le | 2 | 42.11% (n=38) | 5.26% (n=38) |
| nearDistanceAtr_le | 2.5 | 63.16% (n=38) | 13.16% (n=38) |
| nearDistanceAtr_le | 3 | 81.58% (n=38) | 28.95% (n=38) |
| approachSpeed5AtrPerHour_ge | 0 | 89.47% (n=38) | 55.26% (n=38) |
| approachSpeed5AtrPerHour_ge | 0.5 | 86.84% (n=38) | 47.37% (n=38) |
| approachSpeed5AtrPerHour_ge | 1 | 86.84% (n=38) | 39.47% (n=38) |
| approachSpeed5AtrPerHour_ge | 2 | 73.68% (n=38) | 23.68% (n=38) |
| rvol20_ge | 1 | 84.21% (n=38) | 39.47% (n=38) |
| rvol20_ge | 1.5 | 60.53% (n=38) | 15.79% (n=38) |
| rvol20_ge | 2 | 55.26% (n=38) | 10.53% (n=38) |
| rvol20_ge | 3 | 42.11% (n=38) | 0.0% (n=38) |

## Median and interquartile range (one row per matched group)

| Feature | Positive median [P25, P75] | Control-group median [P25, P75] |
| nearDistanceAtr | 2.131 [1.496, 2.82] | 5.876 [3.904, 7.773] |
| farDistanceAtr | 2.965 [2.13, 3.669] | 8.61 [6.393, 12.26] |
| levelGapAtr | 0.6478 [0.3732, 1.102] | 2.476 [1.106, 4.846] |
| approachSpeed5AtrPerHour | 15.59 [5.022, 26.74] | 0.2871 [-6.811, 7.338] |
| approachSpeed15AtrPerHour | 8.755 [3.025, 14.87] | -0.3999 [-3.369, 4.739] |
| approachSpeed30AtrPerHour | 6.065 [2.214, 8.893] | 0.1787 [-1.937, 2.59] |
| rvol20 | 1.605 [0.9799, 3.248] | 0.9656 [0.7069, 1.418] |
| tradesRvol20 | 1.372 [0.9902, 2.383] | 0.959 [0.7834, 1.244] |
| directionalDeltaRatio | 0.1372 [-0.01424, 0.3216] | 0.01139 [-0.177, 0.1835] |
| rangeAtr | 1.133 [0.833, 1.63] | 0.9061 [0.7192, 1.09] |
| bodyAtr | 0.1854 [-0.4391, 0.7511] | 0.06997 [-0.3057, 0.3593] |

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
- This sensitivity sample uses control snapshots closer than 400 bars apart; their 400-bar lookback windows overlap and observations are correlated.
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
