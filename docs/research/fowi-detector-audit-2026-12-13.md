# FoWi detector audit against the Digash public formation catalog

**Date:** 13 December 2026  
**Audited branch:** `feature/digash-visual-structure`  
**Source inspected:** `src/lib/formationDetectors.ts`, `src/lib/formationScanner.ts`, `src/types.ts`, `scripts/formation-v2-smoke.ts`, `docs/design/FORMATION_DETECTORS.md`.

This is a static source audit. It is not a runtime test and does not establish parity with Digash.

## 1. Coverage matrix

| Digash public type | FoWi category | Source function | Static status |
|---|---|---|---|
| LevelBreak | Level breakout | `detectLevelBreakout` | Implemented as a live pre-breakout watch, then lifecycle-confirmed by event store. Not the same as a conventional post-close breakout signal. |
| Breakout | Level fakeout (provisional mapping) | `detectLevelFakeout` | Implemented; public alias mapping unconfirmed. |
| LevelBounce | Level bounce | `detectLevelBounce` | Implemented. |
| LevelRetest | Retest | `detectRetest` | Implemented. |
| StructureBreak | Structure break | `detectStructureBreak` | Implemented. |
| MarketStructure | Market structure | `detectMarketStructure` | Implemented as context only. |
| TrendLine | Trendline | `detectTrendlineReaction` | Implemented, but uses the detector snapshot's FoWi trendlines (see critical gap below). |
| Consolidation | Consolidation | `detectConsolidationBreakout` | Implemented. |
| VolumeSplash | Volume splash | `detectVolumeSplash` | Implemented as context only. |
| LimitOrderBounce | Limit order bounce | `detectLimitOrderBounce` | Implemented as pre-touch context/watch only. |
| FallingKnife | Falling knife | `detectFallingKnife` | Implemented; depends on live depth observations. |
| Impulse | Impulse | `detectImpulseContext` | Implemented as context only. |
| SmartMoney | — | — | Not implemented; correctly unresolved. |

Legacy Telegram `density bounce` maps to FoWi `Density reaction`, an additional category outside the current 13 landing-page type keys.

## 2. Current numerical rules found in source

These are current FoWi code values, not Digash-recovered parameters.

### Shared trade-event gate

- Trade-plan event requires a closed candle, valid stop and valid positive risk.
- If ticker context exists, a minimum 24h quote turnover of $5m is applied by `buildTradeEvent`.
- Nearest opposing structure level is the preferred target; otherwise a provisional 2R target is used.
- Candidate is rejected if target reward is below 1.35R.
- Quality score is a heuristic checklist; it is not a calibrated probability.
- Event stores 240 source candles.

### Level breakout watch

- At least 40 chart candles and 32 closed level candles.
- Scans last 60 closed level candles.
- Pivot: 2 bars left, 1 closed bar right; strict higher-than-left / greater-or-equal-to-right high, mirrored for lows.
- Uses still-unbroken wick pivots above/below live price.
- Emits only while current chart candle is forming.
- The watch can store two nearby levels; event store resolves the watch when a later closed candle crosses the outer/nearest boundary rules.
- It is context-only until resolution; no trade target/stop is fabricated for the watch.
- This is an intentional pre-break alert model based on the public free breakout channel examples. It must be reported separately from close-confirmed breakouts.

### Level bounce

- Touch tolerance: max(0.22 ATR, 0.045% of price).
- Requires close at least 0.08 ATR away from level, directional candle, close location >=0.58 for long / <=0.42 for short.
- Reaction wick may not exceed the configured zone tolerance condition.
- Stop beyond reaction wick plus shared buffer.

### Level fakeout

- Penetration: max(0.12 ATR, 0.03% of price).
- Requires wick beyond level, close reclaim at least 0.04 ATR inside, previous close not already accepted through, and close location >=0.62 long / <=0.38 short.
- Rejection wick must be at least 28% of candle range.

### Structure break

- At least 50 candles, 3 recent swing highs and 3 recent swing lows.
- Uses a tolerance max(0.08 ATR, 0.025% of price).
- Prior trend inferred from the preceding 48 bars plus rising/falling swing sequence.
- Corrective phase inferred from latest high and low moving against the prior trend.
- Trigger is a close through the corrective swing by tolerance, with body ratio >=0.48 and close location >=0.65 long / <=0.35 short.

### Retest

- Touch tolerance: max(0.24 ATR, 0.04% of price).
- Searches recent structure pivots and a break within the previous 20 bars.
- Requires the level to hold on the new side between break and retest.
- Only first return after the selected break is eligible.
- Break candle body ratio >=0.48; close location >=0.62 long / <=0.38 short; relative volume >=1.15 or aligned taker delta >=0.10.
- Current retest candle must tag the zone and close back in breakout direction.

### Trendline reaction — updated on 2026-12-13 in research branch

- The detector now calls calculateDigashTrendLines(candles.slice(-400), interval, 20), the same strict three-pivot builder used by the Digash-style chart overlay.
- Requires a valid ascending support or descending resistance line, with the builder validating all intervening candle wicks against the timeframe-specific tolerance.
- Reaction zone is max(0.12 ATR, 0.03% of price); confirmation requires a closed rejection candle, close away from the line, directional body and close-location threshold.
- Horizontal FoWi ATR-level confluence contributes a score bonus but is no longer a hard gate.
- Synthetic tests verify a valid three-pivot support reaction and reject a two-pivot-only fixture.
- Separation guarantee: this only changes the Trendline formation detector's input. calculateStructure() and the ATR snapshot are not changed; the ATR engine continues to power all other detector structure and target context.

### Consolidation

- Candidate box: previous 24 closed candles.
- Box height must be <=3.6 ATR.
- Average quote volume in latest six box candles must be <=1.05× the earlier box average.
- Break candle body ratio >=0.52.
- Participation confirmation: quote-volume ratio >=1.45, trade-count ratio >=1.35, or absolute taker delta >=0.12.
- Close beyond boundary by max(0.08 ATR, 0.025% of price), with close location >=0.67 long / <=0.33 short.

### Density reaction

- Requires wall notional above turnover-scaled local thresholds and >=1.5× average prior candle quote notional.
- Wall must be locally observed for >=3 minutes.
- Distance cap is ATR-scaled and clamped to 0.12–0.6%.
- Wall must align with a horizontal support/resistance structure level.
- Current candle must touch/reject the wall with directional close.
- Uses Binance partial top-20 depth, not a complete order book.

### Falling knife

- Restricted to 1m/3m/5m.
- Requires >=$70m 24h quote turnover.
- Measures a preceding 10-minute move of at least 4% against the intended reversal.
- Requires an opposing wall >=max($500k, 2× average candle quote notional), locally observed >=1 minute, near the impulse extreme.
- Requires reversal candle body ratio >=0.35 and aligned taker delta >=0.10.
- Historical candle-only backtests cannot validate this wall-dependent rule.

### Limit order bounce

- Requires >=$5m 24h turnover.
- Uses turnover-scaled wall size floors; local observed persistence >=2 minutes.
- Wall must be ahead of price, within an ATR-scaled distance clamped to 0.12–0.55%, and aligned with a structure level.
- Emits pre-touch context only; no fill is assumed.

### Impulse

- Restricted to 1m/3m/5m.
- Requires >=$5m 24h quote turnover, >=1m trades in 24h, and >=2% daily move.
- Last three candles must move at least 0.8% in the daily direction.
- Context only; not an entry.

### Volume splash

- Current closed candle quote volume >=2× the average of the preceding 24 candles.
- If ticker context exists, requires >=$5m 24h quote turnover.
- Context only; directional label is derived from taker delta or candle direction.

## 3. Test coverage observed in the repository

`scripts/formation-v2-smoke.ts` contains deterministic synthetic fixtures for:
- pre-breakout watch lifecycle and duplicate suppression;
- support bounce;
- sweep/reclaim fakeout;
- multi-bar first retest;
- HH/HL market-structure context;
- corrective structure break;
- three-touch trendline reaction;
- consolidation breakout;
- persistent wall density reaction;
- falling-knife reversal with wall and taker confirmation;
- limit-order pre-touch alert;
- impulse context;
- volume splash context;
- event outcome tracking and excluded-symbol policy.

The script is wired into `npm run test:structure`. This audit did not execute it; the existing prior CI evidence is separate from this static review.

## 4. Highest-priority issues before claiming Digash parity

1. **Taxonomy semantics:** verify whether public `Breakout` truly means «закол» and keep public type key separate from FoWi detector name.
2. **Trendline source mismatch:** decide whether Formation Trendline should consume Digash-style three-pivot trendlines or keep the current ATR-engine trendlines. Never silently conflate them.
3. **Lifecycle consistency:** distinguish pre-touch watch, candidate, close-confirmed event, invalidation and expiry across all detectors.
4. **Historical reference labels:** there are currently no confirmed labelled Digash event payloads, so true precision/recall parity cannot be computed.
5. **L2 replay:** archive point-in-time depth snapshots before tuning Density reaction, LimitOrderBounce or FallingKnife.
6. **SmartMoney:** do not implement until the type has an observable, testable definition.

## 5. Safe implementation recommendation

Do not refactor the detector engine in one pass. First add a separate semantic `digashTypeKey` field and lifecycle metadata to experimental events, with backward-compatible serialization. Then fix the Trendline input mismatch in an isolated commit with tests proving that the ATR structure snapshot and existing chart renderer remain unchanged. Only after labelled examples exist should numeric thresholds be tuned.



## 6. Research-branch implementation update — 2026-12-13

The following changes were made after this static audit, on research/digash-formation-catalog-specs:

- Trendline detector now uses the shared Digash-style strict three-pivot line builder rather than StructureSnapshot.trendlines from the ATR engine.
- The reaction detector no longer requires two additional recent touches or hard horizontal confluence after the three-pivot line itself has passed full-path validation. Horizontal confluence is retained as a score bonus.
- Added optional FormationEvent.lifecycleStage with watch, candidate, confirmed, resolved, invalidated, and expired values. Existing status remains unchanged for backwards compatibility.
- New pre-breakout alerts are tagged watch; context alerts are candidate; trade events are confirmed. Event outcome updates advance terminal stages. Older local-storage events are normalized during hydration.
- Updated synthetic tests assert watch → confirmed and confirmed → resolved lifecycle transitions, plus the three-pivot Trendline fixture.
- Local verification on the Mac: npm run typecheck, npm run test:structure, npm run test:gateway, and npm run build all passed. Vite still reports the existing non-fatal >500 kB chunk warning.

Not done: no labelled Digash event dataset is available in this checkout, and the historical backtest script fetches Binance candles over the network. Given the previous Binance IP-rate-limit incident, it was not run. Synthetic smoke tests are correctness fixtures, not Digash parity metrics or evidence of profitable performance.

Reference capture schema: docs/research/digash-reference-event.schema.json. It records source, exact Digash label, timeframe, event lifecycle, visible geometry, OHLCV availability and whether historical order-book replay is available.
