# Digash free breakout alerts — historical candle audit (114 references)

- Public references: 114; fresh archived candle series: 114; pending/stale: 0.
- Symbols blocked by FoWi's current policy: 0.
- Same-side chart-level pairs found: 110/114; within 25 bps: 106; within 5 bps: 105.
- Every public level individually matched within 25 bps: 108/114.
- Individual published levels matched within 25 bps: 225/231 (97.4%).
- Current FoWi pre-breakout detector produced 23 pairs; within 25 bps of any published pair: 0.
- Separate 60-minute pivot-age selector (1m/5m only): 86/97 within 25 bps; 77 within 5 bps.
- Selector by timeframe: 1m 72/82; 5m 14/15.
- Nearest published level touched within 60m after the Telegram post: 62/114.
- Mean prior-close-to-nearest-level distance: 135.7 bps.
- Distance to nearest published level in Wilder ATR(14): 1m median=1.90 ATR; <=2.5 ATR=58/82; 5m median=1.66 ATR; <=2.5 ATR=11/15; 15m median=2.52 ATR; <=2.5 ATR=6/12; 1h median=3.22 ATR; <=2.5 ATR=2/5.

Telegram timestamps are publication times, not proven private detector trigger times. Only completed Binance Vision candles before the post are used for levels; the current intrabar candle is reconstructed flat at the previous close. Pair selection match is a best-match search across all 2-level combinations from multi-level cards. This is chart-logic validation, not proof of server-side formation parity, detector precision/recall or profitability.

| Post | UTC time | Symbol | TF | Published levels | Prev close | Side | Distance | Nearest touched60m | Best chart pair | Pair error | All levels ≤25bps | FoWi pair |
|---:|---|---|---:|---|---:|---|---:|---|---|---:|---|---|
| 3882 | 21:33:30 | EVAAUSDT | 1m | 2.8405 / 2.834 | 2.81070000 | resistance | 82.9 bps | yes | 2.834 / 2.8405 | 0.0 bps | yes | none |
| 3883 | 21:46:37 | OPGUSDT | 1m | 0.1598 / 0.1609 | 0.16210000 | support | 74.0 bps | yes | none | — bps | no | none |
| 3884 | 00:06:18 | KORUUSDT | 1m | 5.229 / 5.237 | 5.26400000 | support | 51.3 bps | no | 5.237 / 5.229 | 0.0 bps | yes | none |
| 3885 | 01:28:10 | MMTUSDT | 1m | 0.3279 / 0.3267 | 0.32350000 | resistance | 98.9 bps | no | 0.3267 / 0.3279 | 0.0 bps | yes | none |
| 3886 | 05:06:23 | MUUUSDT | 1m | 10.15 / 10.08 | 10.00000000 | resistance | 80.0 bps | no | 10.08 / 10.15 | 0.0 bps | yes | 9.96 / 9.99 |
| 3887 | 12:51:09 | AKEUSDT | 1m | 0.001515 / 0.001506 | 0.00149000 | resistance | 107.4 bps | yes | 0.001506 / 0.001515 | 0.0 bps | yes | none |
| 3888 | 13:09:22 | PIEVERSEUSDT | 1m | 4.0996 / 4.0916 | 4.06860000 | resistance | 56.5 bps | yes | 4.0916 / 4.0996 | 0.0 bps | yes | none |
| 3889 | 13:58:52 | XMRUSDT | 15m | 477.29 / 479.04 | 494.52000000 | support | 313.0 bps | yes | 489.66 / 479.04 | 129.2 bps | no | none |
| 3890 | 15:57:06 | SNXXUSDT | 1m | 1.552 / 1.546 | 1.53000000 | resistance | 104.6 bps | no | 1.546 / 1.552 | 0.0 bps | yes | none |
| 3891 | 20:05:21 | MANTRAUSDT | 1m | 0.002392 / 0.002395 | 0.00241300 | support | 74.6 bps | no | 0.002395 / 0.002392 | 0.0 bps | yes | none |
| 3892 | 00:18:08 | SOXLUSDT | 1m | 32.77 / 32.8 | 33.03000000 | support | 69.6 bps | no | 32.8 / 32.77 | 0.0 bps | yes | none |
| 3893 | 00:18:08 | SOXSUSDT | 1m | 60.74 / 60.72 | 60.29000000 | resistance | 71.3 bps | no | 60.72 / 60.74 | 0.0 bps | yes | none |
| 3894 | 00:44:36 | XMRUSDT | 1m | 468.16 / 468.08 | 464.27000000 | resistance | 82.1 bps | yes | 468.08 / 468.16 | 0.0 bps | yes | none |
| 3895 | 02:53:22 | SEIUSDT | 1m | 0.03822 / 0.03828 | 0.03857000 | support | 75.2 bps | yes | 0.03828 / 0.03822 | 0.0 bps | yes | none |
| 3896 | 05:06:56 | PIEVERSEUSDT | 5m | 4.134 / 4.1197 / 4.0874 | 4.03800000 | resistance | 122.3 bps | no | 4.1197 / 4.134 | 0.0 bps | yes | none |
| 3897 | 14:39:08 | AMDUSDT | 5m | 404.75 / 406.67 | 412.42000000 | support | 139.4 bps | yes | 406.67 / 404.75 | 0.0 bps | yes | none |
| 3898 | 14:46:42 | INTCUSDT | 5m | 54.69 / 54.8 | 55.66000000 | support | 154.5 bps | no | 54.8 / 54.69 | 0.0 bps | yes | none |
| 3899 | 15:14:05 | SNDKUSDT | 1m | 82.26 / 81.99 | 81.26000000 | resistance | 89.8 bps | yes | 81.99 / 82.26 | 0.0 bps | yes | none |
| 3900 | 15:39:06 | SKHYNIXUSDT | 1m | 836.15 / 835.28 | 829.27000000 | resistance | 72.5 bps | no | 835.28 / 836.15 | 0.0 bps | yes | none |
| 3901 | 15:39:06 | KORUUSDT | 1m | 6.01 / 5.99 | 5.95700000 | resistance | 55.4 bps | no | 5.99 / 6.01 | 0.0 bps | yes | none |
| 3902 | 17:56:01 | MRVLUSDT | 1m | 139.07 / 138.8 | 138.38000000 | resistance | 30.4 bps | yes | 138.8 / 139.07 | 0.0 bps | yes | none |
| 3904 | 03:37:03 | PIEVERSEUSDT | 1m | 3.947 / 3.9341 | 3.90120000 | resistance | 84.3 bps | yes | 3.9341 / 3.947 | 0.0 bps | yes | none |
| 3905 | 05:39:41 | LISTAUSDT | 1m | 0.08532 / 0.08578 | 0.08636000 | support | 67.2 bps | no | 0.08578 / 0.08532 | 0.0 bps | yes | none |
| 3906 | 12:02:07 | TRUMPUSDT | 1m | 0.748 / 0.749 | 0.75400000 | support | 66.3 bps | no | 0.749 / 0.748 | 0.0 bps | yes | 0.751 / 0.752 |
| 3908 | 12:52:55 | THEUSDT | 1m | 0.02604 / 0.02617 | 0.02658000 | support | 154.3 bps | no | 0.02617 / 0.02604 | 0.0 bps | yes | 0.02652 / 0.02653 |
| 3909 | 15:48:12 | BLESSUSDT | 1m | 0.014962 / 0.014882 | 0.01479300 | resistance | 60.2 bps | yes | 0.014882 / 0.014962 | 0.0 bps | yes | none |
| 3910 | 21:56:25 | BLURUSDT | 1m | 0.005845 / 0.005811 | 0.00576400 | resistance | 81.5 bps | yes | 0.005811 / 0.005845 | 0.0 bps | yes | none |
| 3911 | 22:03:25 | PORTALUSDT | 5m | 0.01438 / 0.01452 | 0.01481000 | support | 195.8 bps | no | 0.01452 / 0.01438 | 0.0 bps | yes | none |
| 3912 | 22:05:31 | MMTUSDT | 1m | 0.1225 / 0.1229 | 0.12380000 | support | 72.7 bps | yes | 0.1229 / 0.1225 | 0.0 bps | yes | none |
| 3913 | 03:10:58 | PORTALUSDT | 1m | 0.01463 / 0.01472 | 0.01493000 | support | 140.7 bps | no | 0.01472 / 0.01463 | 0.0 bps | yes | none |
| 3914 | 07:41:20 | PIEVERSEUSDT | 5m | 4.0597 / 4.0337 | 3.91080000 | resistance | 314.3 bps | no | 4.0337 / 4.0597 | 0.0 bps | yes | 3.8838 / 3.8911 |
| 3915 | 12:17:17 | ACEUSDT | 1m | 0.07973 / 0.08001 | 0.08035000 | support | 42.3 bps | yes | 0.08001 / 0.07973 | 0.0 bps | yes | none |
| 3916 | 00:20:22 | OUSDT | 15m | 0.618 / 0.6262 | 0.66600000 | support | 597.6 bps | yes | 0.6262 / 0.618 | 0.0 bps | yes | none |
| 3917 | 05:31:18 | TRUMPUSDT | 1m | 0.69 / 0.693 | 0.69800000 | support | 71.6 bps | no | 0.693 / 0.69 | 0.0 bps | yes | none |
| 3918 | 08:46:30 | ELSAUSDT | 1m | 0.11505 / 0.11552 | 0.11562000 | support | 8.6 bps | yes | 0.11552 / 0.11505 | 0.0 bps | yes | none |
| 3920 | 09:18:46 | BTWUSDT | 1m | 1.7262 / 1.7172 | 1.70180000 | resistance | 90.5 bps | no | 1.7172 / 1.7262 | 0.0 bps | yes | none |
| 3921 | 10:31:42 | PIEVERSEUSDT | 5m | 3.7066 / 3.7089 | 3.78010000 | support | 188.4 bps | yes | 3.7089 / 3.7066 | 0.0 bps | yes | none |
| 3922 | 10:34:47 | SNDKUSDT | 1m | 92.15 / 92.08 | 91.60000000 | resistance | 52.4 bps | yes | 92.08 / 92.15 | 0.0 bps | yes | none |
| 3923 | 13:32:54 | SNXXUSDT | 1m | 2.129 / 2.139 | 2.17300000 | support | 156.5 bps | yes | 2.139 / 2.129 | 0.0 bps | yes | none |
| 3924 | 14:32:23 | CRCLUSDT | 1m | 49.8 / 49.73 | 49.51000000 | resistance | 44.4 bps | yes | 49.73 / 49.8 | 0.0 bps | yes | none |
| 3925 | 14:45:22 | CRCLUSDT | 15m | 51.18 / 50.95 | 50.17000000 | resistance | 155.5 bps | no | 50.95 / 51.18 | 0.0 bps | yes | 50.72 / 50.41 |
| 3926 | 14:48:24 | KORUUSDT | 1m | 7.195 / 7.192 | 7.16500000 | resistance | 37.7 bps | no | 7.192 / 7.195 | 0.0 bps | yes | none |
| 3928 | 15:55:20 | SKHYNIXUSDT | 1m | 936.58 / 934.7 | 927.94000000 | resistance | 72.8 bps | no | 934.7 / 936.58 | 0.0 bps | yes | 929.98 / 929.15 |
| 3929 | 15:56:37 | ZECUSDT | 1m | 775.63 / 775 | 769.79000000 | resistance | 67.7 bps | yes | 775 / 775.63 | 0.0 bps | yes | none |
| 3930 | 16:19:02 | AMDUSDT | 1m | 437.97 / 437.96 | 435.79000000 | resistance | 49.8 bps | no | 437.96 / 437.97 | 0.0 bps | yes | none |
| 3931 | 19:58:37 | PIEVERSEUSDT | 1m | 3.62 / 3.6426 | 3.67530000 | support | 89.0 bps | no | 3.6426 / 3.62 | 0.0 bps | yes | 3.6845 / 3.6796 |
| 3932 | 20:35:38 | LITUSDT | 5m | 2.7665 / 2.7804 | 2.80410000 | support | 84.5 bps | yes | 2.7804 / 2.7665 | 0.0 bps | yes | 2.7937 / 2.7956 |
| 3933 | 21:37:47 | XMRUSDT | 1m | 386.54 / 386.5 | 383.79000000 | resistance | 70.6 bps | yes | 386.5 / 386.54 | 0.0 bps | yes | 382.24 / 382.91 |
| 3934 | 22:10:35 | MSTRUSDT | 5m | 83.53 / 83.29 | 82.46000000 | resistance | 100.7 bps | yes | 83.29 / 83.53 | 0.0 bps | yes | none |
| 3935 | 00:07:31 | SOXSUSDT | 1m | 47.17 / 47.38 | 47.72000000 | support | 71.2 bps | no | 47.38 / 47.17 | 0.0 bps | yes | 47.39 / 47.51 |
| 3936 | 02:10:13 | NBISUSDT | 1m | 97.1 / 96.76 | 96.23000000 | resistance | 55.1 bps | yes | 96.76 / 97.1 | 0.0 bps | yes | none |
| 3937 | 02:12:25 | SNDKUSDT | 1m | 90.66 / 90.63 | 90.00000000 | resistance | 70.0 bps | yes | 90.63 / 90.66 | 0.0 bps | yes | 89.1 / 89.31 |
| 3938 | 02:16:29 | SNXXUSDT | 1m | 2.158 / 2.151 | 2.13500000 | resistance | 74.9 bps | yes | 2.151 / 2.158 | 0.0 bps | yes | none |
| 3939 | 03:15:21 | PIEVERSEUSDT | 15m | 3.3401 / 3.3638 | 3.37970000 | support | 47.0 bps | yes | 3.3638 / 3.3401 | 0.0 bps | yes | none |
| 3941 | 08:51:21 | REUSDT | 1m | 0.2108 / 0.2109 | 0.21150000 | support | 28.4 bps | yes | 0.2109 / 0.2108 | 0.0 bps | yes | 0.2143 / 0.2124 |
| 3942 | 09:34:41 | TRUMPUSDT | 1m | 0.789 / 0.785 | 0.77900000 | resistance | 77.0 bps | yes | 0.785 / 0.789 | 0.0 bps | yes | none |
| 3943 | 10:10:22 | ANTUSDT | 1m | 101.89 / 102.1 | 102.97000000 | support | 84.5 bps | no | 102.1 / 101.89 | 0.0 bps | yes | none |
| 3944 | 12:46:55 | EVAAUSDT | 1m | 14.15 / 14.0524 | 13.89880000 | resistance | 110.5 bps | yes | 14.0524 / 14.15 | 0.0 bps | yes | none |
| 3945 | 14:21:00 | LITUSDT | 1m | 2.977 / 2.9756 | 2.96170000 | resistance | 46.9 bps | yes | 2.9756 / 2.977 | 0.0 bps | yes | none |
| 3946 | 14:49:16 | SUIUSDT | 1m | 0.6859 / 0.6847 | 0.68090000 | resistance | 55.8 bps | no | 0.6847 / 0.6859 | 0.0 bps | yes | none |
| 3948 | 15:32:52 | TRUMPUSDT | 1h | 0.989 / 0.975 | 0.87000000 | resistance | 1206.9 bps | yes | 0.975 / 0.989 | 0.0 bps | yes | none |
| 3949 | 15:48:21 | ADAUSDT | 1m | 0.1517 / 0.1516 | 0.15090000 | resistance | 46.4 bps | yes | 0.1516 / 0.1517 | 0.0 bps | yes | none |
| 3950 | 17:10:23 | MRVLUSDT | 1m | 153.33 / 153.06 | 152.12000000 | resistance | 61.8 bps | yes | 153.06 / 153.33 | 0.0 bps | yes | 152.39 / 152.3 |
| 3951 | 17:45:16 | ZECUSDT | 5m | 867.24 / 866.63 | 860.45000000 | resistance | 71.8 bps | yes | 866.63 / 867.24 | 0.0 bps | yes | none |
| 3952 | 17:51:31 | BLESSUSDT | 1m | 0.015259 / 0.015357 | 0.01548700 | support | 83.9 bps | no | 0.015357 / 0.015259 | 0.0 bps | yes | none |
| 3953 | 20:13:52 | RIVERUSDT | 1m | 0.8596 / 0.8562 | 0.84690000 | resistance | 109.8 bps | no | 0.8562 / 0.8596 | 0.0 bps | yes | none |
| 3954 | 22:51:40 | AGTUSDT | 1m | 0.01529 / 0.01518 | 0.01497000 | resistance | 140.3 bps | no | 0.01518 / 0.01529 | 0.0 bps | yes | none |
| 3955 | 03:14:27 | MVLLUSDT | 15m | 7.659 / 7.738 | 7.92200000 | support | 232.3 bps | no | 7.738 / 7.659 | 0.0 bps | yes | none |
| 3956 | 09:33:15 | MVLLUSDT | 1m | 7.952 / 7.932 | 7.87500000 | resistance | 72.4 bps | no | 7.932 / 7.952 | 0.0 bps | yes | none |
| 3957 | 09:55:14 | KORUUSDT | 5m | 7.377 / 7.379 | 7.45300000 | support | 99.3 bps | no | 7.379 / 7.377 | 0.0 bps | yes | none |
| 3958 | 11:39:45 | PIEVERSEUSDT | 1m | 2.9665 / 2.9758 | 3.00290000 | support | 90.2 bps | yes | 2.9758 / 2.9665 | 0.0 bps | yes | none |
| 3959 | 14:53:02 | SKHYNIXUSDT | 5m | 1006.21 / 1002.75 | 988.94000000 | resistance | 139.6 bps | no | none | — bps | no | none |
| 3960 | 14:56:41 | SNDKUSDT | 15m | 94.63 / 94.26 | 88.47000000 | resistance | 654.5 bps | no | 94.26 / 94.63 | 0.0 bps | yes | none |
| 3961 | 15:12:30 | 1000PEPEUSDT | 1m | 0.0034478 / 0.003448 | 0.00345610 | support | 23.4 bps | yes | 0.003448 / 0.0034478 | 0.0 bps | yes | none |
| 3962 | 16:31:08 | ANTUSDT | 1m | 106.27 / 106.32 | 106.68000000 | support | 33.7 bps | no | 106.32 / 106.27 | 0.0 bps | yes | none |
| 3963 | 18:18:00 | BLESSUSDT | 1m | 0.015088 / 0.015206 / 0.015225 | 0.01530600 | support | 52.9 bps | no | 0.015206 / 0.015088 | 0.0 bps | yes | none |
| 3964 | 23:12:22 | BTWUSDT | 1m | 2.3639 / 2.3735 | 2.38420000 | support | 44.9 bps | yes | 2.3735 / 2.3639 | 0.0 bps | yes | none |
| 3965 | 00:21:30 | KORUUSDT | 1m | 7.967 / 7.948 | 7.88700000 | resistance | 77.3 bps | yes | none | — bps | yes | none |
| 3966 | 01:01:52 | SKHYNIXUSDT | 15m | 1006.21 / 1002.75 | 985.35000000 | resistance | 176.6 bps | yes | 1002.75 / 1006.21 | 0.0 bps | yes | 999.66 / 989.86 |
| 3967 | 03:04:57 | AGTUSDT | 1m | 0.02148 / 0.02133 | 0.02105000 | resistance | 133.0 bps | yes | 0.02133 / 0.02148 | 0.0 bps | yes | none |
| 3968 | 03:06:13 | SNXXUSDT | 1m | 2.192 / 2.184 | 2.16800000 | resistance | 73.8 bps | yes | 2.183 / 2.184 | 20.5 bps | no | 2.183 / 2.169 |
| 3969 | 03:07:13 | SOXLUSDT | 1m | 44.09 / 43.99 | 43.68000000 | resistance | 71.0 bps | yes | 43.78 / 43.99 | 35.2 bps | yes | 43.92 / 43.78 |
| 3970 | 03:36:12 | MARSCOINUSDT | 1m | 0.04481 / 0.04512 / 0.04525 | 0.04552000 | support | 59.3 bps | yes | 0.04512 / 0.04481 | 0.0 bps | yes | none |
| 3971 | 05:23:05 | FILUSDT | 1h | 0.4843 / 0.4868 | 0.51860000 | support | 613.2 bps | yes | 0.4868 / 0.4843 | 0.0 bps | yes | none |
| 3972 | 05:51:34 | 1000PEPEUSDT | 1h | 0.003243 / 0.0032536 | 0.00338880 | support | 399.0 bps | no | 0.0032536 / 0.003243 | 0.0 bps | yes | 0.003508 / 0.0034648 |
| 3973 | 09:11:29 | SNDKUSDT | 15m | 94.63 / 94.26 | 91.24000000 | resistance | 331.0 bps | no | 94.26 / 94.63 | 0.0 bps | yes | 90.41 / 90.79 |
| 3974 | 09:11:29 | SNXXUSDT | 15m | 2.331 / 2.321 | 2.16900000 | resistance | 700.8 bps | no | 2.321 / 2.331 | 0.0 bps | yes | 2.131 / 2.147 |
| 3975 | 09:17:11 | CRWVUSDT | 1m | 53.27 / 53.19 | 52.80000000 | resistance | 73.9 bps | no | 53.19 / 53.27 | 0.0 bps | yes | 52.22 / 52.42 |
| 3976 | 09:19:20 | MUUUSDT | 1m | 14.03 / 13.99 | 13.90000000 | resistance | 64.7 bps | yes | 13.99 / 14.03 | 0.0 bps | yes | none |
| 3977 | 09:26:45 | FILUSDT | 1m | 0.4847 / 0.4855 | 0.49010000 | support | 93.9 bps | yes | 0.4855 / 0.4847 | 0.0 bps | yes | none |
| 3978 | 10:49:38 | CBRSUSDT | 1m | 124.18 / 124.07 | 123.04000000 | resistance | 83.7 bps | no | 124.07 / 124.18 | 0.0 bps | yes | none |
| 3979 | 11:34:07 | ZECUSDT | 1m | 703.5 / 704.61 | 709.17000000 | support | 64.3 bps | yes | 704.61 / 703.5 | 0.0 bps | yes | none |
| 3980 | 12:46:56 | HYPEUSDT | 1h | 55.803 / 56.092 | 59.13800000 | support | 515.1 bps | no | 56.092 / 55.803 | 0.0 bps | yes | none |
| 3981 | 14:01:13 | SNDKUSDT | 15m | 94.63 / 94.26 | 92.41000000 | resistance | 200.2 bps | yes | 94.26 / 94.63 | 0.0 bps | yes | none |
| 3982 | 14:16:25 | SNXXUSDT | 15m | 2.331 / 2.321 | 2.23800000 | resistance | 370.9 bps | yes | 2.321 / 2.331 | 0.0 bps | yes | 2.274 / 2.272 |
| 3983 | 14:21:03 | ARBUSDT | 5m | 0.11984 / 0.11982 | 0.11817000 | resistance | 139.6 bps | yes | 0.11982 / 0.11984 | 0.0 bps | yes | none |
| 3984 | 15:13:58 | TSLAUSDT | 5m | 428.36 / 427.73 | 424.01000000 | resistance | 87.7 bps | no | 427.73 / 428.36 | 0.0 bps | yes | none |
| 3985 | 15:36:14 | TSLAUSDT | 5m | 428.36 / 427.73 | 426.04000000 | resistance | 39.7 bps | no | 427.73 / 428.36 | 0.0 bps | yes | none |
| 3986 | 15:36:24 | DOTUSDT | 15m | 0.6837 / 0.6767 | 0.64970000 | resistance | 415.6 bps | no | 0.6767 / 0.6837 | 0.0 bps | yes | none |
| 3987 | 15:36:24 | CRWVUSDT | 1h | 55.61 / 55.47 | 52.74000000 | resistance | 517.6 bps | yes | 55.47 / 55.61 | 0.0 bps | yes | none |
| 3988 | 17:07:16 | BEUSDT | 1m | 233.9 / 233.8 | 231.98000000 | resistance | 78.5 bps | yes | 233.8 / 233.9 | 0.0 bps | yes | 231.18 / 231.33 |
| 3989 | 17:34:54 | MEMEUSDT | 1m | 0.0004507 / 0.0004514 | 0.00045500 | support | 79.1 bps | yes | 0.0004514 / 0.0004507 | 0.0 bps | yes | none |
| 3990 | 20:11:47 | KORUUSDT | 1m | 8.977 / 8.952 | 8.90100000 | resistance | 57.3 bps | yes | 8.952 / 8.977 | 0.0 bps | yes | none |
| 3991 | 21:13:07 | SNDKUSDT | 1m | 103.09 / 102.7 | 102.32000000 | resistance | 37.1 bps | yes | 102.7 / 103.09 | 0.0 bps | yes | none |
| 3992 | 21:20:35 | MUUSDT | 1m | 775.63 / 775.21 | 769.27000000 | resistance | 77.2 bps | no | 775.21 / 775.63 | 0.0 bps | yes | none |
| 3993 | 21:21:58 | FILUSDT | 1m | 0.5074 / 0.5057 | 0.50090000 | resistance | 95.8 bps | yes | none | — bps | no | none |
| 3994 | 21:44:12 | MUUUSDT | 1m | 15.32 / 15.31 | 15.22000000 | resistance | 59.1 bps | no | 15.31 / 15.32 | 0.0 bps | yes | none |
| 3995 | 22:29:50 | LINKUSDT | 1m | 8.823 / 8.798 | 8.73200000 | resistance | 75.6 bps | no | 8.734 / 8.798 | 50.4 bps | no | 8.734 / 8.733 |
| 3996 | 22:29:50 | TAOUSDT | 1m | 180.38 / 179.95 | 178.68000000 | resistance | 71.1 bps | no | 178.96 / 179.95 | 39.4 bps | yes | none |
| 3997 | 00:55:17 | SNXXUSDT | 1m | 2.976 / 2.966 | 2.95100000 | resistance | 50.8 bps | yes | 2.966 / 2.976 | 0.0 bps | yes | none |
| 3998 | 02:09:37 | ADAUSDT | 1m | 0.1432 / 0.143 | 0.14180000 | resistance | 84.6 bps | no | 0.143 / 0.1432 | 0.0 bps | yes | none |
| 3999 | 02:09:37 | SUIUSDT | 1m | 0.6654 / 0.6646 | 0.65970000 | resistance | 74.3 bps | no | 0.6646 / 0.6654 | 0.0 bps | yes | none |
| 4000 | 02:33:25 | 1000PEPEUSDT | 1m | 0.0032954 / 0.0033032 | 0.00330730 | support | 12.4 bps | yes | 0.0033032 / 0.0032954 | 0.0 bps | yes | none |
| 4001 | 07:25:52 | AGTUSDT | 5m | 0.0299 / 0.0298 | 0.02920000 | resistance | 205.5 bps | yes | 0.0298 / 0.0299 | 0.0 bps | yes | none |

## Caveats

- The 114 examples include repeated alerts for the same asset, including repeated level pairs. They are not independent market situations.
- Public alert timestamps are publication timestamps. Telegram may deliver a post after the actual detector trigger.
- For 3-level alerts, any two published levels may match the chart generator's visual level set. The report also checks every published price individually.
- A match to the client-side chart-level generator does not prove that the private server-side formation detector uses exactly the same algorithm or selects the same pair for the same reason.
- The 60-minute selector is experimental and not wired into the live formation detector.
- The selector only reports on 1m/5m, the timeframes supported by this sample. 15m/1h remain unvalidated.
- No current detector thresholds, symbol filters or live behaviour were changed from these results.
