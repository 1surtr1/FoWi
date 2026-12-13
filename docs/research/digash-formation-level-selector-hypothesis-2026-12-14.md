# Digash formation-level selector hypothesis — 14 December 2026

**Status:** isolated research utility; not connected to the production scanner or live Formation detector.
**Code:** `src/lib/digashFormationLevelSelector.ts`
**Tests:** `scripts/digash-chart-structure-smoke.ts`
**Audit implementation:** `scripts/audit-digash-public-breakouts-v2.ts`

## Finding

The chart-level pivot generator recovered from the installed Digash client reproduces the visible price geometry of public Digash level-break alerts quite closely. The harder problem is selecting which two levels become an alert.

A candidate selector for 1m and 5m is:

1. Build the same Digash-style visual pivot levels from the preceding 400 completed candles.
2. Keep the requested side only (support pivots or resistance pivots).
3. Require the pivot itself to be at least 60 minutes old.
4. Sort remaining levels by absolute distance from the last completed close.
5. Select the two nearest surviving levels.

The age measure is **pivot age**. The client chart structure records `lastTouchTime` as the pivot candle's timestamp; it is not an observed later retest/touch counter. This distinction matters.

## Chronological validation

The discovery set contains 117 public Telegram alerts published from 4 December 2026 evening through 13 December 2026. After excluding unsupported symbols, ambiguous direction and unavailable/stale observations, the 1m/5m selector had 95 testable cases.

A separate earlier chronological holdout contains 114 public alerts from 25 November through 4 December 2026 at 07:25 UTC. It has no post-ID overlap with the discovery sample. The 1m/5m selector had 97 testable cases.

The table reports whether the two selected levels match a published pair to within a mean error of 25 basis points. For a message with three displayed levels, any two of the published levels may form the matched pair.

| Sample / interval | No age filter | Pivot age ≥60m | Change |
|---|---:|---:|---:|
| Discovery — 1m | 46/78 (59.0%) | 69/78 (88.5%) | +29.5 pp |
| Discovery — 5m | 7/17 (41.2%) | 12/17 (70.6%) | +29.4 pp |
| **Discovery — combined** | **53/95 (55.8%)** | **81/95 (85.3%)** | **+29.5 pp** |
| Holdout — 1m | 56/82 (68.3%) | 72/82 (87.8%) | +19.5 pp |
| Holdout — 5m | 9/15 (60.0%) | 14/15 (93.3%) | +33.3 pp |
| **Holdout — combined** | **65/97 (67.0%)** | **86/97 (88.7%)** | **+21.7 pp** |

Within a stricter 5 bps mean-error tolerance, the 60-minute selector matched 71/95 discovery cases and 77/97 holdout cases.

For context, the existing FoWi `detectLevelBreakout` implementation produced a pair in 29/108 discovery alerts and 23/114 holdout alerts; only 1 discovery pair and 0 holdout pairs were within 25 bps of a published pair. That function uses a different, shorter pivot scan and remains unchanged.

## What this does and does not establish

**Supported by the evidence:** on the sampled 1m/5m alerts, the Digash-style chart pivots plus a roughly one-hour minimum pivot age and nearest-two selection explain the published level prices substantially better than selecting the nearest two pivots without an age filter.

**Not established:**
- that the private Digash server uses exactly this rule or exactly a 60-minute threshold;
- that the Telegram publication time is the precise internal detector trigger time;
- that a level match is a profitable trade, confirms an entry, or predicts a later breakout;
- that the same rule applies to 15m, 1h or higher timeframes;
- that the selector's 85–89% level-pair match is detector precision/recall. The matching test uses public alert prices and accepts the best two-level combination from messages that contain three prices.

The 60-minute threshold was first selected on the discovery data and then tested on the earlier time holdout. The holdout result is encouraging, but these are public channel posts rather than independently timestamped backend event payloads. More examples across different regimes are still required.

## Implementation boundary

The research utility:
- requires 400 completed candles;
- supports only 1m and 5m, the timeframes with current evidence;
- uses a copied settings object with the visual pivot generator's minimum-touch/minimum-age display filters set to zero, then applies the explicit 60-minute pivot-age rule itself;
- returns the two closest surviving levels on a requested side;
- does not mutate chart-level settings, `calculateStructure()`, the ATR engine, trendline rendering, the existing event schema or the live `detectLevelBreakout` function.

It is deliberately **not wired into the live Formation scanner**. The next step is to validate the trigger/lifecycle behaviour separately (approach, watch, wick cross, close confirmation, invalidation and expiry) before replacing any production detector logic.

## Reproducible reports

- Discovery audit: `digash-public-breakout-candle-audit-2026-12-04-13.md` and `.json`
- Earlier chronological holdout: `digash-public-breakout-holdout-audit-2026-11-25-12-04.md` and `.json`
- Discovery reference events: `digash-free-breakout-alerts-2026-12-04-13.json`
- Holdout reference events: `digash-free-breakout-holdout-2026-11-25-to-12-04-early.json`
- Archive manifests and source checksums: `data/historical/binance-um-daily/manifest-*.json` (local, ignored by Git)


## Distance-to-level context: Wilder ATR(14)

The audit now also computes standard Wilder-smoothed ATR(14) from completed historical candles only, ending at the last closed candle before the Telegram post. It compares the prior-close-to-nearest-published-level distance with that ATR. This is a descriptive check, **not an inferred hard alert threshold**.

| Sample / timeframe | n | Median distance | 25th–75th percentile | Within 2.5 ATR |
|---|---:|---:|---:|---:|
| Discovery 1m | 78 | 2.13 ATR | 1.60–2.73 | 51/78 (65.4%) |
| Discovery 5m | 17 | 2.02 ATR | 1.48–2.70 | 11/17 (64.7%) |
| Discovery 15m | 10 | 2.29 ATR | 2.03–2.65 | 6/10 (60.0%) |
| Discovery 1h | 3 | 1.53 ATR | 1.23–3.11 | 2/3 (66.7%) |
| Holdout 1m | 82 | 1.90 ATR | 1.38–2.70 | 58/82 (70.7%) |
| Holdout 5m | 15 | 1.66 ATR | 1.17–2.41 | 11/15 (73.3%) |
| Holdout 15m | 12 | 2.52 ATR | 1.73–3.60 | 6/12 (50.0%) |
| Holdout 1h | 5 | 3.22 ATR | 2.47–4.04 | 2/5 (40.0%) |

The 1m/5m medians are broadly similar across the two chronological windows, around 1.7–2.1 ATR. A 2.5-ATR cap covers only about 65–73% of 1m/5m alerts, so this is not evidence for a strict Digash cutoff. It is a useful candidate scale for future approach/watch-state modelling. The 15m and 1h samples are too small and/or variable to infer a reliable threshold.

Telegram post time can lag the actual internal detector event. The previous completed close is therefore only the best public-data anchor available, not guaranteed to be the price Digash measured internally. ATR proximity does not prove a trigger condition, entry, or profitability.
