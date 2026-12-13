# Digash Trendline bounce lifecycle research

Research date: 14 December 2026
Status: isolated research implementation; not connected to the production scanner.

## 1. Sources and evidence quality

### Primary Digash references

- Official Digash announcement for the dedicated trendline-bounce video: https://t.me/s/DigashLive?before=58
- Video: [Как торговать отскоки от наклонок и заранее набираться от них в пробой уровня](https://youtu.be/8F90ETDB0hA)
- Official Digash product update describing configurable trendline period and source: https://t.me/s/DigashLive?before=18
- Additional official channel result explaining the High/Low vs Close source options: https://t.me/s/DigashLive?before=31

The dedicated video was not successfully retrieved as a local caption file during this pass. A third-party VideoHighlight page provides a timestamped AI summary of the video: https://videohighlight.com/v/8F90ETDB0hA. That page explicitly states its summaries are AI-generated and may contain inaccuracies. Therefore the specific CHZ execution sequence below is treated as a **secondary transcript-summary observation**, not as a verified word-for-word statement from Digash.

### What the publicly visible material supports

The official Digash announcement confirms the video covers trading bounces from inclined trendlines and pre-positioning from them ahead of a horizontal-level breakout. The official product-update posts independently confirm that the chart exposes a trendline period and a source selector for finding extrema.

The third-party timestamp summary reports:
- 00:42–01:28: a CHZ setup; two first contacts with the slope, then a trade decision on the third contact after a strong/long reaction candle.
- 01:46–02:04: targets are liquidity/long-side levels; after a round-number area and a pullback, the trader exits rather than holding through weakening price action.
- 03:21–04:47: screener setup, trendline search, and use of low-based source for clear contacts; close-based source is presented as an alternative for experienced users.
- 06:00–06:54: examples of a rising trendline supporting a long idea and a falling/downtrend context, with green/red lines indicating the directional side.

The AI summary does not give the exact pivot timestamps, candle OHLC, private detector thresholds, line lifetime or a fully reproducible replay fixture.

## 2. Observable setup: Trendline bounce

A trendline is a dynamic sloping reaction area, not a horizontal level.

- Long context: rising support, generally defined by successive higher lows.
- Short context: falling resistance, generally defined by successive lower highs.
- A line needs multiple meaningful reactions; a touch by itself is not a trade.
- The CHZ example is reported as using two initial contacts to define the slope and the third contact plus a strong directional reaction as the entry opportunity.
- The preferred target is a nearby opposing liquidity/structural level, not an arbitrary fixed percentage.
- A quick approach to the opposing area followed by pullback/weakening is a reason to review or reduce the trade rather than mechanically hold for a distant target.

The video is also explicitly about building a position from the sloping line in anticipation of a later horizontal-level breakout. This must remain a separate trade plan from a simple direct trendline bounce: the initial line reaction and the later horizontal breakout occur at different times.

## 3. Trendline source settings

The official Digash channel describes a source setting for trendline extrema:

- **High/Low:** select extrema from candle highs/lows. This is the familiar wick-extreme source.
- **Close:** select extrema from candle closing values. This changes where the anchors are placed and how wick pokes are represented.

The source is an anchor-selection setting; it should not be confused with a second trade signal or a guaranteed wick filter. FoWi should retain the selected source in event metadata so results generated from High/Low and Close can be compared separately.

The public source does not establish a universal best setting or exact private pivot formula. Period, source, timeframe and history length all affect which line is found.

## 4. Important FoWi audit findings

The current chart renderer and current trade detector do not yet have identical configuration paths.

### Chart geometry

`calculateDigashTrendLines` in `src/lib/digashVisualStructure.ts`:
- uses closed candles;
- searches symmetric pivot windows using the selected period;
- uses a default period of 20;
- builds a line from three ordered pivot anchors;
- validates the complete wick path against a timeframe-specific tolerance;
- extends an accepted line to the latest closed candle.

The chart UI exposes trendline history and pivot radius, and its source selector currently exposes High/Low while Open/Close is still disabled as “soon”. The chart uses the UI-selected history and radius.

### Production trade detector

`detectTrendlineReaction` in `src/lib/formationDetectors.ts`:
- independently calls `calculateDigashTrendLines(candles.slice(-400), interval, 20)`;
- therefore hard-codes 400 bars and period 20, rather than inheriting the chart's selected history/radius;
- consumes the three-pivot line, then waits for a new current-candle touch/reaction;
- requires a bullish close for rising lower support or a bearish close for falling upper resistance;
- applies a FoWi ATR-derived tolerance and close-location threshold;
- adds horizontal-level confluence as a bonus, not as a mandatory condition.

This is materially different from the CHZ example as summarized by the third-party transcript page: two initial contacts followed by the third contact/reaction. With the current three-pivot builder, the signal detector can wait for an additional reaction after the three anchors have already been confirmed. That can shift the candidate from a third-touch reaction to a later touch. It is not proof that the detector is wrong; the chart-line builder and strategy-entry trigger may be separate in Digash as well. It is a mismatch that must be validated before production changes.

The production detector also does not currently carry the High/Low vs Close source as an input. It uses the wick-based line calculation path.

## 5. Separate the two event concepts

Do not conflate these:

1. **Trendline geometry:** two or more confirmed anchors define a projected sloping zone. A line can be drawn/observed before an entry is justified.
2. **Trendline bounce trade:** price returns to the line and produces a directional reaction that qualifies as an entry candidate.
3. **Horizontal breakout continuation:** a later horizontal-level breakout after the bounce is a distinct event, not retroactive proof that the earlier bounce entry was valid.

The research model below starts from two already-confirmed anchors and tests a subsequent third contact. It is not a replacement for the existing three-pivot visual line generator.

## 6. Isolated research implementation

Added `src/lib/digashTrendlineBounceLifecycle.ts`. It is not imported by the production scanner and does not change chart rendering, `calculateDigashTrendLines`, ATR or the production `detectTrendlineReaction`.

Inputs include:
- rising lower support or falling upper resistance direction;
- two confirmed anchors, including when each pivot became knowable;
- anchor source (High/Low or Close);
- selected period and explicit line-zone tolerance;
- optional approach-distance observation;
- optional reaction body-ratio threshold (no private numeric value is assumed by default);
- direct-bounce versus pre-position-for-horizontal-breakout plan;
- optional opposing horizontal target level;
- explicit optional expiry and point-in-time `asOf`.

States:
- `watching`
- `approaching`
- `touched`
- `confirmed`
- `broken`
- `expired`

The baseline touch count starts at two confirmed anchors. A subsequent valid contact is touch three by default. A directional rejection can confirm on that same candle or on a later close after the touch. A wick or close that pierces the line beyond the explicitly supplied tolerance invalidates the candidate. A user-specified body-ratio gate is optional and is documented as a FoWi hypothesis if used.

For the pre-positioned variant, the later horizontal breakout is stored separately and only when it occurs after the trendline reaction was confirmed. Optional opposing-liquidity and reaction-weakening observations request an exit review; they never automatically close a position.

Anchor confirmation timestamps and `asOf` filtering prevent future pivots, unfinished candles or future signal events from entering a point-in-time replay. There is no default TTL.

## 7. Test coverage and next validation

`scripts/digash-trendline-bounce-lifecycle-smoke.ts` covers:
- long rising-support and short falling-resistance cases;
- two confirmed anchors followed by a third-touch entry;
- delayed reaction confirmation after the touch;
- optional stronger-candle threshold;
- line pierce/invalidation;
- approach-only observation;
- separate later horizontal breakout after pre-positioning;
- target-area/reaction-weakening exit-review cues;
- no default TTL and explicit expiry;
- future/unconfirmed anchor rejection and no-lookahead `asOf`.

The current public example is not enough to prove that all Digash trendline signals universally trigger on exactly the third touch. The CHZ sequence comes from an AI-generated third-party summary; it needs exact video-frame verification or timestamped labelled examples. The production code should remain unchanged until we compare:
1. two anchors + third reaction touch;
2. three-anchor line + following reaction touch;
3. High/Low vs Close anchor sources;
4. several timeframes and both long/short directions;
5. chronological holdout examples, including lines that break instead of bouncing.

No precision, recall, hit-rate or profitability claim is made in this phase.
