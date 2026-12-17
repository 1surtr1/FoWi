# Does the Digash formation bot use order-book data?

Research date: 18 December 2026.

## Question

The question is not whether Digash has an order book in its product. It clearly does. The narrower question is whether live Level 2 order-book state is an input to the primary detector that emits the free "Level Breakout" formation signal / Telegram notification.

## What is confirmed from Digash's own public channel

1. Digash publicly announced full order books inside its screener, describing visible limit orders, liquidity concentrations and comparisons across exchanges. The post says the feature is available in the Coins tab, in a panel above the chart and in a lower-right panel.
2. Digash publicly described an AI assistant for every formation already found by its algorithms. The announcement says that this deeper analysis examines the coin's historical behaviour, the order book, 200+ technical data points and the formation itself. This wording places order-book review in the explanation/analysis stage after the formation has already been found; it does not state that the order book triggers the alert.
3. Digash's product description says the formation algorithms monitor and detect formations in real time, and lists Level Breakout among its formation types. It does not publish the detector's exact inputs or source implementation.
4. Digash has also advertised a market simulator that can show historical order-book densities at the time of a candle. This proves a historical depth visualisation capability in its own product, not the use of depth by the primary detector.

Public source: https://t.me/s/DigashLive
Relevant visible posts: "В скринере DIGASH теперь доступны СТАКАНЫ"; "Встречайте ИИ помощника для Формаций"; "Встречайте новый продукт 'Формации'"; "В скринере Digash появился Симулятор рынка".

## What the local client inspection established

The earlier authorized inspection of the installed Digash macOS client (version 1.0.46) found:
- A separate client-side depth-map path using `/orderbook/depth-map-data/` and depth-map settings endpoints.
- The visible formation browser requests the formation backend. Its response was access-gated for the inspected account (`403 PREMIUM_REQUIRED`), so no formation payload or detector internals were available.
- The detector implementation itself was not present in the visible client bundle; the client renders fields supplied by the backend.

No authentication bypass, premium restriction bypass, or extraction of private server code was attempted.

## Conclusion

**Unknown: whether the primary Digash Telegram Level Breakout detector continuously monitors L2 order-book data.**

There is evidence that Digash:
- provides a separate live order-book/depth-map feature;
- can use order-book information in AI analysis of an already-discovered formation;
- stores or exposes historical density visualisations for its market simulator.

There is not enough public evidence to conclude that the first-stage formation detector reads order-book changes before it emits a signal. The fact that the signal was followed by an apparently empty ask side is consistent with a useful order-book condition, but it does not establish that the bot saw or used that condition. Other explanations remain possible: the alert may be candle/level/volume-driven, and the order-book state may have independently made the manual entry attractive.

To distinguish these cases, one would need either:
- an explicit technical statement from Digash about the detector's inputs; or
- a sufficiently large, timestamped sample of alerts and contemporaneous order-book state, with a pre-registered test of whether book variables explain signal timing or outcome better than price/volume features alone.

The latter can test predictive association but cannot prove the vendor's internal implementation. Do not treat "empty asks" as a proven Digash bot rule.

## Consequence for FoWi

FoWi records Binance USD-M L2 independently and can compare the book around our own Level Breakout alerts. That lets us test whether an empty/weak ask side, depth imbalance, wall withdrawal, replenishment or executed absorption improves decisions. Until independently validated, these variables remain observational context and must not silently change the production detector or auto-execute trades.
