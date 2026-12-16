# FoWi VWAP DVA formation — research specification

Date: 17 December 2026  
Branch: research/digash-formation-catalog-specs

## Research basis

### Main DVA / VWAP settings

The primary tutorial [How I Scalp With VWAP — emir](https://www.youtube.com/watch?v=gdss7i-kjDM) describes Session VWAP as developing value, not as an isolated moving-average line.

- Anchor: Session / daily.
- Source: TradingView default HLC3.
- Bands: standard deviation.
- Band #1: 1.0σ; the developing Value Area high/low.
- Band #2: 1.5σ; intermediate deviation.
- Band #3: 2.0σ; outer / rotational extreme.
- ±3σ is optional and not needed in the first version.
- Fill only the ±1σ area; outer bands are lines.
- VWAP is the mean / magnet. The edges are the primary execution locations.

The secondary tutorial [How to Scalp with VWAP (DVA)](https://www.youtube.com/watch?v=IMs472GOwnY) demonstrates the standard TradingView VWAP configuration and the same 1σ / 2σ interpretation.

TradingView's standard VWAP uses HLC3 as the default source, cumulative source × volume divided by cumulative volume, a selected anchor reset, and standard-deviation or percentage bands. The app will use HLC3 and volume-weighted standard deviation, not the old FoWi UTC quote/base-volume shortcut. See [TradingView VWAP documentation](https://www.tradingview.com/support/solutions/43000502018-volume-weighted-average-price-vwap/).

### Auction Market Theory

Sources:
- [Auction Market Theory Trading Explained](https://youtu.be/qp_5zeMs6oI)
- [TPO and Volume Profile Explained](https://youtu.be/ExC71bXOACw)
- [Trading VWAP with Auction Market Theory](https://youtu.be/0B4uO1ruKoQ)

Market context is classified as balance or imbalance. Within value, VAL is support and VAH is resistance; the central VWAP/POC is a magnet and often a poor entry location. Outside value, the edge can flip its role. A wick through a band is not acceptance: the tutorials repeatedly refer to time and space, acceptance/rejection and the retest. When price is accepted back inside after an imbalance, the continuation thesis is cancelled and traversal toward VWAP / the opposite value edge becomes the relevant hypothesis.

Higher-timeframe weekly/monthly VWAP and prior value can later provide context. They are intentionally not required by v1; start with one daily/session DVA so the new formation can be evaluated without mixing several anchors.

### Order flow and positioning

Sources:
- [Learning Orderflow in 2026](https://youtu.be/SK4hP6tirso)
- [You've Been Reading Delta Wrong](https://youtu.be/Sc2T9A3m_ng)
- [Footprint Charts: What Your Candles Hide](https://youtu.be/hJL8_7AHiEU)
- [The Only Open Interest Guide You Will Ever Need](https://youtu.be/H2U9SA2sD-o)
- [How Delta, Footprint & OI Fit Together](https://youtu.be/MydM0eXApK4)
- [How to use Open Interest & Delta](https://youtu.be/R8XZKdvnfuI)

Order flow is an execution aid, not a replacement for location / auction context. Delta alone cannot distinguish new positioning from position closure. Combined OI + delta interpretation:
- OI up + positive delta: new longs.
- OI up + negative delta: new shorts.
- OI down + positive delta: shorts closing.
- OI down + negative delta: longs closing.

At an upper value edge, aggressive new longs that fail to move price, then a negative delta flip / OI unwind, can fuel a short. At the lower edge, reverse the logic. Footprint adds per-price bid/ask detail; a common imbalance study uses a 3:1 ratio and 3+ stacked adjacent levels, but FoWi must not pretend candle-level taker delta is a true footprint.

## FoWi v1 assumptions

- Instrument universe: Binance USD-M futures, subject to the existing formation symbol policy.
- Supported v1 chart intervals: 1m, 3m, 5m, 15m, 30m, 1h, 2h and 4h. Daily VWAP still resets at 00:00 UTC on every interval; 1d signals are not emitted.
- Session anchor: 00:00 UTC for 24/7 crypto. This is the app's explicit Session convention, not a claim that the creator uses UTC for every market. Make the anchor configurable later if the user wants NY / CME-session anchoring.
- Source: HLC3 = (high + low + close) / 3.
- VWAP: sum(HLC3 × base volume) / sum(base volume).
- Standard deviation: volume-weighted standard deviation of HLC3 within the current session.
- Bands: ±1.0σ, ±1.5σ, ±2.0σ.
- The current implementation is a closed-candle detector. It does not repaint historical event signals.
- DVA is considered mature only after a provisional 60-minute minimum session age, at least four bars, and a non-trivial ±1σ bracket. This is a conservative starting guard to avoid signals on a pinched opening bracket; it must be tested, not treated as an author-prescribed constant.
- "Acceptance" v1: at least two consecutive closed candles beyond ±1σ spanning at least 10 minutes. These are explicit experimental parameters for the phrase "time and space".
- The old FoWi VWAP_direction_aligned experiment used UTC-day quote-volume/base-volume and did not calculate DVA standard-deviation bands. Its negative expectancy cannot be transferred to this new formula.

## Formation state machine

1. **Compressed / not ready** — session bracket has not matured. Do not generate setups.
2. **Rotational** — closes remain inside ±1σ. Prefer edge rejection at VAH/VAL; target VWAP first. The central VWAP itself is a no-trade / chop zone.
3. **Imbalance up/down** — acceptance outside ±1σ (v1: 2 closes spanning at least 10 minutes). The broken edge can flip into support/resistance. Do not chase the first close; look for a retest and hold.
4. **Reacceptance** — after previously accepted imbalance, price closes back inside ±1σ. Cancel the continuation thesis; target VWAP first, then the opposite edge if rotation develops.

Setup subtypes under one category:
- value-rejection: rotation edge is tested and price closes back inside; taker-delta flip is preferred confirmation.
- breakout-retest: acceptance outside ±1σ was established, then price revisits the edge and closes back on the breakout side.
- reacceptance: after accepted imbalance, price re-enters value; the first objective is VWAP.

The engine stores VWAP, ±1σ, ±1.5σ, ±2σ, delta proxy and the latest OI change with each alert. Target / invalidation are reference scenarios, not claims of executable fills. Events remain context-only until an independent strategy backtest validates their rules.

## First historical replay — 17 December 2026

A fixed-parameter 5m replay was run against Binance Vision USD-M 1m archives for 1000PEPE, ARB, HYPE, INJ, STRK and ZEC. Train is January–August 2026; holdout is September–November 2026. Entries use the next 5m open, one active trade per symbol/session, 14 bps round-trip cost and conservative same-candle stop-first resolution. The archives do not include historical OI, so the two flow variants use candle-level taker Delta only.

- Price-only DVA: train -0.581R, holdout -0.481R net expectancy.
- Delta-aligned: train -0.583R, holdout -0.474R. The holdout improvement is marginal (+0.007R) and train deteriorates; it is not evidence of a stable edge.
- Delta-flip: train -0.618R, holdout -0.509R. This is worse than price-only.
- Value rejection only: holdout -0.499R.
- Breakout retest only: holdout -0.591R.
- Reacceptance only: holdout -0.302R. This is the least-negative subtype across this sample, but remains materially negative.

No tested variant demonstrates positive expectancy after costs. DVA therefore stays a context/alert feature, not an automated entry strategy. Reacceptance is the best candidate for further study, but it is not a validated trading edge. Full methodology and results are in [vwap-dva-backtest-2026-12-17.md](vwap-dva-backtest-2026-12-17.md).

## Data quality and limitations

- Binance kline takerBuyQuoteVolume enables a candle-level delta proxy: (2 × takerBuyQuoteVolume − quoteVolume) / quoteVolume. This is an aggregate per candle, not tick-by-tick bid/ask or a footprint.
- OI history is sampled in 5-minute intervals. It is suitable as context, but may lag a 1-minute candle trigger. OI is not required for every signal; missing/stale OI is shown as unavailable.
- A true footprint / diagonal imbalance requires price-level trade aggregation and is a separate future data pipeline.
- The examples in the videos are futures-market case studies. The UTC daily anchor and acceptance parameters need crypto-specific validation.
- No positive expectancy is assumed. The first implementation is a research detector; tune it only with pre-registered rules, fees/slippage, and untouched holdout data.

## Validation plan

1. Unit-test VWAP reset, HLC3 volume weighting and band math.
2. Unit-test rotation rejection, accepted breakout → retest, and reacceptance.
3. Verify current chart bands against TradingView with matching symbol, timeframe, source, anchor and multipliers.
4. Replay historical Binance USD-M candles with fees/slippage and compare each setup subtype separately.
5. Keep Level Breakout active alongside VWAP DVA; all legacy formations remain inactive.
