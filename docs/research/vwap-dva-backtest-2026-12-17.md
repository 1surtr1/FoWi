# VWAP DVA replay — six Binance USD-M contracts, 2026

## Method

- Source: local Binance Vision USD-M 1m CSV archives, aggregated into 5m candles.
- Train: January–August 2026; holdout: September–November 2026.
- Same fixed DVA parameters in all variants; no parameter search or holdout tuning.
- Entry: next 5m candle open after a closed-candle event.
- One active trade per symbol/session/variant; first target or invalidation wins, and stop wins if both touched in the same candle.
- Maximum holding period: 180 bars (15 hours); unresolved trades are excluded from expectancy.
- Costs: 5 bps commission + 2 bps slippage each side (14 bps round-trip), approximated as a fraction of entry notional divided by initial price risk.
- OI and true per-price Footprint are absent from historical archives; the two flow filters use only candle-level taker Delta.

## Aggregate results

| Variant | Split | Events / resolved | Win rate | Gross exp. | Net exp. | PF | Net R | Unresolved |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| price-only | train | 27842 / 27166 | 40.9% | -0.005R | -0.581R | 0.42 | -15781.94R | 578 |
| price-only | holdout | 10563 / 10331 | 40.9% | -0.019R | -0.481R | 0.47 | -4966.26R | 221 |
| delta-aligned | train | 23840 / 23227 | 40.8% | -0.011R | -0.583R | 0.42 | -13551.35R | 531 |
| delta-aligned | holdout | 8883 / 8669 | 41.2% | -0.016R | -0.474R | 0.48 | -4108.48R | 205 |
| delta-flip | train | 17303 / 16840 | 38.7% | -0.007R | -0.618R | 0.42 | -10412.58R | 407 |
| delta-flip | holdout | 6410 / 6264 | 39.0% | -0.023R | -0.509R | 0.47 | -3188.45R | 140 |
| value-rejection-only | train | 18516 / 18102 | 39.3% | -0.021R | -0.587R | 0.41 | -10623.13R | 371 |
| value-rejection-only | holdout | 7114 / 6971 | 38.8% | -0.029R | -0.499R | 0.47 | -3481.50R | 136 |
| breakout-retest-only | train | 9457 / 9228 | 33.2% | 0.018R | -0.786R | 0.39 | -7250.67R | 171 |
| breakout-retest-only | holdout | 3553 / 3487 | 35.2% | 0.035R | -0.591R | 0.47 | -2061.71R | 62 |
| reacceptance-only | train | 9835 / 9436 | 46.2% | -0.043R | -0.349R | 0.52 | -3295.72R | 387 |
| reacceptance-only | holdout | 3729 / 3584 | 45.5% | -0.046R | -0.302R | 0.57 | -1082.33R | 144 |

## Per symbol: holdout net expectancy

| Symbol | Price only | Delta aligned | Delta flip |
|---|---:|---:|---:|
| 1000PEPEUSDT | -0.515R | -0.496R | -0.554R |
| ARBUSDT | -0.440R | -0.418R | -0.427R |
| HYPEUSDT | -0.668R | -0.644R | -0.702R |
| INJUSDT | -0.425R | -0.438R | -0.474R |
| STRKUSDT | -0.382R | -0.401R | -0.414R |
| ZECUSDT | -0.460R | -0.450R | -0.475R |

## Subtype-only replay

These three variants isolate each price-based DVA subtype without Delta gating.

| Subtype | Split | Entries | Resolved | Win rate | Gross exp. | Net exp. | PF |
|---|---|---:|---:|---:|---:|---:|---:|
| Value rejection | Train | 18,102 | 17,731 | 39.3% | -0.021R | -0.587R | 0.41 |
| Value rejection | Holdout | 6,971 | 6,835 | 38.8% | -0.029R | -0.499R | 0.47 |
| Breakout retest | Train | 9,228 | 9,078 | 33.2% | +0.018R | -0.786R | 0.39 |
| Breakout retest | Holdout | 3,487 | 3,445 | 35.2% | +0.035R | -0.591R | 0.47 |
| Reacceptance | Train | 9,436 | 9,189 | 46.2% | -0.043R | -0.349R | 0.52 |
| Reacceptance | Holdout | 3,584 | 3,477 | 45.5% | -0.046R | -0.302R | 0.57 |

Reacceptance is the least-negative subtype in this first replay, but it remains materially negative and does not qualify as a trading edge.

### Reacceptance holdout by symbol

| Symbol | Entries | Resolved | Net expectancy |
|---|---:|---:|---:|
| 1000PEPEUSDT | 665 | 638 | -0.374R |
| ARBUSDT | 608 | 584 | -0.236R |
| HYPEUSDT | 614 | 586 | -0.447R |
| INJUSDT | 626 | 603 | -0.190R |
| STRKUSDT | 623 | 599 | -0.261R |
| ZECUSDT | 593 | 574 | -0.303R |

## Variant definitions

- price-only: All price-based DVA events; Delta/OI are recorded but are not a gate.
- delta-aligned: Require candle taker Delta to be in the direction of the setup (flowQuality partial or confirmed).
- delta-flip: Require candle taker Delta to flip from the prior candle against the setup to with the setup (flowQuality confirmed). Historical OI is unavailable.
- value-rejection-only: Price-only events from rotational edge rejection; no Delta gate.
- breakout-retest-only: Price-only events from accepted ±1σ breakout and successful edge retest; no Delta gate.
- reacceptance-only: Price-only events from a return inside value after accepted imbalance; no Delta gate.

## Limitations

- DVA uses HLC3 and volume-weighted standard deviation, with a 00:00 UTC session anchor.
- Session maturity (60 minutes, 4 bars, 0.05% width) and acceptance (2 closes spanning 10 minutes) are initial hypotheses from the spec, not universal constants from the videos.
- OI is not present in the archives, therefore no historical OI confirmation can be assessed.
- Candle taker Delta is an aggregate buy/sell-volume proxy, not a per-price Footprint reconstruction.
- No intrabar path reconstruction; ambiguous same-candle stop/target touches are conservatively treated as stop.
- Results cover six contracts and one calendar year; this does not demonstrate a profitable edge or validate live trading.
