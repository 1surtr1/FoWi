#!/usr/bin/env python3
"""Stage-order analysis for public Digash level-break alerts and historical Binance candles."""
from __future__ import annotations

import csv
import datetime as dt
import json
from pathlib import Path
from statistics import median

ROOT = Path("data/historical/binance-um-daily")
INPUTS = [
    ("discovery", Path("docs/research/digash-free-breakout-alerts-2026-12-04-13.json")),
    ("holdout", Path("docs/research/digash-free-breakout-holdout-2026-11-25-to-12-04-early.json")),
]
SECONDS = {"1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,"1h":3600,"2h":7200,"4h":14400}
HORIZONS = {"15m":900,"1h":3600,"4h":14400,"24h":86400}


def read_candles(symbol: str, interval: str, cache: dict) -> list[dict]:
    key = (symbol, interval)
    if key in cache:
        return cache[key]
    result = []
    directory = ROOT / symbol / interval
    for filename in sorted(directory.glob(f"{symbol}-{interval}-*.csv")):
        with filename.open(newline="") as handle:
            reader = csv.reader(handle)
            next(reader, None)
            for row in reader:
                if not row or not row[0].isdigit():
                    continue
                try:
                    candle = {
                        "time": int(row[0]),
                        "open": float(row[1]),
                        "high": float(row[2]),
                        "low": float(row[3]),
                        "close": float(row[4]),
                    }
                except (ValueError, IndexError):
                    continue
                if candle["high"] >= max(candle["open"], candle["close"]) and candle["low"] <= min(candle["open"], candle["close"]):
                    result.append(candle)
    result.sort(key=lambda x: x["time"])
    deduped = []
    for candle in result:
        if not deduped or candle["time"] != deduped[-1]["time"]:
            deduped.append(candle)
    cache[key] = deduped
    return deduped


def is_beyond(value: float, level: float, side: str) -> bool:
    return value >= level if side == "resistance" else value <= level


def wick_touches(candle: dict, level: float, side: str) -> bool:
    return candle["high"] >= level if side == "resistance" else candle["low"] <= level


def inside_band(close: float, near: float, far: float) -> bool:
    return min(near, far) < close < max(near, far)


def original_side(close: float, near: float, side: str) -> bool:
    return close < near if side == "resistance" else close > near


def summarize_window(window: list[dict], step_ms: int, post_ms: int, side: str, near: float, far: float) -> dict:
    near_i = next((i for i, c in enumerate(window) if wick_touches(c, near, side)), None)
    far_i = next((i for i, c in enumerate(window) if wick_touches(c, far, side)), None)
    near_close_i = next((i for i, c in enumerate(window) if is_beyond(c["close"], near, side)), None)
    far_close_i = next((i for i, c in enumerate(window) if is_beyond(c["close"], far, side)), None)

    two_close_i = next((
        i for i in range(len(window) - 1)
        if is_beyond(window[i]["close"], far, side)
        and is_beyond(window[i + 1]["close"], far, side)
    ), None)
    three_close_i = next((
        i for i in range(len(window) - 2)
        if all(is_beyond(window[i + offset]["close"], far, side) for offset in range(3))
    ), None)

    near_reject_i = near_i if near_i is not None and original_side(window[near_i]["close"], near, side) else None
    far_wick_reject_i = far_i if far_i is not None and not is_beyond(window[far_i]["close"], far, side) else None

    reclaim_inside_i = None
    reclaim_original_i = None
    reclaim_inside_after_two_i = None
    reclaim_original_after_two_i = None
    if far_close_i is not None:
        for i in range(far_close_i + 1, len(window)):
            close = window[i]["close"]
            if reclaim_inside_i is None and inside_band(close, near, far):
                reclaim_inside_i = i
            if reclaim_original_i is None and original_side(close, near, side):
                reclaim_original_i = i
    if two_close_i is not None:
        after_confirm = two_close_i + 2
        for i in range(after_confirm, len(window)):
            close = window[i]["close"]
            if reclaim_inside_after_two_i is None and inside_band(close, near, far):
                reclaim_inside_after_two_i = i
            if reclaim_original_after_two_i is None and original_side(close, near, side):
                reclaim_original_after_two_i = i

    first_return_after_two = None
    if two_close_i is not None:
        for i in range(two_close_i + 2, len(window)):
            if not is_beyond(window[i]["close"], far, side):
                first_return_after_two = i
                break
    if first_return_after_two is None:
        acceptance_return = "held_beyond"
    elif inside_band(window[first_return_after_two]["close"], near, far):
        acceptance_return = "retest_inside"
    elif original_side(window[first_return_after_two]["close"], near, side):
        acceptance_return = "failed_to_original_side"
    else:
        acceptance_return = "boundary_or_unclear"

    last_close = window[-1]["close"]
    if is_beyond(last_close, far, side):
        terminal = "beyond_far"
    elif inside_band(last_close, near, far):
        terminal = "inside_range"
    else:
        terminal = "before_near"

    def minutes(index: int | None) -> float | None:
        if index is None:
            return None
        return round((window[index]["time"] + step_ms - post_ms) / 60_000, 2)

    return {
        "complete": True,
        "bars": len(window),
        "nearTouched": near_i is not None,
        "farTouched": far_i is not None,
        "nearClosedBeyond": near_close_i is not None,
        "farClosedBeyond": far_close_i is not None,
        "twoConsecutiveFarCloses": two_close_i is not None,
        "threeConsecutiveFarCloses": three_close_i is not None,
        "nearWickRejectedToOriginalSide": near_reject_i is not None,
        "farWickTouchedButClosedBack": far_wick_reject_i is not None,
        "reclaimedInsideAfterOneFarClose": reclaim_inside_i is not None,
        "reclaimedOriginalSideAfterOneFarClose": reclaim_original_i is not None,
        "reclaimedInsideAfterTwoFarCloses": reclaim_inside_after_two_i is not None,
        "reclaimedOriginalSideAfterTwoFarCloses": reclaim_original_after_two_i is not None,
        "firstReturnAfterTwoCloseAcceptance": acceptance_return if two_close_i is not None else "not_accepted",
        "terminalState": terminal,
        "minutesToNearTouch": minutes(near_i),
        "minutesToFarTouch": minutes(far_i),
        "minutesToFirstFarClose": minutes(far_close_i),
        "minutesToTwoFarCloses": minutes(two_close_i + 1 if two_close_i is not None else None),
    }


def analyze_event(ref: dict, sample: str, cache: dict) -> dict:
    market = ref["market"]
    symbol = market["symbol"]
    interval = market["interval"]
    post = ref["observation"]["firstVisibleAt"]
    post_ms = int(dt.datetime.fromisoformat(post.replace("Z", "+00:00")).timestamp() * 1000)
    levels = sorted(float(x) for x in ref["observation"]["geometry"]["levels"])
    row = {
        "sample": sample,
        "postId": ref["observation"]["geometry"]["telegramPostId"],
        "postUrl": ref["source"]["url"],
        "publishedAt": post,
        "symbol": symbol,
        "interval": interval,
        "levels": levels,
        "historyAvailable": False,
        "side": "unknown",
        "previousClose": None,
        "nearLevel": None,
        "farLevel": None,
        "horizons": {},
        "notes": [],
    }
    if interval not in SECONDS or len(levels) < 2:
        row["notes"].append("Unsupported timeframe or fewer than two levels.")
        return row

    candles = read_candles(symbol, interval, cache)
    step_ms = SECONDS[interval] * 1000
    previous = [c for c in candles if c["time"] + step_ms <= post_ms]
    if not previous:
        row["notes"].append("No completed candle before Telegram publication.")
        return row

    last_closed = previous[-1]
    row["previousClose"] = last_closed["close"]
    if last_closed["close"] < levels[0]:
        side = "resistance"
        near, far = levels[0], levels[-1]
    elif last_closed["close"] > levels[-1]:
        side = "support"
        near, far = levels[-1], levels[0]
    else:
        side = "ambiguous"
        near, far = None, None
    row["side"] = side
    if side == "ambiguous":
        row["notes"].append("Previous completed close was within the published level range.")
        return row

    row["nearLevel"] = near
    row["farLevel"] = far

    first_full_bar = ((post_ms + step_ms - 1) // step_ms) * step_ms
    future = [c for c in candles if c["time"] >= first_full_bar]
    row["historyAvailable"] = bool(future)
    if not future:
        row["notes"].append("No fully post-publication candle exists.")
        return row

    row["dataThrough"] = dt.datetime.fromtimestamp((future[-1]["time"] + step_ms) / 1000, dt.timezone.utc).isoformat()
    for label, horizon_seconds in HORIZONS.items():
        end_ms = first_full_bar + horizon_seconds * 1000
        expected_times = list(range(first_full_bar, end_ms, step_ms))
        by_time = {c["time"]: c for c in future if c["time"] < end_ms}
        if len(expected_times) != len(by_time) or any(t not in by_time for t in expected_times):
            row["horizons"][label] = {"complete": False}
            continue
        window = [by_time[t] for t in expected_times]
        row["horizons"][label] = summarize_window(window, step_ms, post_ms, side, near, far)
    return row


def summarize(rows: list[dict], sample: str, interval: str, horizon: str) -> dict:
    selected = [
        x for x in rows
        if x["sample"] == sample and x["interval"] == interval and x["side"] in {"resistance", "support"}
    ]
    complete = [x["horizons"].get(horizon, {}) for x in selected if x["horizons"].get(horizon, {}).get("complete")]
    n = len(complete)
    keys = [
        "nearTouched", "farTouched", "farClosedBeyond", "twoConsecutiveFarCloses",
        "threeConsecutiveFarCloses", "nearWickRejectedToOriginalSide", "farWickTouchedButClosedBack",
        "reclaimedInsideAfterOneFarClose", "reclaimedOriginalSideAfterOneFarClose",
        "reclaimedInsideAfterTwoFarCloses", "reclaimedOriginalSideAfterTwoFarCloses",
    ]
    out = {"sample": sample, "interval": interval, "horizon": horizon, "eligible": len(selected), "complete": n}
    for key in keys:
        count = sum(bool(x.get(key)) for x in complete)
        out[key] = count
        out[key + "Pct"] = round(count / n * 100, 1) if n else None
    times = [x["minutesToNearTouch"] for x in complete if x.get("minutesToNearTouch") is not None]
    out["expiredCandidateNoNearTouch"] = n - out["nearTouched"]
    out["firstReturnAfterTwoCloseAcceptance"] = {
        state: sum(x.get("firstReturnAfterTwoCloseAcceptance") == state for x in complete)
        for state in ("held_beyond", "retest_inside", "failed_to_original_side", "boundary_or_unclear")
    }
    out["medianMinutesToNearTouch"] = round(median(times), 2) if times else None
    return out


def main() -> None:
    cache: dict = {}
    events = []
    for sample, filename in INPUTS:
        for ref in json.loads(filename.read_text()):
            events.append(analyze_event(ref, sample, cache))

    summaries = [
        summarize(events, sample, interval, horizon)
        for sample in ("discovery", "holdout")
        for interval in ("1m", "5m", "15m", "1h")
        for horizon in HORIZONS
    ]
    report = {
        "createdAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "source": "Public Digash_Formations alert posts + Binance Vision historical USD-M klines",
        "totalAlerts": len(events),
        "historyAvailable": sum(x["historyAvailable"] for x in events),
        "limitations": [
            "Telegram publication time is only the first public observation, not the exact internal detector trigger time.",
            "The public alert is a pre-breakout setup. Touch/cross/close states below are observed after posting.",
            "A first level wick touch is not equivalent to a completed breakout. The report keeps wick, one-close, two-close and three-close events separate.",
            "A return inside the two-level band after a close beyond the far level is labelled a reclaim, not automatically a failure. A full return to the original side of the near level is reported separately.",
            "Horizon counts require a complete continuous set of candles from the first fully post-publication bar through the entire horizon.",
            "The two-close and three-close states are analysis proxies. Public Digash material describes impulse entries at the first-level crossing; it does not establish a private close-confirmation requirement.",
        ],
        "summaries": summaries,
        "events": events,
    }

    base = Path("docs/research/digash-public-breakout-lifecycle-v2-2026-12-14")
    base.parent.mkdir(parents=True, exist_ok=True)
    (Path(str(base) + ".json")).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    lines = [
        "# Digash public level-break alert lifecycle — ordered states",
        "",
        f"- Alerts in source sets: {len(events)}; post-publication history available: {report['historyAvailable']}.",
        "",
        "## Measurement caveats",
        "",
        *["- " + item for item in report["limitations"]],
        "",
        "| Sample | TF | Horizon | Complete | Near wick | Far wick | Far close | 2 far closes | 3 far closes | Near wick reject | Far wick/reject | Reclaim inside after close | Full reclaim to original side | Reclaim after 2 closes | Full reclaim after 2 closes | Median min to near |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for item in summaries:
        lines.append(
            f"| {item['sample']} | {item['interval']} | {item['horizon']} | {item['complete']}/{item['eligible']} | "
            f"{item['nearTouched']} | {item['farTouched']} | {item['farClosedBeyond']} | "
            f"{item['twoConsecutiveFarCloses']} | {item['threeConsecutiveFarCloses']} | "
            f"{item['nearWickRejectedToOriginalSide']} | {item['farWickTouchedButClosedBack']} | "
            f"{item['reclaimedInsideAfterOneFarClose']} | {item['reclaimedOriginalSideAfterOneFarClose']} | "
            f"{item['reclaimedInsideAfterTwoFarCloses']} | {item['reclaimedOriginalSideAfterTwoFarCloses']} | "
            f"{item['medianMinutesToNearTouch'] if item['medianMinutesToNearTouch'] is not None else '—'} |"
        )
    lines += [
        "",
        "## First return after two consecutive far-level closes",
        "",
        "A move back into the band is kept separate from a full return to the original side. Events below are counted only when a two-close acceptance occurred within the measured horizon.",
        "",
        "| Sample | TF | Horizon | Accepted | Held beyond | Retest inside band | Failed to original side | Boundary / unclear | No near touch by horizon |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for item in summaries:
        first_return = item["firstReturnAfterTwoCloseAcceptance"]
        accepted = sum(first_return.values())
        if item["interval"] not in ("1m", "5m") or item["horizon"] not in ("1h", "24h"):
            continue
        lines.append(
            f"| {item['sample']} | {item['interval']} | {item['horizon']} | {accepted} | "
            f"{first_return['held_beyond']} | {first_return['retest_inside']} | "
            f"{first_return['failed_to_original_side']} | {first_return['boundary_or_unclear']} | "
            f"{item['expiredCandidateNoNearTouch']} |"
        )
    lines += [
        "",
        "## State meaning",
        "",
        "- watch: the published setup exists; price has not yet traded through the nearest boundary.",
        "- triggered: the nearest published boundary is first crossed intrabar. The public Digash teaching material says impulse entries are taken at the first-level crossing, not after waiting for all levels to be crossed.",
        "- progressing: price has traded through additional published levels. This is a cascade/progress marker, not a close-confirmation requirement.",
        "- accepted: a research-only stronger condition: two consecutive candles close beyond the outermost published boundary.",
        "- retest/reclaim: after an outer-level close, price closes back inside the band. This alone is not a full failure and can represent a pullback/retest.",
        "- failed candidate: the first return after a two-close acceptance closes back on the original side of the nearest boundary. A same-candle wick through the nearest boundary that closes back to the original side is a separate rejection/level-poke candidate.",
        "- expired: the setup did not reach its first boundary during an explicitly configured TTL. Public material reviewed here does not establish a universal alert TTL; do not expire automatically without a configured policy.",
        "",
        "## Reproducible outputs",
        "",
        "- Raw per-event state observations are in the adjacent JSON file.",
        "- Earlier first-pass lifecycle counts are retained in digash-public-breakout-lifecycle-2026-12-14.md for comparison.",
        "",
    ]
    (Path(str(base) + ".md")).write_text("\n".join(lines), encoding="utf-8")
    print("DIGASH_LIFECYCLE_V2_COMPLETE " + json.dumps({
        "alerts": len(events),
        "withHistory": report["historyAvailable"],
        "summaryRows": len(summaries),
        "markdown": str(Path(str(base) + ".md")),
        "json": str(Path(str(base) + ".json")),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
