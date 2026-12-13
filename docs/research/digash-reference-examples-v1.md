# Digash reference examples — v1

**Captured:** 14 December 2026  
**Source:** public Digash formation walkthrough video, https://www.youtube.com/watch?v=MWGTl0QC2y0  
**Purpose:** first manually transcribed reference set for FoWi detector validation.

## Examples collected

| # | Type | Symbol / TF | What is actually visible | Confidence / caveat |
|---:|---|---|---|---|
| 1 | Structure break | KAIAUSDT · 5m | Formation card explicitly names «Слом структуры» and lists 0.07631 / 0.07789 / 0.08045 USDT. | Strong label and level evidence; no raw candles or event lifecycle. |
| 2 | Structure break | ZKCUSDT · 1m | Second card explicitly names «Слом структуры» and lists three levels beginning 0.12725 / 0.13165 / 0.13425 USDT. | Right side partly covered by presenter overlay; level values need recheck. |
| 3 | Level retest | KAIUSDT · 5m | «Ретест уровня» chart, marked level about 0.0934, displayed price 0.09394; rising context and pullback/recovery. | Visual class evidence only; exact first-break/retest candle sequence unavailable. |
| 4 | Consolidation | PIPPINUSDT · 1m | «Проторговка», impulse/reversal followed by a compact rectangle range; displayed price 0.3931. | Range boundaries not numerically labelled; captured frame does not show a confirmed range breakout. |
| 5 | Density wall watch | 1000PEPEUSDT · Binance Futures | Wall about $5.302m, 0.8% away, price 0.0048, strength «Большая», age 0.3h. Text describes it as not yet near price and a possible first-approach setup. | This is a pre-touch watch, not proof of a completed bounce. |
| 6 | Density wall watch | ZECUSDT · Binance Spot | Wall about $4.597m, 1.1% away, price 332, strength «Большая», age 0.3h. | Static message only; no depth history or confirmed reaction. |

Video offsets: 02:54 (174s), 09:38 (578s), 12:22 (742s), 13:27 (807s).

## How these will be used

1. **Visual parity tests:** compare FoWi chart geometry and labels to the visible setup, not to imagined hidden rules.
2. **Point-in-time replay:** acquire matching historical candles for the named symbol/timeframe and replay only up to the visual event. The screenshot alone does not provide a reliable exchange timestamp, so it cannot yet be used as an exact deterministic OHLCV fixture.
3. **Detector evaluation:** store candidate/confirmed/invalidation separately. A wall message remains `watch` until a later source proves touch/rejection.
4. **Threshold calibration:** do not tune thresholds from six examples. Collect multiple independent examples per type, including failures and expired setups.

## Known limits

- These are public-video visual references, not raw Digash API events.
- No exact signal timestamps, raw OHLCV, entry/stop/target or historical L2 replay are exposed in these frames.
- The public Digash channel says its market simulator can hide future candles and replay historical order-book densities, and that strategy statistics can be filtered by exchange, timeframe and strategy. This makes the in-app simulator the preferred next source if the account can access it. See https://t.me/s/DigashLive.
- The app's Formation Browser endpoint previously returned `403 PREMIUM_REQUIRED`; no attempt was made to bypass that restriction.
- This set is suitable for catalog and visual-logic validation, not for calculating precision/recall or claiming parity.

## Evidence files

- `evidence/digash-formations-02-54-formation-cards-fullscreen.png`
- `evidence/digash-formations-09-38-retest-clean-fullscreen.png`
- `evidence/digash-formations-12-22-density-clean-fullscreen.png`
- `evidence/digash-formations-13-27-consolidation-clean-fullscreen.png`

Structured records: `digash-reference-examples-v1.json`.


## Timestamp sanity check — PIPPINUSDT

The Telegram-style footer in the PIPPINUSDT screenshot displays **22 Aug 2026, 15:50**. I checked the Binance USD-M public daily archive for `PIPPINUSDT` 1m on 22 Aug 2026 (not the rate-limited live API). Its candles around both 12:50 UTC and 15:50 UTC trade near 0.019, while the screenshot chart displays about 0.3931. Therefore the footer is not a reliable chart-event timestamp (it is likely the message/post time, and/or the chart comes from another historical period/venue). No candle alignment has been assigned. This is now an explicit negative check, not a data point.
