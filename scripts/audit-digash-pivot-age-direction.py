#!/usr/bin/env python3
"""Compare Digash pivot-age selector directions against public alerts.

This is a research audit, not a production detector. It reproduces the local
client-style wick pivot geometry and compares:
  - no age cutoff,
  - pivot age >= 60 minutes,
  - pivot age in (0, 60] minutes.

All level construction uses completed candles strictly before the public post.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from datetime import datetime
from pathlib import Path
from typing import Any

STEP_SECONDS = {"1m": 60, "5m": 300}
EXCLUDED_SYMBOLS = {"BTCUSDT", "ETHUSDT", "SOLUSDT"}
PERIOD = 20
HISTORY_BARS = 400
TOLERANCE_PERCENT = 0.5

DATASETS = [
    (
        "discovery",
        Path("docs/research/digash-free-breakout-alerts-2026-12-04-13.json"),
        Path("data/historical/binance-um-daily"),
    ),
    (
        "earlier-holdout",
        Path("docs/research/digash-free-breakout-holdout-2026-11-25-to-12-04-early.json"),
        Path("data/historical/binance-um-daily"),
    ),
    (
        "telemetr-2026-12-16",
        Path("docs/research/digash-free-breakout-third-holdout-telemetr-2026-12-16.json"),
        Path("data/historical/digash-third-holdout-2026-12-16"),
    ),
]


def parse_time(value: str) -> int:
    return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() * 1000)


def load_candles(root: Path, symbol: str, interval: str) -> list[dict[str, float | int]]:
    directory = root / symbol / interval
    rows: dict[int, dict[str, float | int]] = {}
    for path in sorted(directory.glob(f"{symbol}-{interval}-*.csv")):
        with path.open(newline="", encoding="utf-8") as handle:
            for row in csv.reader(handle):
                if len(row) < 5:
                    continue
                try:
                    ms = int(float(row[0]))
                    opening, high, low, close = map(float, row[1:5])
                except (ValueError, TypeError):
                    continue
                if (
                    opening <= 0
                    or close <= 0
                    or high < max(opening, close)
                    or low > min(opening, close)
                ):
                    continue
                rows[ms // 1000] = {
                    "time": ms // 1000,
                    "open": opening,
                    "high": high,
                    "low": low,
                    "close": close,
                }
    return [rows[key] for key in sorted(rows)]


def visual_pivots(
    candles: list[dict[str, float | int]], published_ms: int
) -> list[dict[str, float | int | str]]:
    """Mirror calculateDigashVisualLevels with 20-bar radius.

    Touch counts are not used as a filter (the configured minimum is zero).
    The 0-hour display age check is retained: floor(age_minutes) must be > 0.
    """
    highs: list[dict[str, float | int | str]] = []
    lows: list[dict[str, float | int | str]] = []

    for index in range(PERIOD, len(candles) - 1):
        current = candles[index]
        left = candles[index - PERIOD:index]
        right = candles[index + 1:index + PERIOD + 1]
        high = float(current["high"])
        low = float(current["low"])

        is_high = all(high >= float(item["high"]) for item in left) and all(
            high >= float(item["high"]) for item in right
        )
        is_low = all(low <= float(item["low"]) for item in left) and all(
            low <= float(item["low"]) for item in right
        )
        later = candles[index + 1:]

        if is_high and not any(float(item["high"]) > high for item in later):
            highs.append({"time": int(current["time"]), "price": high, "side": "resistance"})
        if is_low and not any(float(item["low"]) < low for item in later):
            lows.append({"time": int(current["time"]), "price": low, "side": "support"})

    # The source client reverses the combined highs-then-lows collection and
    # deduplicates exact prices before applying age filters.
    pivots = list(reversed(highs + lows))
    seen: set[str] = set()
    result: list[dict[str, float | int | str]] = []
    for pivot in pivots:
        key = str(pivot["price"])
        if key in seen:
            continue
        seen.add(key)
        age = math.floor((published_ms - int(pivot["time"]) * 1000) / 60_000)
        if age > 0:
            result.append({**pivot, "age_minutes": age})
    return result


def same_side_for_alert(previous_close: float, published: list[float]) -> str:
    low, high = min(published), max(published)
    if previous_close < low:
        return "resistance"
    if previous_close > high:
        return "support"
    return "ambiguous"


def best_pair_error_bps(published: list[float], predicted: list[float]) -> float | None:
    if len(predicted) != 2 or len(published) < 2:
        return None
    best = math.inf
    for first in range(len(published)):
        for second in range(first + 1, len(published)):
            expected = [published[first], published[second]]
            direct = [
                abs(predicted[0] - expected[0]) / expected[0] * 10_000,
                abs(predicted[1] - expected[1]) / expected[1] * 10_000,
            ]
            reverse = [
                abs(predicted[1] - expected[0]) / expected[0] * 10_000,
                abs(predicted[0] - expected[1]) / expected[1] * 10_000,
            ]
            chosen = direct if sum(direct) <= sum(reverse) else reverse
            best = min(best, sum(chosen) / 2)
    return best if math.isfinite(best) else None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path("."))
    args = parser.parse_args()
    root = args.root

    cache: dict[tuple[Path, str, str], list[dict[str, float | int]]] = {}
    totals: dict[str, dict[str, int]] = {
        label: {"eligible": 0, "selected": 0, "match25": 0, "match5": 0}
        for label in ("no-age", "age-ge-60", "age-le-60")
    }
    dataset_totals: dict[str, dict[str, dict[str, int]]] = {}

    for dataset_name, json_path, data_root in DATASETS:
        input_path = root / json_path
        if not input_path.exists():
            print(f"SKIP {dataset_name}: missing {input_path}")
            continue
        alerts = json.loads(input_path.read_text(encoding="utf-8"))
        local = {
            label: {"eligible": 0, "selected": 0, "match25": 0, "match5": 0}
            for label in totals
        }
        skipped = {"unsupported": 0, "stale_or_short": 0, "ambiguous": 0}

        for alert in alerts:
            symbol = alert["market"]["symbol"]
            interval = alert["market"]["interval"]
            if symbol in EXCLUDED_SYMBOLS or interval not in STEP_SECONDS:
                skipped["unsupported"] += 1
                continue

            key = (data_root, symbol, interval)
            if key not in cache:
                cache[key] = load_candles(root / data_root, symbol, interval)
            candles = cache[key]

            published_ms = parse_time(alert["observation"]["firstVisibleAt"])
            step = STEP_SECONDS[interval]
            closed = [
                candle for candle in candles
                if int(candle["time"]) + step <= published_ms // 1000
            ]
            if not closed or len(closed) < HISTORY_BARS:
                skipped["stale_or_short"] += 1
                continue
            data_lag = published_ms // 1000 - (int(closed[-1]["time"]) + step)
            history = closed[-HISTORY_BARS:]
            if data_lag > step + 10 or any(
                int(history[i]["time"]) - int(history[i - 1]["time"]) != step
                for i in range(1, len(history))
            ):
                skipped["stale_or_short"] += 1
                continue

            published = [float(value) for value in alert["observation"]["geometry"]["levels"]]
            if len(published) < 2:
                continue
            previous_close = float(closed[-1]["close"])
            side = same_side_for_alert(previous_close, published)
            if side == "ambiguous":
                skipped["ambiguous"] += 1
                continue

            pivots = visual_pivots(history, published_ms)
            side_pivots = [p for p in pivots if p["side"] == side]
            variants = {
                "no-age": side_pivots,
                "age-ge-60": [p for p in side_pivots if int(p["age_minutes"]) >= 60],
                "age-le-60": [p for p in side_pivots if int(p["age_minutes"]) <= 60],
            }
            for label, candidates in variants.items():
                target = local[label]
                target["eligible"] += 1
                candidates = sorted(
                    candidates,
                    key=lambda item: abs(float(item["price"]) - previous_close),
                )
                if len(candidates) < 2:
                    continue
                selected = [float(candidates[0]["price"]), float(candidates[1]["price"])]
                target["selected"] += 1
                error = best_pair_error_bps(published, selected)
                if error is not None and error <= 25:
                    target["match25"] += 1
                if error is not None and error <= 5:
                    target["match5"] += 1

        dataset_totals[dataset_name] = local
        for label in totals:
            for key, value in local[label].items():
                totals[label][key] += value
        print(f"\n{dataset_name} (skipped={skipped})")
        for label, result in local.items():
            n = result["eligible"]
            print(
                f"  {label:10s} eligible={n:3d} selected={result['selected']:3d} "
                f"match25={result['match25']:3d} ({100*result['match25']/n if n else 0:.1f}%) "
                f"match5={result['match5']:3d} ({100*result['match5']/n if n else 0:.1f}%)"
            )

    print("\nCOMBINED")
    for label, result in totals.items():
        n = result["eligible"]
        print(
            f"  {label:10s} eligible={n:3d} selected={result['selected']:3d} "
            f"match25={result['match25']:3d} ({100*result['match25']/n if n else 0:.1f}%) "
            f"match5={result['match5']:3d} ({100*result['match5']/n if n else 0:.1f}%)"
        )


if __name__ == "__main__":
    main()
