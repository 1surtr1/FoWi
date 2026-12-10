# FoWi Formation Detector Rules

Updated: 11 December 2026

FoWi currently exposes six formation categories. Every detector runs only after a candle is closed, records a source snapshot and a 2R target / 1R risk plan, and never submits orders. Outcomes are price-only approximations; they do not model fills, spread, fees or slippage.

## Active detectors

### 1. Level Breakout

A close crosses a confirmed multi-touch horizontal support/resistance cluster. The test uses an ATR-scaled buffer (`0.12 × ATR`) so a wick through a level alone is not enough. Long is a close through resistance; short is a close through support.

### 2. Structure Break

A close crosses the latest active confirmed swing high or swing low. This is separate from Level Breakout: a swing pivot can matter even if it is not part of a multi-touch cluster.

### 3. Retest

A previous candle must already have closed beyond a recently confirmed pivot. The current candle must return to the broken price area and close back in the breakout direction. A simple first touch is not labelled a retest. Recently broken (inactive) pivots are intentionally included because the breakout itself makes them inactive in the horizontal-ray engine.

### 4. Trendline

A confirmed trendline is projected to the current closed candle. A rising lower trendline can create a long reaction when price tags it and closes back above; a falling upper trendline can create a short reaction when price tags it and closes back below. The line is built from confirmed swing points; it is not fitted to arbitrary candle bodies.

### 5. Consolidation

The preceding 24 candles must form a compact range no wider than `4.5 × ATR`. The current candle must close beyond the range high/low and show participation expansion: base volume or trade count at least `1.15×` the preceding range average. This records a confirmed range break, not an unconfirmed box while price is still inside it.

### 6. Density reaction

The main single-chart workspace subscribes to the public Binance USD-M Futures top-20 depth stream for its selected contract. Formation Browser starts the same depth radar for its selected symbol universe. A wall is eligible when its notional is at least `$100,000`, it has remained in the observed top-20 snapshot for at least 5 seconds, and it is within 0.6% of mid-price. The candle must wick into the wall area and close away from it in the expected direction. The reaction detector evaluates the relevant wall observations against each selected scanner symbol.

**Important data qualification:** the wall age is measured from FoWi's first observation of that price level in the public top-20 feed. It is not the exchange's true queue age. A level can leave the top-20 window and later reappear; that starts a new observation period. The partial public feed does not expose the full order book, cancellations at every price or exact fills. The Formation Browser depth radar covers its current selected scan universe (up to 50 symbols).

## Multi-coin scan universe

Formation Browser keeps its selection locally and scans the selected Binance USD-M contracts, not only the contract currently displayed in the main chart. The selectable universe is the top 500 USDⓈ-M contracts by 24-hour quote volume, with quick sets Top-20 / Top-50 / Favourites, manual USDT-contract entry, and individual symbol checkboxes. A maximum of 50 symbols can be selected at once. The timeframe selector supports 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h and 1d; Scalp, Medium and Long are presets for those intervals. Exchange selection currently offers Binance USD-M only.

The scanner loads 240 historical candles for each selected symbol/timeframe (five history requests at a time), then listens to Binance's public kline WebSocket. Its current capacity is 450 symbol/timeframe streams, which covers the maximum supported selection of 50 symbols × 9 timeframes. Detector events are produced on future closed candles after scanning begins; the history supplies structure context but FoWi does not backfill old historical detections when the user selects a universe.

## Shared event record

Each emitted event stores symbol, timeframe, exchange, direction, trigger time, level, entry, invalidation, 2R target, detector version, explanation, a 240-candle source snapshot and the structure snapshot used at detection. Duplicate IDs are ignored. Subsequent closed candles update an event to target reached or invalidated.

## Verification

`scripts/structure-smoke.ts` exercises Level Breakout, Structure Break, Retest (including an already-invalidated pivot), Trendline, Consolidation and Density reaction using deterministic candle/depth fixtures. These tests validate detector conditions and event shape, not strategy profitability.
