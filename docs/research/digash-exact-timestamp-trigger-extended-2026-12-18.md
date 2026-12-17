# Digash LevelBreak trigger timing audit — 307 exact Telegram posts

- Events: **307**; symbols: **102**; symbol-days: **273**.
- Exact public UTC timestamps: 2026-11-25T21:33:30Z — 2026-12-17T21:53:23Z.
- 400 completed candles before each publication are available for the signal timeframe.
- aggTrades: 301 archive/checksum-verified events + 6 REST recent events.
- Repeats: 30 symbol-days contain multiple posts; 34 posts are beyond the first in each symbol-day.

## Data provenance

- Telegram post IDs and exact publication seconds were captured from the public Telegram web preview at https://t.me/s/Digash_Formations, using the message data-post ID and time datetime attribute. No Telegram login or private account session was used.
- Binance USD-M klines provide 400 completed candles before each public post for the signal timeframe.
- 301 event trade windows were extracted from official Binance Vision daily aggTrades archives after validating each ZIP against its published SHA-256 checksum. Six newest events were collected through the public Binance USD-M REST aggTrades endpoint because their daily archives were not yet available.
- Large raw CSVs and HTML snapshots are local research data and are not committed.

## Trigger evidence (non-ambiguous side cases only)

- Strict trade through nearest level before post, in preceding five-minute window: **8/307 (2.61%)**.
- Strict trade through far level before post: **3/307 (0.98%)**.
- Nearest-level trade in publication's same second (ambiguous order): **1/307 (0.33%)**.
- First nearest-level trade after post, within five minutes: **78/307 (25.41%)**.
- First far-level trade after post, within five minutes: **50/307 (16.29%)**.
- A completed candle already closed beyond far level in the preceding 20 bars: **1/307 (0.33%)**.
- Near-level wick touched within the preceding 60 minutes (1m/5m/15m/1h signal-timeframe candles): **42/305**.
- Far-level wick touched in the preceding 60 minutes at available resolution: **1/305**.
- Two or more consecutive completed closes beyond far level immediately before post: **0/307**.

## Distance and activity

- Median signed distance of last trade to nearest boundary: **1.79 ATR** (positive = still before boundary; negative = already crossed).
- Median closest approach in the five-minute pre-window: **1.26 ATR** (for cases without a strict pre-window crossing).

| ATR distance threshold | Last trade at post | Minimum distance in preceding 5m (no prior cross) |
|---:|---:|---:|
| 0.5 ATR | 12/307 (3.91%) | 43/299 (14.38%) |
| 1.0 ATR | 52/307 (16.94%) | 104/299 (34.78%) |
| 1.5 ATR | 114/307 (37.13%) | 182/299 (60.87%) |
| 2.0 ATR | 178/307 (57.98%) | 236/299 (78.93%) |
| 2.5 ATR | 226/307 (73.62%) | 270/299 (90.3%) |
| 3.0 ATR | 270/307 (87.95%) | 293/299 (97.99%) |

- Median time from the last strict pre-publication nearest-level cross to the post: **50.66 seconds (n=8)**.
- Median time from post to the first nearest-level cross in the next five minutes: **93.32 seconds (n=78)**.
- Median pre-window aggressor delta: **0.011**.

## By timeframe

| TF | Posts | Pre near-cross | Pre-hour near wick | Same-second ambiguous | Post near-cross ≤5m | Far close before post | Last distance (ATR) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 15m | 26 | 0/26 (0.0%) | 0/26 | 0/26 (0.0%) | 8/26 (30.77%) | 0/26 (0.0%) | 1.40 |
| 1d | 1 | 0/1 (0.0%) | 0/0 | 0/1 (0.0%) | 1/1 (100.0%) | 0/1 (0.0%) | 0.13 |
| 1h | 11 | 0/11 (0.0%) | 0/11 | 0/11 (0.0%) | 1/11 (9.09%) | 0/11 (0.0%) | 1.17 |
| 1m | 224 | 6/224 (2.68%) | 42/224 | 1/224 (0.45%) | 56/224 (25.0%) | 1/224 (0.45%) | 2.09 |
| 4h | 1 | 1/1 (100.0%) | 0/0 | 0/1 (0.0%) | 1/1 (100.0%) | 0/1 (0.0%) | 0.01 |
| 5m | 44 | 1/44 (2.27%) | 0/44 | 0/44 (0.0%) | 11/44 (25.0%) | 0/44 (0.0%) | 1.24 |

## Repeat sensitivity

- First post per symbol-day: 273 events.
- Strict pre-publication near cross: **6/273 (2.2%)**.
- Post-publication near cross ≤5m: **68/273 (24.91%)**.
- Far close before post: **0/273 (0.0%)**.

## Interpretation

The strongest current interpretation is a pre-breakout or watch-style public alert rather than a message that waits for confirmed traversal of both levels. Only 8/307 events had a strict nearest-boundary trade crossing in the five minutes before publication, while 78/307 crossed the nearest boundary in the five minutes after publication. Only one event had any prior close beyond the far boundary among the preceding 20 signal-timeframe bars; none had two consecutive closes.

This does not identify a fixed approach threshold. At the public timestamp, the median last-trade distance was 1.79 ATR; only 226/307 were within 2.5 ATR. On the dominant 1m timeframe, only 145/224 (64.7%) were within 2.5 ATR. The exact server-side readiness condition may be distance, rate of approach, a formation state change, market activity, or a combination.

The median pre-window aggressor delta was close to zero (+0.011), which does not support a simple universal one-sided taker-flow trigger. It does not rule out more complex volume or flow filters.

## Limitations

- Publication time is public Telegram time, not the backend's private detector or candidate timestamp. A server event may precede the public message.
- Same-second aggTrades cannot be ordered against a Telegram timestamp with only second precision.
- aggTrades are sampled only in +/-5m. The preceding-hour wick scan uses signal-timeframe candles: 1m/5m/15m/1h resolution for those timeframes; 4h and 1d are excluded from its denominator. A complete 24h post-publication minute series was not obtained for all 307 events.
- A pre-publication cross may be a genuine cross-trigger or publication latency; this dataset cannot distinguish the two.
- Negative controls (similar eligible level candidates without a Telegram post) are required to estimate trigger specificity.

## Per-event appendix

| Post | UTC | Symbol | TF | Side | Near | Last pre-trade | Dist ATR | Pre near | Same sec | Post near ≤5m | Far close streak | Delta |
|---:|---|---|---:|---|---:|---:|---:|---|---|---|---:|---:|
| 3882 | 21:33:30 | EVAAUSDT | 1m | resistance | 2.83400000 | 2.81070000 | 1.49 | no | no | no | 0 | 0.232 |
| 3883 | 21:46:37 | OPGUSDT | 1m | support | 0.16090000 | 0.16210000 | 1.68 | no | no | no | 0 | -0.416 |
| 3884 | 00:06:18 | KORUUSDT | 1m | support | 5.23700000 | 5.25500000 | 0.75 | no | no | no | 0 | 0.020 |
| 3885 | 01:28:10 | MMTUSDT | 1m | resistance | 0.32670000 | 0.32360000 | 1.85 | no | no | no | 0 | 0.216 |
| 3886 | 05:06:23 | MUUUSDT | 1m | resistance | 10.08000000 | 9.99000000 | 3.81 | no | no | no | 0 | -0.358 |
| 3887 | 12:51:09 | AKEUSDT | 1m | resistance | 0.00150600 | 0.00148500 | 1.95 | no | no | yes | 0 | 0.024 |
| 3888 | 13:09:22 | PIEVERSEUSDT | 1m | resistance | 4.09160000 | 4.05830000 | 1.72 | no | no | no | 0 | 0.167 |
| 3889 | 13:58:52 | XMRUSDT | 15m | support | 479.04000000 | 484.95000000 | 1.29 | no | no | yes | 0 | -0.237 |
| 3890 | 15:57:06 | SNXXUSDT | 1m | resistance | 1.54600000 | 1.53200000 | 3.23 | no | no | no | 0 | 0.157 |
| 3891 | 20:05:21 | MANTRAUSDT | 1m | support | 0.00239500 | 0.00241800 | 3.20 | no | no | no | 0 | 0.017 |
| 3892 | 00:18:08 | SOXLUSDT | 1m | support | 32.80000000 | 33.12000000 | 2.17 | no | no | no | 0 | -0.092 |
| 3893 | 00:18:08 | SOXSUSDT | 1m | resistance | 60.72000000 | 60.14000000 | 2.09 | no | no | no | 0 | 0.038 |
| 3894 | 00:44:36 | XMRUSDT | 1m | resistance | 468.08000000 | 464.31000000 | 3.05 | no | no | no | 0 | 0.148 |
| 3895 | 02:53:22 | SEIUSDT | 1m | support | 0.03828000 | 0.03858000 | 2.61 | no | no | yes | 0 | 0.088 |
| 3896 | 05:06:56 | PIEVERSEUSDT | 5m | resistance | 4.11970000 | 4.06320000 | 1.53 | no | no | no | 0 | 0.356 |
| 3897 | 14:39:08 | AMDUSDT | 5m | support | 406.67000000 | 409.64000000 | 1.30 | no | no | yes | 0 | 0.011 |
| 3898 | 14:46:42 | INTCUSDT | 5m | support | 54.80000000 | 55.23000000 | 1.45 | no | no | yes | 0 | -0.047 |
| 3899 | 15:14:05 | SNDKUSDT | 1m | resistance | 81.99000000 | 81.25000000 | 1.12 | no | no | no | 0 | 0.074 |
| 3900 | 15:39:06 | SKHYNIXUSDT | 1m | resistance | 835.28000000 | 828.96000000 | 2.32 | no | no | no | 0 | 0.150 |
| 3901 | 15:39:06 | KORUUSDT | 1m | resistance | 5.99000000 | 5.95400000 | 0.99 | no | no | no | 0 | 0.220 |
| 3902 | 17:56:01 | MRVLUSDT | 1m | resistance | 138.80000000 | 138.38000000 | 1.30 | no | no | yes | 0 | 0.105 |
| 3904 | 03:37:03 | PIEVERSEUSDT | 1m | resistance | 3.93410000 | 3.90150000 | 2.72 | no | no | no | 0 | -0.067 |
| 3905 | 05:39:41 | LISTAUSDT | 1m | support | 0.08578000 | 0.08641000 | 1.95 | no | no | no | 0 | -0.456 |
| 3906 | 12:02:07 | TRUMPUSDT | 1m | support | 0.74900000 | 0.75400000 | 1.75 | no | no | no | 0 | 0.065 |
| 3908 | 12:52:55 | THEUSDT | 1m | support | 0.02617000 | 0.02636000 | 1.46 | no | no | no | 0 | -0.315 |
| 3909 | 15:48:12 | BLESSUSDT | 1m | resistance | 0.01488200 | 0.01475200 | 1.81 | no | no | no | 0 | 0.222 |
| 3910 | 21:56:25 | BLURUSDT | 1m | resistance | 0.00581100 | 0.00579300 | 0.95 | no | no | yes | 0 | 0.299 |
| 3911 | 22:03:25 | PORTALUSDT | 5m | support | 0.01452000 | 0.01473000 | 1.67 | no | no | no | 0 | -0.150 |
| 3912 | 22:05:31 | MMTUSDT | 1m | support | 0.12290000 | 0.12340000 | 1.10 | no | no | yes | 0 | -0.159 |
| 3913 | 03:10:58 | PORTALUSDT | 1m | support | 0.01472000 | 0.01487000 | 1.68 | no | no | no | 0 | -0.264 |
| 3914 | 07:41:20 | PIEVERSEUSDT | 5m | resistance | 4.03370000 | 3.99240000 | 1.06 | no | no | no | 0 | 0.320 |
| 3915 | 12:17:17 | ACEUSDT | 1m | support | 0.08001000 | 0.08040000 | 1.51 | no | no | yes | 0 | -0.076 |
| 3916 | 00:20:22 | OUSDT | 15m | support | 0.62620000 | 0.64150000 | 1.13 | no | no | no | 0 | -0.108 |
| 3917 | 05:31:18 | TRUMPUSDT | 1m | support | 0.69300000 | 0.69600000 | 1.42 | no | no | no | 0 | -0.479 |
| 3918 | 08:46:30 | ELSAUSDT | 1m | support | 0.11552000 | 0.11666000 | 1.39 | yes | no | yes | 0 | -0.342 |
| 3920 | 09:18:46 | BTWUSDT | 1m | resistance | 1.71720000 | 1.70210000 | 1.70 | no | no | no | 0 | 0.171 |
| 3921 | 10:31:42 | PIEVERSEUSDT | 5m | support | 3.70890000 | 3.73890000 | 0.31 | no | no | no | 0 | -0.107 |
| 3922 | 10:34:47 | SNDKUSDT | 1m | resistance | 92.08000000 | 91.57000000 | 2.96 | no | no | no | 0 | 0.212 |
| 3923 | 13:32:54 | SNXXUSDT | 1m | support | 2.13900000 | 2.16000000 | 2.43 | no | no | no | 0 | -0.077 |
| 3924 | 14:32:23 | CRCLUSDT | 1m | resistance | 49.73000000 | 49.43000000 | 1.72 | no | no | yes | 0 | -0.001 |
| 3925 | 14:45:22 | CRCLUSDT | 15m | resistance | 50.95000000 | 50.14000000 | 2.07 | no | no | no | 0 | 0.212 |
| 3926 | 14:48:24 | KORUUSDT | 1m | resistance | 7.19200000 | 7.15700000 | 0.78 | no | no | no | 0 | 0.005 |
| 3928 | 15:55:20 | SKHYNIXUSDT | 1m | resistance | 934.70000000 | 928.44000000 | 2.78 | no | no | no | 0 | 0.250 |
| 3929 | 15:56:37 | ZECUSDT | 1m | resistance | 775.00000000 | 768.43000000 | 2.51 | no | no | no | 0 | 0.017 |
| 3930 | 16:19:02 | AMDUSDT | 1m | resistance | 437.96000000 | 435.72000000 | 2.25 | no | no | no | 0 | -0.000 |
| 3931 | 19:58:37 | PIEVERSEUSDT | 1m | support | 3.64260000 | 3.66990000 | 2.52 | no | no | no | 0 | 0.045 |
| 3932 | 20:35:38 | LITUSDT | 5m | support | 2.78040000 | 2.81320000 | 1.14 | no | no | no | 0 | -0.261 |
| 3933 | 21:37:47 | XMRUSDT | 1m | resistance | 386.50000000 | 384.78000000 | 2.24 | no | no | no | 0 | 0.011 |
| 3934 | 22:10:35 | MSTRUSDT | 5m | resistance | 83.29000000 | 82.24000000 | 2.10 | no | no | no | 0 | -0.083 |
| 3935 | 00:07:31 | SOXSUSDT | 1m | support | 47.38000000 | 47.72000000 | 2.12 | no | no | no | 0 | -0.191 |
| 3936 | 02:10:13 | NBISUSDT | 1m | resistance | 96.76000000 | 96.19000000 | 2.75 | no | no | no | 0 | -0.391 |
| 3937 | 02:12:25 | SNDKUSDT | 1m | resistance | 90.63000000 | 90.08000000 | 2.58 | no | no | no | 0 | -0.207 |
| 3938 | 02:16:29 | SNXXUSDT | 1m | resistance | 2.15100000 | 2.14200000 | 1.00 | no | no | yes | 0 | 0.071 |
| 3939 | 03:15:21 | PIEVERSEUSDT | 15m | support | 3.36380000 | 3.37380000 | 0.16 | no | no | yes | 0 | 0.253 |
| 3941 | 08:51:21 | REUSDT | 1m | support | 0.21090000 | 0.21140000 | 0.73 | no | no | no | 0 | -0.382 |
| 3942 | 09:34:41 | TRUMPUSDT | 1m | resistance | 0.78500000 | 0.78000000 | 1.98 | no | no | no | 0 | 0.291 |
| 3943 | 10:10:22 | ANTUSDT | 1m | support | 102.10000000 | 102.76000000 | 2.17 | no | no | no | 0 | -0.276 |
| 3944 | 12:46:55 | EVAAUSDT | 1m | resistance | 14.05240000 | 13.92860000 | 1.51 | no | no | yes | 0 | 0.227 |
| 3945 | 14:21:00 | LITUSDT | 1m | resistance | 2.97560000 | 2.96170000 | 1.36 | no | no | no | 0 | 0.046 |
| 3946 | 14:49:16 | SUIUSDT | 1m | resistance | 0.68470000 | 0.68020000 | 2.12 | no | no | no | 0 | 0.204 |
| 3948 | 15:32:52 | TRUMPUSDT | 1h | resistance | 0.97500000 | 0.96000000 | 0.58 | no | no | yes | 0 | 0.144 |
| 3949 | 15:48:21 | ADAUSDT | 1m | resistance | 0.15160000 | 0.15080000 | 2.71 | no | no | no | 0 | 0.268 |
| 3950 | 17:10:23 | MRVLUSDT | 1m | resistance | 153.06000000 | 152.03000000 | 3.72 | no | no | no | 0 | -0.297 |
| 3951 | 17:45:16 | ZECUSDT | 5m | resistance | 866.63000000 | 858.70000000 | 1.45 | no | no | no | 0 | 0.065 |
| 3952 | 17:51:31 | BLESSUSDT | 1m | support | 0.01535700 | 0.01548300 | 1.70 | no | no | no | 0 | 0.060 |
| 3953 | 20:13:52 | RIVERUSDT | 1m | resistance | 0.85620000 | 0.84880000 | 1.28 | no | no | no | 0 | 0.123 |
| 3954 | 22:51:40 | AGTUSDT | 1m | resistance | 0.01518000 | 0.01509000 | 0.83 | no | no | no | 0 | 0.299 |
| 3955 | 03:14:27 | MVLLUSDT | 15m | support | 7.73800000 | 7.85100000 | 0.65 | no | no | no | 0 | -0.122 |
| 3956 | 09:33:15 | MVLLUSDT | 1m | resistance | 7.93200000 | 7.87300000 | 2.19 | no | no | no | 0 | 0.222 |
| 3957 | 09:55:14 | KORUUSDT | 5m | support | 7.37900000 | 7.46000000 | 2.08 | no | no | no | 0 | -0.183 |
| 3958 | 11:39:45 | PIEVERSEUSDT | 1m | support | 2.97580000 | 2.98730000 | 0.56 | no | no | yes | 0 | -0.046 |
| 3959 | 14:53:02 | SKHYNIXUSDT | 5m | resistance | 1002.75000000 | 994.73000000 | 1.64 | no | no | no | 0 | 0.025 |
| 3960 | 14:56:41 | SNDKUSDT | 15m | resistance | 94.26000000 | 92.81000000 | 1.86 | no | no | no | 0 | 0.064 |
| 3961 | 15:12:30 | 1000PEPEUSDT | 1m | support | 0.00344800 | 0.00345090 | 0.33 | no | no | yes | 0 | -0.239 |
| 3962 | 16:31:08 | ANTUSDT | 1m | support | 106.32000000 | 106.72000000 | 0.69 | no | no | no | 0 | 0.003 |
| 3963 | 18:18:00 | BLESSUSDT | 1m | support | 0.01520600 | 0.01530600 | 0.99 | no | no | no | 0 | 0.074 |
| 3964 | 23:12:22 | BTWUSDT | 1m | support | 2.37350000 | 2.38390000 | 1.23 | no | no | yes | 0 | -0.400 |
| 3965 | 00:21:30 | KORUUSDT | 1m | resistance | 7.94800000 | 7.91300000 | 0.87 | no | no | yes | 0 | 0.116 |
| 3966 | 01:01:52 | SKHYNIXUSDT | 15m | resistance | 1002.75000000 | 986.71000000 | 2.40 | no | no | no | 0 | 0.128 |
| 3967 | 03:04:57 | AGTUSDT | 1m | resistance | 0.02133000 | 0.02111000 | 1.49 | no | no | yes | 0 | 0.334 |
| 3968 | 03:06:13 | SNXXUSDT | 1m | resistance | 2.18400000 | 2.16800000 | 2.30 | no | no | no | 0 | -0.060 |
| 3969 | 03:07:13 | SOXLUSDT | 1m | resistance | 43.99000000 | 43.65000000 | 2.65 | no | no | no | 0 | 0.158 |
| 3970 | 03:36:12 | MARSCOINUSDT | 1m | support | 0.04512000 | 0.04563000 | 1.56 | no | no | no | 0 | -0.137 |
| 3971 | 05:23:05 | FILUSDT | 1h | support | 0.48680000 | 0.49900000 | 1.64 | no | no | no | 0 | -0.475 |
| 3972 | 05:51:34 | 1000PEPEUSDT | 1h | support | 0.00325360 | 0.00331700 | 1.51 | no | no | no | 0 | -0.167 |
| 3973 | 09:11:29 | SNDKUSDT | 15m | resistance | 94.26000000 | 93.28000000 | 1.38 | no | no | no | 0 | 0.197 |
| 3974 | 09:11:29 | SNXXUSDT | 15m | resistance | 2.32100000 | 2.26500000 | 1.70 | no | no | no | 0 | 0.111 |
| 3975 | 09:17:11 | CRWVUSDT | 1m | resistance | 53.19000000 | 52.78000000 | 2.55 | no | no | no | 0 | 0.368 |
| 3976 | 09:19:20 | MUUUSDT | 1m | resistance | 13.99000000 | 13.87000000 | 2.24 | no | no | no | 0 | -0.099 |
| 3977 | 09:26:45 | FILUSDT | 1m | support | 0.48550000 | 0.48930000 | 2.86 | no | no | no | 0 | -0.295 |
| 3978 | 10:49:38 | CBRSUSDT | 1m | resistance | 124.07000000 | 123.09000000 | 4.08 | no | no | no | 0 | 0.115 |
| 3979 | 11:34:07 | ZECUSDT | 1m | support | 704.61000000 | 708.61000000 | 1.64 | no | no | yes | 0 | -0.157 |
| 3980 | 12:46:56 | HYPEUSDT | 1h | support | 56.09200000 | 57.60700000 | 1.17 | no | no | no | 0 | -0.305 |
| 3981 | 14:01:13 | SNDKUSDT | 15m | resistance | 94.26000000 | 92.80000000 | 1.38 | no | no | no | 0 | -0.078 |
| 3982 | 14:16:25 | SNXXUSDT | 15m | resistance | 2.32100000 | 2.26100000 | 1.21 | no | no | no | 0 | 0.032 |
| 3983 | 14:21:03 | ARBUSDT | 5m | resistance | 0.11982000 | 0.11839000 | 1.04 | no | no | no | 0 | -0.003 |
| 3984 | 15:13:58 | TSLAUSDT | 5m | resistance | 427.73000000 | 424.66000000 | 1.79 | no | no | no | 0 | -0.087 |
| 3985 | 15:36:14 | TSLAUSDT | 5m | resistance | 427.73000000 | 425.79000000 | 1.19 | no | no | no | 0 | -0.215 |
| 3986 | 15:36:24 | DOTUSDT | 15m | resistance | 0.67670000 | 0.66090000 | 1.43 | no | no | no | 0 | 0.063 |
| 3987 | 15:36:24 | CRWVUSDT | 1h | resistance | 55.47000000 | 53.87000000 | 1.45 | no | no | no | 0 | -0.010 |
| 3988 | 17:07:16 | BEUSDT | 1m | resistance | 233.80000000 | 232.05000000 | 3.53 | no | no | no | 0 | -0.273 |
| 3989 | 17:34:54 | MEMEUSDT | 1m | support | 0.00045140 | 0.00045450 | 1.25 | no | no | no | 0 | -0.243 |
| 3990 | 20:11:47 | KORUUSDT | 1m | resistance | 8.95200000 | 8.89400000 | 2.10 | no | no | no | 0 | 0.131 |
| 3991 | 21:13:07 | SNDKUSDT | 1m | resistance | 102.70000000 | 102.34000000 | 1.02 | no | no | yes | 0 | 0.052 |
| 3992 | 21:20:35 | MUUSDT | 1m | resistance | 775.21000000 | 769.86000000 | 2.89 | no | no | no | 0 | -0.014 |
| 3993 | 21:21:58 | FILUSDT | 1m | resistance | 0.50570000 | 0.50290000 | 1.26 | no | no | yes | 0 | 0.124 |
| 3994 | 21:44:12 | MUUUSDT | 1m | resistance | 15.31000000 | 15.22000000 | 1.73 | no | no | no | 0 | 0.214 |
| 3995 | 22:29:50 | LINKUSDT | 1m | resistance | 8.79800000 | 8.74500000 | 3.74 | no | no | no | 0 | 0.208 |
| 3996 | 22:29:50 | TAOUSDT | 1m | resistance | 179.95000000 | 178.91000000 | 2.80 | no | no | no | 0 | 0.154 |
| 3997 | 00:55:17 | SNXXUSDT | 1m | resistance | 2.96600000 | 2.95200000 | 1.09 | no | no | no | 0 | 0.356 |
| 3999 | 02:09:37 | SUIUSDT | 1m | resistance | 0.66460000 | 0.65990000 | 3.37 | no | no | no | 0 | -0.025 |
| 3998 | 02:09:37 | ADAUSDT | 1m | resistance | 0.14300000 | 0.14200000 | 3.35 | no | no | no | 0 | 0.128 |
| 4000 | 02:33:25 | 1000PEPEUSDT | 1m | support | 0.00330320 | 0.00331030 | 1.08 | no | no | yes | 0 | -0.167 |
| 4001 | 07:25:52 | AGTUSDT | 5m | resistance | 0.02980000 | 0.02954000 | 0.54 | no | no | yes | 0 | 0.283 |
| 4002 | 09:03:21 | SNDKUSDT | 1m | support | 94.60000000 | 95.42000000 | 2.65 | no | no | no | 0 | -0.070 |
| 4003 | 09:35:40 | ANTUSDT | 1m | resistance | 117.61000000 | 116.91000000 | 2.31 | no | no | no | 0 | -0.133 |
| 4004 | 11:03:04 | FILUSDT | 1m | support | 0.48080000 | 0.48410000 | 3.16 | no | no | no | 0 | -0.239 |
| 4005 | 11:15:06 | 1000PEPEUSDT | 1m | support | 0.00319580 | 0.00321000 | 2.15 | no | no | no | 0 | -0.078 |
| 4006 | 11:15:07 | AAVEUSDT | 1m | support | 87.96000000 | 88.60000000 | 4.20 | no | no | no | 0 | 0.203 |
| 4007 | 11:22:27 | MEMEUSDT | 1m | support | 0.00038270 | 0.00038570 | 2.09 | no | no | no | 0 | -0.147 |
| 4008 | 12:11:13 | SOXLUSDT | 1m | resistance | 41.40000000 | 41.27000000 | 0.85 | no | no | yes | 0 | 0.032 |
| 4009 | 12:23:30 | INJUSDT | 1m | resistance | 6.29800000 | 6.26000000 | 2.12 | no | no | no | 0 | 0.244 |
| 4010 | 13:06:21 | DOTUSDT | 1m | support | 0.58980000 | 0.59460000 | 3.09 | no | no | no | 0 | -0.129 |
| 4011 | 13:40:31 | UNIUSDT | 1m | resistance | 4.33800000 | 4.30700000 | 1.89 | no | no | no | 0 | -0.002 |
| 4012 | 13:55:31 | UNIUSDT | 1m | resistance | 4.33800000 | 4.30700000 | 2.37 | no | no | no | 0 | 0.387 |
| 4013 | 14:28:51 | ASTERUSDT | 1m | resistance | 0.40830000 | 0.40460000 | 2.94 | no | no | no | 0 | 0.136 |
| 4014 | 14:37:52 | ADAUSDT | 1m | support | 0.13750000 | 0.13860000 | 2.60 | no | no | no | 0 | -0.218 |
| 4015 | 15:55:54 | EWYUSDT | 1m | resistance | 149.36000000 | 148.39000000 | 3.58 | no | no | no | 0 | 0.349 |
| 4016 | 16:37:26 | HYPEUSDT | 1m | support | 61.52700000 | 62.04100000 | 2.56 | no | no | no | 0 | -0.435 |
| 4017 | 16:40:27 | KORUUSDT | 1m | resistance | 7.81100000 | 7.73100000 | 2.27 | no | no | no | 0 | -0.001 |
| 4018 | 17:37:06 | INJUSDT | 1m | support | 6.08200000 | 6.12400000 | 2.68 | no | no | no | 0 | 0.221 |
| 4019 | 17:52:39 | EVAAUSDT | 4h | support | 1.02000000 | 1.04200000 | 0.01 | yes | no | yes | 0 | -0.095 |
| 4020 | 19:30:36 | SOXSUSDT | 1m | support | 44.74000000 | 44.97000000 | 1.78 | no | no | yes | 0 | -0.408 |
| 4021 | 19:31:41 | SOXLUSDT | 1m | resistance | 40.52000000 | 40.29000000 | 1.35 | no | no | yes | 0 | 0.025 |
| 4022 | 20:05:57 | ARBUSDT | 1m | support | 0.11921000 | 0.11984000 | 1.17 | no | no | no | 0 | -0.253 |
| 4023 | 21:30:08 | INJUSDT | 15m | support | 5.70600000 | 5.85500000 | 1.47 | no | no | no | 0 | -0.340 |
| 4024 | 21:57:07 | TRUMPUSDT | 1m | support | 0.75800000 | 0.76500000 | 2.27 | no | no | no | 0 | -0.089 |
| 4025 | 22:28:32 | IDOLUSDT | 1m | support | 0.02037500 | 0.02049600 | 1.27 | no | no | no | 0 | 0.340 |
| 4026 | 22:39:27 | IDOLUSDT | 15m | support | 0.01900000 | 0.01957300 | 0.73 | no | no | no | 0 | -0.318 |
| 4027 | 22:46:50 | XMRUSDT | 1d | support | 291.85000000 | 297.54000000 | 0.13 | no | no | yes | 0 | -0.065 |
| 4028 | 02:22:22 | HYPEUSDT | 1h | support | 56.09200000 | 57.73800000 | 0.75 | no | no | no | 0 | 0.013 |
| 4029 | 03:14:37 | XMRUSDT | 1m | resistance | 279.67000000 | 278.00000000 | 1.51 | no | no | yes | 0 | 0.288 |
| 4030 | 06:23:44 | LINKUSDT | 1m | resistance | 7.57600000 | 7.54500000 | 2.05 | no | no | no | 0 | 0.176 |
| 4031 | 07:25:58 | ALGOUSDT | 15m | resistance | 0.10944000 | 0.10686000 | 1.07 | no | no | no | 0 | 0.086 |
| 4032 | 08:32:27 | MSTRUSDT | 1m | resistance | 61.57000000 | 61.15000000 | 3.20 | no | no | no | 0 | 0.116 |
| 4033 | 08:44:08 | COMPUSDT | 1m | resistance | 13.02000000 | 12.93000000 | 1.54 | no | no | no | 0 | 0.150 |
| 4034 | 08:56:01 | STRKUSDT | 1m | resistance | 0.04018000 | 0.03972000 | 1.66 | no | no | no | 0 | 0.046 |
| 4035 | 09:18:58 | SUIUSDT | 1m | support | 0.56060000 | 0.56390000 | 2.79 | no | no | yes | 0 | -0.256 |
| 4036 | 09:19:39 | ONDOUSDT | 1m | support | 0.22240000 | 0.22420000 | 3.52 | no | no | yes | 0 | -0.136 |
| 4037 | 10:06:13 | ADAUSDT | 1m | resistance | 0.12320000 | 0.12230000 | 2.71 | no | no | no | 0 | 0.455 |
| 4038 | 10:09:22 | 1000PEPEUSDT | 1m | resistance | 0.00283870 | 0.00281980 | 2.52 | no | no | no | 0 | 0.115 |
| 4039 | 10:10:28 | 1000PEPEUSDT | 1m | resistance | 0.00283870 | 0.00281590 | 3.09 | no | no | no | 0 | 0.017 |
| 4040 | 10:29:35 | TAOUSDT | 1m | support | 144.58000000 | 144.62000000 | 0.12 | yes | no | yes | 0 | -0.346 |
| 4041 | 10:32:09 | LINKUSDT | 1m | resistance | 7.42100000 | 7.32700000 | 3.44 | yes | no | yes | 0 | -0.002 |
| 4042 | 11:17:57 | SNDKUSDT | 1m | resistance | 102.29000000 | 101.86000000 | 2.40 | no | no | no | 0 | 0.191 |
| 4043 | 14:11:11 | ALGOUSDT | 15m | resistance | 0.10944000 | 0.10592000 | 1.34 | no | no | yes | 0 | 0.067 |
| 4044 | 14:19:35 | RIVERUSDT | 1m | resistance | 0.53570000 | 0.53100000 | 1.15 | no | no | yes | 0 | 0.158 |
| 4045 | 19:53:21 | FIGHTUSDT | 1m | resistance | 0.02323600 | 0.02304400 | 0.90 | no | no | yes | 0 | 0.122 |
| 4046 | 21:19:50 | ZECUSDT | 1m | resistance | 840.87000000 | 836.19000000 | 1.37 | no | no | yes | 0 | 0.378 |
| 4047 | 22:12:34 | LITUSDT | 1m | support | 2.07930000 | 2.09320000 | 2.54 | no | no | no | 0 | -0.171 |
| 4048 | 00:03:36 | PUMPUSDT | 1m | resistance | 0.00222800 | 0.00221600 | 2.07 | no | no | no | 0 | 0.350 |
| 4049 | 00:16:20 | ARBUSDT | 1m | resistance | 0.10303000 | 0.10273000 | 0.95 | no | no | yes | 0 | 0.085 |
| 4050 | 00:16:20 | ARBUSDT | 5m | resistance | 0.10341000 | 0.10273000 | 1.00 | no | no | no | 0 | 0.085 |
| 4051 | 00:17:31 | FILUSDT | 1m | resistance | 0.40210000 | 0.39930000 | 2.64 | no | no | no | 0 | 0.171 |
| 4052 | 02:16:38 | RIVERUSDT | 1m | support | 0.51130000 | 0.51470000 | 1.17 | no | no | no | 0 | -0.445 |
| 4054 | 02:38:04 | SOXLUSDT | 1m | resistance | 38.26000000 | 38.09000000 | 2.16 | no | no | no | 0 | 0.155 |
| 4055 | 04:02:33 | WLDUSDT | 1m | support | 0.19290000 | 0.19420000 | 3.71 | no | no | yes | 0 | 0.231 |
| 4056 | 04:28:43 | BULLAUSDT | 1m | support | 0.00537000 | 0.00542000 | 0.88 | no | no | yes | 0 | -0.190 |
| 4057 | 05:56:04 | XMRUSDT | 1m | resistance | 260.32000000 | 259.06000000 | 2.12 | no | no | no | 0 | 0.296 |
| 4058 | 07:53:35 | ALGOUSDT | 1m | support | 0.11844000 | 0.11933000 | 1.60 | no | no | no | 0 | -0.219 |
| 4059 | 19:07:58 | 1000PEPEUSDT | 1m | support | 0.00347280 | 0.00350140 | 3.39 | no | no | no | 0 | -0.333 |
| 4060 | 20:09:34 | CKBUSDT | 1m | support | 0.00147780 | 0.00148560 | 1.38 | no | no | yes | 0 | -0.478 |
| 4062 | 00:11:26 | SKHYUSDT | 5m | support | 131.26000000 | 131.96000000 | 1.26 | no | no | yes | 0 | -0.064 |
| 4063 | 01:01:36 | MUUSDT | 15m | support | 706.76000000 | 713.69000000 | 1.44 | no | no | yes | 0 | 0.055 |
| 4064 | 04:50:43 | HYPEUSDT | 5m | resistance | 63.32600000 | 62.98200000 | 0.95 | no | no | no | 0 | 0.063 |
| 4065 | 08:28:46 | EVAAUSDT | 1m | support | 0.46400000 | 0.46810000 | 1.05 | no | no | yes | 0 | -0.114 |
| 4066 | 09:51:15 | ANTUSDT | 1m | support | 121.97000000 | 122.57000000 | 2.13 | no | no | no | 0 | 0.247 |
| 4067 | 10:36:08 | MSTRUSDT | 1m | support | 65.50000000 | 65.63000000 | 0.72 | no | no | no | 0 | -0.383 |
| 4068 | 14:35:31 | CRCLUSDT | 5m | resistance | 45.82000000 | 45.67000000 | 0.53 | no | no | yes | 0 | 0.080 |
| 4069 | 19:42:09 | SOXSUSDT | 1m | resistance | 53.43000000 | 52.98000000 | 3.34 | no | no | no | 0 | 0.278 |
| 4070 | 19:59:01 | SOXLUSDT | 1m | support | 32.59000000 | 32.81000000 | 1.97 | no | no | no | 0 | -0.180 |
| 4071 | 22:34:54 | SNXXUSDT | 1m | resistance | 2.12300000 | 2.10400000 | 3.51 | no | no | no | 0 | 0.129 |
| 4072 | 00:27:39 | SNDKUSDT | 1m | resistance | 91.27000000 | 90.58000000 | 2.91 | no | no | no | 0 | -0.080 |
| 4073 | 06:41:44 | ALGOUSDT | 1m | support | 0.10876000 | 0.10940000 | 1.62 | no | no | no | 0 | -0.338 |
| 4074 | 10:48:46 | FIGHTUSDT | 1m | resistance | 0.02414500 | 0.02398500 | 1.13 | no | no | yes | 0 | 0.160 |
| 4075 | 12:02:45 | ZECUSDT | 1m | support | 754.82000000 | 760.21000000 | 3.10 | no | no | no | 0 | 0.117 |
| 4076 | 12:04:14 | BLESSUSDT | 1m | resistance | 0.01737000 | 0.01713400 | 1.89 | no | no | no | 0 | 0.177 |
| 4077 | 16:13:22 | 1000PEPEUSDT | 1m | resistance | 0.00373640 | 0.00369880 | 4.00 | no | no | no | 0 | 0.069 |
| 4078 | 22:14:01 | INITUSDT | 1m | resistance | 0.14368000 | 0.14262000 | 1.95 | no | no | no | 0 | -0.070 |
| 4079 | 23:38:12 | SOXLUSDT | 5m | support | 31.73000000 | 32.04000000 | 1.69 | no | no | no | 0 | -0.030 |
| 4080 | 00:04:11 | RIVERUSDT | 1m | resistance | 0.65510000 | 0.65020000 | 2.07 | no | no | no | 0 | 0.364 |
| 4081 | 00:55:31 | STRKUSDT | 1m | support | 0.04817000 | 0.04851000 | 1.35 | no | no | yes | 0 | -0.320 |
| 4082 | 01:51:07 | KORUUSDT | 1m | resistance | 7.41800000 | 7.34400000 | 2.58 | no | no | no | 0 | 0.142 |
| 4083 | 01:51:52 | PIEVERSEUSDT | 1m | resistance | 4.23000000 | 4.20020000 | 1.62 | yes | no | no | 0 | 0.333 |
| 4084 | 09:49:04 | PORTALUSDT | 1m | resistance | 0.01793000 | 0.01780000 | 1.41 | no | no | no | 0 | -0.022 |
| 4085 | 11:14:30 | NMRUSDT | 5m | support | 7.08200000 | 7.14200000 | 0.97 | no | no | no | 0 | -0.294 |
| 4086 | 13:38:07 | SOLUSDT | 15m | resistance | 62.93000000 | 62.49000000 | 1.13 | no | no | no | 0 | -0.001 |
| 4087 | 15:09:01 | SPCXUSDT | 1h | resistance | 141.39000000 | 138.76000000 | 1.84 | no | no | no | 0 | 0.273 |
| 4088 | 16:14:16 | BTWUSDT | 1m | resistance | 1.98450000 | 1.97830000 | 0.33 | no | no | yes | 0 | 0.275 |
| 4089 | 19:01:17 | KATUSDT | 1m | support | 0.00249800 | 0.00251200 | 1.52 | no | no | yes | 0 | -0.329 |
| 4090 | 19:24:56 | ZECUSDT | 15m | support | 727.66000000 | 739.83000000 | 1.44 | no | no | no | 0 | -0.341 |
| 4091 | 20:16:49 | TQQQUSDT | 15m | support | 46.49000000 | 47.66000000 | 2.18 | no | no | yes | 0 | -0.048 |
| 4092 | 20:16:49 | SQQQUSDT | 15m | resistance | 47.48000000 | 46.29000000 | 2.36 | no | no | yes | 0 | 0.126 |
| 4093 | 20:38:24 | SPCXUSDT | 1m | support | 136.18000000 | 137.06000000 | 3.24 | no | no | no | 0 | -0.134 |
| 4094 | 21:04:46 | MSTRUSDT | 1m | resistance | 70.91000000 | 70.29000000 | 2.67 | no | no | no | 0 | 0.023 |
| 4095 | 00:05:21 | MUUUSDT | 1m | resistance | 13.78000000 | 13.69000000 | 1.51 | no | no | no | 0 | 0.177 |
| 4096 | 01:54:30 | POWERUSDT | 1m | resistance | 0.09656000 | 0.09570000 | 1.83 | no | no | no | 0 | 0.106 |
| 4097 | 03:01:55 | ZETAUSDT | 1m | support | 0.03180000 | 0.03209000 | 1.13 | no | no | yes | 0 | -0.002 |
| 4098 | 12:13:56 | NATGASUSDT | 5m | resistance | 3.42100000 | 3.38900000 | 2.12 | no | no | no | 0 | 0.216 |
| 4099 | 13:30:59 | 1000PEPEUSDT | 5m | resistance | 0.00374360 | 0.00363840 | 6.80 | no | no | no | 0 | 0.108 |
| 4100 | 13:48:18 | XAGUSDT | 5m | support | 45.00000000 | 45.39000000 | 1.66 | no | no | no | 0 | -0.072 |
| 4101 | 13:51:27 | MRVLUSDT | 5m | support | 149.04000000 | 150.61000000 | 2.08 | no | no | no | 0 | -0.254 |
| 4102 | 14:06:30 | AMDUSDT | 5m | support | 423.38000000 | 427.31000000 | 2.07 | no | no | no | 0 | -0.200 |
| 4103 | 14:30:47 | MUUSDT | 15m | resistance | 750.54000000 | 740.00000000 | 1.97 | no | no | yes | 0 | 0.015 |
| 4104 | 16:14:43 | IOTXUSDT | 1m | support | 0.00371500 | 0.00373500 | 0.68 | no | no | no | 0 | -0.081 |
| 4105 | 18:40:55 | MUUSDT | 5m | support | 715.21000000 | 723.24000000 | 1.79 | no | no | no | 0 | -0.096 |
| 4106 | 19:05:50 | MUUUSDT | 5m | support | 12.28000000 | 12.43000000 | 0.94 | no | no | no | 0 | -0.219 |
| 4107 | 21:47:18 | SKYAIUSDT | 1m | support | 0.04732000 | 0.04761000 | 2.51 | no | no | no | 0 | -0.175 |
| 4108 | 22:44:16 | FIGHTUSDT | 1m | support | 0.03093300 | 0.03135200 | 2.89 | no | no | no | 0 | -0.204 |
| 4109 | 02:39:52 | PONSUSDT | 1m | resistance | 0.10870000 | 0.10820000 | 1.23 | no | no | no | 0 | 0.126 |
| 4110 | 02:43:33 | ZECUSDT | 15m | support | 727.66000000 | 739.55000000 | 1.60 | no | no | no | 0 | 0.067 |
| 4111 | 04:38:18 | SNXXUSDT | 1m | resistance | 14.24000000 | 14.14000000 | 2.71 | no | no | no | 0 | -0.123 |
| 4112 | 06:46:35 | MUUUSDT | 1m | resistance | 12.11000000 | 12.04000000 | 2.18 | no | no | no | 0 | 0.337 |
| 4113 | 07:19:55 | SOXSUSDT | 1m | resistance | 58.09000000 | 57.48000000 | 3.56 | no | no | no | 0 | -0.174 |
| 4114 | 08:52:40 | SHELLUSDT | 1m | support | 0.03275000 | 0.03297000 | 0.59 | no | no | no | 0 | -0.253 |
| 4115 | 09:02:38 | ZHIPUUSDT | 1m | resistance | 54.44000000 | 53.76000000 | 3.76 | no | no | no | 0 | 0.213 |
| 4116 | 12:10:34 | ZETAUSDT | 1m | resistance | 0.02793000 | 0.02773000 | 1.95 | no | no | no | 0 | 0.057 |
| 4117 | 14:12:44 | BTWUSDT | 1m | resistance | 4.11700000 | 4.07660000 | 0.74 | no | no | yes | 0 | 0.157 |
| 4118 | 14:36:11 | NBISUSDT | 5m | support | 87.02000000 | 87.47000000 | 0.69 | no | no | yes | 0 | -0.100 |
| 4119 | 14:42:20 | SNDKUSDT | 5m | support | 83.02000000 | 83.77000000 | 1.15 | no | no | no | 0 | -0.071 |
| 4121 | 14:59:36 | SNXXUSDT | 5m | support | 13.74000000 | 13.79000000 | 0.19 | yes | no | yes | 0 | -0.116 |
| 4122 | 15:55:59 | CRCLUSDT | 1m | resistance | 45.94000000 | 45.57000000 | 2.72 | no | no | no | 0 | 0.206 |
| 4123 | 16:09:38 | SOLUSDT | 1m | resistance | 57.53000000 | 57.09000000 | 2.76 | no | no | no | 0 | 0.035 |
| 4124 | 16:15:55 | STRKUSDT | 1m | support | 0.03964000 | 0.03999000 | 1.86 | no | no | no | 0 | 0.028 |
| 4125 | 16:21:15 | NVDAUSDT | 1m | resistance | 127.49000000 | 126.88000000 | 2.18 | no | no | no | 0 | 0.120 |
| 4126 | 16:40:26 | MINIMAXUSDT | 1m | resistance | 32.00000000 | 31.89000000 | 1.75 | no | no | no | 0 | -0.174 |
| 4127 | 20:55:31 | PHAROSUSDT | 1m | support | 0.72270000 | 0.72850000 | 2.40 | no | no | no | 0 | -0.543 |
| 4128 | 23:22:03 | FIGHTUSDT | 1m | support | 0.03227400 | 0.03251000 | 1.61 | no | no | yes | 0 | -0.073 |
| 4129 | 00:20:46 | MINIMAXUSDT | 5m | resistance | 32.18000000 | 31.98000000 | 1.54 | no | no | no | 0 | -0.338 |
| 4130 | 02:51:58 | EVAAUSDT | 1m | resistance | 0.74330000 | 0.73880000 | 0.66 | no | no | yes | 0 | -0.027 |
| 4131 | 04:11:31 | RIVERUSDT | 1m | resistance | 0.97740000 | 0.96370000 | 1.88 | no | no | no | 0 | 0.063 |
| 4132 | 07:18:35 | POWERUSDT | 1m | support | 0.09123000 | 0.09108000 | -0.40 | yes | yes | yes | 0 | -0.239 |
| 4133 | 14:13:45 | GIGGLEUSDT | 1h | resistance | 21.48000000 | 20.83000000 | 0.70 | no | no | no | 0 | 0.002 |
| 4134 | 18:03:06 | BARDUSDT | 1m | resistance | 0.08058000 | 0.07953000 | 2.70 | no | no | no | 0 | 0.009 |
| 4135 | 19:38:56 | DYMUSDT | 1m | support | 0.01018000 | 0.01024000 | 0.79 | no | no | yes | 0 | -0.244 |
| 4136 | 00:25:18 | EDENUSDT | 1m | support | 0.08919000 | 0.08988000 | 1.65 | no | no | yes | 0 | -0.279 |
| 4137 | 01:02:01 | FIGHTUSDT | 1m | resistance | 0.03206700 | 0.03167600 | 4.01 | no | no | no | 0 | 0.163 |
| 4138 | 02:46:12 | GIGGLEUSDT | 1m | resistance | 20.58000000 | 20.43000000 | 2.01 | yes | no | no | 0 | -0.147 |
| 4139 | 03:28:31 | PONSUSDT | 1m | support | 0.14460000 | 0.14660000 | 1.95 | no | no | no | 0 | -0.235 |
| 4140 | 04:02:37 | BTWUSDT | 1m | resistance | 4.36930000 | 4.35450000 | 0.60 | no | no | no | 0 | 0.116 |
| 4141 | 15:14:34 | STRKUSDT | 1m | support | 0.03746000 | 0.03775000 | 2.97 | no | no | no | 0 | -0.170 |
| 4142 | 01:34:02 | SOXLUSDT | 5m | support | 34.36000000 | 34.67000000 | 1.19 | no | no | no | 0 | -0.191 |
| 4143 | 01:42:35 | FIGHTUSDT | 1m | support | 0.03714200 | 0.03746200 | 2.74 | no | no | no | 0 | -0.206 |
| 4144 | 02:43:12 | ZECUSDT | 5m | resistance | 732.91000000 | 725.42000000 | 1.82 | no | no | no | 0 | -0.100 |
| 4145 | 05:14:47 | 1000000MOGUSDT | 1m | resistance | 0.05435000 | 0.05392000 | 2.18 | no | no | no | 0 | 0.129 |
| 4146 | 06:57:09 | EVAAUSDT | 1m | support | 0.55140000 | 0.55710000 | 2.19 | no | no | no | 0 | -0.170 |
| 4147 | 12:01:54 | ATUSDT | 1m | support | 0.05580000 | 0.05637000 | 2.47 | no | no | no | 0 | -0.060 |
| 4148 | 12:11:32 | SNXXUSDT | 1m | resistance | 14.80000000 | 14.67000000 | 2.45 | no | no | yes | 0 | 0.079 |
| 4149 | 13:51:21 | SOXLUSDT | 1m | resistance | 34.62000000 | 34.25000000 | 3.37 | no | no | no | 0 | -0.020 |
| 4150 | 14:31:55 | FIGHTUSDT | 15m | resistance | 0.03930000 | 0.03843900 | 1.26 | no | no | yes | 0 | 0.322 |
| 4151 | 15:25:20 | UNIUSDT | 1m | support | 3.99000000 | 4.01500000 | 2.65 | no | no | no | 0 | -0.095 |
| 4152 | 16:17:40 | ZECUSDT | 1m | resistance | 710.38000000 | 703.97000000 | 3.41 | no | no | no | 0 | 0.323 |
| 4153 | 17:17:55 | MUUSDT | 1m | support | 762.55000000 | 767.36000000 | 2.75 | no | no | no | 0 | -0.240 |
| 4154 | 17:31:28 | MUUUSDT | 1m | support | 13.87000000 | 14.03000000 | 2.70 | no | no | no | 0 | 0.481 |
| 4155 | 18:04:50 | ANTUSDT | 1m | resistance | 127.50000000 | 126.28000000 | 3.41 | no | no | no | 0 | 0.001 |
| 4156 | 00:12:43 | RIVERUSDT | 1m | support | 0.88220000 | 0.88730000 | 1.40 | no | no | yes | 0 | -0.133 |
| 4157 | 01:01:53 | SKYAIUSDT | 1m | support | 0.05622000 | 0.05655000 | 2.75 | no | no | no | 0 | -0.378 |
| 4158 | 03:36:29 | TRUMPUSDT | 1m | resistance | 0.73300000 | 0.72700000 | 3.19 | no | no | no | 0 | 0.711 |
| 4159 | 04:14:50 | SOXSUSDT | 1m | resistance | 53.60000000 | 53.38000000 | 1.60 | no | no | no | 0 | 0.266 |
| 4160 | 07:13:49 | STRKUSDT | 5m | resistance | 0.04312000 | 0.04251000 | 1.22 | no | no | yes | 0 | -0.072 |
| 4161 | 08:16:51 | BTWUSDT | 1m | support | 3.93040000 | 3.96760000 | 3.23 | no | no | no | 0 | -0.021 |
| 4162 | 10:59:49 | FIGHTUSDT | 1m | resistance | 0.04195900 | 0.04154000 | 1.53 | no | no | no | 0 | 0.223 |
| 4163 | 12:01:21 | ICNTUSDT | 1m | resistance | 0.45790000 | 0.45570000 | 1.62 | no | no | no | 0 | -0.088 |
| 4164 | 12:43:38 | SNXXUSDT | 1m | resistance | 15.73000000 | 15.62000000 | 2.39 | no | no | no | 0 | -0.140 |
| 4165 | 14:11:27 | TAIKOUSDT | 1m | support | 0.04915000 | 0.04949000 | 1.81 | no | no | yes | 0 | -0.194 |
| 4166 | 14:39:21 | SNDKUSDT | 5m | support | 85.73000000 | 85.91000000 | 0.29 | no | no | no | 0 | -0.100 |
| 4167 | 14:50:32 | AMDUSDT | 5m | support | 408.95000000 | 410.96000000 | 0.71 | no | no | no | 0 | -0.195 |
| 4168 | 15:04:44 | SKHYNIXUSDT | 1m | support | 859.34000000 | 862.25000000 | 0.85 | no | no | no | 0 | -0.132 |
| 4169 | 15:04:52 | NBISUSDT | 15m | support | 83.10000000 | 85.84000000 | 2.64 | no | no | no | 0 | -0.021 |
| 4170 | 15:13:00 | SOXSUSDT | 5m | resistance | 53.60000000 | 53.26000000 | 0.38 | no | no | yes | 0 | 0.160 |
| 4171 | 15:13:00 | SOXLUSDT | 5m | support | 30.72000000 | 30.91000000 | 0.36 | no | no | yes | 0 | -0.150 |
| 4172 | 18:07:30 | KORUUSDT | 1m | resistance | 5.91800000 | 5.87800000 | 1.98 | no | no | no | 0 | 0.173 |
| 4173 | 19:20:20 | FILUSDT | 1m | resistance | 0.38610000 | 0.38370000 | 2.17 | no | no | yes | 0 | -0.082 |
| 4174 | 20:43:38 | ANTUSDT | 5m | resistance | 131.84000000 | 130.94000000 | 1.27 | no | no | no | 0 | -0.043 |
| 4175 | 20:48:20 | MIRAUSDT | 1m | resistance | 0.02855000 | 0.02834000 | 3.43 | no | no | no | 0 | 0.054 |
| 4176 | 20:56:24 | MUUSDT | 5m | support | 742.01000000 | 748.35000000 | 1.86 | no | no | no | 0 | -0.039 |
| 4177 | 20:57:40 | MUUUSDT | 5m | support | 13.12000000 | 13.19000000 | 0.58 | no | no | no | 0 | -0.045 |
| 4178 | 22:07:47 | MEMEUSDT | 1m | resistance | 0.00036200 | 0.00036000 | 1.98 | no | no | no | 0 | 0.219 |
| 4179 | 23:00:25 | POWERUSDT | 1m | resistance | 0.13735000 | 0.13670000 | 1.03 | no | no | yes | 0 | 0.325 |
| 4180 | 00:01:46 | MANTRAUSDT | 5m | support | 0.00125100 | 0.00126200 | 1.83 | no | no | no | 0 | -0.513 |
| 4181 | 00:37:56 | BRUSDT | 1m | resistance | 0.32040000 | 0.31730000 | 2.88 | no | no | no | 0 | -0.086 |
| 4182 | 03:05:05 | STRKUSDT | 1m | resistance | 0.04454000 | 0.04424000 | 1.49 | no | no | no | 0 | 0.122 |
| 4183 | 06:37:53 | RIVERUSDT | 1m | resistance | 0.83590000 | 0.82970000 | 2.08 | no | no | yes | 0 | 0.137 |
| 4184 | 07:58:41 | TAOUSDT | 1m | resistance | 152.22000000 | 151.43000000 | 2.71 | no | no | no | 0 | 0.298 |
| 4185 | 10:03:24 | SOXLUSDT | 1m | resistance | 32.70000000 | 32.44000000 | 3.37 | no | no | no | 0 | 0.171 |
| 4186 | 14:01:53 | RIVERUSDT | 5m | resistance | 0.84070000 | 0.83420000 | 0.74 | no | no | yes | 0 | 0.089 |
| 4187 | 15:44:57 | ORCLUSDT | 1m | support | 109.00000000 | 109.88000000 | 2.23 | no | no | no | 0 | 0.044 |
| 4188 | 16:52:56 | WLDUSDT | 1m | resistance | 0.18890000 | 0.18740000 | 1.78 | no | no | yes | 0 | 0.237 |
| 4189 | 19:04:03 | 1000PEPEUSDT | 15m | resistance | 0.00370850 | 0.00366070 | 1.28 | no | no | no | 0 | 0.384 |
| 4190 | 19:26:44 | JELLYJELLYUSDT | 1m | support | 0.06598000 | 0.06642000 | 0.94 | no | no | yes | 0 | -0.051 |
| 4191 | 23:02:02 | POWERUSDT | 1m | resistance | 0.12211000 | 0.12181000 | 0.51 | no | no | yes | 0 | 0.283 |
| 4192 | 01:40:44 | 1000PEPEUSDT | 1h | resistance | 0.00383260 | 0.00376760 | 1.05 | no | no | no | 0 | 0.245 |
| 4193 | 06:44:08 | AAVEUSDT | 1h | resistance | 94.74000000 | 92.83000000 | 1.61 | no | no | no | 0 | 0.190 |
| 4194 | 10:31:34 | WLDUSDT | 1h | resistance | 0.21140000 | 0.20850000 | 0.82 | no | no | no | 0 | 0.151 |
| 4196 | 16:17:28 | MUUUSDT | 1m | resistance | 16.45000000 | 16.31000000 | 3.17 | no | no | no | 0 | 0.062 |
| 4197 | 20:19:09 | FIGHTUSDT | 1m | resistance | 0.03691800 | 0.03654400 | 2.54 | no | no | no | 0 | 0.248 |
| 4198 | 21:53:23 | NOTUSDT | 1m | resistance | 0.00033060 | 0.00032710 | 2.90 | no | no | yes | 0 | -0.038 |