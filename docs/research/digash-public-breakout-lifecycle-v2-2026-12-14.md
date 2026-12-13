# Digash public level-break alert lifecycle — ordered states

- Alerts in source sets: 231; post-publication history available: 224.

## Measurement caveats

- Telegram publication time is only the first public observation, not the exact internal detector trigger time.
- The public alert is a pre-breakout setup. Touch/cross/close states below are observed after posting.
- A first level wick touch is not equivalent to a completed breakout. The report keeps wick, one-close, two-close and three-close events separate.
- A return inside the two-level band after a close beyond the far level is labelled a reclaim, not automatically a failure. A full return to the original side of the near level is reported separately.
- Horizon counts require a complete continuous set of candles from the first fully post-publication bar through the entire horizon.
- The two-close and three-close states are analysis proxies. Public Digash material describes impulse entries at the first-level crossing; it does not establish a private close-confirmation requirement.

| Sample | TF | Horizon | Complete | Near wick | Far wick | Far close | 2 far closes | 3 far closes | Near wick reject | Far wick/reject | Reclaim inside after close | Full reclaim to original side | Reclaim after 2 closes | Full reclaim after 2 closes | Median min to near |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| discovery | 1m | 15m | 79/85 | 38 | 27 | 22 | 15 | 12 | 18 | 11 | 13 | 11 | 5 | 4 | 4.96 |
| discovery | 1m | 1h | 79/85 | 50 | 41 | 32 | 29 | 27 | 24 | 22 | 24 | 24 | 18 | 17 | 6.97 |
| discovery | 1m | 4h | 79/85 | 62 | 58 | 55 | 50 | 45 | 32 | 32 | 46 | 45 | 41 | 39 | 10.99 |
| discovery | 1m | 24h | 74/85 | 73 | 70 | 70 | 67 | 65 | 40 | 37 | 61 | 65 | 59 | 62 | 30.08 |
| discovery | 5m | 15m | 17/17 | 7 | 6 | 4 | 2 | 2 | 3 | 3 | 0 | 1 | 0 | 0 | 8.82 |
| discovery | 5m | 1h | 17/17 | 10 | 9 | 5 | 4 | 3 | 5 | 6 | 1 | 2 | 0 | 0 | 12.78 |
| discovery | 5m | 4h | 17/17 | 15 | 14 | 11 | 10 | 10 | 7 | 7 | 3 | 4 | 1 | 2 | 21.8 |
| discovery | 5m | 24h | 16/17 | 15 | 15 | 12 | 12 | 12 | 6 | 7 | 7 | 8 | 6 | 7 | 21.8 |
| discovery | 15m | 15m | 11/11 | 3 | 3 | 2 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 20.55 |
| discovery | 15m | 1h | 11/11 | 4 | 4 | 4 | 2 | 1 | 1 | 1 | 1 | 2 | 0 | 0 | 24.88 |
| discovery | 15m | 4h | 11/11 | 5 | 5 | 4 | 2 | 2 | 2 | 2 | 2 | 2 | 0 | 0 | 29.22 |
| discovery | 15m | 24h | 11/11 | 10 | 10 | 9 | 8 | 8 | 5 | 5 | 3 | 4 | 2 | 1 | 176.66 |
| discovery | 1h | 15m | 3/3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — |
| discovery | 1h | 1h | 3/3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — |
| discovery | 1h | 4h | 3/3 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 226.25 |
| discovery | 1h | 24h | 2/3 | 2 | 2 | 2 | 0 | 0 | 1 | 1 | 0 | 2 | 0 | 0 | 974.31 |
| holdout | 1m | 15m | 82/82 | 33 | 25 | 19 | 14 | 14 | 13 | 14 | 5 | 9 | 2 | 3 | 3.88 |
| holdout | 1m | 1h | 82/82 | 46 | 40 | 34 | 32 | 28 | 19 | 20 | 19 | 21 | 15 | 17 | 8.44 |
| holdout | 1m | 4h | 82/82 | 63 | 60 | 54 | 52 | 49 | 27 | 30 | 41 | 43 | 34 | 38 | 15.8 |
| holdout | 1m | 24h | 82/82 | 73 | 72 | 71 | 69 | 66 | 32 | 35 | 59 | 64 | 56 | 61 | 20.4 |
| holdout | 5m | 15m | 15/15 | 3 | 3 | 3 | 3 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 9.13 |
| holdout | 5m | 1h | 15/15 | 7 | 6 | 6 | 5 | 4 | 3 | 2 | 1 | 3 | 1 | 3 | 29.37 |
| holdout | 5m | 4h | 15/15 | 10 | 8 | 8 | 8 | 8 | 4 | 2 | 5 | 8 | 5 | 8 | 46.52 |
| holdout | 5m | 24h | 15/15 | 13 | 12 | 12 | 12 | 12 | 4 | 3 | 8 | 11 | 8 | 11 | 54.42 |
| holdout | 15m | 15m | 12/12 | 5 | 5 | 4 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 28.58 |
| holdout | 15m | 1h | 12/12 | 6 | 6 | 5 | 5 | 5 | 1 | 2 | 0 | 0 | 0 | 0 | 28.68 |
| holdout | 15m | 4h | 12/12 | 7 | 6 | 6 | 6 | 6 | 1 | 2 | 0 | 1 | 0 | 1 | 28.78 |
| holdout | 15m | 24h | 12/12 | 11 | 10 | 10 | 10 | 9 | 5 | 5 | 7 | 6 | 7 | 6 | 73.13 |
| holdout | 1h | 15m | 5/5 | 3 | 2 | 1 | 0 | 0 | 2 | 1 | 0 | 0 | 0 | 0 | 87.13 |
| holdout | 1h | 1h | 5/5 | 3 | 2 | 1 | 0 | 0 | 2 | 1 | 0 | 0 | 0 | 0 | 87.13 |
| holdout | 1h | 4h | 5/5 | 4 | 4 | 3 | 1 | 0 | 3 | 2 | 0 | 1 | 0 | 1 | 92.03 |
| holdout | 1h | 24h | 5/5 | 4 | 4 | 3 | 3 | 2 | 3 | 2 | 1 | 3 | 1 | 3 | 92.03 |

## First return after two consecutive far-level closes

A move back into the band is kept separate from a full return to the original side. Events below are counted only when a two-close acceptance occurred within the measured horizon.

| Sample | TF | Horizon | Accepted | Held beyond | Retest inside band | Failed to original side | Boundary / unclear | No near touch by horizon |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| discovery | 1m | 1h | 29 | 8 | 13 | 8 | 0 | 29 |
| discovery | 1m | 24h | 67 | 2 | 41 | 23 | 1 | 1 |
| discovery | 5m | 1h | 4 | 4 | 0 | 0 | 0 | 7 |
| discovery | 5m | 24h | 12 | 4 | 5 | 3 | 0 | 1 |
| holdout | 1m | 1h | 32 | 13 | 12 | 7 | 0 | 36 |
| holdout | 1m | 24h | 69 | 5 | 39 | 21 | 4 | 9 |
| holdout | 5m | 1h | 5 | 2 | 1 | 2 | 0 | 8 |
| holdout | 5m | 24h | 12 | 1 | 4 | 7 | 0 | 2 |

## State meaning

- watch: the published setup exists; price has not yet traded through the nearest boundary.
- triggered: the nearest published boundary is first crossed intrabar. The public Digash teaching material says impulse entries are taken at the first-level crossing, not after waiting for all levels to be crossed.
- progressing: price has traded through additional published levels. This is a cascade/progress marker, not a close-confirmation requirement.
- accepted: a research-only stronger condition: two consecutive candles close beyond the outermost published boundary.
- retest/reclaim: after an outer-level close, price closes back inside the band. This alone is not a full failure and can represent a pullback/retest.
- failed candidate: the first return after a two-close acceptance closes back on the original side of the nearest boundary. A same-candle wick through the nearest boundary that closes back to the original side is a separate rejection/level-poke candidate.
- expired: the setup did not reach its first boundary during an explicitly configured TTL. Public material reviewed here does not establish a universal alert TTL; do not expire automatically without a configured policy.

## Reproducible outputs

- Raw per-event state observations are in the adjacent JSON file.
- Earlier first-pass lifecycle counts are retained in digash-public-breakout-lifecycle-2026-12-14.md for comparison.
