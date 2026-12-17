# Digash LevelBreak pivot-age direction — replication and third temporal sample

**Research date:** 18 December 2026  
**Branch:** `research/digash-third-pivot-age-validation`  
**Scope:** research only. No production detector, alert rules, trading permissions, or VPN settings changed.

## Executive result

The pivot-age condition supported by the FoWi source and the two existing chronological samples is **minimum age >= 60 minutes**. The opposite condition in the DeepSeek report (`age <= 60`) is inconsistent with the source implementation and performs very poorly when tested on the same observations.

The existing 231-alert results were reproduced locally from the saved Binance USD-M candle archives. A third, smaller external sample from 16 December was then added from the public Telemetr page. The unchanged >=60-minute selector reproduced all six published level prices exactly in that sample (0 bps pair error for all three pairs).

This strengthens the level-selection hypothesis. It does **not** reveal the private server trigger or prove backend parity.

## 1. What the code actually implements

Relevant implementation:

- `src/lib/digashVisualStructure.ts`
- `src/lib/digashFormationLevelSelector.ts`
- `scripts/audit-digash-public-breakouts-v2.ts`

The isolated candidate selector:

1. Uses the last 400 completed candles before the observable Telegram publication timestamp.
2. Finds wick pivots with a 20-candle left/right radius.
3. Removes a prior high if a later candle makes a strictly higher high; removes a prior low if a later candle makes a strictly lower low.
4. Preserves exact pivot prices; nearby pivots are counted for proximity but are not averaged into a cluster price.
5. Keeps the requested side (support or resistance).
6. Requires the pivot itself to be at least 60 minutes old:
   `floor((publicationTime - pivotCandleTime) / 60_000) >= 60`.
7. Sorts remaining levels by distance from the last completed close and selects the two nearest.

Important: the source field `lastTouchTime` is set to the **original pivot candle timestamp**. It is not the time of a later retest.

The client visual generator's default minimum touch count is zero. A pivot does not need multiple touches to remain a candidate.

## 2. Re-running the original samples

I ran the existing V2 audit locally against the 91 MB ignored Binance USD-M candle archive. Both original reports were reproduced:

| Sample | Public alerts | Eligible 1m/5m selector cases | No age cutoff | Pivot age >=60m | Pivot age <=60m |
|---|---:|---:|---:|---:|---:|
| Discovery, 4–13 Dec | 117 | 95 | 53/95 (55.8%) | **81/95 (85.3%)** | 2/95 (2.1%) |
| Earlier holdout, 25 Nov–4 Dec | 114 | 97 | 65/97 (67.0%) | **86/97 (88.7%)** | 9/97 (9.3%) |
| Combined original | 231 | 192 | 118/192 (61.5%) | **167/192 (87.0%)** | 11/192 (5.7%) |

The original two samples contain 192 eligible 1m/5m cases. Section 4 adds the three-event Telemetr sample, bringing the three-sample comparison to 195 cases.

For clarity, the match denominator is **all eligible alerts**, including alerts for which a variant cannot return two levels. This prevents a model from looking artificially good by silently dropping most cases.

The separate original V2 audit itself reproduced:
- Discovery: 97/108 same-side chart pairs within 25 bps; 207/218 individual levels within 25 bps.
- Earlier holdout: 106/114 same-side chart pairs within 25 bps; 225/231 individual levels within 25 bps.

## 3. Third chronological sample: public posts from 16 December

The public Telemetr page for [Формации | Digash](https://telemetr.me/content/digash_formations) displayed three LevelBreak posts dated 16 December 2026:

| Symbol | Time shown by Telemetr | Assumed UTC time | Published levels | Previous close | Pivot ages for the exact pair | Pair error |
|---|---:|---:|---:|---:|---:|---:|
| BRUSDT | 03:37 | 00:37Z | 0.3228 / 0.3204 | 0.3178 | 162m / 90m | **0 bps** |
| STRKUSDT | 06:05 | 03:05Z | 0.04459 / 0.04454 | 0.04424 | 231m / 153m | **0 bps** |
| RIVERUSDT | 09:37 | 06:37Z | 0.8363 / 0.8359 | 0.8274 | 274m / 87m | **0 bps** |

The page shows minute-resolution times without an explicit timezone label. For the archive I interpreted them as Moscow time (UTC+3), then used the corresponding UTC minute as the conservative publication anchor. This timezone interpretation is an explicit assumption and must be replaced with exact Telegram post timestamps if those become available.

For every row:
- 500 pre-publication Binance USD-M 1m candles were archived; the audit used the last 400.
- The 400-bar history was continuous, with zero missing intervals.
- No candle that closed after the publication anchor was used to generate levels.
- Both published prices were exact surviving visual pivots.
- The age >=60 selector returned the exact two prices.
- The current FoWi production-style LevelBreak detector returned no pair at the reconstructed snapshot; it remains a separate algorithm.

The third sample result is 3/3 exact pairs, 6/6 exact individual prices. It is encouraging but small (`n=3`), not a full-sized holdout.

## 4. Direct test of the DeepSeek age-sign reversal

The new reproducible script `scripts/audit-digash-pivot-age-direction.py` compares the same pivot engine and the same events under three variants:

- no age cutoff;
- pivot age >=60 minutes;
- pivot age in (0, 60] minutes.

| Sample | Eligible | No age cutoff | Age >=60m | Age <=60m |
|---|---:|---:|---:|---:|
| Discovery | 95 | 53 (55.8%) | **81 (85.3%)** | 2 (2.1%) |
| Earlier holdout | 97 | 65 (67.0%) | **86 (88.7%)** | 9 (9.3%) |
| Telemetr 16 Dec | 3 | 2 (66.7%) | **3 (100%)** | 0 (0%) |
| **All three samples** | **195** | **120 (61.5%)** | **170 (87.2%)** | **11 (5.6%)** |

At a stricter 5 bps mean-pair-error threshold, the combined results are:
- no age cutoff: 85/195 (43.6%);
- age >=60m: **151/195 (77.4%)**;
- age <=60m: 0/195 (0%).

This makes the sign issue material, not cosmetic: the DeepSeek direction loses almost all of the observed pair-matching power. In the new 16 December sample the <=60m variant cannot even produce two eligible pivots for any of the three alerts.

## 5. ATR is not a mandatory 2.5 ATR trigger

The third sample also provides a concrete counterexample to treating 2.5 ATR as a hard cap:

- RIVERUSDT's nearest published level was 2.85 Wilder ATR(14) away from the previous close.
- The age >=60m selector still returned both published pivots exactly.

Thus a rule such as `distance <= 2.5 * ATR` evaluated at the public timestamp would reject at least one of these three correctly reconstructed pairs. Because the Telegram publication time may lag the private event, this is a counterexample to treating 2.5 ATR as a hard bound on the public snapshot—not proof that the server never uses ATR. ATR distance remains descriptive context, not a confirmed Digash condition.

All three nearest levels were touched within 60 minutes after the displayed post time. This is post-publication price behaviour only; it does not identify the internal trigger. No inference about alert TTL or the bot's exact notification timing is made.

## 6. Interpretation and limits

**Supported more strongly now:**
- the published LevelBreak prices are highly consistent with surviving historical wick pivots;
- 400 candles / period 20 / same-side nearest-two selection / pivot age >=60m is a promising 1m/5m reconstruction;
- reversing the age inequality to <=60m is inconsistent with both source code and observed matches;
- a fixed 2.5 ATR maximum is not supported.

**Still unknown:**
- whether the private Telegram backend shares the client chart-level algorithm;
- exact trigger event (approach distance, tick touch, wick cross, candle close, or another condition);
- symbol universe and market-activity filters;
- whether OI, funding, aggressor flow, liquidation data, or L2 are inputs to the primary detector;
- duplicate suppression, TTL, invalidation and publication latency;
- selector behaviour on 15m and higher timeframes.

The third sample comes from a public analytics mirror, not a direct Telegram export. It has only three visible events, minute-resolution timestamps and no post IDs. It must not be used to claim high statistical confidence by itself.

## 7. Reproduction

From the FoWi repository root:

```bash
python3 scripts/audit-digash-pivot-age-direction.py
```

The standard V2 audit for the third sample can be run with:

```bash
DATA_DIR=data/historical/digash-third-holdout-2026-12-16 \
INPUT=docs/research/digash-free-breakout-third-holdout-telemetr-2026-12-16.json \
OUTPUT=/tmp/fowi-digash-third-holdout-audit \
./node_modules/.bin/tsx scripts/audit-digash-public-breakouts-v2.ts
```

Raw historical CSVs are stored locally under the ignored `data/historical/digash-third-holdout-2026-12-16/` directory. The source JSON and audit summary are tracked; the raw CSV archives are not added to Git.

## 8. Decision for FoWi

Keep this selector isolated as a research hypothesis. **Do not wire it into the production scanner yet.** The next valuable step is a substantially larger independently timestamped third/fourth sample with exact Telegram post IDs and publication seconds, followed by dedicated trigger-timing tests. The level geometry has become a strong lead; the alert-generation trigger remains unsolved.
