# Formation research review — 14 December 2026

## Executive finding

There is no empirically established universal "ideal formation". Research supports testing measurable market-state and order-flow features, but not treating popular visual labels such as MSS, BOS, retest, or liquidity sweep as self-sufficient entry signals. FoWi's current OHLCV replay finds negative net expectancy for all eight tested setup families on its September–November 2026 holdout. The next development phase should therefore freeze the detector catalogue and focus on conditional signal quality, execution, and robust validation rather than adding more pattern names.

## Research findings

### 1. Technical rules can survive out of sample — but only after rigorous selection

Deprez and Frömmel (2024), *Are simple technical trading rules profitable in bitcoin markets?*, test 75,360 rules across six rule classes and daily/intraday frequencies. They select candidates after transaction costs using a multiple-hypothesis procedure, then test combined portfolios out of sample. Their reported result is that selected rule portfolios can outperform buy-and-hold on a risk-return basis out of sample.

**FoWi implication:** testing many parameter combinations and keeping the best raw result is not enough. Any future search must control false discoveries, include costs before selection, freeze candidates before holdout, and evaluate portfolios rather than cherry-picked single trades.

DOI: https://doi.org/10.1016/j.iref.2024.05.003

### 2. Transaction costs and market regime materially change technical-rule results

Svogun and Bazán-Palomino (2022), *Technical analysis in cryptocurrency markets: Do transaction costs and bubbles matter?*, evaluate 69 moving-average and breakout rules using daily and 1-minute data for five cryptocurrencies over 2016–2021. Transaction costs reduce the number of profitable rules, with a much stronger effect at the 1-minute frequency. Bubble periods change the odds of outperforming buy-and-hold for some assets but not others.

**FoWi implication:** a formation should be evaluated conditionally by regime and realistic execution cost. A setup that looks good in a high-volatility expansion may fail in a low-volatility range; the asset and timeframe matter.

DOI: https://doi.org/10.1016/j.intfin.2022.101601

### 3. Classical chart patterns show historical behavioural effects, but the evidence is from a very different market

Rink (2025), *The role of technical chart patterns in the early Bitcoin market*, studies more than 1.4 million Mt.Gox transactions from 2011–2013 and five chart patterns. Pattern signals are associated with abnormal trading-volume increases of more than 53%, and the paper reports more profitable signal trades for short holding periods than non-signal trades. The paper explicitly cautions that Mt.Gox was an early, thin, less professional market and that the findings cannot simply be transferred to modern exchanges.

**FoWi implication:** chart patterns may coordinate trader behaviour and create volume responses, but an observed response is not proof of a tradable edge in today's liquid perpetual markets. A modern FoWi detector needs contemporary Binance/Bybit data and a real execution model.

Article: https://link.springer.com/article/10.1186/s40854-025-00763-2

### 4. Order flow is informative, but its effect depends on pair and horizon

Barucci, Giuffra Moncayo, and Marazzina (2023), *Market impact and efficiency in cryptoassets markets*, study signed order flow and high-frequency crypto-market behaviour across multiple venues. Their results distinguish BTC/ETH quoted against USD from markets involving USDT and crypto-to-crypto pairs. They find short-horizon order-flow/return relationships, but the persistence and direction vary with market and sampling frequency; at higher frequencies traders can behave as trend followers, while some lower-frequency relationships become contrarian.

**FoWi implication:** raw taker delta or CVD should not be a universal directional rule. Use normalized, lagged order-flow features, test them separately by horizon, and avoid assuming that positive delta always means a good long entry.

Article: https://link.springer.com/article/10.1007/s42521-023-00095-9

### 5. Modern perpetual-futures order-flow research favours risk/context detection, not a magic directional signal

Rajendran and Singaravelu (2026), *Order-flow toxicity in cryptocurrency perpetual futures*, use roughly 62 million second-level BTC/USDT and ETH/USDT Bybit observations. Their walk-forward model uses lagged order-book and trade-flow information to rank adverse-selection risk. The authors distinguish a risk-ranking signal from confirmed private information or a realized trading strategy. Their limitations include one venue, two assets, a constructed toxicity label, and the omission of fees, funding, queue position, and several execution costs from illustrative estimates.

**FoWi implication:** order-book and trade-flow features are promising as a filter for when not to trade or when market orders face adverse selection. They do not automatically provide a profitable long/short trigger. FoWi should test whether the flow confirms a specific price event and whether the expected move remains larger than costs.

DOI: https://doi.org/10.1016/j.iref.2026.105876

### 6. Displayed liquidity and the probability of getting a good fill can conflict

Albers et al. (2025), *The Market Maker's Dilemma*, report a live Binance Bitcoin-perpetual experiment and describe a negative relationship between maker fill likelihood and post-fill returns. The work is a preprint/working paper rather than a final peer-reviewed trading recipe. Its key practical point is that visible queue size and the chance of being filled do not by themselves establish that the fill is favourable.

**FoWi implication:** static walls, large bids/asks, or a single order-book-imbalance snapshot should not be treated as support/resistance truth. Track persistence, replenishment/cancellation, trade-through, spread, depth, and post-touch price response.

Working paper: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=5074873

## Recommended research direction for FoWi

1. **Freeze the current detector catalogue.** Keep MSS, BOS, level reactions, retests, and trendline events as descriptive events. Do not turn each label into a new independent buy/sell strategy without evidence.

2. **Build a conditional quality layer.** Test hypotheses such as:
   - higher-timeframe trend or range regime;
   - level age, number of previous reactions, and distance normalized by ATR;
   - approach speed and volatility-normalized rejection/break strength;
   - relative volume and signed aggressive trade flow;
   - order-book imbalance, near-touch depth, replenishment/cancellation, and spread;
   - BTC/market-wide direction, funding, open interest, and liquidation context.

3. **Make execution economics part of the decision.** A signal is eligible only when expected movement after the next realistic fill exceeds round-trip fees, spread, slippage, funding, and a safety margin. Track maker fill probability and adverse selection separately from taker entry quality.

4. **Use a walk-forward research protocol.** Define a small set of hypotheses before running them, select on training data with false-discovery control, freeze all thresholds, and reserve a new untouched sample. Keep synchronous market days together when resampling so that cross-asset dependence is not mistaken for thousands of independent observations.

5. **Acquire the data the hypotheses actually need.** OHLCV can test candle/structure events, but cannot validate DOM walls, absorption, queue replenishment, or passive fills. Those require timestamped historical trades and order-book snapshots/updates from the same venue used for execution.

## What this review does not establish

This is a focused literature scan, not proof that any feature combination is profitable and not an exhaustive search of every public source. The cited studies use different assets, venues, periods, frequencies, labels, and objectives. None provides a ready-made universal formula for FoWi. Every candidate must be re-tested on FoWi's own instruments, timeframes, costs, and data.
