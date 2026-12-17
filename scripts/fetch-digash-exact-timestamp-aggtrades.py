#!/usr/bin/env python3
"""Backfill exact Binance USD-M aggregate trades from official Vision archives.

The REST aggTrades endpoint is limited to the last 48 hours; this utility uses
official daily ZIP archives, validates the published SHA-256 checksum, and
extracts only +/- the configured window around each public Telegram post.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import csv
import hashlib
import io
import json
import subprocess
import tempfile
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

BASE = "https://data.binance.vision/data/futures/um/daily/aggTrades"
COLUMNS = [
    "agg_trade_id", "price", "quantity", "first_trade_id",
    "last_trade_id", "transact_time", "is_buyer_maker",
]


def curl_text(url: str, max_time: int = 30) -> str:
    result = subprocess.run(
        ["curl", "-fsSL", "--connect-timeout", "10", "--max-time", str(max_time),
         "-A", "FoWiResearch/1.0", url],
        check=True, capture_output=True, text=True,
    )
    return result.stdout


def curl_file(url: str, destination: Path, max_time: int = 180) -> None:
    subprocess.run(
        ["curl", "-fsSL", "--connect-timeout", "10", "--max-time", str(max_time),
         "-A", "FoWiResearch/1.0", url, "-o", str(destination)],
        check=True, capture_output=True, text=True,
    )


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_event_time(alert: dict) -> int:
    value = alert["observation"]["firstVisibleAt"]
    return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() * 1000)


def process_group(
    key: tuple[str, str],
    events: list[dict],
    output_root: Path,
    temp_root: Path,
    window_ms: int,
) -> tuple[list[dict], str]:
    symbol, day = key
    filename = f"{symbol}-aggTrades-{day}.zip"
    base = f"{BASE}/{quote(symbol)}/{quote(filename)}"
    checksum_url = base + ".CHECKSUM"

    try:
        checksum_text = curl_text(checksum_url)
    except Exception as exc:
        for alert in events:
            alert["evidence"]["aggTradesAvailable"] = False
            alert["evidence"]["aggTradesError"] = f"Official Vision checksum unavailable: {exc}"
        return events, f"MISSING {symbol} {day}: no checksum/archive"

    parts = checksum_text.strip().split()
    if len(parts) < 1:
        raise RuntimeError(f"Malformed checksum response for {symbol} {day}")
    expected_sha = parts[0].lower()

    temp_root.mkdir(parents=True, exist_ok=True)
    zip_path = temp_root / f"{symbol}-{day}.zip"
    archive_url = base
    try:
        curl_file(archive_url, zip_path)
        actual_sha = sha256_file(zip_path)
        if actual_sha != expected_sha:
            raise RuntimeError(
                f"SHA-256 mismatch for {symbol} {day}: expected {expected_sha}, got {actual_sha}"
            )

        event_windows = []
        output_root.mkdir(parents=True, exist_ok=True)
        for alert in events:
            post_ms = parse_event_time(alert)
            start_ms, end_ms = post_ms - window_ms, post_ms + window_ms + 999
            symbol_interval = alert["market"]["interval"]
            post_id = alert["observation"]["geometry"]["telegramPostId"]
            target_dir = output_root / symbol / symbol_interval
            target_dir.mkdir(parents=True, exist_ok=True)
            out_path = target_dir / f"{symbol}-{symbol_interval}-post-{post_id}-aggtrades.csv"
            alert["evidence"]["aggTradesFile"] = str(out_path)
            alert["evidence"]["aggTradesArchiveUrl"] = archive_url
            alert["evidence"]["aggTradesArchiveSha256"] = actual_sha
            alert["evidence"]["aggTradesChecksumVerified"] = True
            alert["evidence"]["aggTradesWindowSeconds"] = window_ms // 1000
            alert["_agg_window"] = (start_ms, end_ms, out_path)
            event_windows.append((alert, start_ms, end_ms, out_path))

        member_name = None
        with zipfile.ZipFile(zip_path) as archive:
            csv_names = [name for name in archive.namelist() if name.lower().endswith(".csv")]
            if len(csv_names) != 1:
                raise RuntimeError(f"Expected one CSV in {filename}, got {csv_names}")
            member_name = csv_names[0]
            with archive.open(member_name) as binary:
                text_handle = io.TextIOWrapper(binary, encoding="utf-8", newline="")
                reader = csv.DictReader(text_handle)
                for row in reader:
                    timestamp = int(row["transact_time"])
                    for alert, start_ms, end_ms, out_path in event_windows:
                        if start_ms <= timestamp <= end_ms:
                            # Append to per-event accumulator; usually a few
                            # thousand records at most for a +/-5m window.
                            alert.setdefault("_agg_rows", []).append(row)

        total = 0
        for alert in events:
            rows = alert.pop("_agg_rows", [])
            window = alert.pop("_agg_window")
            _, _, out_path = window
            with out_path.open("w", newline="", encoding="utf-8") as handle:
                writer = csv.DictWriter(handle, fieldnames=COLUMNS)
                writer.writeheader()
                writer.writerows(rows)

            post_ms = parse_event_time(alert)
            before = sum(int(row["transact_time"]) < post_ms for row in rows)
            ambiguous = sum(post_ms <= int(row["transact_time"]) < post_ms + 1000 for row in rows)
            after = sum(int(row["transact_time"]) >= post_ms + 1000 for row in rows)
            alert["evidence"]["aggTradesAvailable"] = len(rows) > 0
            alert["evidence"]["aggTradesCount"] = len(rows)
            alert["evidence"]["aggTradesPrePublicationCount"] = before
            alert["evidence"]["aggTradesSameSecondAmbiguousCount"] = ambiguous
            alert["evidence"]["aggTradesPostPublicationCount"] = after
            alert["evidence"]["aggTradesFirstTime"] = int(rows[0]["transact_time"]) if rows else None
            alert["evidence"]["aggTradesLastTime"] = int(rows[-1]["transact_time"]) if rows else None
            alert["evidence"]["aggTradesArchiveMember"] = member_name
            total += len(rows)

        return events, f"OK {symbol} {day} events={len(events)} aggTrades={total} zip={zip_path.stat().st_size/1e6:.1f}MB"
    except Exception as exc:
        for alert in events:
            alert["evidence"]["aggTradesAvailable"] = False
            alert["evidence"]["aggTradesError"] = str(exc)
            alert.pop("_agg_rows", None)
            alert.pop("_agg_window", None)
        return events, f"FAILED {symbol} {day}: {exc}"
    finally:
        try:
            zip_path.unlink(missing_ok=True)
        except Exception:
            pass


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output-root", type=Path, default=Path(
        "data/historical/digash-exact-timestamps-2026-12-14-to-17/aggTrades"
    ))
    parser.add_argument("--temp-root", type=Path, default=Path("/tmp/digash-aggtrades-cache"))
    parser.add_argument("--window-seconds", type=int, default=300)
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()

    data = json.loads(args.input.read_text(encoding="utf-8"))
    alerts = data.get("alerts", [])
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for alert in alerts:
        day = datetime.fromisoformat(
            alert["observation"]["firstVisibleAt"].replace("Z", "+00:00")
        ).strftime("%Y-%m-%d")
        groups[(alert["market"]["symbol"], day)].append(alert)

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {
            pool.submit(
                process_group, key, events, args.output_root, args.temp_root,
                args.window_seconds * 1000,
            ): key
            for key, events in groups.items()
        }
        for future in concurrent.futures.as_completed(futures):
            try:
                _, message = future.result()
            except Exception as exc:
                message = f"FAILED {futures[future]}: {exc}"
            print(message, flush=True)
            results.append(message)

    data["aggTradesCapturedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    data["aggTradesSource"] = "Official Binance Vision USD-M daily aggTrades ZIP archives; checksum verified"
    data["aggTradesSummary"] = {
        "alerts": len(alerts),
        "symbolDayArchives": len(groups),
        "alertsWithAggTrades": sum(bool(a["evidence"].get("aggTradesAvailable")) for a in alerts),
        "alertsWithVerifiedArchive": sum(bool(a["evidence"].get("aggTradesChecksumVerified")) for a in alerts),
        "windowSeconds": args.window_seconds,
        "archiveErrors": sum(bool(a["evidence"].get("aggTradesError")) for a in alerts),
    }
    args.input.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("SUMMARY", json.dumps(data["aggTradesSummary"], ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
