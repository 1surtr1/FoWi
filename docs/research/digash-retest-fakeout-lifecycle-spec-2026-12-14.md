# Digash Retest + Fakeout lifecycle research

Research date: 14 December 2026
Status: isolated research implementation; not connected to the production scanner.

## 1. Scope and evidence boundary

This phase covers two distinct Digash formation labels:

- **Ретест уровня / Level Retest**
- **Закол уровня / Level Fakeout**

Digash's official Telegram channel lists these as separate strategies in its ten-formation catalogue. Its official Retest video announcement says the video covers formation variants, entry points, stops and targets. A separate official announcement links a video specifically about trading level sweeps/заколы.

Primary public references:

- Retest strategy video: https://youtu.be/B-pM6EURHL0
- Official channel announcement for the retest video: https://t.me/s/DigashLive?before=76
- Fakeout / level-poke video: https://youtu.be/QLysW0EsKmg
- Official channel announcement for the fakeout video: https://t.me/s/DigashLive?before=39
- Official ten-formation launch announcement: https://t.me/s/DigashLive?before=113
- Formation walkthrough visual example at 09:38: `evidence/digash-formations-09-38-retest-clean-fullscreen.png`
- Structured example notes: `digash-reference-examples-v1.md`

The available public material supports the names, broad sequence and distinct execution variants. It does **not** reveal Digash's private source code, precise zone widths, wick/body thresholds, minimum pivot counts, detector TTL, or exact event timing. FoWi rules not explicitly demonstrated by the source remain hypotheses.

## 2. Level Retest — observable sequence

### Core geometry

A retest is not simply a candle touching a horizontal line. The public description and chart examples support this order:

1. A level has already been broken in a direction.
2. Price establishes itself on the new side of that level.
3. Price returns to the broken level/zone for the first meaningful retest.
4. The level holds in its new role and price reacts in the breakout direction.

For a bullish retest, former resistance acts as support. For a bearish retest, former support acts as resistance. A later return through the level to the original side is evidence that the retest did not hold.

The public walkthrough's KAIUSDT 5m example explicitly labels a chart «Ретест уровня» and marks a level around 0.0934, with the displayed price around 0.09394. It is a useful visual reference, but it does not expose a timestamp-aligned OHLC sequence or the detector's exact confirmation candle.

### Separate entry variants

The retest tutorial is documented as covering multiple entries. FoWi must keep these variants separate instead of forcing them into one universal trigger:

- **Limit-at-level:** a planned resting entry at the broken level. A chart touch does not prove that a limit order filled or that queue priority was obtained.
- **Rejection-candle:** wait for the retest candle to close while holding the broken level in its new role.
- **Order-flow:** use current order-flow / book response around the retest. Historical candles alone cannot reconstruct this.
- **Micro-range:** price compresses near the level after returning; an aligned exit from that small range is a distinct entry.

These are alternative execution approaches, not four mandatory confirmations. A Retest formation can exist before a specific execution choice has been made.

### Repeated touches

The reviewed Digash teaching material distinguishes the first return from later repeated taps: a fourth or fifth contact should not be treated as an equally fresh setup. FoWi therefore records the first retest separately and does not recycle it as a new independent first-touch event.

### What remains unknown

- Exact breakout qualification and required number/spacing of level reactions.
- How far price may travel from the level before the retest setup expires.
- Exact retest-zone width and wick tolerance.
- Whether the private detector emits a pre-touch candidate, a touch alert or only a confirmed reaction.
- Numeric requirements for order-flow and micro-range variants.
- A universal Retest alert TTL.

The existing FoWi 20-closed-bar search window, 0.24 ATR zone tolerance, 0.48 breakout-body threshold, close-location thresholds and volume/taker-flow gates are **FoWi hypotheses**, not recovered Digash settings.

## 3. Level Fakeout — observable sequence

A fakeout/закол is not the same event as a successful breakout followed by an ordinary pullback.

Core sequence:

1. Price trades beyond an established level, taking the liquidity on the far side.
2. Price reclaims the original side of the level.
3. The reclaim is the defining observation; subsequent continuation can strengthen the reversal thesis but is a separate outcome.

For a bullish fakeout, price sweeps below support and closes back above it. For a bearish fakeout, price sweeps above resistance and closes back below it.

Two timing patterns should be recorded separately:

- **Same-candle sweep and reclaim:** one candle's wick crosses the level, then its close is back on the original side.
- **Delayed reclaim:** the sweep happens first; a later completed candle reclaims the level.

A sweep without a reclaim is only a sweep candidate, not a confirmed fakeout. A later close back beyond the swept side invalidates the reclaim. Do not require two consecutive closes to identify the reclaim; no such universal rule is established by the reviewed public material.

The public tutorial and catalogue establish «Закол уровня» as a distinct strategy label. They do not prove a single mandatory wick/body ratio, penetration distance, wall-size threshold or time limit. A visible opposing order-book wall may be recorded as context, but it is not proof of hidden stop orders and should not be a compulsory condition for a candle-only fakeout candidate.

## 4. Do not conflate the three related events

These labels share a level, but their semantics are different:

| Event | Starting point | Key observation | What it is not |
|---|---|---|---|
| Level breakout | Price approaches an intact level | First cross / breakout impulse and possible cascade | Not automatically a retest or fakeout |
| Level retest | A breakout is already established | First return; broken level holds in its new role | Not any ordinary pullback into the old range |
| Level fakeout | Price sweeps beyond an established level | Reclaim to the original side | Not a successful breakout that simply retraces |

The `retesting` state in the previous **breakout alert lifecycle** means price returned inside a published multi-level band after crossing its outer boundary. It is not identical to the standalone **Level Retest** trade formation above. FoWi must preserve these as different event types.

A same-candle wick rejection can be observed during a breakout attempt and can also satisfy the geometric core of a level-Закол candidate. The event's source context and label must remain visible rather than silently merging the two detector classes.

## 5. Existing FoWi detector audit

The production detector code was reviewed but not changed in this phase.

### Existing `detectRetest`

Currently:
- searches recent confirmed structure pivots;
- looks for a close crossing the pivot in the intended direction;
- checks breakout candle body/close location and quote-volume or aligned taker-flow context;
- requires intermediate closes to hold on the new side;
- rejects a second retest after an earlier post-break touch;
- emits only after a current retest candle closes back in the breakout direction.

This covers the rejection-candle path. It does not expose limit-at-level as a distinct pre-touch plan, and it does not separately model an order-flow or micro-range execution variant. The 20-bar lookback and thresholds are FoWi-specific hypotheses.

### Existing `detectLevelFakeout`

Currently:
- requires a wick penetration beyond the structural level;
- requires the same candle to close back through the level;
- checks wick proportion and close location;
- can include structural touch-count context.

This covers a same-candle sweep/reclaim. It does not model a sweep that remains beyond the level and is reclaimed only by a later candle. The production implementation was left unchanged pending labelled historical validation.

## 6. Isolated research implementation

Added `src/lib/digashRetestFakeoutLifecycle.ts`. It is deliberately separate from `formationDetectors.ts`, the production scanner, chart annotations and event storage.

### Retest evaluator

States:
- `waiting-for-first-retest`
- `touched`
- `confirmed`
- `failed`
- `expired`

The caller supplies the already-confirmed breakout, its direction, the exact level and an explicit zone. The evaluator records the first touch once. It exposes separate metadata for:
- limit-at-level candidate time (without assuming a fill);
- rejection-candle confirmation;
- externally supplied order-flow confirmation;
- externally supplied micro-range-break confirmation.

It does not invent ATR thresholds or order-book rules. External confirmations are only recorded if they arrive after the first touch and agree with the breakout direction.

### Fakeout evaluator

States:
- `watching`
- `swept`
- `reclaimed`
- `failed`
- `expired`

It distinguishes same-candle from delayed reclaim, records maximum observed sweep depth, and invalidates a reclaim if price later closes back beyond the swept side. Candle OHLC gives only candle-level timing, not the exact sequence of intrabar trades.

Both evaluators accept an explicit optional expiry. Neither has a default TTL.

### Test coverage

`scripts/digash-retest-fakeout-lifecycle-smoke.ts` covers:
- bullish and bearish retests;
- first-touch retention;
- touch candle unresolved at the exact level;
- first-touch failure and later invalidation;
- separate order-flow and micro-range confirmations;
- same-candle and delayed fakeout reclaim;
- sweep without reclaim;
- reclaim later lost;
- optional expiry and no default TTL.

Run with `npm run test:structure`.

## 7. Validation limits and next proof

This implementation is a research state model, not a parity claim and not a trade signal. The current public reference set still has only one visually labelled Retest example and does not contain timestamp-aligned retest/fakeout alert payloads. Therefore no precision, recall, hit rate or profitability claim is made.

Before connecting either lifecycle to the live scanner:
1. Capture multiple Digash-labelled Retest and Закол examples, including failed and ambiguous cases.
2. Obtain point-in-time candles and exact source timestamps through the public replay or independently timestamped messages.
3. Keep the four Retest execution variants separate in event metadata.
4. Compare same-candle versus delayed fakeout reclaim on a chronological holdout.
5. Freeze thresholds before evaluating the held-out sample.

Until then, the current production `detectRetest` and `detectLevelFakeout` remain untouched; the new lifecycle evaluators are isolated research code.
