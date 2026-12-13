# Digash formation lifecycle integration into FoWi

Updated: 14 December 2026
Branch: `research/digash-formation-catalog-specs`

## Source commits integrated

| Research commit | Model now connected to the live Formation Browser / scanner |
|---|---|
| `72211c9` | Two-level breakout: first crossing triggers; later levels progress/complete; wick rejection, retest band and original-side reclaim are separate states. |
| `2d6c081` | First retest and same-candle / delayed-close fakeout are evaluated separately. |
| `8a3bb13` | Level bounce records approach, touch, directional reaction and invalidation; a single swing extreme remains eligible. |
| `b9e9224` | Trendline bounce uses two confirmed anchors and the next valid contact as touch three; selected period/history and anchor source are passed from settings. |
| `991043b` | Trendline break uses three confirmed pivots; wick-only probe is not a close-confirmed break; the confirmed line is stored for retest and failed-reclaim follow-through. |

The modules are no longer isolated research-only helpers. `formationDetectors.ts` calls their evaluators, `formationScanner.ts` and `MarketChart.tsx` call the same detectors, and `formations.ts` keeps stateful follow-through in the event store. The Formation Browser filters and detail chart expose the resulting stages and source geometry.

## MSS / BOS addition

The official Digash structure-break tutorial is the basis for the MSS sequence: directional trend, countertrend correction, break of the local corrective swing and entry on the first retest. FoWi therefore emits MSS first as a context-only `waiting-for-retest` event and does not create a trade entry on the break candle. It converts the event into a trade candidate only after the first retest closes on the new side and the risk/reward check passes. A failed retest invalidates the MSS.

BOS is separate: a continuation break aligned with an established HH/HL or LH/LL swing sequence. It does not require the countertrend correction used by MSS. The legacy `Structure break` filter remains only for older stored events / compatibility.

## UI changes

- Added `MSS`, `BOS` and `Trendline break` filters.
- Search now also matches lifecycle text and the event description.
- Cards show the stage for level breakout, MSS and trendline-break events.
- MSS source chart renders the retest-zone boundaries.
- Trendline bounce and break source charts render the exact stored anchor line rather than relying solely on the older generic structure overlay.
- The desktop footer/version label is advanced to `0.2.0`.

## Guardrails / limitations

- No order is submitted, no limit-order fill is assumed and no private Digash server thresholds are asserted.
- The trendline anchor source currently uses High/Low. The Close source is represented by the model but the user-facing selector is still disabled in the existing UI.
- The Level breakout alert remains context-only; its first cross is a lifecycle trigger, not a claim that the later levels must also be crossed before the break is recognised.
- MSS and BOS are separate event categories; an ordinary horizontal level breakout is not automatically relabelled as a structure shift.
- ATR/price buffers, pivot radius, candle filters and target/stop construction are FoWi implementation choices unless a public source explicitly demonstrates otherwise.
- Public candles cannot reconstruct exact intrabar order or historical L2 queue state. Wick timestamps are candle-level approximations where no tick stream is provided.

## Verification

The integration is checked by `npm run typecheck`, `npm run test:structure`, `npm run test:gateway` and `npm run build`. The structure suite includes the five lifecycle-specific smoke suites plus end-to-end synthetic formation fixtures for delayed reclaim, MSS-to-retest conversion, BOS continuation, third-touch line bounce, and trendline-break retest / reclaim failure.
