# Independent control sample — pilot v1

This is a **24-window pilot**, not the final 300–500 observation study.

## What's included

- 24 unique Binance USDⓈ-M USDT perpetual symbols sampled uniformly from the eligible universe (517 contracts at collection time).
- 18 × 1m, 4 × 5m and 2 × 15m six-hour windows.
- 20 candles of pre-window context and 20 candles of post-window context per sample.
- 7,776 downloaded OHLCV candles, stored in three CSV shards.
- A descriptive feature table; no filter score or outcome label has been assigned.

## Reproducibility

Seed: `0x7a91c4e3` (xorshift32). The sampling procedure and every symbol/time window are recorded in `sample-manifest.json`. Symbols are sampled uniformly without replacement from contracts that were TRADING and already onboarded by 2026-12-04 UTC. Sample windows are uniformly drawn over Dec 4–13 UTC, aligned to the selected candle interval, and rejected if any timestamp from the 117-event snapshot falls inside the six-hour window.

## Important interpretation limits

The source event snapshot has at least one alert on **each of the ten dates** from Dec 4 through Dec 13. Therefore this pilot contains quiet six-hour windows, not verified full days without Digash notifications. The JSON is not proven to be a complete Telegram channel export, so “quiet” means no event in this captured 117-event set.

The historical candles contain OHLCV, trade count and taker-buy volume. They do not contain historical DOM/depth or spread. Those parts of the proposed FoWi filter cannot be tested from this dataset. Current order-book snapshots must not be used as substitutes for historical data.

The feature table is descriptive only. RVOL, candle body, taker imbalance and rolling 20-bar range breaks are reported without assigning positive/negative outcomes. The filter thresholds must be frozen before any holdout evaluation; no accuracy, specificity or precision claim is made from this pilot.

## Files

- `sample-manifest.json` — deterministic sample definition and data QA.
- `sample-features.csv` — one descriptive row per window.
- `ohlcv/` — raw Binance kline rows with sample IDs.
