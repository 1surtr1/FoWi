# Digash desktop client reverse-engineering notes

**Inspected:** 13 December 2026  
**App:** Digash macOS 1.0.46  
**Method:** read-only inspection of the installed Electron package, static Angular bundles and the already-authenticated app's own Network panel. No premium gate, access code, session token or request authorization was bypassed.

## 1. Main finding

The live Formation Browser is backend-fed. The Angular client calls:

- `GET /formations/`
- `GET /formations/settings/`
- `PUT /formations/settings/`
- `POST /formations/check-access-code/`

The browser polls the list every 30 seconds. It requests 20 cards per page and sends optional `type`, `market` and `chart_interval` filters. It then renders `response.results` and `response.count`.

During this inspection the current account's ordinary request to:

`GET https://api.digash.live/formations/?limit=20&offset=0`

returned HTTP **403** with the exact body saved in `evidence/digash-formations-403-response.json`:

```json
{"error":"PREMIUM_REQUIRED","feature":"formations"}
```

This confirms an access restriction, not a transport failure. No formation-card records were returned. Do not retry with altered credentials, special headers, forged access codes or other attempts to bypass the gate.

## 2. Desktop architecture and local package

- App bundle: `/Applications/Digash.app`
- Bundle ID: `live.digash.app`
- Version: `1.0.46`
- Electron shell loads `Contents/Resources/app.asar`.
- The ASAR contains an Angular 16 application in `dist/angular/`, Electron main/preload files in `src-electron/`, and dependencies including `night-vision`, `lightweight-charts`, `technicalindicators` and `msgpack-lite`.
- Electron's `main.js` loads the bundled Angular `index.html`; its preload exposes notifications and deep-link callbacks. The renderer is configured with context isolation and Node integration disabled.
- No app-owned `.node` or `.wasm` detector module was found in the ASAR/package inventory. Ghidra is therefore not the productive first tool for the visible Formation Browser.

## 3. Formation API contract visible in the client

The client exposes these type filters in the Formation Browser:

- `LevelBounce`
- `LevelBreak`
- `LevelRetest`
- `Consolidation`
- `StructureBreak`
- `MarketStructure`
- `TrendLine`
- `LimitOrderBounce`
- `VolumeSplash`

The card component reads these fields from each server-supplied formation object:

- `symbol`
- `market`
- `type`
- `period_type`
- `chart_interval`
- `chart_image`
- `text`
- `aiText`
- `created_at`

The chart-opening action passes the same object as `externalFormation`. In the chart component the event's `values` object is then read to restore event geometry:

- `values.chartPriceLines[]`: each item is mapped from `time`, `price` and `title` into a horizontal-level overlay.
- `values.chartTrendLines`: the first trend-line entry is mapped from two time points and two price points into a trend-level overlay.
- `values.order`: when present, it is rendered as a `LimitOrdersLevels` overlay, using the order's timestamp and bid/ask side.

This is strong evidence that the server event carries precomputed chart annotations (or at least the source coordinates for them). It does **not** reveal how the server decides that a formation exists, nor the omitted fields/thresholds.

## 4. Client-side chart settings that are visible in the bundle

The workspace/chart configuration code contains these default values for the local chart overlays:

- Horizontal levels enabled; default lookback period: 20; touch count: 0; touch threshold: 0.5; lifetime: 0; cross-timeframe list: empty.
- Trend levels enabled; source: high/low; lookback period: 20.
- Density/limit-order overlay enabled; minimum notional filter: 50,000; distance: 5%; lifetime: 0; corrosion-time filter: 0.
- Chart candles length: 400; right offset: 50.

The visible UI ranges for horizontal-level controls are: lookback 10–80, touch count 0–5, touch-threshold 0–5 (step 0.1), and lifetime 0–1000. Trendline lookback is 10–80. Several of these controls are premium-gated in the current client. These are **chart/workspace settings**, not proof of the Formation Browser's private detection parameters.

## 5. Separate local/client order-book density filtering

The public client bundle contains a separate depth-map filtering path and these endpoints:

- `GET /orderbook/depth-map-data/`
- `GET /orderbook/depth-map-settings/`
- `PUT /orderbook/depth-map-settings-update/`

The filter code visibly evaluates order-book walls using per-exchange settings and coin context. It checks conditions including:

- coin blacklist / excluded quote assets;
- presence of market volume and price-change statistics;
- volume range and price-change range over configured periods;
- NATR range;
- wall corrosion/observation time;
- minimum wall notional (`full_price`);
- distance from current price;
- optional rounded-density filtering;
- optional minimum `limitOrderLife`;
- optional one-wall-per-symbol selection by corrosion time or distance;
- maximum number of displayed walls, sorted by corrosion time.

Visible default configuration includes `maxOrdersToShow=40`, `maxOrdersDistance=5`, `chartCandlesLength=550`, per-exchange `ordersMinCorrosionTime=1`, `ordersBigCorrosionTime=20`, `ordersMinSum=400000` and `limitOrderLife=5`. Some other UI forms expose different defaults (for example 300,000 notional and 3/20 corrosion-time settings), so settings must be treated as context-specific rather than universal detector thresholds.

This order-book filtering logic is a useful independent reference for FoWi's density layer. It is not evidence that the premium Formation detector uses the same formula.

## 6. What remains server-side / unknown

The client code for the Formation Browser contains the service calls, filters, polling, card renderer and chart-overlay restoration. The visible module does not contain the actual LevelBreak/LevelBounce/Retest scanning loop or their threshold formulas. Because the current account receives `PREMIUM_REQUIRED`, we have no live event payloads to inspect.

Therefore:
- We have **not** recovered Digash's private formation algorithm.
- We have confirmed the Formation Browser depends on the backend and is access-gated for this account.
- We have recovered a useful event/overlay contract and some separate client-side level/density settings.
- Public videos, screenshots and Telegram posts remain the legitimate empirical basis for an independently implemented FoWi detector.

## 7. Recommended FoWi path

1. Keep the saved 403 response as a boundary/evidence record; do not spend time on Ghidra or API-gate bypass attempts.
2. Keep the FoWi event model capable of carrying the source geometry: horizontal lines, trend-line coordinates, optional density/order context, image/snapshot, creation time, timeframe and detector version.
3. Continue calibrating detectors against the already-collected public tutorial examples and Telegram signal archive. Record timestamps separately for candidate, confirmation, publication and later resolution; do not pretend these timestamps are identical.
4. Implement the public order-book wall filter as an independent FoWi feature with explicit local-observation age and turnover-scaled notional. Do not label local wall age as exchange queue age, and do not call walls confirmed stops.
5. Keep every numeric rule labelled as a FoWi hypothesis unless a public source explicitly states it.



## 8. Local chart-level algorithms recovered from the JavaScript bundle

This is the most useful additional reverse-engineering result. The app's local auto-level and trendline generators are present in the client-side chart module. They are separate from the premium Formation Browser backend detector.

### Horizontal levels

The chart component supplies candle tuples in the form `[timeMs, open, high, low, close, ...]`. The candle loader converts exchange timestamps to milliseconds before passing them to the overlay generator.

The local generator does the following:

1. Uses `horizontalLevelsPeriod` as a symmetric pivot radius. Default is **20 candles on the left and 20 on the right**.
2. A candle high is a local high if it is at least as high as every candle in that window; a low is a local low if it is at most as low as every candle in that window.
3. Invalidates an old resistance pivot if any later candle makes a strictly higher high. Invalidates an old support pivot if any later candle makes a strictly lower low. Thus the local chart displays still-unbroken historical extremes.
4. Compares every pair of surviving pivot prices. If their distance is at most `horizontalLevelsTouchesThreshold` percent of their midpoint, the algorithm increments both pivots' `touches` count. Default threshold is **0.5%**. It does not merge the prices into an average cluster; each pivot retains its own wick price.
5. Filters pivots by `touches >= horizontalLevelsTouches`. Default required count is **0**, so single-pivot levels can be visible.
6. Applies the age filter: `floor((Date.now() - pivotTimeMs) / 60000) > 60 * livingTimeHours`. This retains only levels older than the configured number of hours. The candle timestamps are milliseconds (verified in the candle loader), so the units are consistent.
7. Removes duplicate exact price strings, reverses the order, and builds the horizontal-level overlay.

The effective age threshold is selected as follows:
- Local calculation: use the user setting `horizontalLevelsLivingTime` (default 0 hours).
- Backend-level mode: the minified conditional literal is `.2` hours, i.e. **12 minutes**, not 2 hours. This was checked by evaluating the exact JavaScript ternary expression in Node.

When cross-timeframe levels are selected, the client can append already supplied `coinData.horizontal_levels[timeframe]` entries for those intervals. When `coinData.use_backend_levels` is true, the chart uses the pre-supplied backend levels instead of calculating local pivots.

### Trendlines

The local trendline generator also exists in the client:

1. Uses `trendlinesPeriod` as the symmetric pivot radius; default is **20 candles**.
2. Finds confirmed local highs and lows using that many bars on both sides.
3. Tries combinations of **three** later pivots of the same side.
4. A support trendline requires three rising lows; a resistance trendline requires three falling highs.
5. Fits a straight line through the first and third pivot, then checks every candle after the first pivot. A candle must not pierce the projected line by more than the timeframe-specific percentage tolerance.
6. The middle pivot must lie within the same tolerance of the line.
7. Accepted lines are extended to the latest candle using the line's slope. The output is a line from the first pivot to the latest candle, with the last price extrapolated from the selected third pivot.
8. The implementation reserves the three pivot timestamps when accepting a line, so accepted lines do not reuse already-selected anchor pivots.

The exact tolerance lookup is:

| Timeframe | Allowed deviation |
|---|---:|
| 1m | 0.05% |
| 5m | 0.075% |
| 15m | 0.10% |
| 1h | 0.20% |
| 4h | 0.40% |
| 1d | 0.60% |

If `coinData.use_backend_trend_levels` is true, the chart uses `coinData.trend_levels[timeframe]` instead of calculating these local lines.

### Difference from FoWi's current structure engine

Inspection of FoWi `src/lib/structure.ts` and `src/lib/structureSettings.ts` shows:

- FoWi defaults to 3 left + 3 right pivot bars, while Digash chart auto-levels use 20 + 20.
- FoWi clusters by `max(0.35 ATR, 0.065% of price)`, requires at least 2 touches by default, and uses the latest pivot's exact wick price for the resulting ray.
- Digash's local chart-level mode uses a configurable percentage midpoint threshold (0.5% by default), counts pairwise near-pivot relationships, leaves each pivot at its own exact price and shows single pivots by default.
- FoWi trendlines currently use the last two pivots per side. Digash's local trendline generator requires three same-side pivots, a timeframe-scaled tolerance, and a no-piercing validation across the candles between the anchors and the latest bar.

This suggests a useful FoWi improvement: keep its current ATR-based structural levels for detector context, but add an independently configurable **Digash-style visual-level mode** and tighten trendline construction to require a third pivot plus path validation. Do not copy these chart settings into the private Formation Browser detector thresholds; they are different systems.


## 9. FoWi implementation of the chart-only visual model

Implemented on branch `feature/digash-visual-structure` (not yet committed at the time of this note).

### Separation guarantee

- The original `calculateStructure()` remains the FoWi ATR-based detector snapshot, including its original pivot/clustering and two-pivot trend context.
- Formation detectors, scanner events, backtests and the published detector snapshot continue to use that original structure.
- Only `MarketChart` creates a separate display snapshot for drawing. Its horizontal rays can use `calculateDigashVisualLevels()`, and its visible diagonal trendlines use `calculateDigashTrendLines()`.
- New visual settings are persisted separately under the existing structure-settings key. Default visual mode remains `fowi-atr`, so a new install does not silently change the current FoWi chart.

### New visual-level defaults

- History window: 400 candles (the recovered Digash chart default).
- Pivot period: 20 bars on each side.
- Price tolerance: 0.5%.
- Minimum neighbouring touches: 0.
- Minimum level age: 0 hours.
- Exact wick prices are retained; no averaged cluster price is drawn.
- The level history window can be changed independently of the full chart history, so a user may keep 2,000 candles loaded while matching Digash's 400-candle level scan.

The chart-only visual calculation ignores the unfinished live candle for pivot/invalidation decisions to avoid intrabar flicker. This is a deliberate non-repainting safety difference from a client calculation that may re-run against a changing live chart array.

### Trendline visual defaults

- History window: 400 candles.
- Pivot period: 20 bars left/right.
- Requires three chronological same-side pivots in rising-low (support) or falling-high (resistance) order.
- Checks the middle pivot's tolerance and all candle wicks from the first anchor through the latest closed bar.
- Timeframe tolerance matches the recovered table (1m 0.05%, 5m 0.075%, 15m 0.1%, 1h 0.2%, 4h 0.4%, 1d 0.6%).
- Trendline overlays are independently enabled in the “Наклонки” settings. The detector's original two-pivot trend context is not replaced.

The output endpoint is placed at the latest closed candle using its calculated line price, rather than copying the bundled source's apparent one-bar-forward endpoint value. This keeps the drawn line and its timestamp internally consistent.

### Runtime and regression verification

- Added `scripts/digash-chart-structure-smoke.ts` to test exact wick levels, pairwise touch behavior, invalidation, age filter, unfinished candle handling, three-pivot support/resistance, two-pivot rejection, path-pierce rejection, timeframe tolerances and ATR isolation.
- `npm run typecheck` passed.
- `npm run test:structure` passed (FoWi structure smoke, Digash visual structure smoke and formation detector v2 smoke).
- A dev Electron instance was launched with a separate user-data profile, leaving installed beta.7 untouched.
- The first live dev preview exposed an existing React effect dependency issue: changing liquidation state recreated the liquidation drawing callback, aborting chart-history fetches repeatedly. It was fixed by reading the latest liquidation events through a ref, keeping the callback stable; chart candles and RSI then loaded normally.
- On the current 400-bar samples checked during this session (BTC 1m/5m/15m/1h/4h/1d, BNB 15m, XRP 15m, DOGE 15m, RIVER 15m/1h and PIPPIN 1m), the strict trendline filter did not produce a live line. This is recorded as a data observation, not a claim that the algorithm is broken: the filter rejects candidate triples when any wick pierces the projection beyond tolerance. Synthetic fixtures confirm that valid three-pivot lines are drawn and pierced lines are rejected.
- The supplied reference screenshots visibly support the horizontal-level style (thin horizontal exact-price lines); they do not provide a clean confirmed example of a diagonal auto-trendline. Further visual calibration of diagonal-line styling therefore remains pending a suitable observed example.
