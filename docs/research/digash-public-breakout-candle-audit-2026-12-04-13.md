# Digash free breakout alerts — historical candle audit (117 references)

- Public references: 117; fresh archived candle series: 110; pending/stale: 7.
- Symbols blocked by FoWi's current policy: 2.
- Same-side chart-level pairs found: 105/108; within 25 bps: 97; within 5 bps: 96.
- Every public level individually matched within 25 bps: 98/108.
- Individual published levels matched within 25 bps: 207/218 (95.0%).
- Current FoWi pre-breakout detector produced 29 pairs; within 25 bps of any published pair: 1.
- Separate 60-minute pivot-age selector (1m/5m only): 81/95 within 25 bps; 71 within 5 bps.
- Selector by timeframe: 1m 69/78; 5m 12/17.
- Nearest published level touched within 60m after the Telegram post: 64/110.
- Mean prior-close-to-nearest-level distance: 128.7 bps.
- Distance to nearest published level in Wilder ATR(14): 1m median=2.13 ATR; <=2.5 ATR=51/78; 5m median=2.02 ATR; <=2.5 ATR=11/17; 15m median=2.29 ATR; <=2.5 ATR=6/10; 1h median=1.53 ATR; <=2.5 ATR=2/3.

Telegram timestamps are publication times, not proven private detector trigger times. Only completed Binance Vision candles before the post are used for levels; the current intrabar candle is reconstructed flat at the previous close. Pair selection match is a best-match search across all 2-level combinations from multi-level cards. This is chart-logic validation, not proof of server-side formation parity, detector precision/recall or profitability.

| Post | UTC time | Symbol | TF | Published levels | Prev close | Side | Distance | Nearest touched60m | Best chart pair | Pair error | All levels ≤25bps | FoWi pair |
|---:|---|---|---:|---|---:|---|---:|---|---|---:|---|---|
| 4022 | 20:05:57 | ARBUSDT | 1m | 0.11877 / 0.11921 | 0.12050000 | support | 107.1 bps | yes | 0.11921 / 0.11877 | 0.0 bps | yes | none |
| 4023 | 21:30:08 | INJUSDT | 15m | 5.668 / 5.706 | 5.85500000 | support | 254.5 bps | yes | none | — bps | no | none |
| 4024 | 21:57:07 | TRUMPUSDT | 1m | 0.756 / 0.758 | 0.76500000 | support | 91.5 bps | yes | 0.758 / 0.756 | 0.0 bps | yes | none |
| 4025 | 22:28:32 | IDOLUSDT | 1m | 0.020235 / 0.020375 | 0.02049500 | support | 58.6 bps | yes | 0.020375 / 0.020235 | 0.0 bps | yes | none |
| 4026 | 22:39:27 | IDOLUSDT | 15m | 0.018174 / 0.019 | 0.02057600 | support | 765.9 bps | yes | 0.019 / 0.018174 | 0.0 bps | yes | 0.020235 / 0.020375 |
| 4027 | 22:46:50 | XMRUSDT | 1d | 275.87 / 291.85 | — | unknown | — bps | — | none | — bps | no | none |
| 4028 | 02:22:22 | HYPEUSDT | 1h | 55.803 / 56.092 | 58.14400000 | support | 352.9 bps | no | 56.092 / 55.803 | 0.0 bps | yes | none |
| 4029 | 03:14:37 | XMRUSDT | 1m | 280.75 / 279.67 | 277.47000000 | resistance | 79.3 bps | yes | 279.67 / 280.75 | 0.0 bps | yes | 278.86 / 277.98 |
| 4030 | 06:23:44 | LINKUSDT | 1m | 7.606 / 7.576 | 7.53000000 | resistance | 61.1 bps | yes | 7.552 / 7.576 | 35.5 bps | no | 7.485 / 7.514 |
| 4031 | 07:25:58 | ALGOUSDT | 15m | 0.11057 / 0.10944 | 0.10596000 | resistance | 328.4 bps | no | 0.10944 / 0.11057 | 0.0 bps | yes | none |
| 4032 | 08:32:27 | MSTRUSDT | 1m | 61.71 / 61.57 | 61.18000000 | resistance | 63.7 bps | yes | 61.57 / 61.71 | 0.0 bps | yes | none |
| 4033 | 08:44:08 | COMPUSDT | 1m | 13.09 / 13.02 | 12.93000000 | resistance | 69.6 bps | yes | 13.02 / 13.09 | 0.0 bps | yes | none |
| 4034 | 08:56:01 | STRKUSDT | 1m | 0.04035 / 0.04018 | 0.03972000 | resistance | 115.8 bps | yes | 0.04018 / 0.04035 | 0.0 bps | yes | none |
| 4035 | 09:18:58 | SUIUSDT | 1m | 0.5574 / 0.5606 | 0.56520000 | support | 81.4 bps | yes | 0.5606 / 0.5574 | 0.0 bps | yes | none |
| 4036 | 09:19:39 | ONDOUSDT | 1m | 0.2214 / 0.2224 | 0.22370000 | support | 58.1 bps | yes | 0.2224 / 0.2214 | 0.0 bps | yes | none |
| 4037 | 10:06:13 | ADAUSDT | 1m | 0.1236 / 0.1232 | 0.12250000 | resistance | 57.1 bps | no | 0.1232 / 0.1236 | 0.0 bps | yes | none |
| 4038 | 10:09:22 | 1000PEPEUSDT | 1m | 0.0028411 / 0.0028387 | 0.00281870 | resistance | 71.0 bps | no | 0.0028387 / 0.0028411 | 0.0 bps | yes | none |
| 4039 | 10:10:28 | 1000PEPEUSDT | 1m | 0.0028411 / 0.0028387 | 0.00281850 | resistance | 71.7 bps | no | 0.0028387 / 0.0028411 | 0.0 bps | yes | none |
| 4040 | 10:29:35 | TAOUSDT | 1m | 144.41 / 144.58 | 145.25000000 | support | 46.1 bps | yes | 144.58 / 144.41 | 0.0 bps | yes | none |
| 4041 | 10:32:09 | LINKUSDT | 1m | 7.421 / 7.446 | 7.32600000 | resistance | 129.7 bps | yes | 7.561 / 7.648 | 230.0 bps | no | none |
| 4042 | 11:17:57 | SNDKUSDT | 1m | 102.34 / 102.29 | 101.90000000 | resistance | 38.3 bps | yes | 102.29 / 102.34 | 0.0 bps | yes | none |
| 4043 | 14:11:11 | ALGOUSDT | 15m | 0.11057 / 0.10944 | 0.10251000 | resistance | 676.0 bps | yes | 0.10944 / 0.11057 | 0.0 bps | yes | 0.10866 / 0.1054 |
| 4044 | 14:19:35 | RIVERUSDT | 1m | 0.5399 / 0.5357 | 0.53180000 | resistance | 73.3 bps | yes | 0.5357 / 0.5399 | 0.0 bps | yes | none |
| 4045 | 19:53:21 | FIGHTUSDT | 1m | 0.0234 / 0.023236 | 0.02313100 | resistance | 45.4 bps | yes | 0.023236 / 0.023243 | 33.5 bps | no | none |
| 4046 | 21:19:50 | ZECUSDT | 1m | 842.38 / 840.87 | 835.11000000 | resistance | 69.0 bps | yes | 840.87 / 842.38 | 0.0 bps | yes | 837.91 / 837.02 |
| 4047 | 22:12:34 | LITUSDT | 1m | 2.0745 / 2.0793 | 2.09370000 | support | 68.8 bps | yes | 2.0793 / 2.0745 | 0.0 bps | yes | 2.0857 / 2.0918 |
| 4048 | 00:03:36 | PUMPUSDT | 1m | 0.002233 / 0.002228 | 0.00221300 | resistance | 67.8 bps | no | 0.002228 / 0.002233 | 0.0 bps | yes | none |
| 4049 | 00:16:20 | ARBUSDT | 1m | 0.10341 / 0.10303 | 0.10237000 | resistance | 64.5 bps | yes | 0.10298 / 0.10303 | 20.8 bps | no | none |
| 4050 | 00:16:20 | ARBUSDT | 5m | 0.10356 / 0.10341 | 0.10204000 | resistance | 134.3 bps | yes | 0.10341 / 0.10356 | 0.0 bps | yes | 0.10298 / 0.10246 |
| 4051 | 00:17:31 | FILUSDT | 1m | 0.4026 / 0.4021 | 0.39920000 | resistance | 72.6 bps | no | 0.4021 / 0.4026 | 0.0 bps | yes | none |
| 4052 | 02:16:38 | RIVERUSDT | 1m | 0.5081 / 0.5113 | 0.51370000 | support | 46.7 bps | yes | 0.5113 / 0.5081 | 0.0 bps | yes | none |
| 4054 | 02:38:04 | SOXLUSDT | 1m | 38.3 / 38.26 | 38.10000000 | resistance | 42.0 bps | no | 38.26 / 38.3 | 0.0 bps | yes | none |
| 4055 | 04:02:33 | WLDUSDT | 1m | 0.1923 / 0.1929 | 0.19420000 | support | 66.9 bps | yes | 0.1929 / 0.1923 | 0.0 bps | yes | 0.195 / 0.1948 |
| 4056 | 04:28:43 | BULLAUSDT | 1m | 0.00534 / 0.00537 | 0.00543000 | support | 110.5 bps | yes | 0.00537 / 0.00534 | 0.0 bps | yes | 0.00538 / 0.00541 |
| 4057 | 05:56:04 | XMRUSDT | 1m | 260.79 / 260.32 | 259.07000000 | resistance | 48.2 bps | yes | 260.32 / 260.79 | 0.0 bps | yes | none |
| 4058 | 07:53:35 | ALGOUSDT | 1m | 0.1175 / 0.11844 | 0.11927000 | support | 69.6 bps | yes | 0.11844 / 0.1175 | 0.0 bps | yes | none |
| 4059 | 19:07:58 | 1000PEPEUSDT | 1m | 0.0034626 / 0.0034728 | 0.00350510 | support | 92.2 bps | no | 0.0034728 / 0.0034626 | 0.0 bps | yes | 0.0034819 / 0.0035032 |
| 4060 | 20:09:34 | CKBUSDT | 1m | 0.0014726 / 0.0014778 | 0.00149220 | support | 96.5 bps | yes | 0.0014778 / 0.0014726 | 0.0 bps | yes | 0.0014782 / 0.0014864 |
| 4062 | 00:11:26 | SKHYUSDT | 5m | 130.94 / 131.26 | 132.14000000 | support | 66.6 bps | yes | 131.26 / 130.94 | 0.0 bps | yes | none |
| 4063 | 01:01:36 | MUUSDT | 15m | 703.79 / 706.76 | 718.39000000 | support | 161.9 bps | no | 708.02 / 706.76 | 30.0 bps | no | none |
| 4064 | 04:50:43 | HYPEUSDT | 5m | 63.339 / 63.326 | 62.84900000 | resistance | 75.9 bps | yes | 63.326 / 63.339 | 0.0 bps | yes | none |
| 4065 | 08:28:46 | EVAAUSDT | 1m | 0.4607 / 0.464 | 0.46880000 | support | 102.4 bps | yes | 0.464 / 0.4607 | 0.0 bps | yes | none |
| 4066 | 09:51:15 | ANTUSDT | 1m | 121.76 / 121.97 | 122.64000000 | support | 54.6 bps | yes | 121.97 / 121.76 | 0.0 bps | yes | 123.72 / 122.92 |
| 4067 | 10:36:08 | MSTRUSDT | 1m | 65.48 / 65.5 | 65.69000000 | support | 28.9 bps | no | 65.5 / 65.48 | 0.0 bps | yes | none |
| 4068 | 14:35:31 | CRCLUSDT | 5m | 45.85 / 45.82 | 45.52000000 | resistance | 65.9 bps | yes | 45.82 / 45.85 | 0.0 bps | yes | none |
| 4069 | 19:42:09 | SOXSUSDT | 1m | 53.63 / 53.43 | 53.02000000 | resistance | 77.3 bps | no | 53.43 / 53.63 | 0.0 bps | yes | none |
| 4070 | 19:59:01 | SOXLUSDT | 1m | 32.42 / 32.59 | 32.83000000 | support | 73.1 bps | no | 32.59 / 32.42 | 0.0 bps | yes | none |
| 4071 | 22:34:54 | SNXXUSDT | 1m | 2.125 / 2.123 | 2.10500000 | resistance | 85.5 bps | no | 2.123 / 2.125 | 0.0 bps | yes | none |
| 4072 | 00:27:39 | SNDKUSDT | 1m | 91.55 / 91.27 | 90.58000000 | resistance | 76.2 bps | no | 91.27 / 91.55 | 0.0 bps | yes | 90.87 / 90.65 |
| 4073 | 06:41:44 | ALGOUSDT | 1m | 0.10827 / 0.10876 | 0.10962000 | support | 78.5 bps | yes | 0.10876 / 0.10827 | 0.0 bps | yes | none |
| 4074 | 10:48:46 | FIGHTUSDT | 1m | 0.024256 / 0.024145 | 0.02374000 | resistance | 170.6 bps | yes | 0.024145 / 0.024256 | 0.0 bps | yes | 0.023978 / 0.023787 |
| 4075 | 12:02:45 | ZECUSDT | 1m | 753.57 / 754.82 | 761.89000000 | support | 92.8 bps | yes | 754.82 / 753.57 | 0.0 bps | yes | 759.8 / 761.36 |
| 4076 | 12:04:14 | BLESSUSDT | 1m | 0.017492 / 0.01737 | 0.01722600 | resistance | 83.6 bps | no | 0.01737 / 0.017492 | 0.0 bps | yes | none |
| 4077 | 16:13:22 | 1000PEPEUSDT | 1m | 0.0037458 / 0.0037364 | 0.00370720 | resistance | 78.8 bps | no | 0.0037364 / 0.0037458 | 0.0 bps | yes | none |
| 4078 | 22:14:01 | INITUSDT | 1m | 0.14462 / 0.14368 | 0.14262000 | resistance | 74.3 bps | no | 0.14368 / 0.14462 | 0.0 bps | yes | 0.14366 / 0.1428 |
| 4079 | 23:38:12 | SOXLUSDT | 5m | 31.64 / 31.73 | 32.19000000 | support | 142.9 bps | yes | 32.16 / 31.73 | 82.0 bps | no | none |
| 4080 | 00:04:11 | RIVERUSDT | 1m | 0.6599 / 0.6551 | 0.65080000 | resistance | 66.1 bps | no | 0.6551 / 0.6599 | 0.0 bps | yes | none |
| 4081 | 00:55:31 | STRKUSDT | 1m | 0.04806 / 0.04817 | 0.04854000 | support | 76.2 bps | yes | 0.04817 / 0.04806 | 0.0 bps | yes | none |
| 4082 | 01:51:07 | KORUUSDT | 1m | 7.444 / 7.418 | 7.34400000 | resistance | 100.8 bps | yes | 7.418 / 7.444 | 0.0 bps | yes | none |
| 4083 | 01:51:52 | PIEVERSEUSDT | 1m | 4.2495 / 4.23 | 4.18590000 | resistance | 105.4 bps | no | 4.23 / 4.2495 | 0.0 bps | yes | none |
| 4084 | 09:49:04 | PORTALUSDT | 1m | 0.018 / 0.01793 | 0.01780000 | resistance | 73.0 bps | yes | 0.01793 / 0.018 | 0.0 bps | yes | none |
| 4085 | 11:14:30 | NMRUSDT | 5m | 7.064 / 7.082 | 7.17400000 | support | 128.2 bps | yes | 7.082 / 7.064 | 0.0 bps | yes | none |
| 4086 | 13:38:07 | SOLUSDT | 15m | 62.97 / 62.93 | 62.32000000 | resistance | 97.9 bps | no | none | — bps | no | none |
| 4087 | 15:09:01 | SPCXUSDT | 1h | 141.77 / 141.39 | 134.69000000 | resistance | 497.4 bps | no | 137.21 / 141.39 | 160.8 bps | no | 137.21 / 135.64 |
| 4088 | 16:14:16 | BTWUSDT | 1m | 1.9926 / 1.9845 | 1.97570000 | resistance | 44.5 bps | yes | 1.9845 / 1.9926 | 0.0 bps | yes | none |
| 4089 | 19:01:17 | KATUSDT | 1m | 0.002487 / 0.002498 | 0.00251400 | support | 63.6 bps | yes | 0.002498 / 0.002487 | 0.0 bps | yes | none |
| 4090 | 19:24:56 | ZECUSDT | 15m | 721.7 / 727.66 | 744.98000000 | support | 232.5 bps | no | 727.66 / 721.7 | 0.0 bps | yes | none |
| 4091 | 20:16:49 | TQQQUSDT | 15m | 46.41 / 46.49 | 47.92000000 | support | 298.4 bps | no | 46.49 / 46.41 | 0.0 bps | yes | 49.49 / 48.67 |
| 4092 | 20:16:49 | SQQQUSDT | 15m | 47.53 / 47.48 | 46.04000000 | resistance | 312.8 bps | no | 47.48 / 47.53 | 0.0 bps | yes | 44.59 / 45.33 |
| 4093 | 20:38:24 | SPCXUSDT | 1m | 136.15 / 136.18 | 136.98000000 | support | 58.4 bps | no | 136.18 / 136.15 | 0.0 bps | yes | 136.48 / 136.84 |
| 4094 | 21:04:46 | MSTRUSDT | 1m | 71.14 / 70.91 | 70.35000000 | resistance | 79.6 bps | yes | 70.91 / 71.14 | 0.0 bps | yes | none |
| 4095 | 00:05:21 | MUUUSDT | 1m | 13.83 / 13.78 | 13.67000000 | resistance | 80.5 bps | no | 13.78 / 13.83 | 0.0 bps | yes | none |
| 4096 | 01:54:30 | POWERUSDT | 1m | 0.09662 / 0.09656 | 0.09560000 | resistance | 100.4 bps | no | 0.09656 / 0.09662 | 0.0 bps | yes | none |
| 4097 | 03:01:55 | ZETAUSDT | 1m | 0.03162 / 0.0318 | 0.03230000 | support | 154.8 bps | yes | 0.0318 / 0.03162 | 0.0 bps | yes | none |
| 4098 | 12:13:56 | NATGASUSDT | 5m | 3.426 / 3.421 | 3.37500000 | resistance | 136.3 bps | yes | 3.421 / 3.426 | 0.0 bps | yes | none |
| 4099 | 13:30:59 | 1000PEPEUSDT | 5m | 0.0037461 / 0.0037436 | 0.00367210 | resistance | 194.7 bps | no | 0.0037436 / 0.0037461 | 0.0 bps | yes | none |
| 4100 | 13:48:18 | XAGUSDT | 5m | 44.91 / 45 | 45.67000000 | support | 146.7 bps | no | 45 / 44.91 | 0.0 bps | yes | 45.46 / 45.47 |
| 4101 | 13:51:27 | MRVLUSDT | 5m | 148.27 / 149.04 | 150.56000000 | support | 101.0 bps | no | 149.04 / 148.27 | 0.0 bps | yes | 149.8 / 150.42 |
| 4102 | 14:06:30 | AMDUSDT | 5m | 422.34 / 423.38 | 428.51000000 | support | 119.7 bps | no | 423.38 / 422.34 | 0.0 bps | yes | none |
| 4103 | 14:30:47 | MUUSDT | 15m | 755.7 / 750.54 | 726.51000000 | resistance | 330.8 bps | yes | 750.54 / 755.7 | 0.0 bps | yes | 715.21 / 721.48 |
| 4104 | 16:14:43 | IOTXUSDT | 1m | 0.003712 / 0.003715 / 0.003717 | 0.00375700 | support | 106.5 bps | no | 0.003715 / 0.003712 | 0.0 bps | yes | none |
| 4105 | 18:40:55 | MUUSDT | 5m | 712.86 / 715.21 | 722.65000000 | support | 103.0 bps | no | 715.21 / 712.86 | 0.0 bps | yes | none |
| 4106 | 19:05:50 | MUUUSDT | 5m | 12.23 / 12.28 | 12.44000000 | support | 128.6 bps | no | 12.28 / 12.23 | 0.0 bps | yes | none |
| 4107 | 21:47:18 | SKYAIUSDT | 1m | 0.04727 / 0.04732 | 0.04759000 | support | 56.7 bps | yes | 0.04732 / 0.04727 | 0.0 bps | yes | 0.04736 / 0.04746 |
| 4108 | 22:44:16 | FIGHTUSDT | 1m | 0.03081 / 0.030933 | 0.03118100 | support | 79.5 bps | yes | 0.030933 / 0.03081 | 0.0 bps | yes | none |
| 4109 | 02:39:52 | PONSUSDT | 1m | 0.1094 / 0.1087 | 0.10760000 | resistance | 102.2 bps | no | 0.1087 / 0.1094 | 0.0 bps | yes | none |
| 4110 | 02:43:33 | ZECUSDT | 15m | 721.7 / 727.66 / 729.75 | 745.78000000 | support | 214.9 bps | no | 727.66 / 721.7 | 0.0 bps | yes | none |
| 4111 | 04:38:18 | SNXXUSDT | 1m | 14.35 / 14.24 | 14.13000000 | resistance | 77.8 bps | no | 14.24 / 14.35 | 0.0 bps | yes | 14.17 / 14.15 |
| 4112 | 06:46:35 | MUUUSDT | 1m | 12.18 / 12.11 | 12.03000000 | resistance | 66.5 bps | no | 12.11 / 12.18 | 0.0 bps | yes | none |
| 4113 | 07:19:55 | SOXSUSDT | 1m | 58.35 / 58.09 | 57.60000000 | resistance | 85.1 bps | yes | 58.09 / 58.35 | 0.0 bps | yes | none |
| 4114 | 08:52:40 | SHELLUSDT | 1m | 0.03256 / 0.03275 | 0.03305000 | support | 90.8 bps | yes | 0.03275 / 0.03256 | 0.0 bps | yes | none |
| 4115 | 09:02:38 | ZHIPUUSDT | 1m | 54.59 / 54.44 | 53.75000000 | resistance | 128.4 bps | yes | 54.44 / 54.59 | 0.0 bps | yes | none |
| 4116 | 12:10:34 | ZETAUSDT | 1m | 0.0281 / 0.02793 | 0.02769000 | resistance | 86.7 bps | no | 0.02793 / 0.0281 | 0.0 bps | yes | 0.02774 / 0.02773 |
| 4117 | 14:12:44 | BTWUSDT | 1m | 4.14 / 4.117 | 4.08430000 | resistance | 80.1 bps | yes | 4.117 / 4.14 | 0.0 bps | yes | none |
| 4118 | 14:36:11 | NBISUSDT | 5m | 87.01 / 87.02 | 88.52000000 | support | 169.5 bps | yes | 87.02 / 87.01 | 0.0 bps | yes | none |
| 4119 | 14:42:20 | SNDKUSDT | 5m | 82.76 / 83.02 | 83.98000000 | support | 114.3 bps | yes | 83.02 / 82.76 | 0.0 bps | yes | none |
| 4121 | 14:59:36 | SNXXUSDT | 5m | 13.67 / 13.74 | 14.65000000 | support | 621.2 bps | yes | 13.74 / 13.67 | 0.0 bps | yes | 15.41 / 15.31 |
| 4122 | 15:55:59 | CRCLUSDT | 1m | 45.96 / 45.94 | 45.42000000 | resistance | 114.5 bps | no | 45.94 / 45.96 | 0.0 bps | yes | none |
| 4123 | 16:09:38 | SOLUSDT | 1m | 57.58 / 57.53 | 57.07000000 | resistance | 80.6 bps | no | none | — bps | no | none |
| 4124 | 16:15:55 | STRKUSDT | 1m | 0.03962 / 0.03964 | 0.04002000 | support | 95.0 bps | yes | 0.03988 / 0.03964 | 32.8 bps | yes | none |
| 4125 | 16:21:15 | NVDAUSDT | 1m | 127.62 / 127.49 | 126.93000000 | resistance | 44.1 bps | yes | 127.49 / 127.62 | 0.0 bps | yes | none |
| 4126 | 16:40:26 | MINIMAXUSDT | 1m | 32.06 / 32 | 31.92000000 | resistance | 25.1 bps | yes | 32 / 32.06 | 0.0 bps | yes | none |
| 4127 | 20:55:31 | PHAROSUSDT | 1m | 0.7208 / 0.7227 | 0.72810000 | support | 74.2 bps | no | 0.7227 / 0.7208 | 0.0 bps | yes | 0.7245 / 0.727 |
| 4128 | 23:22:03 | FIGHTUSDT | 1m | 0.032146 / 0.032274 | 0.03250400 | support | 70.8 bps | yes | 0.032274 / 0.032146 | 0.0 bps | yes | none |
| 4129 | 00:20:46 | MINIMAXUSDT | 5m | 32.3 / 32.18 | 31.88000000 | resistance | 94.1 bps | no | 32.18 / 32.3 | 0.0 bps | yes | none |
| 4130 | 02:51:58 | EVAAUSDT | 1m | 0.7468 / 0.7433 | 0.73060000 | resistance | 173.8 bps | yes | 0.7331 / 0.7433 | 91.7 bps | no | none |
| 4131 | 04:11:31 | RIVERUSDT | 1m | 0.9787 / 0.9774 | 0.96910000 | resistance | 85.6 bps | yes | none | — bps | yes | none |
| 4132 | 07:18:35 | POWERUSDT | 1m | 0.09108 / 0.09123 | 0.09186000 | support | 68.6 bps | yes | 0.09123 / 0.09108 | 0.0 bps | yes | none |
| 4133 | 14:13:45 | GIGGLEUSDT | 1h | 21.6 / 21.48 | 20.07000000 | resistance | 702.5 bps | no | 21.48 / 21.6 | 0.0 bps | yes | none |
| 4134 | 18:03:06 | BARDUSDT | 1m | 0.08107 / 0.08058 | 0.07929000 | resistance | 162.7 bps | no | none | — bps | no | 0.07867 / 0.07887 |
| 4135 | 19:38:56 | DYMUSDT | 1m | 0.01015 / 0.01018 | 0.01030000 | support | 116.5 bps | yes | 0.01018 / 0.01015 | 0.0 bps | yes | none |
| 4136 | 00:25:18 | EDENUSDT | 1m | 0.08874 / 0.08919 | 0.09009000 | unknown | — bps | — | none | — bps | no | none |
| 4137 | 01:02:01 | FIGHTUSDT | 1m | 0.032257 / 0.032067 | 0.03138500 | unknown | — bps | — | none | — bps | no | none |
| 4138 | 02:46:12 | GIGGLEUSDT | 1m | 20.6 / 20.58 | 20.36000000 | unknown | — bps | — | none | — bps | no | none |
| 4139 | 03:28:31 | PONSUSDT | 1m | 0.1437 / 0.1446 | 0.14850000 | unknown | — bps | — | none | — bps | no | none |
| 4140 | 04:02:37 | BTWUSDT | 1m | 4.3982 / 4.3693 | 4.36270000 | unknown | — bps | — | none | — bps | no | none |
| 4141 | 15:14:34 | STRKUSDT | 1m | 0.03742 / 0.03746 | 0.03735000 | unknown | — bps | — | none | — bps | no | none |

## Caveats

- The 117 examples include repeated alerts for the same asset, including repeated level pairs. They are not independent market situations.
- Public alert timestamps are publication timestamps. Telegram may deliver a post after the actual detector trigger.
- For 3-level alerts, any two published levels may match the chart generator's visual level set. The report also checks every published price individually.
- A match to the client-side chart-level generator does not prove that the private server-side formation detector uses exactly the same algorithm or selects the same pair for the same reason.
- The 60-minute selector is experimental and not wired into the live formation detector.
- The selector only reports on 1m/5m, the timeframes supported by this sample. 15m/1h remain unvalidated.
- No current detector thresholds, symbol filters or live behaviour were changed from these results.
