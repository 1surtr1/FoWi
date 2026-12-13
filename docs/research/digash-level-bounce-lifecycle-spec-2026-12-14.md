# Digash Level Bounce lifecycle research

Research date: 14 December 2026
Status: isolated research implementation; not connected to the production scanner.

## 1. Sources and evidence boundary

Primary source: official Digash video, [Как торговать отскоки от уровней](https://youtu.be/x4AFfrvjjjM). The official channel announcement describes it as a tutorial covering level-bounce entries, stops, targets and scanner configuration: https://t.me/s/DigashLive?before=67.

The Russian auto-caption transcript was reviewed from 00:44 through 10:07. Relevant sections:

| Video time | Observable lesson |
|---|---|
| 00:44–00:58 | Bounce variants: horizontal level, swing high/low, and level with a density at it. |
| 01:00–01:20 | Prefer liquid/active coins; context includes market participation, not just a chart line. |
| 02:41–03:36 | Example with two clear level touches and an order-book wall at the level. Price slows near the wall; an initial marker is placed, then limit/market size is added as price approaches. The move is managed conservatively rather than forcing a full reversal. |
| 03:55–05:25 | Clean level bounce from a swing low formed by several candles. The next opposing structure levels are targets. The trader pre-positions before contact, adds as price approaches, and exits when approach to the opposing area is sharp and activity fades. |
| 06:47–07:10 | Formation filter can require a horizontal level confirmed by density; density placement may be exactly on the level or elsewhere. |
| 07:29–08:12 | Example period 20; touch-count setting distinguishes single highs/lows from levels with two touches. The narrator warns that multiple tests can build liquidity behind a level; single swing extremes can sometimes be preferable. |
| 08:14–08:50 | Density settings are scaled to the coin: example notional sizes differ for inactive and active coins; distance and observed lifetime can be configured. |
| 09:04–09:47 | A density behind the structural level is not the same as density at the level; trading from a wall beyond the level is closer to a sweep/закол scenario than a clean level bounce. |
| 09:49–10:07 | Both a fast approach and a slower approach with a pause/turn can be traded. The slowdown/reaction is context, not a single public numeric candle condition. |

The official Digash product taxonomy also exposes LevelBounce as a distinct strategy label: https://digash.live/.

These sources reveal visible strategy variants and execution examples, **not** the private server-side detector formula. No exact private threshold, universal minimum touch count, fixed ATR tolerance, order-flow cutoff or detector TTL is claimed below.

## 2. Three distinct bounce contexts

### A. Clean horizontal-level bounce

Price approaches a horizontal support/resistance level and reacts away. The setup may be planned before exact contact or after the response becomes visible.

### B. Swing high / swing low bounce

A single clear swing extreme can be a valid reference. Digash's example settings distinguish single highs/lows from levels with two touches. The narrator explicitly notes that a level tested several times may have liquidity accumulated behind it and can be more dangerous to fade.

This is not a rule that one-touch levels are always better. The same video shows a two-touch level working when a meaningful density is present at the level. Touch count is therefore descriptive context, not a mandatory filter.

### C. Level with order-book density

A density located at the structural level can strengthen the bounce context. A density beyond/behind the level is different: price may first sweep the level and only then meet the wall. The tutorial describes this as closer to a «закол»/sweep trade, not an ordinary direct bounce.

The density relation is therefore stored explicitly:
- `on-level` — confluence at the level;
- `near-level` — nearby context, not exact alignment;
- `behind-level` — review as a possible sweep/false-break setup;
- `not-aligned` / `unknown` — do not treat as confluence.

A density wall can disappear. Local observation age is not exchange queue age, and a public partial-depth feed is not the full order book.

## 3. Approach and entry variants

The video demonstrates more than one timing style:

1. **Early / pre-touch positioning.** The trader may place a small marker before the level is touched, partly to establish the risk boundary, then add closer to the wall/level. This is a candidate plan, not proof of a fill.
2. **Limit at the level.** A planned order at the level is distinct from a market entry and from a confirmed fill.
3. **Fast approach.** A fast arrival can be traded as an early bounce attempt, but it carries different risk from a slow approach.
4. **Slowdown then reaction.** When price approaches more gradually, begins trading/pausing around the level and shows a reaction, the trader may use that response as the entry cue.
5. **Order-flow confirmation.** Current book/tape response can be recorded as context. Historical OHLC cannot reconstruct this signal.

These are alternative entry variants, not a checklist that every bounce must satisfy. The video does not publish an exact required candle-body ratio or close-location threshold for the bounce.

## 4. Level quality and liquidity context

The video includes sample workspace settings, which should not be mistaken for universal algorithm parameters:
- period 20;
- touch-count configuration for single swing highs/lows versus two-touch levels;
- touch tolerance set to 3 in the shown preset;
- example density notionals around $200k for less-active contracts and $400k for active contracts;
- example density distance 5% and observed lifetime 5 minutes.

Those settings depend on coin activity and are demonstrated as one trader's preset. FoWi must not hard-code them as Digash detector thresholds.

The narrator repeatedly recommends active coins and discusses volume/activity filters. One workspace example uses a 70m quote-volume floor; another uses an upper volume cap to exclude very liquid majors from a specific density workflow. These are filters for the shown workflow, not universal requirements for all level bounces.

## 5. Risk and trade management observations

The examples show that the stop location depends on the setup:
- With a wall aligned to the level, the demonstrated stop is placed beyond the wall/level area.
- In the clean pre-positioned level example, the trader places the stop at the level because a trade through it would invalidate the bounce thesis.

These are different context-specific examples, not one universal stop formula.

The preferred target is a nearby opposing structural level. The trader does not force the full move: in the examples, a sharp approach to the next level combined with fading activity is a reason to exit/reduce before the target is exactly reached. A bounce in the direction opposite the broader trend may be treated as a shorter reaction rather than a full reversal.

This phase does not change FoWi's generic target/stop calculation or outcome tracker.

## 6. Existing FoWi detector audit

The production `detectLevelBounce` was reviewed and left unchanged.

Current behaviour:
- scans the nearest structural support/resistance candidates;
- uses a proximity tolerance derived from ATR and price;
- requires the latest closed candle to close directionally away from the level;
- checks close location and restricts how far the wick penetrates the level;
- emits a trade-plan event with a stop beyond the reaction wick.

Limitations versus the public examples:
- It is a latest-candle rejection detector, not a complete approach → touch → reaction lifecycle.
- It does not expose a distinct pre-touch entry candidate.
- It does not classify density as on-level / nearby / behind-level.
- It does not model a slow versus fast approach as separate entry styles.
- It does not encode the video’s distinction between a one-touch swing extreme and a multi-touch level with liquidity potentially accumulated behind it.
- It does not make an early exit suggestion from fading activity near the next opposing level.

Its current ATR and candle thresholds are FoWi-owned hypotheses, not Digash settings.

## 7. Isolated research implementation

Added `src/lib/digashLevelBounceLifecycle.ts`. It is not imported by the production scanner and does not change the existing event schema, chart, ATR or level engine.

States:
- `watching`
- `approaching`
- `touched`
- `confirmed`
- `failed`
- `expired`

The caller supplies the structural level, its explicit touch zone, the level kind and touch count. The evaluator records:
- approach proximity (proximity alone does not mean slowing down);
- optional external `rapid-approach` or `approach-slowdown` observations;
- first touch / limit-at-level candidate time (not a fill);
- directional rejection candle confirmation;
- optional externally supplied order-flow shift;
- optional post-confirmation management cues: approach to the opposing level and fading activity (a request to review the exit, never an automatic close);
- level/touch-count interpretation;
- density relation and the behind-level sweep warning;
- optional next opposing structure target.

The evaluator does not enforce a two-touch minimum, fixed volume threshold, wall-notional minimum, five-minute wall lifetime, mandatory order-book confirmation or default TTL. Density fields are retained as context only. An explicit `asOf` timestamp caps closed candles and external observations, so unfinished/future candles are not consumed in a point-in-time replay.

A close through the level invalidates the candidate. A candle entirely beyond the zone without trading into it is separately labelled as a move-through, not a bounce. OHLC timestamps are candle-level approximations; they do not prove exact intrabar ordering.

## 8. Test coverage and validation limits

`scripts/digash-level-bounce-lifecycle-smoke.ts` covers:
- one-touch swing extreme and two-touch horizontal level;
- long support and short resistance reactions;
- fast and slow/early approach metadata;
- touch → delayed rejection confirmation;
- same-touch close-through failure;
- move-through without touching the zone;
- later invalidation after confirmation;
- density aligned to the level versus density behind the level;
- post-confirmation target-approach / activity-fade management cues;
- no default expiry, explicit optional expiry and no-lookahead `asOf` filtering.

The source video contains worked examples, but no timestamp-aligned raw alert payloads, matching OHLCV window or full historical L2 stream. This is enough to document observable workflow and test our state transitions; it is **not** enough to calculate precision/recall, claim detector parity or claim profitable expectancy.

Before connecting this logic to the live scanner:
1. Capture more labelled Digash LevelBounce examples, including failed reactions and levels that break.
2. Preserve exact signal timestamp, symbol, venue, timeframe and the structural-level source.
3. Capture point-in-time depth snapshots for density variants; candles alone cannot reconstruct wall persistence/cancellations.
4. Evaluate single-swing, multi-touch and density-aligned contexts separately on chronological holdouts.
5. Freeze thresholds before evaluating the held-out sample.

Production `detectLevelBounce` remains untouched.
