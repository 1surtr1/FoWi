# Digash level-break lifecycle — research specification

**Date:** 14 December 2026
**Evidence:** official Digash tutorial videos and 231 public alerts from the free `Digash_Formations` Telegram channel
**Implementation status:** isolated FoWi research utility; not connected to the production scanner

## 1. What Digash publicly teaches

The official training material distinguishes three ways to trade a level break. These are **trade-management modes**, not three different definitions of a formation:

| Mode | Entry described by Digash | How the position is managed |
|---|---|---|
| Impulse | At the first level crossing | Take the short impulse when movement slows, e.g. before a nearby liquidity wall or resistance |
| Ride / cascade | At the first level crossing | Hold through the successive levels; manage the position as the level cascade is traversed |
| Pre-position | Enter from another formation before the breakout | Use the other formation's invalidation, then hold toward the farther breakout levels |

Evidence in the official video:
- [How to trade level breaks](https://youtu.be/LrktB-HyfDA?t=55), 00:55–01:44: three breakout modes; 01:46–02:01: impulse entry at the first-level crossing; 02:01–02:35: ride entry and hold through the level cascade.
- [How to set up and trade an impulse breakout](https://youtu.be/DfO9TygCTnc?t=36), 00:36–01:18: repeats the three modes; 05:14–05:20: an approach notification can fire before the trader takes the impulse.
- [Everything about level breaks](https://youtu.be/DZ9yhZfBa_4?t=159), 02:39–03:10: entry is described at or immediately before the moment stops are triggered as the level is crossed; 04:35–04:46: the example exits after the final levels are crossed and resistance appears.

The practical consequence is important: **waiting for two candle closes beyond the farthest level cannot be a mandatory trigger for the impulse mode.** The close-count is a separate measure of acceptance/continuation, not an entry requirement established by the public videos.

## 2. Public historical sample and observation method

The current audit contains 231 public level-break alert posts from two non-overlapping chronological windows:

- Discovery set: 117 posts from 4–13 December 2026.
- Earlier chronological holdout: 114 posts from 25 November through 4 December 2026 (ending at 07:25 UTC).

A matching Binance USD-M historical candle series is available after the public post for 224 of 231 alerts. The event clock is the Telegram publication time, which is the earliest public observation available; it is **not known to be the exact private detector trigger time**.

For each alert, the previous completed close establishes which side of the published level band the price was on. The analysis then observes the first fully post-publication candles. A horizon is counted only if its entire candle sequence is present and continuous. Candle-based history cannot reconstruct the exact intrabar order in which the first and farthest levels were crossed; therefore the analysis keeps wick-touch, candle-close and multi-close observations separate.

### Selected results: one-minute alerts

| Sample | Horizon | Complete | Near wick crossed | Far wick crossed | Far close beyond | Two consecutive far closes | No near touch by horizon |
|---|---:|---:|---:|---:|---:|---:|---:|
| Discovery | 15m | 79 | 38 | 27 | 22 | 15 | 41 |
| Discovery | 1h | 79 | 50 | 41 | 32 | 29 | 29 |
| Discovery | 24h | 74 | 73 | 70 | 70 | 67 | 1 |
| Holdout | 15m | 82 | 33 | 25 | 19 | 14 | 49 |
| Holdout | 1h | 82 | 46 | 40 | 34 | 32 | 36 |
| Holdout | 24h | 82 | 73 | 72 | 71 | 69 | 9 |

The same pattern appears in 5m, but the sample is much smaller:

| Sample | Horizon | Complete | Near wick crossed | Far wick crossed | Far close beyond | Two consecutive far closes | No near touch by horizon |
|---|---:|---:|---:|---:|---:|---:|---:|
| Discovery | 15m | 17 | 7 | 6 | 4 | 2 | 10 |
| Discovery | 1h | 17 | 10 | 9 | 5 | 4 | 7 |
| Discovery | 24h | 16 | 15 | 15 | 12 | 12 | 1 |
| Holdout | 15m | 15 | 3 | 3 | 3 | 3 | 12 |
| Holdout | 1h | 15 | 7 | 6 | 6 | 5 | 8 |
| Holdout | 24h | 15 | 13 | 12 | 12 | 12 | 2 |

These are post-publication price observations, not the detector's precision/recall, and not trade returns. Repeated alerts for a symbol are not independent market situations.

## 3. Retest is not the same as failure

The V2 audit distinguishes a return into the band from a full return to the original side of the near boundary.

For one-minute alerts with a complete one-hour window, after two consecutive closes beyond the far boundary, the first subsequent return was:

| Sample | Held beyond far level | Returned inside the band | Returned to original side |
|---|---:|---:|---:|
| Discovery | 8/29 | 13/29 | 8/29 |
| Holdout | 13/32 | 12/32 | 7/32 |

At 24 hours, more accepted breakouts naturally have time to retrace:

| Sample | Held beyond | Retest inside band | Returned to original side | Boundary / unclear |
|---|---:|---:|---:|---:|
| Discovery | 2/67 | 41/67 | 23/67 | 1/67 |
| Holdout | 5/69 | 39/69 | 21/69 | 4/69 |

This shows why a rule like “any return inside the band means failure” would be too aggressive. A reclaim inside the band can be a retest. Returning all the way to the original side of the nearest boundary is a stronger failed-break candidate, but it is still our observable proxy, not a confirmed private Digash invalidation formula.

### Time-to-approach and expiry

In the complete 24-hour one-minute windows, median time from public post to the first near-level wick touch was about 30.1 minutes in discovery and 20.4 minutes in the earlier holdout. At the one-hour horizon, 29/79 discovery and 36/82 holdout events had not yet touched the near level. At 24 hours, only 1/74 and 9/82 respectively remained untouched.

Thus a universal one-hour TTL would discard many eventual approaches. The public tutorials reviewed here do not disclose the formation alert TTL. Settings such as level lifetime and order-book density lifetime are distinct product controls; the density lifetime example is not evidence of a Formation alert expiry.

**Expiry therefore remains an explicit, optional policy parameter.** No expiry default is inferred from this sample.

## 4. Candidate lifecycle state model

The prototype uses the following ordered states. A state is a description of observed price progression, not a claim that the private server uses these exact names.

| State | Entry condition | Meaning |
|---|---|---|
| `watch` | Alert exists; price has not crossed the nearest boundary | Pre-breakout setup |
| `triggered` | First intrabar/tick price crosses the nearest boundary | Impulse trigger / first liquidity sweep |
| `progressing` | Price crosses one or more additional boundaries, but not all | Cascade is in progress |
| `completed` | Price has traded through all published levels | The level range has been traversed; this is not yet a statement about holding beyond it |
| `retesting` | After crossing the range, a candle closes back inside the band | Pullback/retest; not an automatic failure |
| `failed` | A first-level wick rejection closes back on the original side in the same bar, or a later close fully reclaims the original side | Failed-break / level-poke candidate |
| `expired` | Explicitly configured TTL elapses before the first crossing | No first-level trigger before the chosen expiry |

The close-acceptance metric is tracked separately:
- `none`
- `one-close`
- `two-consecutive-closes`
- `three-consecutive-closes`

A close-count does not delay the `triggered` state. For a ride/cascade trade, it can inform continuation strength; for an impulse trade, the public teaching material describes entry at the first boundary crossing.

Trade mode is a separate field/concept:
- `impulse`
- `ride-cascade`
- `pre-positioned`

The lifecycle evaluator does not currently assign one of these modes automatically.

## 5. Research implementation and isolation

Prototype code:
- `src/lib/digashLevelBreakoutLifecycle.ts`
- tests: `scripts/digash-level-breakout-lifecycle-smoke.ts`
- historical V2 analysis: `scripts/analyse-digash-breakout-lifecycle-v2.py`
- per-event observations: `digash-public-breakout-lifecycle-v2-2026-12-14.json`
- summary: `digash-public-breakout-lifecycle-v2-2026-12-14.md`

The evaluator accepts timestamped ticks for exact crossing times, closed candles for close states, an explicit interval when both are combined, and an optional expiry time. It runs long and short directions, and preserves tick/close chronology. If no TTL is supplied, a watch remains open.

The module is deliberately **not connected to the production scanner or UI**. It does not modify `detectLevelBreakout`, `calculateStructure()`, the ATR engine, chart-level generation, event storage, or any production status transitions. Smoke tests cover watch, first crossing, same-bar wick rejection, full level traversal, retest, renewed continuation, full reclaim, optional expiry and mirrored short-side behaviour.

## 6. What remains unproven

The public material and historical candles do not disclose:
- the server's exact tick source, trigger latency, debounce or message-publication delay;
- whether private invalidation uses a tick, wick, candle close, time-based rule, or a combination;
- a default formation alert TTL;
- whether the same lifecycle and trade modes apply identically to every timeframe and every other formation type.

Therefore the state model is a disciplined FoWi research hypothesis based on public teaching and observable price data, not a recovered copy of Digash's private backend.
