# Independent control sample — v1

## Status

**100 random control windows collected and QA-checked.** This is an independent negative-control sample, not a completed filter-performance evaluation.

| Measure | Result |
|---|---:|
| Unique USDT perpetual symbols | 100 |
| Eligible Binance USDⓈ-M symbols at collection | 517 |
| Six-hour windows | 100 |
| Downloaded candles | 31,744 |
| Incomplete windows / timestamp gaps | 0 / 0 |
| Timeframes | 1m: 73 · 5m: 17 · 15m: 10 |

## Sampling method

Seed: `0x7a91c4e3` using xorshift32. Symbols were sampled uniformly without replacement from USDⓈ-M USDT perpetual contracts that were `TRADING` and onboarded by 2026-12-04 UTC. Each sample is a randomly selected six-hour interval during Dec 4–13, 2026 UTC, aligned to its timeframe, with 20 preceding bars and 20 following bars for context.

To form a quiet-window negative-control group, candidate windows were rejected when any timestamp from the 117-event Digash snapshot fell inside the six-hour interval. No sampled window overlaps a timestamp in that snapshot. The full symbol, timeframe and time window for every sample is in `sample-manifest.json`.

## What this does — and does not — establish

This sample allows us to inspect the filter's raw price/volume features on randomly selected ticker/time windows that have no matching Digash event timestamp in the captured event set. The merged `sample-features.csv` contains descriptive metrics such as 20-bar RVOL, candle body fraction, taker-buy imbalance and close breaks of the previous 20-bar range.

**There are no verified full days without Digash notifications in the current event snapshot.** Every date from Dec 4 through Dec 13 has at least one alert. Therefore, the current 100 samples are quiet six-hour windows, not whole no-alert days. The source JSON is not proven to be a complete Telegram channel export, so “no alert” is strictly relative to that 117-event snapshot.

Historical OHLCV includes trade count and taker-buy volume. It does not contain historical order-book depth or spread; those filter components remain untestable here. This dataset has no manually assigned quality or forward-outcome labels, and must not be used to claim specificity, false-positive rate, precision or recall.

## Descriptive feature snapshot (not a performance score)

| Timeframe | Windows | Median of window median RVOL(20) | Median of window p95 RVOL(20) | Median 6h high-low range | Windows with ≥1 close above prior-20 high | Windows with ≥1 close below prior-20 low |
|---|---:|---:|---:|---:|---:|---:|
| 1m | 73 | 0.5964 | 3.8037 | 4.1133% | 73/73 | 73/73 |
| 5m | 17 | 0.7837 | 2.7659 | 4.1165% | 14/17 | 13/17 |
| 15m | 10 | 0.9717 | 1.9005 | 4.5852% | 6/10 | 4/10 |

These values are descriptive aggregates across the sampled windows, not evidence that a setup is tradable. In particular, at 1m at least one close beyond a rolling 20-bar high and low occurs in every six-hour window; that coarse condition alone is not selective enough to validate a breakout filter.

## Feature definitions

- `RVOL(20)`: candle base volume divided by the mean base volume of the preceding 20 candles (the current candle is excluded from the baseline).
- `body_fraction`: `abs(close - open) / (high - low)`; undefined for zero-range candles.
- `candle_taker_imbalance`: `2 × taker_buy_base_volume / base_volume − 1`.
- `window_taker_imbalance`: the same taker-buy imbalance aggregated over the whole six-hour window using summed base volumes.
- `close_above_prev20_high_count` / `close_below_prev20_low_count`: number of closes beyond the highest high / lowest low of the preceding 20 candles.
- `window_return_pct`: first in-window open to last in-window close.
- `window_high_low_range_pct`: highest in-window high divided by lowest in-window low, minus one.

The feature definitions are consistent across all 100 rows in the merged feature table.

## Data layout

- `sample-manifest.json` — deterministic selection, per-window metadata and QA.
- `sample-features.csv` — merged one-row-per-window descriptive feature table.
- `ohlcv/` — 11 raw CSV shards of historical Binance Futures klines.
- `features/` — intermediate feature shards retained for auditability.


## Frozen filter evaluation (19 Dec 2026)

- 55/55 observations calculated: 28 Digash 5m/15m posts and 27 random control points.
- Primary cohort excludes one policy-ineligible 15m post: 27 eligible positives vs 27 controls.
- Best available pre-set filter by balanced accuracy: `volume_RVOL_ge_1.5` (85.2% specificity, 14.8% FPR, 55.6% sensitivity).
- `flow_VWAP_BTC_regime` accepted 0/27 controls but retained only 3/27 positives; it is highly restrictive, not a demonstrated edge.
- The historical bookDepth filter selected in the older train/holdout experiment remains untestable here because historical depth snapshots are unavailable.
- See [filter-evaluation-results.md](filter-evaluation-results.md), [filter-evaluation-results.json](filter-evaluation-results.json), and [features/filter-evaluation-observations.csv](features/filter-evaluation-observations.csv) for the full metrics and row-level observations.
