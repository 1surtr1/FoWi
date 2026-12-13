# Offline historical replay for FoWi formations

This workflow runs FoWi's current candle-based formation detectors against locally stored Binance Vision monthly klines. It does **not** call Binance live market-data APIs, read credentials, place orders or modify the ATR structure engine.

## 1. Download historical candles

Example: USD-M futures, PIPPINUSDT, 1m and 5m for January–February 2026.

```bash
npm run data:binance-vision -- --symbol PIPPINUSDT --interval 1m --start-month 2026-01 --end-month 2026-02 --market um
npm run data:binance-vision -- --symbol PIPPINUSDT --interval 5m --start-month 2026-01 --end-month 2026-02 --market um
```

Markets:
- `um`: Binance USDⓈ-M futures.
- `cm`: Binance COIN-M futures.
- `spot`: Binance spot.

The importer uses the public Binance Vision monthly ZIP archive, checks the ZIP and CSV schema, saves the extracted CSV and writes SHA-256 provenance to `data/historical/binance-{market}/manifest.json`. The data directory is ignored by Git. It does not use `fapi.binance.com`, the live API, WebSocket, API keys or account data.

The importer needs `curl` and Python 3's standard library. It limits one invocation to 24 months and fails on a missing/malformed archive rather than silently creating a partial series.

## 2. Run the replay

```bash
SYMBOLS=PIPPINUSDT,KAIAUSDT,ZKCUSDT,1000PEPEUSDT,ZECUSDT \
INTERVALS=5m MAX_BARS=240 HORIZON=72 \
npm run replay:formations:offline
```

For a separate dataset root, set `DATA_DIR`. For example:

```bash
DATA_DIR=data/historical/binance-um-2026-02 \
SYMBOLS=PIPPINUSDT,KAIAUSDT,ZKCUSDT,1000PEPEUSDT,ZECUSDT \
INTERVALS=5m MAX_BARS=240 HORIZON=72 \
OUTPUT=docs/research/formation-replay-5m-2026-02.md \
JSON_OUTPUT=docs/research/formation-replay-5m-2026-02.json \
npm run replay:formations:offline
```

The runner accepts CSVs named `SYMBOL-INTERVAL-YYYY-MM.csv`, loads multiple months per lane, sorts and deduplicates candles, and records the input file paths, sizes and SHA-256 checksums in the JSON report.

## 3. What is tested

Current trade-plan replay includes six candle-only detectors:
- Level bounce
- Level fakeout
- Retest
- Structure break
- Trendline
- Consolidation

Level breakout currently emits a pre-breakout watch and is not treated as an already-filled trade. Market Structure, Impulse and Volume Splash are context-only in the current implementation. Density Reaction, Limit Order Bounce and Falling Knife depend on historical L2 observations and are excluded from this OHLCV-only trade replay.

## 4. Replay conventions

- Every candle comes from an archived historical file and is considered closed.
- The structure snapshot for candle *i* uses candles strictly before *i*. The currently evaluated closed candle is passed separately to the detector.
- A complete preceding 24-hour candle window is required for rolling market context.
- One active simulated position is allowed per formation/symbol/timeframe lane; that lane is blocked until exit.
- Entry is assumed at the signal candle close; stop/target are evaluated only on subsequent candles.
- If stop and target are both crossed inside one candle, stop wins (conservative ordering).
- A gap through the stop is filled at the worse candle open.
- Default costs are 5 bps fee and 2 bps slippage per side. These are configurable research assumptions, not a claim about a user's actual fee tier or observed execution.
- Default maximum hold is 72 bars and structure input window is 240 bars.

## 5. Outputs and limitations

Each run writes a Markdown summary and a JSON report containing every simulated trade and source-file checksum.

This is a study of FoWi's own current rules on historical market data. It does **not** measure precision/recall against Digash, prove that Digash uses the same rules, establish a profitable edge or represent a deployable portfolio. A visual Digash example without an exact market timestamp cannot be used as an OHLCV event label. Threshold calibration must wait for more timestamped references, including negative/expired cases, and historical L2 replay for wall-dependent setups.
