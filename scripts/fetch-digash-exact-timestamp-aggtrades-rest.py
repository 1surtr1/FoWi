#!/usr/bin/env python3
"""REST backfill for very recent Digash alerts whose Vision daily ZIP is not yet published."""
from __future__ import annotations

import argparse
import csv
import json
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

BASE = "https://fapi.binance.com/fapi/v1/aggTrades"
FIELDS = ["agg_trade_id", "price", "quantity", "first_trade_id", "last_trade_id", "transact_time", "is_buyer_maker"]


def get_window(symbol: str, start_ms: int, end_ms: int, limit: int = 1000) -> list:
    query = urlencode({
        "symbol": symbol, "startTime": start_ms, "endTime": end_ms, "limit": limit
    })
    url = f"{BASE}?{query}"
    result = subprocess.run(
        ["curl", "-fsSL", "--connect-timeout", "10", "--max-time", "30",
         "-A", "FoWiResearch/1.0", url],
        check=True, capture_output=True, text=True,
    )
    data = json.loads(result.stdout)
    if isinstance(data, dict):
        raise RuntimeError(f"Binance aggTrades error {data.get('code')}: {data.get('msg')}")
    if not isinstance(data, list):
        raise RuntimeError(f"Unexpected aggTrades payload: {type(data).__name__}")
    return data


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output-root", type=Path, default=Path(
        "data/historical/digash-exact-timestamps-2026-12-14-to-17/aggTrades"
    ))
    parser.add_argument("--window-seconds", type=int, default=300)
    args = parser.parse_args()
    data = json.loads(args.input.read_text(encoding="utf-8"))
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    window_ms = args.window_seconds * 1000
    completed = 0

    for alert in data.get("alerts", []):
        if alert["evidence"].get("aggTradesChecksumVerified"):
            continue
        post_id = alert["observation"]["geometry"]["telegramPostId"]
        post_ms = int(datetime.fromisoformat(
            alert["observation"]["firstVisibleAt"].replace("Z", "+00:00")
        ).timestamp() * 1000)
        if post_ms < now_ms - 48 * 60 * 60_000:
            continue

        symbol = alert["market"]["symbol"]
        interval = alert["market"]["interval"]
        start_ms = max(now_ms - 48 * 60 * 60_000, post_ms - window_ms)
        end_ms = min(now_ms, post_ms + window_ms + 999)

        # Split the pre/post window into five-minute segments. If a segment
        # returns 1000 rows, retry it as one-minute segments to avoid silent
        # truncation at the API's per-request limit.
        trades_by_id = {}
        segments = []
        cursor = start_ms
        while cursor <= end_ms:
            segment_end = min(end_ms, cursor + 5 * 60_000 - 1)
            segments.append((cursor, segment_end))
            cursor = segment_end + 1

        try:
            for segment_start, segment_end in segments:
                rows = get_window(symbol, segment_start, segment_end)
                if len(rows) >= 1000:
                    cursor = segment_start
                    while cursor <= segment_end:
                        fine_end = min(segment_end, cursor + 60_000 - 1)
                        fine_rows = get_window(symbol, cursor, fine_end)
                        for row in fine_rows:
                            trades_by_id[int(row["a"])] = row
                        cursor = fine_end + 1
                else:
                    for row in rows:
                        trades_by_id[int(row["a"])] = row

            rows = sorted(trades_by_id.values(), key=lambda row: int(row["T"]))
            folder = args.output_root / symbol / interval
            folder.mkdir(parents=True, exist_ok=True)
            out = folder / f"{symbol}-{interval}-post-{post_id}-aggtrades.csv"
            with out.open("w", newline="", encoding="utf-8") as handle:
                writer = csv.DictWriter(handle, fieldnames=FIELDS)
                writer.writeheader()
                for row in rows:
                    writer.writerow({
                        "agg_trade_id": row["a"],
                        "price": row["p"],
                        "quantity": row["q"],
                        "first_trade_id": row["f"],
                        "last_trade_id": row["l"],
                        "transact_time": row["T"],
                        "is_buyer_maker": str(bool(row["m"])).lower(),
                    })

            before = sum(int(row["T"]) < post_ms for row in rows)
            ambiguous = sum(post_ms <= int(row["T"]) < post_ms + 1000 for row in rows)
            after = sum(int(row["T"]) >= post_ms + 1000 for row in rows)
            alert["evidence"]["aggTradesAvailable"] = bool(rows)
            alert["evidence"]["aggTradesFile"] = str(out)
            alert["evidence"]["aggTradesCount"] = len(rows)
            alert["evidence"]["aggTradesPrePublicationCount"] = before
            alert["evidence"]["aggTradesSameSecondAmbiguousCount"] = ambiguous
            alert["evidence"]["aggTradesPostPublicationCount"] = after
            alert["evidence"]["aggTradesWindowSeconds"] = args.window_seconds
            alert["evidence"]["aggTradesSource"] = "Binance USD-M public REST /fapi/v1/aggTrades (within 48-hour API window)"
            alert["evidence"]["aggTradesArchiveSha256"] = None
            alert["evidence"]["aggTradesChecksumVerified"] = False
            alert["evidence"]["aggTradesFirstTime"] = int(rows[0]["T"]) if rows else None
            alert["evidence"]["aggTradesLastTime"] = int(rows[-1]["T"]) if rows else None
            completed += 1
            print(f"OK REST {symbol} {interval} post={post_id} trades={len(rows)} before={before} same-second={ambiguous} after={after}", flush=True)
        except Exception as exc:
            alert["evidence"]["aggTradesError"] = str(exc)
            print(f"FAILED REST {symbol} post={post_id}: {exc}", flush=True)
        time.sleep(0.1)

    data["aggTradesRestCapturedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    data["aggTradesRestBackfillCount"] = completed
    args.input.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("REST_BACKFILL_COMPLETE", completed, flush=True)


if __name__ == "__main__":
    main()
