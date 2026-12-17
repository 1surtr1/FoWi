#!/usr/bin/env python3
"""Extended exact-time Digash LevelBreak trigger audit."""
from __future__ import annotations
import argparse, csv, json, math, statistics
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path


def ms(value):
    return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() * 1000)


def read_csv(path):
    with Path(path).open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def atr_wilder(rows, period=14):
    if len(rows) < period + 1:
        return None
    tr, prev = [], None
    for r in rows:
        h, l, c = float(r["high"]), float(r["low"]), float(r["close"])
        p = c if prev is None else prev
        tr.append(max(h-l, abs(h-p), abs(l-p)))
        prev = c
    value = sum(tr[:period]) / period
    for x in tr[period:]:
        value = (value * (period - 1) + x) / period
    return value if value > 0 else None


def cross(price, level, side):
    return price >= level if side == "resistance" else price <= level if side == "support" else False


def signed_distance(price, level, side):
    return level - price if side == "resistance" else price - level


def med(values):
    return statistics.median(values) if values else None


def fmt(value, digits=2):
    if value is None:
        return "—"
    return f"{value:.{digits}f}" if isinstance(value, float) else str(value)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", type=Path, required=True)
    ap.add_argument("--output-json", type=Path, required=True)
    ap.add_argument("--output-md", type=Path, required=True)
    args = ap.parse_args()
    source = json.loads(args.input.read_text(encoding="utf-8"))
    events = []

    for alert in source["alerts"]:
        symbol = alert["market"]["symbol"]
        interval = alert["market"]["interval"]
        geom = alert["observation"]["geometry"]
        post_id = geom["telegramPostId"]
        post_ms = ms(alert["observation"]["firstVisibleAt"])
        levels = sorted(float(v) for v in geom["levels"])
        lo, hi = levels[0], levels[-1]

        klines = sorted(read_csv(alert["evidence"]["ohlcvFile"]), key=lambda r: int(r["open_time"]))
        closed = [r for r in klines if int(r["close_time"]) < post_ms]
        if len(closed) < 400:
            raise RuntimeError(f"{symbol} post {post_id}: only {len(closed)} completed bars")
        prev = closed[-1]
        prev_close = float(prev["close"])
        side = "resistance" if prev_close < lo else "support" if prev_close > hi else "ambiguous"
        near = lo if side == "resistance" else hi if side == "support" else None
        far = hi if side == "resistance" else lo if side == "support" else None

        trades = sorted(read_csv(alert["evidence"]["aggTradesFile"]), key=lambda r: int(r["transact_time"]))
        pre = [r for r in trades if int(r["transact_time"]) < post_ms]
        same = [r for r in trades if post_ms <= int(r["transact_time"]) < post_ms + 1000]
        post = [r for r in trades if int(r["transact_time"]) >= post_ms + 1000]
        last = pre[-1] if pre else None
        last_price = float(last["price"]) if last else prev_close
        last_ts = int(last["transact_time"]) if last else None

        def hits(rows, level):
            return [r for r in rows if level is not None and cross(float(r["price"]), level, side)]

        pre_near, pre_far = hits(pre, near), hits(pre, far)
        same_near, same_far = hits(same, near), hits(same, far)
        post_near, post_far = hits(post, near), hits(post, far)
        atr = atr_wilder(closed)
        last_dist = signed_distance(last_price, near, side) if near is not None else None
        last_bps = last_dist / near * 10000 if near and last_dist is not None else None
        last_atr = last_dist / atr if atr and last_dist is not None else None
        pre_dists = [signed_distance(float(r["price"]), near, side) for r in pre] if near is not None else []
        min_pre_dist = min(pre_dists) if pre_dists else None
        min_pre_bps = min_pre_dist / near * 10000 if near and min_pre_dist is not None else None
        min_pre_atr = min_pre_dist / atr if atr and min_pre_dist is not None else None

        def close_beyond(row, level):
            close = float(row["close"])
            return close >= level if side == "resistance" else close <= level

        def streak(level):
            if side == "ambiguous" or level is None:
                return 0
            n = 0
            for row in reversed(closed):
                if close_beyond(row, level):
                    n += 1
                else:
                    break
            return n

        near_streak, far_streak = streak(near), streak(far)
        far_any20 = any(close_beyond(r, far) for r in closed[-20:]) if far is not None else False

        step_seconds = {"1m": 60, "5m": 300, "15m": 900, "1h": 3600}
        if interval in step_seconds:
            hour_bars = max(1, 3600 // step_seconds[interval])
            prior_hour = closed[-hour_bars:]
            def wick_hit(row, level):
                if level is None:
                    return False
                return float(row["high"]) >= level if side == "resistance" else float(row["low"]) <= level
            pre_hour_near_wick = any(wick_hit(r, near) for r in prior_hour)
            pre_hour_far_wick = any(wick_hit(r, far) for r in prior_hour)
            pre_hour_resolution = interval
        else:
            pre_hour_near_wick = None
            pre_hour_far_wick = None
            pre_hour_resolution = "unavailable"
        buy_notional = sum(float(r["price"])*float(r["quantity"]) for r in pre if r["is_buyer_maker"].lower() == "false")
        sell_notional = sum(float(r["price"])*float(r["quantity"]) for r in pre if r["is_buyer_maker"].lower() == "true")
        total_flow = buy_notional + sell_notional
        delta = (buy_notional - sell_notional) / total_flow if total_flow else None
        qv = [float(r.get("quote_volume") or 0) for r in closed[-21:]]
        previous_qv = qv[-1] if qv else 0
        base_qv = statistics.median(qv[:-1]) if len(qv) > 1 else 0
        rvol = previous_qv / base_qv if base_qv > 0 else None

        day = datetime.fromisoformat(alert["observation"]["firstVisibleAt"].replace("Z", "+00:00")).strftime("%Y-%m-%d")
        events.append({
            "postId": post_id, "url": alert["source"]["url"], "publishedAt": alert["observation"]["firstVisibleAt"],
            "symbol": symbol, "interval": interval, "dayUtc": day, "levels": levels, "side": side,
            "previousClose": prev_close, "previousBarCloseTime": int(prev["close_time"]),
            "lastPreTradePrice": last_price, "lastPreTradeTimeMs": last_ts,
            "lastPreTradeAgeMs": post_ms - last_ts if last_ts is not None else None,
            "nearLevel": near, "farLevel": far, "atr14": atr,
            "lastTradeSignedDistanceBps": last_bps, "lastTradeSignedDistanceAtr": last_atr,
            "minimumPreTradeSignedDistanceBps": min_pre_bps, "minimumPreTradeSignedDistanceAtr": min_pre_atr,
            "preNearCross": bool(pre_near), "preFarCross": bool(pre_far),
            "secondsSinceLastPreNearCross": (post_ms - int(pre_near[-1]["transact_time"])) / 1000 if pre_near else None,
            "secondsSinceLastPreFarCross": (post_ms - int(pre_far[-1]["transact_time"])) / 1000 if pre_far else None,
            "sameSecondNearCross": bool(same_near), "sameSecondFarCross": bool(same_far),
            "sameSecondTradeCount": len(same),
            "postNearCrossWithin5m": bool(post_near), "postFarCrossWithin5m": bool(post_far),
            "secondsToFirstPostNearCross": (int(post_near[0]["transact_time"]) - post_ms) / 1000 if post_near else None,
            "secondsToFirstPostFarCross": (int(post_far[0]["transact_time"]) - post_ms) / 1000 if post_far else None,
            "preTradeCount": len(pre), "postTradeCount": len(post),
            "preBuyerAggressorNotional": buy_notional, "preSellerAggressorNotional": sell_notional,
            "preAggressorDeltaRatio": delta, "previousClosedQuoteVolume": previous_qv, "previousClosedRVOL20": rvol,
            "nearCloseStreak": near_streak, "farCloseStreak": far_streak, "farCloseAny20": far_any20,
            "preHourNearWick": pre_hour_near_wick, "preHourFarWick": pre_hour_far_wick,
            "preHourWickResolution": pre_hour_resolution,
            "archiveChecksumVerified": bool(alert["evidence"].get("aggTradesChecksumVerified")),
            "tradeSource": "Vision" if alert["evidence"].get("aggTradesChecksumVerified") else "REST"
        })

    events.sort(key=lambda r: r["publishedAt"])
    symbol_days = defaultdict(list)
    for r in events:
        symbol_days[(r["symbol"], r["dayUtc"])].append(r)
    first_per_group = [sorted(v, key=lambda x: x["publishedAt"])[0] for v in symbol_days.values()]

    def rows_valid(rows):
        return [r for r in rows if r["side"] != "ambiguous"]

    def ratio(rows, key):
        rows = rows_valid(rows)
        n = len(rows)
        k = sum(bool(x[key]) for x in rows)
        return {"hits": k, "n": n, "percent": round(100*k/n, 2) if n else None}

    def values(rows, key):
        return [float(r[key]) for r in rows if r[key] is not None and math.isfinite(float(r[key]))]

    def threshold_table(rows, key, thresholds=(0.5, 1.0, 1.5, 2.0, 2.5, 3.0)):
        v = values(rows_valid(rows), key)
        return {
            str(t): {"hits": sum(x <= t for x in v), "n": len(v),
                     "percent": round(100 * sum(x <= t for x in v) / len(v), 2) if v else None}
            for t in thresholds
        }

    def summary(rows):
        valid = rows_valid(rows)
        n = len(valid)
        return {
            "events": len(rows), "nonAmbiguous": n,
            "preNearCross": ratio(rows, "preNearCross"),
            "preFarCross": ratio(rows, "preFarCross"),
            "sameSecondNearCross": ratio(rows, "sameSecondNearCross"),
            "postNearCross5m": ratio(rows, "postNearCrossWithin5m"),
            "postFarCross5m": ratio(rows, "postFarCrossWithin5m"),
            "farCloseAny20": ratio(rows, "farCloseAny20"),
            "farClose2Plus": {"hits": sum(r["farCloseStreak"] >= 2 for r in valid), "n": n},
            "preHourNearWick": {"hits": sum(r["preHourNearWick"] is True for r in valid), "n": sum(r["preHourNearWick"] is not None for r in valid)},
            "preHourFarWick": {"hits": sum(r["preHourFarWick"] is True for r in valid), "n": sum(r["preHourFarWick"] is not None for r in valid)},
            "medianLastDistanceAtr": med(values(valid, "lastTradeSignedDistanceAtr")),
            "lastDistanceAtrThresholds": threshold_table(valid, "lastTradeSignedDistanceAtr"),
            "medianMinPreDistanceAtr": med(values(valid, "minimumPreTradeSignedDistanceAtr")),
            "minimumPreDistanceAtrThresholds": threshold_table(
                [r for r in valid if not r["preNearCross"]], "minimumPreTradeSignedDistanceAtr"
            ),
            "medianSecondsSincePreNearCross": med(values(rows, "secondsSinceLastPreNearCross")),
            "medianSecondsToPostNearCross": med(values(rows, "secondsToFirstPostNearCross")),
            "medianPreAggressorDelta": med(values(valid, "preAggressorDeltaRatio")),
        }

    by_tf = {tf: summary([r for r in events if r["interval"] == tf]) for tf in sorted(set(r["interval"] for r in events))}
    vision = [r for r in events if r["tradeSource"] == "Vision"]
    rest = [r for r in events if r["tradeSource"] == "REST"]
    result_summary = {
        "signals": len(events),
        "utcStart": events[0]["publishedAt"] if events else None,
        "utcEnd": events[-1]["publishedAt"] if events else None,
        "uniqueSymbols": len(set(r["symbol"] for r in events)),
        "uniqueSymbolDays": len(symbol_days),
        "repeatSymbolDays": sum(len(v) > 1 for v in symbol_days.values()),
        "extraRepeatPosts": len(events) - len(symbol_days),
        "timeframeCounts": dict(Counter(r["interval"] for r in events)),
        "sideCounts": dict(Counter(r["side"] for r in events)),
        "verifiedVisionEvents": len(vision), "restEvents": len(rest),
        "all": summary(events),
        "firstPerSymbolDay": summary(first_per_group),
        "byTimeframe": by_tf,
        "byTradeSource": {"Vision": summary(vision), "REST": summary(rest)},
        "limitations": [
            "Telegram timestamps are exact to the second, not millisecond. aggTrades within the same second are ambiguous.",
            "aggTrades are only available in a +/-5-minute event window in this pass.",
            "The public Telegram timestamp is not known to equal the private backend candidate/trigger timestamp.",
            "Repeated same-symbol same-day posts are dependent; a first-per-symbol-day sensitivity summary is included.",
            "Without negative control situations where no alert was emitted, the exact trigger threshold and detector precision cannot be identified."
        ]
    }
    args.output_json.parent.mkdir(parents=True, exist_ok=True)
    args.output_json.write_text(json.dumps({"capturedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"), "sourceDataset": str(args.input), "summary": result_summary, "events": events}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def pct(d):
        return f"{d['hits']}/{d['n']} ({d['percent']}%)" if d["n"] else "—"
    lines = [
        "# Digash LevelBreak trigger timing audit — 307 exact Telegram posts", "",
        f"- Events: **{len(events)}**; symbols: **{result_summary['uniqueSymbols']}**; symbol-days: **{len(symbol_days)}**.",
        f"- Exact public UTC timestamps: {result_summary['utcStart']} — {result_summary['utcEnd']}.",
        "- 400 completed candles before each publication are available for the signal timeframe.",
        f"- aggTrades: {len(vision)} archive/checksum-verified events + {len(rest)} REST recent events.",
        f"- Repeats: {result_summary['repeatSymbolDays']} symbol-days contain multiple posts; {result_summary['extraRepeatPosts']} posts are beyond the first in each symbol-day.",
        "",
        "## Data provenance", "",
        "- Telegram post IDs and exact publication seconds were captured from the public Telegram web preview at https://t.me/s/Digash_Formations, using the message data-post ID and time datetime attribute. No Telegram login or private account session was used.",
        "- Binance USD-M klines provide 400 completed candles before each public post for the signal timeframe.",
        "- 301 event trade windows were extracted from official Binance Vision daily aggTrades archives after validating each ZIP against its published SHA-256 checksum. Six newest events were collected through the public Binance USD-M REST aggTrades endpoint because their daily archives were not yet available.",
        "- Large raw CSVs and HTML snapshots are local research data and are not committed.",
        "",
        "## Trigger evidence (non-ambiguous side cases only)", "",
        f"- Strict trade through nearest level before post, in preceding five-minute window: **{pct(result_summary['all']['preNearCross'])}**.",
        f"- Strict trade through far level before post: **{pct(result_summary['all']['preFarCross'])}**.",
        f"- Nearest-level trade in publication's same second (ambiguous order): **{pct(result_summary['all']['sameSecondNearCross'])}**.",
        f"- First nearest-level trade after post, within five minutes: **{pct(result_summary['all']['postNearCross5m'])}**.",
        f"- First far-level trade after post, within five minutes: **{pct(result_summary['all']['postFarCross5m'])}**.",
        f"- A completed candle already closed beyond far level in the preceding 20 bars: **{pct(result_summary['all']['farCloseAny20'])}**.",
        f"- Near-level wick touched within the preceding 60 minutes (1m/5m/15m/1h signal-timeframe candles): **{result_summary['all']['preHourNearWick']['hits']}/{result_summary['all']['preHourNearWick']['n']}**.",
        f"- Far-level wick touched in the preceding 60 minutes at available resolution: **{result_summary['all']['preHourFarWick']['hits']}/{result_summary['all']['preHourFarWick']['n']}**.",
        f"- Two or more consecutive completed closes beyond far level immediately before post: **{result_summary['all']['farClose2Plus']['hits']}/{result_summary['all']['farClose2Plus']['n']}**.",
        "",
        "## Distance and activity", "",
        f"- Median signed distance of last trade to nearest boundary: **{fmt(result_summary['all']['medianLastDistanceAtr'])} ATR** (positive = still before boundary; negative = already crossed).",
        f"- Median closest approach in the five-minute pre-window: **{fmt(result_summary['all']['medianMinPreDistanceAtr'])} ATR** (for cases without a strict pre-window crossing).",
        "",
        "| ATR distance threshold | Last trade at post | Minimum distance in preceding 5m (no prior cross) |",
        "|---:|---:|---:|",
        *[
            f"| {threshold} ATR | {v['hits']}/{v['n']} ({v['percent']}%) | "
            f"{result_summary['all']['minimumPreDistanceAtrThresholds'][threshold]['hits']}/"
            f"{result_summary['all']['minimumPreDistanceAtrThresholds'][threshold]['n']} "
            f"({result_summary['all']['minimumPreDistanceAtrThresholds'][threshold]['percent']}%) |"
            for threshold, v in result_summary['all']['lastDistanceAtrThresholds'].items()
        ],
        "",
        f"- Median time from the last strict pre-publication nearest-level cross to the post: **{fmt(result_summary['all']['medianSecondsSincePreNearCross'])} seconds (n={result_summary['all']['preNearCross']['hits']})**.",
        f"- Median time from post to the first nearest-level cross in the next five minutes: **{fmt(result_summary['all']['medianSecondsToPostNearCross'])} seconds (n={result_summary['all']['postNearCross5m']['hits']})**.",
        f"- Median pre-window aggressor delta: **{fmt(result_summary['all']['medianPreAggressorDelta'], 3)}**.",
        "",
        "## By timeframe", "",
        "| TF | Posts | Pre near-cross | Pre-hour near wick | Same-second ambiguous | Post near-cross ≤5m | Far close before post | Last distance (ATR) |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|"
    ]
    for tf, s in by_tf.items():
        lines.append(f"| {tf} | {s['events']} | {pct(s['preNearCross'])} | {s['preHourNearWick']['hits']}/{s['preHourNearWick']['n']} | {pct(s['sameSecondNearCross'])} | {pct(s['postNearCross5m'])} | {pct(s['farCloseAny20'])} | {fmt(s['medianLastDistanceAtr'])} |")
    lines += [
        "", "## Repeat sensitivity", "",
        f"- First post per symbol-day: {len(first_per_group)} events.",
        f"- Strict pre-publication near cross: **{pct(result_summary['firstPerSymbolDay']['preNearCross'])}**.",
        f"- Post-publication near cross ≤5m: **{pct(result_summary['firstPerSymbolDay']['postNearCross5m'])}**.",
        f"- Far close before post: **{pct(result_summary['firstPerSymbolDay']['farCloseAny20'])}**.",
        "", "## Interpretation", "",
        "The strongest current interpretation is a pre-breakout or watch-style public alert rather than a message that waits for confirmed traversal of both levels. Only 8/307 events had a strict nearest-boundary trade crossing in the five minutes before publication, while 78/307 crossed the nearest boundary in the five minutes after publication. Only one event had any prior close beyond the far boundary among the preceding 20 signal-timeframe bars; none had two consecutive closes.",
        "",
        "This does not identify a fixed approach threshold. At the public timestamp, the median last-trade distance was 1.79 ATR; only 226/307 were within 2.5 ATR. On the dominant 1m timeframe, only 145/224 (64.7%) were within 2.5 ATR. The exact server-side readiness condition may be distance, rate of approach, a formation state change, market activity, or a combination.",
        "",
        "The median pre-window aggressor delta was close to zero (+0.011), which does not support a simple universal one-sided taker-flow trigger. It does not rule out more complex volume or flow filters.",
        "",
        "## Limitations", "",
        "- Publication time is public Telegram time, not the backend's private detector or candidate timestamp. A server event may precede the public message.",
        "- Same-second aggTrades cannot be ordered against a Telegram timestamp with only second precision.",
        "- aggTrades are sampled only in +/-5m. The preceding-hour wick scan uses signal-timeframe candles: 1m/5m/15m/1h resolution for those timeframes; 4h and 1d are excluded from its denominator. A complete 24h post-publication minute series was not obtained for all 307 events.",
        "- A pre-publication cross may be a genuine cross-trigger or publication latency; this dataset cannot distinguish the two.",
        "- Negative controls (similar eligible level candidates without a Telegram post) are required to estimate trigger specificity.",
        "",
        "## Per-event appendix", "",
        "| Post | UTC | Symbol | TF | Side | Near | Last pre-trade | Dist ATR | Pre near | Same sec | Post near ≤5m | Far close streak | Delta |",
        "|---:|---|---|---:|---|---:|---:|---:|---|---|---|---:|---:|"
    ]
    for r in events:
        lines.append(
            f"| {r['postId']} | {r['publishedAt'][11:19]} | {r['symbol']} | {r['interval']} | {r['side']} | "
            f"{fmt(r['nearLevel'], 8)} | {fmt(r['lastPreTradePrice'], 8)} | {fmt(r['lastTradeSignedDistanceAtr'])} | "
            f"{'yes' if r['preNearCross'] else 'no'} | {'yes' if r['sameSecondNearCross'] else 'no'} | "
            f"{'yes' if r['postNearCrossWithin5m'] else 'no'} | {r['farCloseStreak']} | {fmt(r['preAggressorDeltaRatio'], 3)} |"
        )
    args.output_md.parent.mkdir(parents=True, exist_ok=True)
    args.output_md.write_text("\n".join(lines), encoding="utf-8")
    print("SUMMARY", json.dumps(result_summary, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
