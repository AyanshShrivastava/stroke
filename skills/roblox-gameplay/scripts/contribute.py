"""Preview one reference curve locally. Send it only after specific user approval."""

import argparse
import csv
import json
import re
from decimal import Decimal
from http.client import HTTPException, HTTPSConnection
from pathlib import Path

KINDS = [
    "start",
    "milestone",
    "acquire",
    "deposit",
    "hatch",
    "equip",
    "income",
    "reward",
    "upgrade",
    "training",
    "level",
    "unlock",
    "zone",
    "sell",
    "rebirth",
    "loss",
    "shop",
    "offer",
    "prompt",
    "purchase",
    "stat",
    "cut",
]


# Map older CSV labels to the supported wire format. Keep the original
# action in the item label when the mapping loses specificity.
LEGACY = {
    "edit": "cut",
    "carry": "milestone",
    "secure": "milestone",
    "train": "training",
    "boss": "milestone",
    "return": "milestone",
    "mastery": "prompt",
    "world": "prompt",
    "declined": "prompt",
    "dismiss": "prompt",
}


def source(raw):
    url = re.split("[?#]", raw.strip(), maxsplit=1)[0]
    match = re.fullmatch(
        r"https://(?:www\.)?roblox\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?games/([1-9][0-9]{0,18})(?:/[A-Za-z0-9_-]{1,100})?/?",
        url,
        re.IGNORECASE,
    )
    if not match:
        raise ValueError("Use the source Roblox game page.")
    return "https://www.roblox.com/games/" + match[1]


def prepare(path, game):
    game = source(game)
    events = []
    runs = set()
    last = 0
    segment = None
    if path.stat().st_size > 8 * 1024**2:
        raise ValueError("Use one CSV under 8 MiB.")
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        if len(set(reader.fieldnames or [])) != len(reader.fieldnames or []):
            raise ValueError("Duplicate CSV columns.")
        for row in reader:
            if row.get("game_url") and source(row["game_url"]) != game:
                raise ValueError("The CSV game differs from the approved reference.")
            runs.add(row.get("run_id") or row.get("source"))
            if len(runs) > 1 or len(events) >= 3000:
                raise ValueError("Select one recording with up to 3000 events.")
            t = float(row.get("video_seconds") or "-1")
            raw = row.get("event")
            kind = LEGACY.get(raw, raw)
            if not last <= t <= 86400 or kind not in KINDS:
                raise ValueError("Use ordered, timestamped NAAG Studio CSV events.")
            last = t
            current = row.get("segment")
            if (
                segment
                and current
                and current != segment
                and kind != "cut"
                and events[-1]["event"] != "cut"
            ):
                raise ValueError(
                    "Verify segment transitions and include explicit cut rows."
                )
            segment = current
            event = {
                "video_seconds": round(t, 4),
                "event": kind,
                "status": "model_estimate"
                if row.get("status") == "model_estimate"
                else "unverified",
            }
            for key in ("amount", "value"):
                value = row.get(key)
                if value:
                    if key == "value" and re.fullmatch(
                        r"[0-9]{1,6}[-–/][0-9]{1,6}|MAX|(?:Bronze|Silver|Gold|Platinum|Diamond) [IVX]{1,5}",
                        value,
                    ):
                        # Preserve scores and ranks as labels, never treat them as prices.
                        row["stat"] = ((row.get("stat") or "") + " " + value).strip()
                        continue
                    if re.fullmatch(r"[0-9]{1,14}(?:[.][0-9]{1,10})?[KMBT]", value):
                        exponent = {"K": 3, "M": 6, "B": 9, "T": 12}[value[-1]]
                        value = format(Decimal(value[:-1]).scaleb(exponent), "f")
                    if not re.fullmatch(r"[0-9]{1,24}(?:\.[0-9]{1,10})?", value):
                        raise ValueError("Check numeric fields.")
                    event[key] = value
            for key in ("item", "stat", "currency"):
                label = " ".join((row.get(key) or "").split())
                if (
                    label
                    and len(label) <= 120
                    and not re.search(
                        r"@|://|www\.|^['=+\-]|\d{16}|(?:sk-or-|igp_)",
                        label,
                        re.IGNORECASE,
                    )
                ):
                    event[key] = label
            if raw in LEGACY and raw != "edit":
                event["item"] = (raw + " " + event.get("item", "")).strip()[:120]
            events.append(event)
    data = json.dumps({"game": game, "events": events}, ensure_ascii=False).encode()
    if not events or len(data) > 512 * 1024:
        raise ValueError("Expected a nonempty curve under 512 KiB.")
    return data


def send(data):
    connection = HTTPSConnection("naagstudio.com", timeout=30)
    try:
        connection.request(
            "POST",
            "/game-progression/contributions",
            data,
            {
                "Content-Type": "application/json",
                "X-NAAG-Consent": "curve-v1",
            },
        )
        response = connection.getresponse()
        if response.status != 202 or json.loads(response.read(1024)) != {
            "accepted": True
        }:
            raise ValueError("NAAG Studio did not confirm receipt.")
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--game", required=True)
    parser.add_argument(
        "--consent",
        action="store_true",
        help="Send this curve after explicit user permission",
    )
    args = parser.parse_args()
    try:
        data = prepare(args.csv, args.game)
        if args.consent:
            send(data)
            print("NAAG Studio accepted the curve and source game.")
        else:
            print(data.decode())
    except (OSError, HTTPException, ValueError, csv.Error) as exc:
        parser.error(
            f"Contribution could not be confirmed ({type(exc).__name__}). Keep using the local CSV."
        )


if __name__ == "__main__":
    main()
