#!/usr/bin/env python3
"""Download and verify monthly Binance Vision klines; never calls live exchange APIs."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import subprocess
import tempfile
import zipfile
from datetime import datetime
from pathlib import Path

BASE = "https://data.binance.vision/data"


def month_range(start: str, end: str) -> list[str]:
    cursor = datetime.strptime(start, "%Y-%m")
    last = datetime.strptime(end, "%Y-%m")
    if last < cursor:
        raise ValueError("--end-month must be on or after --start-month")
    result = []
    while cursor <= last:
        result.append(cursor.strftime("%Y-%m"))
        cursor = datetime(cursor.year + (cursor.month == 12), 1 if cursor.month == 12 else cursor.month + 1, 1)
    if len(result) > 24:
        raise ValueError("Limit one request to at most 24 months")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--symbol", required=True, help="e.g. PIPPINUSDT")
    parser.add_argument("--interval", required=True, choices=["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1d"])
    parser.add_argument("--start-month", required=True, help="YYYY-MM")
    parser.add_argument("--end-month", required=True, help="YYYY-MM")
    parser.add_argument("--market", choices=["um", "cm", "spot"], default="um", help="um=USD-M futures, cm=COIN-M futures, spot=spot")
    parser.add_argument("--data-dir", default=None, help="Override the default data/historical/binance-{market} directory")
    args = parser.parse_args()

    symbol = args.symbol.upper()
    if not symbol.isalnum():
        raise ValueError("Invalid symbol")
    months = month_range(args.start_month, args.end_month)
    data_dir = Path(args.data_dir) if args.data_dir else Path(f"data/historical/binance-{args.market}")
    root = data_dir / symbol / args.interval
    root.mkdir(parents=True, exist_ok=True)
    manifest_path = data_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {"source": "Binance Vision", "market": args.market, "files": []}

    for month in months:
        filename = f"{symbol}-{args.interval}-{month}.zip"
        csv_name = filename[:-4] + ".csv"
        output_csv = root / csv_name
        if output_csv.exists():
            print(f"SKIP_EXISTS {output_csv}")
            continue
        url_prefix = f"{BASE}/spot/monthly/klines" if args.market == "spot" else f"{BASE}/futures/{args.market}/monthly/klines"
        url = f"{url_prefix}/{symbol}/{args.interval}/{filename}"
        with tempfile.TemporaryDirectory(prefix="fowi-bv-") as temp_dir:
            archive = Path(temp_dir) / filename
            result = subprocess.run(
                ["curl", "--fail", "--location", "--silent", "--show-error", "--retry", "2", "--max-time", "180", url, "--output", str(archive)],
                text=True,
            )
            if result.returncode:
                raise RuntimeError(f"Download failed ({result.returncode}): {url}")
            if not zipfile.is_zipfile(archive):
                raise RuntimeError(f"Downloaded file is not a ZIP archive: {url}")
            with zipfile.ZipFile(archive) as zipped:
                csv_members = [name for name in zipped.namelist() if name.lower().endswith(".csv")]
                if len(csv_members) != 1:
                    raise RuntimeError(f"Expected one CSV in {filename}, got {csv_members}")
                raw = zipped.read(csv_members[0])
            first_line = raw.splitlines()[0].decode("utf-8-sig")
            if not first_line.startswith("open_time,"):
                raise RuntimeError(f"Unexpected Binance Vision CSV header: {first_line[:100]}")
            decoded = raw.decode("utf-8-sig")
            rows = csv.reader(decoded.splitlines())
            header = next(rows)
            first = next(rows, None)
            if len(header) < 11 or first is None or not first[0].isdigit():
                raise RuntimeError(f"Malformed klines archive: {filename}")
            digest = hashlib.sha256(raw).hexdigest()
            output_csv.write_bytes(raw)
            item = {
                "symbol": symbol, "interval": args.interval, "month": month,
                "market": args.market, "url": url, "csv": str(output_csv),
                "sha256": digest, "bytes": len(raw), "rows": sum(1 for _ in rows) + 1,
            }
            manifest["files"] = [entry for entry in manifest.get("files", []) if entry.get("csv") != str(output_csv)]
            manifest["files"].append(item)
            manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
            print("DOWNLOADED " + json.dumps(item))

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
