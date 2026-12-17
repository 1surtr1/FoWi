#!/usr/bin/env python3
"""Fetch Binance USD-M klines around exact Telegram publication timestamps."""
from __future__ import annotations

import argparse
import concurrent.futures
import csv
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

BASE = "https://fapi.binance.com"
STEP_MS = {
    "1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000,
    "30m": 1_800_000, "1h": 3_600_000, "2h": 7_200_000,
    "4h": 14_400_000, "1d": 86_400_000,
}
COLUMNS = [
    "open_time", "open", "high", "low", "close", "volume",
    "close_time", "quote_volume", "trades", "taker_buy_volume",
    "taker_buy_quote_volume", "ignore",
]


def get_klines(symbol: str, interval: str, start_ms: int) -> list:
    query = urlencode({
        "symbol": symbol, "interval": interval, "startTime": start_ms, "limit": 500
    })
    url = f"{BASE}/fapi/v1/klines?{query}"
    result = subprocess.run(
        ["curl", "-fsSL", "--connect-timeout", "10", "--max-time", "30",
         "-A", "FoWiResearch/1.0", url],
        check=True, capture_output=True, text=True,
    )
    data = json.loads(result.stdout)
    if not isinstance(data, list):
        raise RuntimeError(f"Unexpected kline response: {data}")
    return data


def process(alert: dict, data_root: Path) -> tuple[dict, str]:
    symbol = alert["market"]["symbol"]
    interval = alert["market"]["interval"]
    post_id = alert["observation"]["geometry"]["telegramPostId"]
    post_ms = int(datetime.fromisoformat(
        alert["observation"]["firstVisibleAt"].replace("Z", "+00:00")
    ).timestamp() * 1000)
    step = STEP_MS.get(interval)
    if step is None:
        return alert, f"SKIP {symbol}/{interval} unsupported"

    active_open = (post_ms // step) * step
    start_ms = active_open - 400 * step
    folder = data_root / symbol / interval
    folder.mkdir(parents=True, exist_ok=True)
    file_path = folder / f"{symbol}-{interval}-post-{post_id}.csv"

    klines = get_klines(symbol, interval, start_ms)
    if not klines:
        raise RuntimeError("Binance returned an empty kline series")

    with file_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(COLUMNS)
        writer.writerows(klines)

    before = sum(1 for row in klines if int(row[0]) + step <= post_ms)
    continuous = all(
        int(klines[i][0]) - int(klines[i - 1][0]) == step
        for i in range(1, len(klines))
    )
    valid = before >= 400 and continuous and len(klines) >= 400
    alert["evidence"]["ohlcvAvailable"] = valid
    alert["evidence"]["ohlcvFile"] = str(file_path)
    alert["evidence"]["ohlcvBars"] = len(klines)
    alert["evidence"]["prePublicationClosedBars"] = before
    alert["evidence"]["ohlcvContinuous"] = continuous
    alert["evidence"]["ohlcvFirstOpenTime"] = datetime.fromtimestamp(
        int(klines[0][0]) / 1000, timezone.utc
    ).isoformat()
    alert["evidence"]["ohlcvLastOpenTime"] = datetime.fromtimestamp(
        int(klines[-1][0]) / 1000, timezone.utc
    ).isoformat()
    return alert, (
        f"{'OK' if valid else 'INCOMPLETE'} {symbol}/{interval} post={post_id} "
        f"bars={len(klines)} closed_before={before} continuous={continuous}"
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--data-root", type=Path, default=Path(
        "data/historical/digash-exact-timestamps-2026-12-14-to-17"
    ))
    parser.add_argument("--workers", type=int, default=5)
    args = parser.parse_args()

    data = json.loads(args.input.read_text(encoding="utf-8"))
    alerts = data.get("alerts", [])
    messages = []
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(process, alert, args.data_root): alert for alert in alerts}
        for future in concurrent.futures.as_completed(futures):
            alert = futures[future]
            try:
                updated, message = future.result()
                messages.append(message)
            except Exception as exc:
                alert["evidence"]["ohlcvAvailable"] = False
                alert["evidence"]["ohlcvError"] = str(exc)
                failed.append(f"{alert['market']['symbol']} post={alert['observation']['geometry']['telegramPostId']}: {exc}")

    for message in sorted(messages):
        print(message)
    for message in failed:
        print("FAILED", message)

    data["ohlcvCapturedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    data["ohlcvSource"] = "Binance USD-M public REST /fapi/v1/klines"
    data["ohlcvSummary"] = {
        "alerts": len(alerts),
        "valid400BarSeries": sum(bool(a["evidence"].get("ohlcvAvailable")) for a in alerts),
        "failed": len(failed),
    }
    args.input.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("SUMMARY", json.dumps(data["ohlcvSummary"]))


if __name__ == "__main__":
    main()
