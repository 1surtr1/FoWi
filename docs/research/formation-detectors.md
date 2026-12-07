# FoWi formation detector requirements

This is the initial detector catalogue derived from the public Formation walkthrough and the user-provided session. It separates directly observed formation labels from FoWi's proposed, testable implementation rules.

## Common event contract

Every detected formation should produce a persistent event with:

- `event_id`, detector name/version, exchange, market type, symbol, timeframe and strategy preset;
- `detected_at`, source candle range, last confirmed candle and current lifecycle state;
- geometry: horizontal levels, trendline endpoints, range boundaries, breakout/retest zone and invalidation boundary as applicable;
- context snapshot: price/volume, relative volume, volatility/NATR, trades/turnover, BTC correlation, order-book/density evidence and data timestamps;
- an immutable serialized annotation snapshot used by the chart and notification;
- outcome tracking: target/invalidated/expired, max favourable/adverse excursion, time to outcome and realised R multiple for a simulated entry model.

## Initial detectors

| Detector | Observable output | FoWi v1 detection hypothesis |
|---|---|---|
| Level breakout | Horizontal level, consolidation/approach and breakout | Cluster prior swing highs/lows into a level zone; require a close outside tolerance and a configurable relative-volume/volatility filter; record the broken level and candle |
| Level sweep / false breakout | Wick beyond a level followed by a close back inside | Detect penetration beyond a clustered level followed by close back through it; keep separate from confirmed breakout |
| Level retest | Return to a recently broken level | Require a prior confirmed breakout, touch/approach within ATR-based tolerance and a reaction/close consistent with the new role of the level |
| Structure break | Several horizontal levels/cascade around prior structure | Build swing-point sequence and structural levels; signal on confirmed break of the relevant swing/level; preserve all contributing levels in the event |
| Market structure | HH/HL or LH/LL sequence | Maintain a swing-state model; expose trend direction and latest confirmed structural pivot |
| Trendline | Sloping line through repeated extrema/touches | Fit candidate line to confirmed pivot highs or lows; score touches, residual error, angle and age; require no look-ahead pivots in live mode |
| Consolidation / protorgovka | Bounded sideways range after movement | Detect contraction in true range/ATR and repeated containment within upper/lower boundaries; annotate the full box and duration |
| Volume spike | Abnormal volume candle and price reaction | Compare current volume with a rolling baseline by timeframe; classify expansion, absorption or no follow-through rather than volume alone |
| Density reaction | Price reaction near a displayed order-book/liquidation density | Require density size above threshold, distance below threshold and persistence/refresh; score observed price response. Treat walls as transient, not guaranteed support/resistance |

## Shared structural engine

- Aggregate pivot highs/lows into horizontal zones using tick size and volatility-normalised tolerance.
- Track touches, rejection strength, level age, approach speed and whether the level has been broken/retested.
- Produce both horizontal levels and trendline candidates from the same pivot stream.
- Preserve the exact source pivots and algorithm parameters that generated each annotation.
- Expose per-workspace parameters: lookback bars, minimum touches, deviation tolerance, age/extension, timeframes to include and show/hide rules.

## Ranking and lifecycle

Do not collapse all detectors into one opaque confidence number. Store component scores separately (structure quality, volume confirmation, liquidity proximity, volatility regime, market correlation, data freshness). Lifecycle states should be explicit: `forming`, `detected`, `confirmed`, `retested`, `target_reached`, `invalidated`, `expired`.

## Safety and data integrity

- A visible wall is not proof of a stop cluster and may be cancelled; label it as observed liquidity, not a confirmed stop order.
- Use exchange-native timestamps and retain source timestamps for order-book snapshots.
- Never use future pivots to create a live signal earlier than the pivot could be confirmed.
- Backtest on point-in-time data with fees, spread and slippage assumptions; keep detector statistics separate by exchange, instrument type and timeframe.
