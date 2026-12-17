#!/usr/bin/env python3
"""Collect public Digash LevelBreak posts with Telegram's exact UTC datetimes.

Reads only the public t.me/s channel preview; no login, account session, or
private API is used. Uses curl with normal TLS verification (no -k/--insecure).
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote

CHANNEL = "Digash_Formations"
BASE_URL = f"https://t.me/s/{CHANNEL}"
SIGNAL_RE = re.compile(
    r"Бинанс\s+фьючерсы\s*-\s*([A-Za-z0-9_]+).*?"
    r"Пробой\s+уровней\s*([0-9]+(?:\.[0-9]+)?)\s*\$?\s*,\s*"
    r"([0-9]+(?:\.[0-9]+)?)\s*\$?.*?таймфрейме\s*"
    r"(1m|3m|5m|15m|30m|1h|2h|4h|1d)\b",
    re.IGNORECASE | re.DOTALL,
)


class TelegramPreviewParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.current: dict | None = None
        self.depth = 0
        self.text_depth = 0
        self.posts: list[dict] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        classes = (attr.get("class") or "").split()

        if (
            tag == "div"
            and "tgme_widget_message" in classes
            and "js-widget_message" in classes
            and attr.get("data-post")
        ):
            self.current = {
                "data_post": attr["data-post"],
                "datetime": None,
                "text": "",
            }
            self.depth = 1
            self.text_depth = 0
            return

        if self.current is not None:
            self.depth += 1
            if tag == "div" and "tgme_widget_message_text" in classes:
                self.text_depth = self.depth
            if tag == "time" and attr.get("datetime"):
                self.current["datetime"] = attr["datetime"]

    def handle_endtag(self, tag: str) -> None:
        if self.current is None:
            return
        if self.text_depth == self.depth:
            self.text_depth = 0
        self.depth -= 1
        if self.depth == 0:
            self.current["text"] = " ".join(self.current["text"].split())
            self.posts.append(self.current)
            self.current = None

    def handle_data(self, data: str) -> None:
        if self.current is not None and self.text_depth:
            self.current["text"] += data


def fetch(url: str) -> str:
    result = subprocess.run(
        [
            "curl", "-fsSL", "--max-time", "25",
            "-A", "Mozilla/5.0 FoWiResearch/1.0",
            url,
        ],
        check=True,
        text=True,
        capture_output=True,
    )
    return result.stdout


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--after-post-id", type=int, required=True)
    parser.add_argument("--max-pages", type=int, default=5)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--html-dir", type=Path, default=Path("data/research_sources/digash-telegram-preview"))
    parser.add_argument("--pause-seconds", type=float, default=0.8)
    args = parser.parse_args()

    args.html_dir.mkdir(parents=True, exist_ok=True)
    captured_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    cursor: int | None = None
    all_posts: dict[int, dict] = {}
    pages: list[dict] = []

    for page_index in range(args.max_pages):
        url = BASE_URL if cursor is None else f"{BASE_URL}?before={cursor}"
        html = fetch(url)
        html_path = args.html_dir / f"page-{page_index + 1}-before-{cursor or 'latest'}.html"
        html_path.write_text(html, encoding="utf-8")

        parsed = TelegramPreviewParser()
        parsed.feed(html)
        numeric_posts = []
        for raw in parsed.posts:
            try:
                post_id = int(raw["data_post"].rsplit("/", 1)[1])
            except (ValueError, IndexError):
                continue
            numeric_posts.append(post_id)
            if post_id <= args.after_post_id or not raw.get("datetime"):
                continue

            match = SIGNAL_RE.search(raw["text"])
            if not match:
                continue

            symbol, p1, p2, interval = match.groups()
            published = datetime.fromisoformat(raw["datetime"].replace("Z", "+00:00"))
            if published.tzinfo is None:
                raise ValueError(f"Telegram datetime missing timezone: {raw['datetime']}")

            all_posts[post_id] = {
                "schemaVersion": 1,
                "source": {
                    "url": f"https://t.me/{CHANNEL}/{post_id}",
                    "kind": "telegram_public_web_preview",
                    "capturedAt": captured_at,
                    "notes": "Exact publication time copied from the Telegram public preview <time datetime> attribute (UTC).",
                },
                "market": {
                    "symbol": symbol.upper(),
                    "exchange": "Binance",
                    "marketType": "usd_m",
                    "interval": interval.lower(),
                },
                "label": {
                    "displayedName": "Пробой уровней",
                    "normalizedType": "LevelBreak",
                    "confidence": "confirmed",
                    "direction": "unknown",
                    "tradeHorizon": "scalping" if interval.lower() in ("1m", "3m", "5m") else "unknown",
                },
                "observation": {
                    "firstVisibleAt": published.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
                    "timestampPrecision": "second",
                    "candidateAt": None,
                    "confirmedAt": None,
                    "invalidatedAt": None,
                    "expiredAt": None,
                    "entryPrice": None,
                    "stopPrice": None,
                    "targetPrice": None,
                    "resolution": "unknown",
                    "outcomePercent": None,
                    "geometry": {
                        "levels": [float(p1), float(p2)],
                        "currency": "USDT",
                        "telegramPostId": post_id,
                        "telegramText": raw["text"],
                        "lifecycleSemantics": "Public caption identifies a LevelBreak setup; trigger state is not stated.",
                    },
                },
                "evidence": {
                    "ohlcvAvailable": False,
                    "ohlcvFile": None,
                    "orderbookReplayAvailable": False,
                    "orderbookFile": None,
                    "aggTradesAvailable": False,
                    "aggTradesFile": None,
                    "notes": "Market data not yet downloaded.",
                },
                "annotation": {
                    "annotator": "FoWi research",
                    "reviewedBy": "",
                    "notes": "Collected from Telegram's public web preview; post ID and UTC publication second are exact.",
                    "tags": ["level-break", "free-telegram-channel", "exact-timestamp", "telegram-post-id"],
                },
            }

        oldest = min(numeric_posts) if numeric_posts else None
        newest = max(numeric_posts) if numeric_posts else None
        pages.append({
            "url": url,
            "html_file": str(html_path),
            "posts": len(parsed.posts),
            "oldest_post_id": oldest,
            "newest_post_id": newest,
        })
        print(f"page={page_index + 1} posts={len(parsed.posts)} ids={oldest}..{newest}")

        if oldest is None or oldest <= args.after_post_id:
            break
        cursor = oldest
        time.sleep(args.pause_seconds)

    ordered = sorted(all_posts.values(), key=lambda item: item["observation"]["firstVisibleAt"])
    args.output.parent.mkdir(parents=True, exist_ok=True)
    result = {
        "schemaVersion": 1,
        "channel": f"@{CHANNEL}",
        "capturedAt": captured_at,
        "afterTelegramPostId": args.after_post_id,
        "signalCount": len(ordered),
        "pages": pages,
        "alerts": ordered,
    }
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"saved={args.output} signals={len(ordered)}")


if __name__ == "__main__":
    main()
