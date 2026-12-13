# Digash public level-break alert lifecycle — historical price follow-up

- Alerts in source sets: 231.
- Post-publication candle series available: 224.
- Next-day archive available: 217.
- Ambiguous-side alerts: 0; no post-publication series: 7.

Telegram post time is a publication timestamp, not the exact private detector trigger time. Outcomes describe price after public posting and do not prove the detector's internal lifecycle or trade profitability. A horizon is counted only if every expected candle through the horizon exists with no gap.

| Sample | TF | Horizon | Complete | Near touched | Far touched | Far close beyond | 2 closes beyond | Back inside after break | End beyond | End inside | End before near | Median min to near touch |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| discovery | 1m | 15m | 79/85 | 38 | 27 | 22 | 15 | 13 | 14 | 7 | 58 | 4.96 |
| discovery | 1m | 1h | 79/85 | 50 | 41 | 32 | 29 | 24 | 18 | 6 | 55 | 6.975 |
| discovery | 1m | 4h | 79/85 | 62 | 58 | 55 | 50 | 46 | 30 | 2 | 47 | 10.99 |
| discovery | 1m | 24h | 74/85 | 73 | 70 | 70 | 67 | 61 | 36 | 2 | 36 | 30.08 |
| discovery | 5m | 15m | 17/17 | 7 | 6 | 4 | 2 | 0 | 4 | 0 | 13 | 8.82 |
| discovery | 5m | 1h | 17/17 | 10 | 9 | 5 | 4 | 1 | 4 | 0 | 13 | 12.775 |
| discovery | 5m | 4h | 17/17 | 15 | 14 | 11 | 10 | 3 | 10 | 0 | 7 | 21.8 |
| discovery | 5m | 24h | 16/17 | 15 | 15 | 12 | 12 | 7 | 7 | 0 | 9 | 21.8 |
| discovery | 15m | 15m | 11/11 | 3 | 3 | 2 | 0 | 0 | 2 | 0 | 9 | 20.55 |
| discovery | 15m | 1h | 11/11 | 4 | 4 | 4 | 2 | 1 | 2 | 1 | 8 | 24.884999999999998 |
| discovery | 15m | 4h | 11/11 | 5 | 5 | 4 | 2 | 2 | 3 | 0 | 8 | 29.22 |
| discovery | 15m | 24h | 11/11 | 10 | 10 | 9 | 8 | 3 | 6 | 1 | 4 | 176.665 |
| discovery | 1h | 15m | 3/3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | — |
| discovery | 1h | 1h | 3/3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | — |
| discovery | 1h | 4h | 3/3 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 3 | 226.25 |
| discovery | 1h | 24h | 2/3 | 2 | 2 | 2 | 0 | 0 | 0 | 0 | 2 | 974.3050000000001 |
| holdout | 1m | 15m | 82/82 | 33 | 25 | 19 | 14 | 5 | 12 | 2 | 68 | 3.88 |
| holdout | 1m | 1h | 82/82 | 46 | 40 | 34 | 32 | 19 | 23 | 1 | 58 | 8.435 |
| holdout | 1m | 4h | 82/82 | 63 | 60 | 54 | 52 | 41 | 32 | 2 | 48 | 15.8 |
| holdout | 1m | 24h | 82/82 | 73 | 72 | 71 | 69 | 59 | 34 | 2 | 46 | 20.4 |
| holdout | 5m | 15m | 15/15 | 3 | 3 | 3 | 3 | 0 | 3 | 0 | 12 | 9.13 |
| holdout | 5m | 1h | 15/15 | 7 | 6 | 6 | 5 | 1 | 3 | 0 | 12 | 29.37 |
| holdout | 5m | 4h | 15/15 | 10 | 8 | 8 | 8 | 5 | 0 | 1 | 14 | 46.515 |
| holdout | 5m | 24h | 15/15 | 13 | 12 | 12 | 12 | 8 | 6 | 0 | 9 | 54.42 |
| holdout | 15m | 15m | 12/12 | 5 | 5 | 4 | 0 | 0 | 4 | 0 | 8 | 28.58 |
| holdout | 15m | 1h | 12/12 | 6 | 6 | 5 | 5 | 0 | 5 | 1 | 6 | 28.68 |
| holdout | 15m | 4h | 12/12 | 7 | 6 | 6 | 6 | 0 | 6 | 1 | 5 | 28.78 |
| holdout | 15m | 24h | 12/12 | 11 | 10 | 10 | 10 | 7 | 8 | 0 | 4 | 73.13 |
| holdout | 1h | 15m | 5/5 | 3 | 2 | 1 | 0 | 0 | 1 | 0 | 4 | 87.13 |
| holdout | 1h | 1h | 5/5 | 3 | 2 | 1 | 0 | 0 | 1 | 0 | 4 | 87.13 |
| holdout | 1h | 4h | 5/5 | 4 | 4 | 3 | 1 | 0 | 2 | 0 | 3 | 92.025 |
| holdout | 1h | 24h | 5/5 | 4 | 4 | 3 | 3 | 1 | 1 | 0 | 4 | 92.025 |

## Definitions

- Near touched: first published level on the expected breakout side was traded through after the Telegram post.
- Far touched: price also traded through the outer published level.
- Far close beyond: a candle closed through the outer level; two consecutive closes is a stricter continuation proxy.
- Back inside after break: a later candle closed back between published levels after a close beyond the far level. This is a rough failed-break/reclaim proxy, not the private Digash invalidation rule.
- A horizon is included only when every expected candle from the first fully post-publication bar through that horizon is present and continuous. Missing next-day archives are not treated as no-touch.
- Outcomes are descriptive after public posting; they do not reconstruct the exact private signal trigger or indicate a filled trade.
