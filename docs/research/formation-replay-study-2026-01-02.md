# FoWi formation detector replay — January/February 2026

**Run date:** 14 December 2026
**Branch:** research/digash-formation-catalog-specs
**Purpose:** first repeatable out-of-sample-style check of FoWi's own current candle-based detector hypotheses. This is not a Digash parity test.

## Data

Binance Vision public monthly archives, USD-M futures klines. No live Binance market-data API or WebSocket was used.

| Window | Symbols | Timeframes | Candles |
|---|---|---|---:|
| Jan 2026 | PIPPINUSDT, KAIAUSDT, ZKCUSDT, 1000PEPEUSDT, ZECUSDT | 1m and 5m | 267,840 |
| Feb 2026 | Same five symbols | 5m | 40,320 |

The January data comprise 223,200 1m candles plus 44,640 5m candles = **267,840** candles. February comprises **40,320** 5m candles. All 15 CSV files were checked for expected interval continuity; there were **zero missing-candle gaps** in these files. Every file's SHA-256 and source URL is in the JSON outputs.

The PIPPINUSDT January archive also provides a day-level sanity check for the screenshot reference: 22 Jan's range was about 0.35886–0.42000, overlapping the screenshot's visible price around 0.3931. The Telegram footer reads 22 Jan 2026 15:50, but the exact chart minute/timezone is not proven. It remains a visual reference, not a timestamp-labelled detector event.

## Method

- Same detector parameters and code were used for January and February; no thresholds were tuned between runs.
- Structural levels are calculated only from candles before the evaluated signal candle.
- A preceding full 24-hour rolling window is required for ticker activity context.
- Trade replay covers Level Bounce, Level Fakeout, Retest, Structure Break, Trendline and Consolidation only.
- Context-only detections and L2-dependent detections are excluded.
- Entry is assumed at signal candle close; exit on stop, target or time limit. If both stop and target fall within the same candle, stop is assumed first.
- Costs: 5 bps commission and 2 bps slippage per side. These are explicit assumptions; no user's fee tier was assumed.
- One position per formation/symbol/timeframe lane; independent lanes can overlap. Aggregated R is an average per trade, not a portfolio equity curve.

## 5m results by month

| Formation | Jan trades | Jan gross R | Jan avg costs R | Jan net R | Jan PF | Feb trades | Feb gross R | Feb avg costs R | Feb net R | Feb PF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Level bounce | 615 | +0.007 | 0.341 | -0.335 | 0.66 | 613 | -0.185 | 0.308 | -0.493 | 0.51 |
| Level fakeout | 469 | -0.115 | 0.274 | -0.389 | 0.58 | 466 | -0.023 | 0.273 | -0.296 | 0.68 |
| Retest | 813 | -0.038 | 0.299 | -0.337 | 0.63 | 786 | +0.005 | 0.263 | -0.258 | 0.71 |
| Structure break | 54 | +0.265 | 0.112 | +0.153 | 1.26 | 69 | -0.142 | 0.100 | -0.242 | 0.66 |
| Trendline | 31 | -0.032 | 0.439 | -0.471 | 0.50 | 31 | +0.288 | 0.404 | -0.116 | 0.87 |
| Consolidation | 112 | -0.080 | 0.277 | -0.357 | 0.60 | 91 | -0.093 | 0.257 | -0.351 | 0.62 |

The 5m sample contains 4,150 simulated trades across January and February. Weighted across both months, every tested formation has negative net expectancy under the stated costs:

| Formation | Trades | Gross expectancy | Average costs | Net expectancy | Net PF |
|---|---:|---:|---:|---:|---:|
| Level bounce | 1,228 | -0.089R | 0.325R | -0.414R | 0.58 |
| Level fakeout | 935 | -0.069R | 0.273R | -0.342R | 0.63 |
| Retest | 1,599 | -0.017R | 0.281R | -0.298R | 0.67 |
| Structure break | 123 | +0.037R | 0.105R | -0.069R | 0.90 |
| Trendline | 62 | +0.128R | 0.422R | -0.293R | 0.68 |
| Consolidation | 203 | -0.086R | 0.268R | -0.354R | 0.61 |

The only January net-positive result was Structure Break (+0.153R over 54 trades); it turned negative in February (-0.242R over 69 trades). Trendline had positive gross expectancy in February (+0.288R), but costs averaged 0.404R, leaving -0.116R net. Neither is enough to claim a stable edge.

## 1m results — January 2026

| Formation | Trades | Gross expectancy | Average costs | Net expectancy | Net PF |
|---|---:|---:|---:|---:|---:|
| Level bounce | 3,339 | +0.021R | 0.793R | -0.772R | 0.41 |
| Level fakeout | 1,976 | +0.060R | 0.538R | -0.478R | 0.57 |
| Retest | 4,287 | -0.022R | 0.631R | -0.653R | 0.43 |
| Structure break | 235 | +0.015R | 0.234R | -0.219R | 0.71 |
| Trendline | 308 | +0.102R | 0.896R | -0.794R | 0.38 |
| Consolidation | 409 | -0.037R | 0.624R | -0.661R | 0.42 |

All six 1m detectors were materially negative net. The average modeled round-trip friction consumed a large fraction of risk, particularly for bounce, retest and trendline signals. Under the current entry/stop geometry, the 1m versions are not execution-feasible with these stress costs.

## Interpretation

1. **The current FoWi detector thresholds are not ready for prop-account use.** Most detectors were weak even before costs; the remaining gross returns did not cover estimated friction.
2. **5m is materially less bad than 1m, but still not robust.** It is the more sensible timeframe for further research, not a recommendation to trade these signals.
3. **Do not tune the thresholds to this same dataset.** The next changes should be driven by timestamped reference examples and held-out market periods, not by chasing this table.
4. **Detector parity remains unmeasured.** The visual Digash reference set has no exact signal timestamps, raw event payloads or entry/stop/target outcomes. This test says nothing about whether Digash would have emitted these signals.
5. **Depth formations remain untested.** Density Reaction, Limit Order Bounce and Falling Knife require timestamped L2 snapshots; OHLCV candles cannot validate wall persistence/cancellation or order-book reaction.

## Next validation gates

- Obtain exact timestamps and source chart snapshots for at least 20–30 examples per candle-based Digash type, including failed, expired and negative cases.
- Replay candidate timestamps from the same exchange/market/timeframe and compare level/line/range geometry before tuning numeric rules.
- Add a cost-to-risk feasibility gate as a separate detector output/quality dimension; do not silently change signal semantics.
- Add historical L2 snapshots before claiming anything about density-wall detector parity.
- Repeat on additional untouched months and at least one different market regime before using any detector as a trading rule.

## Reproducible outputs

- January 5m: `formation-replay-5m-2026-01.md` and `.json`
- February 5m: `formation-replay-5m-2026-02.md` and `.json`
- January 1m: `formation-replay-1m-2026-01.md` and `.json`
- Replay implementation: `scripts/formation-replay-offline.ts`
- Archive importer: `scripts/fetch-binance-vision.py`
- Workflow: `formation-replay-offline.md`
