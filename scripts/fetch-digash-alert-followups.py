#!/usr/bin/env python3
"""Download next-day public Binance Vision archives for Digash alert lifecycle observation."""
from __future__ import annotations

import argparse
import concurrent.futures
import csv
import datetime as dt
import hashlib
import json
import subprocess
import tempfile
import zipfile
from pathlib import Path

BASE = "https://data.binance.vision/data"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", nargs="+", default=[
        "docs/research/digash-free-breakout-alerts-2026-12-04-13.json",
        "docs/research/digash-free-breakout-holdout-2026-11-25-to-12-04-early.json",
    ])
    parser.add_argument("--data-dir", default="data/historical/binance-um-daily")
    parser.add_argument("--workers", type=int, default=5)
    parser.add_argument("--max-time", type=int, default=90)
    args = parser.parse_args()
    if not 1 <= args.workers <= 12:
        raise ValueError("--workers must be between 1 and 12")

    refs = []
    for filename in args.inputs:
        refs.extend(json.loads(Path(filename).read_text()))
    unique: dict[tuple[str, str, str], dict] = {}
    for ref in refs:
        symbol = ref["market"]["symbol"].upper()
        interval = ref["market"]["interval"]
        if interval == "1d":
            continue
        next_day = dt.date.fromisoformat(ref["observation"]["firstVisibleAt"][:10]) + dt.timedelta(days=1)
        key = (symbol, interval, next_day.isoformat())
        unique[key] = {
            "symbol": symbol, "interval": interval, "date": next_day.isoformat(),
            "csv": str(Path(args.data_dir) / symbol / interval / f"{symbol}-{interval}-{next_day.isoformat()}.csv"),
        }
    jobs = [v for v in unique.values() if not Path(v["csv"]).exists()]
    print(f"UNIQUE_NEXT_DAY_ARCHIVES={len(unique)} ALREADY_PRESENT={len(unique)-len(jobs)} TO_FETCH={len(jobs)}", flush=True)

    def download(item: dict) -> dict:
        symbol, interval, date = item["symbol"], item["interval"], item["date"]
        output = Path(item["csv"])
        output.parent.mkdir(parents=True, exist_ok=True)
        filename = f"{symbol}-{interval}-{date}.zip"
        url = f"{BASE}/futures/um/daily/klines/{symbol}/{interval}/{filename}"
        with tempfile.TemporaryDirectory(prefix="fowi-alert-followup-") as temp:
            archive = Path(temp) / filename
            result = subprocess.run(
                ["curl", "--fail", "--location", "--silent", "--show-error",
                 "--retry", "1", "--max-time", str(args.max_time),
                 url, "--output", str(archive)],
                text=True, capture_output=True,
            )
            if result.returncode:
                return {**item, "status": "unavailable", "url": url, "error": (result.stderr or "").strip()[-300:]}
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
            output.write_bytes(raw)
            return {**item, "status": "downloaded", "url": url,
                    "sha256": hashlib.sha256(raw).hexdigest(),
                    "bytes": len(raw), "rows": len(numeric)}

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(download, item): item for item in jobs}
        for future in concurrent.futures.as_completed(futures):
            result = future.result()
            results.append(result)
            if result["status"] != "downloaded":
                print(result["status"].upper(), result["symbol"], result["interval"], result["date"], result.get("error", ""), flush=True)

    manifest_path = Path(args.data_dir) / "manifest-digash-alert-followups.json"
    manifest_path.write_text(json.dumps({
        "source": "Binance Vision public USD-M daily klines",
        "purpose": "Next-day candle coverage for alert lifecycle analysis",
        "inputs": args.inputs,
        "results": sorted(results, key=lambda x: (x["date"], x["symbol"], x["interval"])),
    }, indent=2) + "\n")
    counts = {}
    for item in results:
        counts[item["status"]] = counts.get(item["status"], 0) + 1
    print("FOLLOWUP_ARCHIVES_COMPLETE " + json.dumps({
        "required": len(unique), "alreadyPresent": len(unique) - len(jobs),
        "downloaded": counts.get("downloaded", 0), "unavailable": counts.get("unavailable", 0),
        "otherErrors": len(results) - counts.get("downloaded", 0) - counts.get("unavailable", 0),
        "manifest": str(manifest_path),
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
