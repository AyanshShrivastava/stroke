"""Validate approved model output and write a single local NAAG Studio-compatible CSV."""

import argparse
import csv
import hashlib
import json
import math
import re
from pathlib import Path

FIELDS = "schema_version run_id game_url source_type video_seconds video_time segment segment_seconds event item amount currency stat value evidence status".split()
KINDS = set(
    "start milestone acquire deposit hatch equip income reward upgrade training level unlock zone sell rebirth loss shop offer prompt purchase stat cut".split()
)


def safe(text):
    if not isinstance(text, (str, int, float)) or isinstance(text, bool):
        raise ValueError("Invalid event field")
    text = " ".join(str(text).replace("\x00", "").split())[:240]
    return (
        "'" + text
        if text.startswith(("=", "+", "-", "@", "＝", "＋", "－", "＠"))
        else text
    )


def number(value):
    text = safe(value)
    if "," in text:
        if not re.fullmatch(r"[0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?", text):
            raise ValueError("Ambiguous comma grouping. Use a decimal point.")
        text = text.replace(",", "")
    if text and not re.fullmatch(r"[0-9]{1,24}(?:\.[0-9]{1,10})?", text):
        raise ValueError("Use plain nonnegative numeric amounts and stat values")
    return text


def convert(raw, duration, game):
    if not math.isfinite(duration) or duration <= 0:
        raise ValueError("Enter the actual duration in seconds")
    game = re.split("[?#]", game)[0]
    if not re.fullmatch(
        r"https://(?:www\.)?roblox\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?games/[1-9][0-9]{0,18}(?:/[A-Za-z0-9_-]{1,100})?/?",
        game,
        re.I,
    ):
        raise ValueError("Use a Roblox game page link")
    data = json.loads(raw)
    events = data.get("events") if isinstance(data, dict) else None
    if not isinstance(events, list) or not events:
        raise ValueError("No events to convert")
    run = "local-" + hashlib.sha256(raw).hexdigest()[:16]
    rows = []
    seen = set()
    prev = -1
    segment = 1
    origin = None
    for event in events:
        if not isinstance(event, dict):
            raise ValueError("Invalid event")
        t = event.get("s")
        if type(t) not in (int, float) or not 0 <= t < duration or t < prev:
            raise ValueError(
                "Expected ordered absolute video seconds within the recording"
            )
        prev = t
        kind = event.get("event")
        proof = safe(event.get("evidence", ""))
        if not isinstance(kind, str) or kind not in KINDS or not proof:
            raise ValueError("Each event requires a supported kind and evidence")
        item = safe(event.get("item", ""))
        stat = safe(event.get("stat", ""))
        key = (t, kind, item, stat, proof)
        if key in seen:
            continue
        seen.add(key)
        if kind == "cut" and rows:
            segment += 1
        if origin is None or kind == "cut":
            origin = t
        amount = number(event.get("amount", "")) if kind == "purchase" else ""
        currency = safe(event.get("currency", "")) if kind == "purchase" else ""
        if amount and float(amount) <= 0:
            raise ValueError("A purchase price must be positive")
        value = number(event.get("value", ""))
        if kind == "stat" and (not stat or not value):
            raise ValueError("Stat events require a stat and a numeric value")
        s = int(t)
        stamp = f"{s // 3600:02}:{s // 60 % 60:02}:{s % 60:02}"
        rows.append(
            [
                1,
                run,
                game,
                "local_model",
                t,
                stamp,
                segment,
                round(t - origin, 4),
                kind,
                item,
                amount,
                currency,
                stat,
                value,
                proof,
                "model_estimate",
            ]
        )
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--duration", type=float, required=True)
    parser.add_argument("--game", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        rows = convert(args.input.read_bytes(), args.duration, args.game)
        with args.out.open("x", encoding="utf-8-sig", newline="") as dest:
            writer = csv.writer(dest)
            writer.writerow(FIELDS)
            writer.writerows(rows)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
