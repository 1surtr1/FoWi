#!/usr/bin/env python3
"""Download prior-month Binance Vision klines for higher-timeframe Digash alert references."""
from __future__ import annotations

import argparse
import concurrent.futures
import csv
import hashlib
import json
import subprocess
import tempfile
import zipfile
from pathlib import Path

BASE = "https://data.binance.vision/data"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", default="docs/research/digash-free-breakout-alerts-2026-12-04-13.json")
    parser.add_argument("--data-dir", default="data/historical/binance-um-daily")
    parser.add_argument("--month", default="2026-11")
    parser.add_argument("--workers", type=int, default=5)
    parser.add_argument("--max-time", type=int, default=120)
    args = parser.parse_args()
    if not 1 <= args.workers <= 12:
        raise ValueError("--workers must be between 1 and 12")

    refs = json.loads(Path(args.input).read_text())
    unique: dict[tuple[str, str], dict] = {}
    for ref in refs:
        symbol = ref["market"]["symbol"].upper()
        interval = ref["market"]["interval"]
        if interval not in {"5m", "15m", "30m", "1h", "2h", "4h"}:
            continue
        unique[(symbol, interval)] = {
            "symbol": symbol, "interval": interval,
            "csv": str(Path(args.data_dir) / symbol / interval / f"{symbol}-{interval}-{args.month}.csv"),
        }
    jobs = [v for v in unique.values() if not Path(v["csv"]).exists()]
    print(f"UNIQUE_HIGHER_TF_LANES={len(unique)} ALREADY_PRESENT={len(unique)-len(jobs)} TO_FETCH={len(jobs)} MONTH={args.month}", flush=True)

    def download(item: dict) -> dict:
        symbol, interval = item["symbol"], item["interval"]
        output = Path(item["csv"])
        output.parent.mkdir(parents=True, exist_ok=True)
        filename = f"{symbol}-{interval}-{args.month}.zip"
        url = f"{BASE}/futures/um/monthly/klines/{symbol}/{interval}/{filename}"
        with tempfile.TemporaryDirectory(prefix="fowi-alert-monthly-") as temp:
            archive = Path(temp) / filename
            result = subprocess.run(
                ["curl", "--fail", "--location", "--silent", "--show-error",
                 "--retry", "2", "--max-time", str(args.max_time),
                 url, "--output", str(archive)],
                text=True, capture_output=True,
            )
            if result.returncode:
                return {**item, "status": "unavailable", "url": url, "error": (result.stderr or "").strip()[-400:]}
            if not zipfile.is_zipfile(archive):
                return {**item, "status": "invalid_zip", "url": url}
            with zipfile.ZipFile(archive) as zipped:
                csvs = [x for x in zipped.namelist() if x.lower().endswith(".csv")]
                if len(csvs) != 1:
                    return {**item, "status": "invalid_members", "url": url}
                raw = zipped.read(csvs[0])
            rows = list(csv.reader(raw.decode("utf-8-sig").splitlines()))
            if len(rows) < 2 or not rows[0][0].startswith("open_time") or len(rows[0]) < 11:
                return {**item, "status": "invalid_csv", "url": url}
            numeric = [r for r in rows[1:] if r and r[0].isdigit()]
            if not numeric:
                return {**item, "status": "empty_csv", "url": url}
            digest = hashlib.sha256(raw).hexdigest()
            output.write_bytes(raw)
            return {**item, "status": "downloaded", "url": url, "sha256": digest, "bytes": len(raw), "rows": len(numeric)}

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(download, item): item for item in jobs}
        for future in concurrent.futures.as_completed(futures):
            result = future.result()
            results.append(result)
            print(result["status"].upper(), result["symbol"], result["interval"], result.get("rows", result.get("error", "")), flush=True)
    manifest_path = Path(args.data_dir) / "manifest-digash-monthly-history.json"
    manifest_path.write_text(json.dumps({
        "source": "Binance Vision public USD-M monthly klines",
        "month": args.month,
        "results": sorted(results, key=lambda x: (x["symbol"], x["interval"])),
    }, indent=2) + "\n")
    counts = {}
    for x in results:
        counts[x["status"]] = counts.get(x["status"], 0) + 1
    print("MONTHLY_HISTORY_COMPLETE " + json.dumps({
        "total": len(unique), "downloaded": counts.get("downloaded", 0),
        "unavailable": counts.get("unavailable", 0),
        "otherErrors": len(results) - counts.get("downloaded", 0) - counts.get("unavailable", 0),
        "manifest": str(manifest_path),
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
