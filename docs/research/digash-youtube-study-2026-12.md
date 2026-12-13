# Digash YouTube research — FoWi detector specification

Research date: 12 December 2026

## Scope and evidence quality

The public channel's current video tab exposed 68 video entries during this review. Russian auto/manual subtitles were retrieved and reviewed for 17 technical/how-to videos covering the formation catalogue, retests, level breakouts, false breaks, market-structure shifts, density reactions, trendlines and volume spikes. The channel page reports a much larger lifetime video count; this pass does not claim to have transcribed every historical upload, Short, livestream or private video. The earlier FoWi reference pack also contains 20 full-screen captures from Digash's 2025 guide and formation walkthrough.

The channel's public walkthrough describes ten canonical formation categories. These are observable product/strategy labels, not proof that we know the private detector formulas. All numeric limits below are FoWi hypotheses unless explicitly attributed to an example in a video.

## Primary Digash sources reviewed

- [How I Select the BEST FORMATIONS for Trading](https://www.youtube.com/watch?v=MWGTl0QC2y0) — catalogue and scanner workflow; identifies ten strategy families.
- [Level Retest](https://www.youtube.com/watch?v=B-pM6EURHL0) — break, hold, return, rejection; limit, candle-close, order-book and micro-range entry variants.
- [Level Fakeout](https://www.youtube.com/watch?v=QLysW0EsKmg) — wick sweep, wall context, wall age/size/distance and the importance of activity filters.
- [Market Structure Shift](https://www.youtube.com/watch?v=qG0xxQQ6Zcc) — primary trend, corrective structure, local break and subsequent retest.
- [Density trading](https://www.youtube.com/watch?v=B7cK1nk_No4) — wall size relative to market turnover, persistence, rejection and the danger of a wall disappearing.
- [Trendline strategy](https://www.youtube.com/watch?v=8F90ETDB0hA) — two clear pivots define a candidate line; a later defended touch is the reaction setup.
- [Volume splash](https://www.youtube.com/watch?v=gZqCgTU7aRg) — abnormal 5-minute activity compared with a rolling baseline; used to discover active coins, not as a standalone directional entry.
- Additional reviewed clips: [level bounce](https://www.youtube.com/watch?v=x4AFfrvjjjM), [structure/level context](https://www.youtube.com/watch?v=DZ9yhZfBa_4), [trend/level breakout examples](https://www.youtube.com/watch?v=LrktB-HyfDA), [breakout execution](https://www.youtube.com/watch?v=DfO9TygCTnc), [volume and trading context](https://www.youtube.com/watch?v=Ug7k1ZpJXvk), [high-confluence setup](https://www.youtube.com/watch?v=rFor8L269hk), [additional pattern walkthrough](https://www.youtube.com/watch?v=zi9nRBMllHo), [strategy examples](https://www.youtube.com/watch?v=fDetgd02llA), [chart and workspace guide](https://www.youtube.com/watch?v=hIZrk6C7WuA).

## Ten canonical categories and FoWi interpretation

| Digash category | Observable setup | FoWi treatment |
|---|---|---|
| Level breakout | Price closes through a repeatedly defended horizontal level; an impulse can continue through a cascade of levels. Avoid chasing an already extended move. | Trade event only after a multi-touch level, body/close-location confirmation and at least one participation/flow confirmation. Stop beyond the break zone; target the nearest opposing level. |
| Level bounce | Price approaches an established horizontal level or clear swing extreme, rejects it and closes away. A later touch is more useful than an untested line. | Require wick interaction and directional rejection close. Stop is beyond the reaction wick/level. The nearest opposing structural level is preferred as target. |
| Level fakeout | Price sweeps beyond an obvious high/low or horizontal level, then returns through it. A wall on the other side can strengthen the reversal thesis. | Separate detector from breakout. Require penetration, reclaim/close back inside and a meaningful rejection wick. A wall is supporting context, never proof of stops or guaranteed defence. |
| Retest | A confirmed level break is followed by a pullback to the old level, which holds in its new role. Author describes limit-at-level, rejection-candle, order-flow and micro-range entry styles. | Search back up to 20 closed bars for the break; require the new side to hold between break and retest, then require a present touch and rejection. It is not limited to the immediately following candle. |
| Market structure | Sequence of higher highs/higher lows (bullish) or lower highs/lower lows (bearish); defines the prevailing environment and directional bias. | Context-only event. No entry, stop or target is invented. Used to filter counter-trend attempts and interpret other patterns. |
| Structure break / MSS | Existing trend, corrective opposite swing sequence, local consolidation and a close through the last corrective swing in the primary direction; a retest is a distinct follow-up setup. | Require established swing progression, countertrend correction and a confirmed close through its most recent opposing swing. Stop is behind the corrective base. |
| Trendline | Candidate line from two clear swing pivots, followed by another defended test. A break and a bounce are different trade ideas. | Use confirmed pivots only; require rising lower-line support or falling upper-line resistance, touch and rejection close. Stop beyond the current reaction wick. |
| Consolidation / protorgovka | Tight range after an impulse or sharp reaction; price compresses inside a visible box and then exits. | Measure a 24-bar base; require a narrow ATR-normalised range, recent volume contraction and expanding participation on the breakout. |
| Density reaction | Price reaches a persistent and meaningful bid/ask wall; rejection is stronger when the wall aligns with a visible structural level. | Require wall size relative to recent turnover, minimum observed life, proximity, structure confluence and a directional rejection candle. The feed is partial top-20 depth only. |
| Volume splash | Sudden abnormal trade/quote-volume activity attracts attention to a coin; price expansion and absorption are different outcomes. | Context-only event. Compare latest 5m volume with the previous 24 bars (2h); use 24h turnover as a universe filter. Never create a trade entry from volume alone. |

## Screening and execution principles repeated in the videos

1. Select active contracts first. Digash uses activity/turnover, number of trades, volatility and time-frame filters before reviewing formations. Examples in the clips vary by symbol and liquidity; the quoted thresholds are not universal settings.
2. A level is more meaningful when reactions are clear and separated in time. A crowded stack of nearby lines is not automatically several independent levels.
3. The direction of the trade is not determined by the name of the pattern. Confirm the candle response, current trend/structure, activity and nearby opposing level.
4. A density wall is transient. Evaluate notional relative to the coin's own activity, its persistence and whether price actually reacts. Don't infer hidden stop orders from public depth.
5. The level or trendline break, the pullback/retest and the later entry confirmation are separate timestamps. Do not silently use future candles to signal earlier.
6. Prefer the next structurally meaningful opposing level over a fixed arbitrary target; skip the setup if available reward is too small relative to the structural stop.
7. Do not chase an extended breakout after the first impulse has already travelled far from its level.

## Independent cross-checks

- Kavajecz and Odders-White, *Technical Analysis and Liquidity Provision*, Review of Financial Studies (2004), report that support/resistance levels in their studied markets coincide with peaks in limit-order-book depth. This gives a microstructure explanation for why some visible levels matter, but it does not validate any particular FoWi threshold or prove a crypto strategy profitable: https://doi.org/10.1093/rfs/hhg057
- Carol Osler, Federal Reserve Bank of New York Staff Report 125, *Currency Orders and Exchange-Rate Dynamics*, links clustered take-profit and stop-loss orders around predictable levels to reversals and momentum after breaks. The evidence is from FX order data, so it is supporting context, not a direct Binance Futures result: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=923370
- Do and Putnins (2023), *Detecting Layering and Spoofing in Markets*, identify order-book imbalance, order activity and abnormal cancellations as useful spoofing indicators. This supports treating large walls as potentially deceptive, not as guaranteed support/resistance: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4525036
- Binance USDⓈ-M REST klines expose quote volume, trade count and taker-buy base/quote volume; the Futures kline WebSocket exposes the same participation fields. FoWi now retains takerBuyVolume and takerBuyQuoteVolume and estimates candle-level taker delta from them. This is still an aggregate candle proxy, not a tick-by-tick tape or full order-flow reconstruction: https://developers.binance.info/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data and https://developers.binance.info/docs/derivatives/usds-margined-futures/websocket-market-streams/All-Market-Mini-Tickers-Stream
- An independent 2026 breakout-versus-retest educational backtest also emphasises waiting for a later retest confirmation candle rather than treating every initial break as an entry. Its sample and instrument differ from FoWi; it is a useful hypothesis, not proof: https://www.youtube.com/watch?v=BdjsdMfrnqs
- A 2 December 2026 liquidity-sweep backtest discussion makes a similar point: a sweep alone is not necessarily a reversal; prior change-of-character/MSS context matters. The video itself cautions about small samples and overfitting: https://www.youtube.com/watch?v=aPsGPQfOclo

## What the public sources do not reveal

The videos and public app screenshots do not reveal Digash's private source code, exact clustering formula, all detector thresholds, training data, or independently audited performance. The FoWi categories and visible workflow reproduce the observable taxonomy and examples, not proprietary internals. Thresholds should be calibrated only on point-in-time historical data and checked out-of-sample.

## FoWi implementation status

src/lib/formationDetectors.ts contains the common trade-event builder and all 13 visible formation/context detectors. src/lib/formationScanner.ts and the main MarketChart both use this same module. New events store detector version, source candles, structure snapshot, structural stop, available target, actual R multiple, quality score and reasons. Market structure and Volume splash are explicitly context-only.

The quality score (0–100, grades A–D) is a transparent heuristic checklist, not a win probability and not yet statistically calibrated. It currently combines touch count, relative quote volume, relative trade count, candle body/close location, candle-level taker delta, short-term trend, 24-hour turnover/trade count, volatility, confluence and reward space.

Automated outcomes currently use candle OHLC touches. When the same candle reaches both target and invalidation, the tracker resolves it pessimistically as invalidated. It still does not model actual order fills, maker/taker fees, funding, spread, latency, market impact or intrabar order sequencing. Therefore the displayed outcomes are not a validated backtest.

## Validation gates before using signals for a prop evaluation

- Run rolling out-of-sample replay across multiple regimes and liquid contracts; do not optimise all periods on the same sample.
- Include maker/taker fee scenarios, funding, spread, slippage and conservative limit-fill assumptions.
- Report per-formation and per-timeframe sample size, expectancy in R, profit factor, max drawdown, losing streak, MAE/MFE and time in trade.
- Test long/short separately, major coins versus small-cap contracts, and high-volatility/news windows.
- Keep market-structure and volume-splash context separate from trade win-rate statistics.
- Do not promote a detector to an entry filter based on a handful of examples or a high raw hit rate.

## Additional public material and the newer 13-label site taxonomy

Additional Digash and related Digahka-channel material fills in two execution variants and the Impulse label. The first two videos below are from Digash; the final two are secondary examples from the related Digahka channel, not primary evidence about Digash's private implementation:

- [Falling Knife: trading pumps and dumps](https://www.youtube.com/watch?v=u2gEoa6CBEQ) (13 April 2026): first select a coin after a large move, then wait for the market to slow and for an opposing wall / buyers or sellers to appear. The setup is not to catch a falling candle. The creator describes a stop beyond the wall/reversal and targets around the next opposing resistance or accumulation area. His demonstrated 1m alert preset uses a 4% move and a $70m 24h turnover filter; those are his personal examples, not universal constants.
- [Scalping Strategies for Cryptocurrency](https://www.youtube.com/watch?v=GMEAXVu0FUc) (19 July 2025): Digash describes 1–5m scalping around clear levels, liquidity-density rebounds and impulse from stop clusters. The density-rebound variant places a limit before the visible wall, stop behind it and target at the nearest resistance. It also recommends filtering for active contracts; one example uses more than one million trades in 24h. The transcript's risk guidance is the creator's personal method, not an instruction to copy position risk.
- [Two Trading Strategies: structure breakdown and impulse scalping](https://www.youtube.com/watch?v=nfAUmLdHztw) (18 August 2025): the impulse strategy is not a standalone candle shape. It selects active coins (example: at least 2% daily move and >1m trades/24h), then looks for a slope break or retest on a lower timeframe and a quick momentum cascade. The example of a premature entry is explicitly a losing trade.
- [Subscriber trade review](https://www.youtube.com/watch?v=M7iboeP1yss) (15 September 2025): a slope needs at least three clear touches and a cluster of candles to confirm reaction; a retest should work on its first return, not a fourth/fifth touch; avoid coins below the creator's activity threshold unless the setup is exceptional. A level is context, not a standalone signal.

The public [Digash landing page](https://digash.live/) exposes a different, 13-label list: Breakout, LimitOrderBounce, StructureBreak, MarketStructure, TrendLine, LevelBounce, LevelBreak, LevelRetest, Impulse, VolumeSplash, SmartMoney, FallingKnife, Consolidation. This is a public product taxonomy, not disclosure of the private scanner algorithms. It differs from the ten-category YouTube guide: LevelFakeout appears in the guide but is absent from the landing-page list; SmartMoney and generic Breakout are present on the page but their exact standalone detector rules were not found in the reviewed public material. LimitOrderBounce is treated as a pre-touch wall watch / execution variant, separate from a candle-confirmed Density reaction. Impulse is treated as active-market context leading to slope/level-break/retest searches, not a standalone entry.

FoWi now has 13 visible event categories: the ten core YouTube-guide categories plus Falling knife, Limit order bounce and Impulse. This is intentionally not claimed to be a 1:1 copy of the landing-page taxonomy. The exact SmartMoney formula and the distinction between the landing-page generic Breakout and LevelBreak remain unresolved; they should not be guessed into a live detector.

The Digash public client bundle also exposes configurable wall filters for size, distance, time visible, and corrosion duration; it chooses a limited set of top bid/ask walls. The UI classifies large/medium walls with turnover-dependent USD thresholds. The values visible in the client are useful calibration references, but they do not prove the private server-side formation trigger. FoWi uses a turnover-scaled approximation and local top-20 observation age; it cannot reproduce exchange queue life, cancellation history or the hidden server's wall-corrosion calculation from public Binance depth alone.

## Revised FoWi event mapping

- Limit order bounce: context-only pre-touch alert when a suitably sized/persistent bid/ask wall is close, ahead of price, and aligned with structure. It does not pretend the limit order was placed or filled.
- Density reaction: the later, candle-confirmed reaction from that wall.
- Falling knife: a trade candidate only after a strong recent pump/dump, a live opposing wall, a closed reversal candle and aligned aggregate taker delta. It is not a blind reversal signal.
- Impulse: active-coin and short-term momentum context for a later slope break, level breakout or first retest.
- Volume splash: abnormal quote-volume context; remains separate from price impulse.

All extra numeric gates are FoWi hypotheses informed by examples and client-side metadata. They are not represented as exact Digash thresholds.

## FoWi instrument exclusion rule

For the user's Digash-style formation universe, BTCUSDT, ETHUSDT and SOLUSDT are hard excluded: no chart formation, context alert or saved formation event is produced for these contracts. The FoWi chart can still display their ordinary candles/indicators. The rule is implemented in the app's selection, scan subscription, chart detection and event-store paths.


## Level Bounce — direct strategy-video extraction (14 December 2026)

The official Digash video [Как торговать отскоки от уровней](https://youtu.be/x4AFfrvjjjM) was reviewed from its Russian auto-captions. The official Telegram post describes the video as covering entries, stops, targets and scanner configuration: https://t.me/s/DigashLive?before=67.

Additional operational details beyond the earlier category summary:
- The creator shows clean horizontal levels, single swing highs/lows and levels with on-level order-book density as separate bounce contexts.
- A two-touch level can be valid when supported by a wall at the same price, but repeated tests may accumulate liquidity behind the level. Single swing extremes can sometimes offer a cleaner bounce; therefore no universal two-touch minimum should be imposed.
- A wall located behind rather than at the level changes the setup interpretation toward a sweep/закол.
- The examples show pre-touch positioning/scale-in, limit-at-level and reaction-based entry timing. A fast approach and a slow approach with a pause/reaction are treated as different discretionary entry contexts.
- Stops are contextual: one example places the stop beyond the aligned wall/level, another uses the structural level itself. The video does not give one mandatory stop formula.
- The next opposing structural level is used as a practical target area. A sharp approach with fading activity prompts an early exit rather than mechanically holding for a fixed target.

The demonstrated preset uses a period of 20 and shows touch-count choices for one-touch swing extremes versus levels with two touches. A density preset shows different notional examples for active and less-active coins, distance and wall-lifetime controls. These are example settings; they do not prove Digash's private detector thresholds or a universal wall-age/size rule.

The isolated FoWi state model is documented in `digash-level-bounce-lifecycle-spec-2026-12-14.md`. It is not connected to production and leaves all current detector thresholds untouched.


## Trendline bounce — official Digash video + settings cross-check (14 December 2026)

Official video announcement: https://t.me/s/DigashLive?before=58
Video: https://youtu.be/8F90ETDB0hA
Third-party timestamped summary: https://videohighlight.com/v/8F90ETDB0hA

The video summary reports a CHZ example with two initial line contacts and an entry on the third contact after a strong directional candle. It also describes targets at nearby liquidity/long-side levels and an exit after a round-number area showed a pullback/weakening. The summary page warns that its summaries are AI-generated and may be inaccurate; treat this as an observed example, not a universal rule.

The official Digash channel separately documents trendline period and source settings:
- High/Low finds pivots from wick extremes.
- Close finds pivots from close values and changes how wick pokes appear.
References: https://t.me/s/DigashLive?before=18 and https://t.me/s/DigashLive?before=31.

FoWi currently draws trendlines using a three-pivot, full-path wick-validation builder. The chart UI exposes period/history but the source is currently High/Low; Open/Close is disabled. The production trade detector independently hardcodes 400 history bars and period 20, then waits for a new reaction after the three-pivot line is available. The CHZ summary describes two initial contacts followed by the third contact as the entry. This is a material mismatch to validate, not an instruction to change production immediately.

An isolated research evaluator starts from two confirmed anchors and tests the third contact, while keeping the later horizontal breakout as a separate continuation event. The production builder/detector are not changed. See `digash-trendline-bounce-lifecycle-spec-2026-12-14.md`.


## Trendline break lifecycle — public-source boundary and FoWi model (14 December 2026)

Official Digash update: https://t.me/s/DigashLive?before=100 describes the new trendline-level algorithm and a dedicated `Трендовые уровни` formation/sort. The same public update distinguishes horizontal levels and horizontal-breakout hints. The public formation catalogue also lists level breakout, level fakeout, retest, trendline levels and structure break as separate categories: https://t.me/s/DigashLive?before=124.

The previously reviewed official video on trendline strategy (https://youtu.be/8F90ETDB0hA; announcement https://t.me/s/DigashLive?before=58) focuses on bounces from inclined lines and pre-positioning ahead of a later horizontal-level breakout. It does not disclose a precise trendline-break trigger or acceptance policy. Thus no first-close, two-close, body-ratio, volume, or TTL setting below is described as a Digash fact.

The isolated evaluator models an inclined-line break separately from a horizontal breakout:
- Rising lower support can be broken to the downside (short); falling upper resistance can be broken to the upside (long).
- A wick-only pierce is distinct from a closed-candle break.
- The first closed candle beyond an explicit buffer can be treated as a candidate. The caller must explicitly choose either first-close acceptance or later follow-through acceptance. These are replay hypotheses, not a verified Digash rule.
- After acceptance, a return to the line that closes on the new side is a retest; a close reclaiming the original side fails the candidate or accepted break.
- Three confirmed pivots, the pivot source, period, line tolerance, optional body filter, expiry and `asOf` are explicit; no universal numeric threshold or TTL is assumed.

Code: `src/lib/digashTrendlineBreakLifecycle.ts`; test: `scripts/digash-trendline-break-lifecycle-smoke.ts`; full spec: `digash-trendline-break-lifecycle-spec-2026-12-14.md`. This remains research-only. The production `calculateDigashTrendLines`, `detectTrendlineReaction`, horizontal breakout/fakeout/retest detectors, event schema and UI are unchanged. Synthetic tests validate state transitions but do not establish precision, profitability or equivalence to Digash's private implementation.
