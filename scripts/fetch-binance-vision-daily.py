#!/usr/bin/env python3
"""Download one date of Binance Vision daily klines; never calls live exchange APIs."""
from __future__ import annotations

import argparse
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
    parser.add_argument("--symbol", required=True, help="e.g. SOLUSDT")
    parser.add_argument("--interval", required=True, choices=["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1d"])
    parser.add_argument("--date", required=True, help="UTC date YYYY-MM-DD")
    parser.add_argument("--market", choices=["um", "cm", "spot"], default="um")
    parser.add_argument("--data-dir", default=None, help="Override the default data/historical/binance-{market}-daily directory")
    args = parser.parse_args()

    from datetime import date
    parsed_date = date.fromisoformat(args.date)
    if parsed_date.isoformat() != args.date:
        raise ValueError("Date must use YYYY-MM-DD")
    symbol = args.symbol.upper()
    if not symbol.isalnum():
        raise ValueError("Invalid symbol")

    data_dir = Path(args.data_dir) if args.data_dir else Path(f"data/historical/binance-{args.market}-daily")
    root = data_dir / symbol / args.interval
    root.mkdir(parents=True, exist_ok=True)
    csv_name = f"{symbol}-{args.interval}-{args.date}.csv"
    output_csv = root / csv_name
    manifest_path = data_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {"source": "Binance Vision", "market": args.market, "files": []}
    if output_csv.exists():
        print(f"SKIP_EXISTS {output_csv}")
        return 0

    url_prefix = f"{BASE}/spot/daily/klines" if args.market == "spot" else f"{BASE}/futures/{args.market}/daily/klines"
    url = f"{url_prefix}/{symbol}/{args.interval}/{symbol}-{args.interval}-{args.date}.zip"
    with tempfile.TemporaryDirectory(prefix="fowi-bv-daily-") as temp_dir:
        archive = Path(temp_dir) / (csv_name + ".zip")
        result = subprocess.run(
            ["curl", "--fail", "--location", "--silent", "--show-error", "--retry", "2", "--max-time", "120", url, "--output", str(archive)],
            text=True,
        )
        if result.returncode:
            raise RuntimeError(f"Download failed ({result.returncode}): {url}")
        if not zipfile.is_zipfile(archive):
            raise RuntimeError(f"Downloaded file is not a ZIP archive: {url}")
        with zipfile.ZipFile(archive) as zipped:
            csv_members = [name for name in zipped.namelist() if name.lower().endswith(".csv")]
            if len(csv_members) != 1:
                raise RuntimeError(f"Expected one CSV in archive, got {csv_members}")
            raw = zipped.read(csv_members[0])

    decoded = raw.decode("utf-8-sig")
    reader = csv.reader(decoded.splitlines())
    header = next(reader, None)
    if not header or not header[0].startswith("open_time") or len(header) < 11:
        raise RuntimeError("Unexpected Binance Vision kline CSV schema")
    rows = list(reader)
    if not rows or not rows[0][0].isdigit():
        raise RuntimeError("Archive contains no numeric kline rows")
    digest = hashlib.sha256(raw).hexdigest()
    output_csv.write_bytes(raw)
    item = {
        "symbol": symbol, "interval": args.interval, "date": args.date,
        "market": args.market, "url": url, "csv": str(output_csv),
        "sha256": digest, "bytes": len(raw), "rows": len(rows),
    }
    manifest["files"] = [entry for entry in manifest.get("files", []) if entry.get("csv") != str(output_csv)]
    manifest["files"].append(item)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    print("DOWNLOADED " + json.dumps(item))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
