# Digash trendline-break lifecycle research

Date: 14 December 2026
Branch: `research/digash-formation-catalog-specs`

## Research question

How should FoWi distinguish a genuine break of an inclined trendline from a wick probe, and how should a later retest be represented without conflating it with a horizontal-level breakout?

This is a research-only state model. It is not connected to the production scanner and does not claim to reproduce Digash's private trendline-break detector.

## Public evidence and limits

The official Digash channel describes a new algorithm for identifying trendline levels, adds a dedicated `Трендовые уровни` formation/sort, and separately lists horizontal levels and hints for trading horizontal-level breakouts:
- https://t.me/s/DigashLive?before=100
- https://t.me/s/DigashLive?before=87

The public Digash formation catalogue lists distinct types such as `Пробой уровня`, `Закол уровня`, `Ретест уровня`, `Трендовые уровни`, and `Слом структуры`; the public post does not disclose an exact rule for a break of an inclined line:
- https://t.me/s/DigashLive?before=124
- https://t.me/s/DigashLive?after=105

The previously reviewed official trendline video is about bounces from inclined lines and pre-positioning before a later horizontal-level breakout:
- announcement: https://t.me/s/DigashLive?before=58
- video: https://youtu.be/8F90ETDB0hA

That source does not establish a universal candle-close, consecutive-close, body-ratio, volume, or TTL rule for a trendline break. Therefore none of those is asserted here as a Digash rule. The two confirmation policies below are explicit research variants only.

## Existing FoWi implementation audit

- `src/lib/digashVisualStructure.ts` builds a line from three ordered pivots, then validates the path against later wick extremes using timeframe-dependent tolerance. It emits the line extended to the latest closed candle.
- The chart exposes period and history controls. Its source selector currently exposes High/Low; Open/Close is disabled in the UI.
- `src/lib/formationDetectors.ts::detectTrendlineReaction` currently detects reactions/bounces from rising lower support and falling upper resistance. It hardcodes 400 history bars and pivot period 20.
- There is no separate production detector that models the lifecycle of a trendline break, subsequent acceptance, reclaim, or retest. Existing horizontal `Level breakout`, `Level fakeout`, and `Retest` events must not be reused to imply that a diagonal line broke.

Production chart builders, detectors, event schema, UI, ATR, and scanner routing were not modified in this phase.

## State model

The isolated evaluator accepts three already-confirmed chronological pivots. The first and last define the projected line; the middle pivot must lie within a caller-supplied validation tolerance. It supports the two line geometries represented by the current chart builder:

- Rising lower support: downside break direction = short.
- Falling upper resistance: upside break direction = long.

The line's anchor source (High/Low or Close), pivot period, anchor tolerance, break tolerance, and evaluation time are all explicit inputs. The evaluator does not build pivots itself.

States:

| State | Meaning |
|---|---|
| `watching` | Confirmed line exists; no approach or break event has been observed. |
| `approaching` | Price is within the caller's optional approach distance; this is context, not a break. |
| `wick-pierce` | Candle wick crosses the line's break buffer without a qualifying close beyond it. |
| `break-candidate` | A closed candle crosses the break buffer and passes any explicitly configured body filter. |
| `confirmed` | The chosen confirmation policy has accepted the break. |
| `retesting` | After acceptance, price revisits the line zone and closes on the new side. |
| `failed` | The candidate is reclaimed before acceptance, or an accepted break later closes back on the original side. |
| `expired` | An explicit user-supplied expiry elapsed before a break was accepted. |

### Two confirmation policies

- `first-close`: the first qualifying closed candle beyond the buffer is both the candidate and accepted break.
- `follow-through`: the first qualifying close creates a candidate; a later qualifying close beyond the buffer accepts it. A later close back on the original side fails the candidate. A close inside the buffer leaves the candidate unresolved.

Neither policy is presented as Digash's exact setting. They are competing hypotheses for replay. There is no hidden two-close requirement.

### Wick and retest handling

A wick crossing without a close beyond the break buffer is not counted as a confirmed break. A wick that crosses the line and closes back on the original side is recorded as a rejection. A retest occurs only after acceptance, when a later candle overlaps the line zone and closes beyond it on the new side. A wick back through the line does not, by itself, invalidate the break; a full close reclaiming the original side does.

The evaluator uses candle OHLC, not tick-by-tick ordering. For historical candles it compares wicks to the trendline at the bar midpoint and the close to the line at bar close. This is a deterministic approximation, not precise intrabar sequencing.

## Point-in-time and validation rules

- All three anchors must have known confirmation timestamps no later than `issuedAt`.
- Anchors must be chronologically ordered; the selected line must have the expected slope for its side.
- The middle pivot must fall within the supplied line-validation tolerance.
- Only fully closed candles starting at or after `issuedAt` and closing no later than `asOf` are processed.
- Break/anchor tolerances, optional body gate and optional approach distance are supplied by the caller; no universal numeric threshold is invented.
- There is no default TTL. Expiry is only applied when explicitly supplied.
- A horizontal breakout, a trendline break, and a retest of a broken line remain separate events.

## Added files and tests

- Research module: `src/lib/digashTrendlineBreakLifecycle.ts`
- Synthetic test: `scripts/digash-trendline-break-lifecycle-smoke.ts`
- Test included in `npm run test:structure`.

Synthetic tests cover downside break of rising support, upside break of falling resistance, first-close and follow-through policies, wick rejection, candidate reclaim, accepted-break reclaim, retest hold, approach-only state, optional body filtering, explicit expiry, invalid geometry, unconfirmed anchors, and no-lookahead handling. These are logic tests, not historical signal-quality tests.

## What remains unproven

No public source inspected in this phase reveals Digash's private trendline-break threshold, close acceptance policy, wick tolerance, volume/order-flow gate, retest window, alert TTL, or profitability. The new evaluator must be replayed against timestamped public examples and independently labelled chart data before it can inform a production detector. Keep it research-only until that validation exists.
