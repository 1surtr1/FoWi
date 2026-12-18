#!/usr/bin/env python3
"""Download pre-notification Binance USD-M klines for Digash matched controls.

The input manifest is frozen with the research report. The resulting CSV schema
is consumed by scripts/analyse-digash-independent-negative-controls.py.
"""
from __future__ import annotations

import argparse
import csv
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_URL = "https://fapi.binance.com/fapi/v1/klines"
KLINE_COLUMNS = (
    "open_time", "open", "high", "low", "close", "volume", "close_time",
    "quote_volume", "trades", "taker_buy_volume", "taker_buy_quote_volume",
    "ignore",
)
OUTER_COLUMNS = ("symbol", "interval", "dayUtc", "anchorPostId")
STEP_MS = {"1m": 60_000, "5m": 300_000}


def fetch_group(group: dict, timeout: float, retries: int) -> list[list]:
    query = urllib.parse.urlencode({
        "symbol": group["symbol"],
        "interval": group["interval"],
        "startTime": group["startTime"],
        "endTime": group["endTime"],
        "limit": group["limit"],
    })
    request = urllib.request.Request(
        f"{BASE_URL}?{query}",
        headers={"User-Agent": "FoWi-Digash-Research/1.0"},
    )
    last_error = None
    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                payload = json.loads(response.read().decode("utf-8"))
            if not isinstance(payload, list):
                raise RuntimeError(f"Unexpected Binance response: {payload!r}")
            expected = int(group["limit"])
            if len(payload) != expected:
                raise RuntimeError(
                    f"{group['symbol']} {group['interval']} {group['dayUtc']}: "
                    f"expected {expected} klines, received {len(payload)}"
                )
            step = STEP_MS[group["interval"]]
            opens = [int(row[0]) for row in payload]
            if any(opens[i] - opens[i - 1] != step for i in range(1, len(opens))):
                raise RuntimeError(
                    f"Non-contiguous klines for {group['symbol']} "
                    f"{group['interval']} {group['dayUtc']}"
                )
            return payload
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, RuntimeError) as exc:
            last_error = exc
            if attempt < retries:
                time.sleep(min(2 ** attempt, 20))
    raise RuntimeError(
        f"Failed to fetch {group['symbol']} {group['interval']} "
        f"{group['dayUtc']} after {retries + 1} attempts: {last_error}"
    )


def batch_is_complete(path: Path, expected_groups: list[dict]) -> bool:
    if not path.exists():
        return False
    expected = {
        (g["symbol"], g["interval"], g["dayUtc"], str(g["anchorPostId"]))
        for g in expected_groups
    }
    seen: set[tuple[str, str, str, str]] = set()
    rows = 0
    try:
        with path.open(newline="", encoding="utf-8") as handle:
            for row in csv.DictReader(handle):
                rows += 1
                seen.add((row["symbol"], row["interval"], row["dayUtc"], row["anchorPostId"]))
        return seen == expected and rows == sum(int(g["limit"]) for g in expected_groups)
    except (OSError, KeyError, csv.Error):
        return False


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path("docs/research/digash-negative-controls-context-manifest-2026-12-19.json"),
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("data/research_sources/digash-negative-controls-context-2026-12-19"),
    )
    parser.add_argument("--batch-size", type=int, default=12)
    parser.add_argument("--timeout", type=float, default=20)
    parser.add_argument("--retries", type=int, default=4)
    parser.add_argument("--delay", type=float, default=0.15)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    if args.batch_size < 1:
        raise SystemExit("--batch-size must be at least 1")
    if args.retries < 0 or args.timeout <= 0 or args.delay < 0:
        raise SystemExit("--retries must be non-negative; --timeout positive; --delay non-negative")

    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    if not isinstance(manifest, list) or not manifest:
        raise SystemExit("Manifest must be a non-empty JSON array")
    for group in manifest:
        if group.get("interval") not in STEP_MS:
            raise SystemExit(f"Unsupported timeframe in manifest: {group.get('interval')}")
        if int(group["limit"]) <= 0 or int(group["endTime"]) <= int(group["startTime"]):
            raise SystemExit(f"Invalid manifest time range: {group}")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    total_rows = 0
    downloaded_groups = 0
    skipped_batches = 0
    batch_count = (len(manifest) + args.batch_size - 1) // args.batch_size

    for batch_index in range(batch_count):
        batch = manifest[
            batch_index * args.batch_size:(batch_index + 1) * args.batch_size
        ]
        output_path = args.output_dir / f"batch-{batch_index + 1:03d}.csv"
        if not args.force and batch_is_complete(output_path, batch):
            skipped_batches += 1
            total_rows += sum(int(g["limit"]) for g in batch)
            print(f"SKIP {output_path.name}: verified complete", flush=True)
            continue

        temporary = output_path.with_suffix(".csv.tmp")
        row_count = 0
        with temporary.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow((*OUTER_COLUMNS, *KLINE_COLUMNS))
            for group in batch:
                klines = fetch_group(group, args.timeout, args.retries)
                for kline in klines:
                    writer.writerow((
                        group["symbol"], group["interval"], group["dayUtc"],
                        group["anchorPostId"], *kline,
                    ))
                row_count += len(klines)
                downloaded_groups += 1
                print(
                    f"{group['symbol']} {group['interval']} {group['dayUtc']}: "
                    f"{len(klines)} klines",
                    flush=True,
                )
                time.sleep(args.delay)
        expected_rows = sum(int(g["limit"]) for g in batch)
        if row_count != expected_rows:
            temporary.unlink(missing_ok=True)
            raise RuntimeError(
                f"{output_path.name}: expected {expected_rows} rows, wrote {row_count}"
            )
        temporary.replace(output_path)
        total_rows += row_count
        print(f"WROTE {output_path.name}: {row_count} rows", flush=True)

    print(json.dumps({
        "manifestGroups": len(manifest),
        "downloadedGroups": downloaded_groups,
        "skippedCompleteBatches": skipped_batches,
        "rowsAvailable": total_rows,
        "outputDir": str(args.output_dir),
    }, indent=2))


if __name__ == "__main__":
    main()
