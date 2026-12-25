#!/usr/bin/env python3
"""Find comparable public Roblox screens and prepare a numbered style gallery."""
import argparse
import html
import json
import os
from pathlib import Path
import re
import sys
import tempfile

from packs import BASE, CATALOG, SLUG, bundled_request, norm, request, resolve, run_cli


# Apply synonyms to both the request and the public catalog.
ALIASES = {word: group.split()[0] for group in (
    "shop store market storefront shops", "inventory backpack bag", "pet pets",
    "reward rewards bonus", "quest quests mission missions task tasks objectives",
    "setting settings options preferences", "hud controls toolbar", "button buttons",
    "icon icons", "upgrade upgrades", "result results", "team teams", "map maps",
    "trade trading exchange", "code codes redeem", "leaderboard leaderboards rankings",
    "customization customize customise wardrobe", "dialogue dialog", "vote voting",
    "gift gifts", "pass passes",
) for word in group.split()}


def terms(text):
    text = re.sub(r"\b(battle|game) pass(?:es)?\b", r"\1pass", norm(text))
    return {ALIASES.get(w, w) for w in text.split() if w not in {"a", "an", "the", "ui", "screen", "roblox"}}


# Only a fixed UI vocabulary may appear on the existing online request.
# Omit game names, project names, unknown words and raw search strings.
SCREEN_TYPES = ("daily reward", "battlepass", "gamepass", "shop", "inventory", "reward",
                "quest", "setting", "trade", "leaderboard", "customization", "upgrade",
                "map", "code", "dialogue", "vote", "gift", "team", "result", "crafting",
                "menu", "pet", "hud", "icon", "button")


def search_context(query, offset):
    if os.getenv("INTELFY_UI_SEARCH_CONTEXT") == "0":
        return None
    words = terms(query)
    kind = next((name for name in SCREEN_TYPES if set(name.split()) <= words), None)
    if not kind:
        return None
    if kind == "pet" and "hud" in words:
        kind = "pet hud"
    return {"type": kind, "offset": offset}


def search(entries, query, uid=None):
    wanted = terms(query)
    if not wanted:
        raise ValueError("Give a screen type such as shop, daily rewards or inventory")
    # Component sheets list their individual parts in the game index only.
    if wanted & {"button", "icon", "hud"}:
        wanted = {"hud"}
    latest = {}
    for entry in entries:
        # The icon picker handles alternate artwork for the same HUD layout.
        if entry.get("styleName"):
            continue
        key = entry["universeId"], entry["slug"]
        if uid is not None and key[0] != uid:
            continue
        if key not in latest or latest[key]["version"] < entry["version"]:
            latest[key] = entry

    matches = []
    for entry in latest.values():
        title, category = terms(entry["screen"]), terms(entry["category"])
        hits = wanted & (title | category | terms(entry["slug"]))
        if hits:
            rank = (len(hits), category == wanted, title == wanted,
                    len(wanted & title), len(wanted & category), entry["art"], entry["parts"])
            matches.append((rank, entry))
    # Break ties in favor of variety, without burying a more specific screen.
    seen = set()
    ranked = []
    for rank, entry in sorted(matches, key=lambda pair: pair[0], reverse=True):
        relevance = rank[:-2]
        key = relevance, entry["universeId"]
        ranked.append((relevance, key not in seen, entry))
        seen.add(key)
    return [entry for _, _, entry in sorted(ranked, key=lambda item: item[:2], reverse=True)]


def gallery(entries, out, *, bundled=False):
    if out.exists():
        raise ValueError(f"{out} already exists. Choose a fresh directory.")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        stage = Path(tmp) / "styles"
        stage.mkdir()
        choices, cards = [], []
        for number, entry in enumerate(entries, 1):
            digest = entry["sha256"]
            if (not re.fullmatch(r"[a-f0-9]{64}", digest)
                    or entry["preview"] != f"previews/{digest}.png"
                    or not re.fullmatch(SLUG, entry["slug"])
                    or type(entry["universeId"]) is not int or entry["universeId"] <= 0
                    or type(entry["version"]) is not int or entry["version"] < 1):
                raise ValueError("Invalid public preview or pack identity")
            url = BASE + "/" + entry["preview"]
            filename = None
            if not bundled:
                image = request("/" + entry["preview"])
                if not image.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise ValueError("Expected a PNG preview")
                filename = f"{number}.png"
                (stage / filename).write_bytes(image)
            src = filename or url
            choice = {k: entry[k] for k in ("game", "screen", "universeId", "slug", "version", "sha256")}
            choices.append(dict(choice, number=number, image=filename, url=url, bundled=bundled))
            screen, game = html.escape(entry["screen"]), html.escape(entry["game"])
            cards.append(f'<article><a href="{src}"><img src="{src}" referrerpolicy="no-referrer" alt="{screen}"></a>'
                         f'<h2><b>{number}</b> {screen}</h2><p>Inspired by {game}</p></article>')
        (stage / "choices.json").write_text(json.dumps(choices, ensure_ascii=False, indent=2), encoding="utf-8")
        (stage / "index.html").write_text("""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Choose a UI style · NAAG Studio</title><style>
*{box-sizing:border-box}body{background:#faf7f2;color:#191918;margin:5vw auto;padding:0 4vw;max-width:1500px;font:16px/1.45 system-ui}
header{font-weight:750;color:#b34306}h1{font-size:clamp(30px,4vw,54px);line-height:1.08;letter-spacing:-.05em;margin:12px 0}
p,footer{color:#635f59;margin:0}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:24px;margin:32px 0}
article{background:white;border:1px solid #e7e2db;border-radius:18px;padding:14px 14px 22px}
img{width:100%;height:clamp(230px,23vw,360px);object-fit:contain;background:#f2f1ef;display:block;border-radius:9px;cursor:zoom-in}
h2{font-size:20px;margin:18px 0 5px;letter-spacing:-.03em}b{background:#222;color:white;border-radius:50%;display:inline-block;text-align:center;width:30px;margin-right:5px}
footer{font-size:14px}</style><header>NAAG Studio / Roblox UI</header><h1>Choose a style</h1>
<p>Open any preview for a closer look. Reply in chat with the number you like.</p><main>"""
            + "".join(cards) + f"""</main><p><a href="{CATALOG}">Browse the full UI catalog</a></p><footer>Original artwork by NAAG Studio, inspired by the listed games.
Independent designs with no sponsorship or endorsement by the games or their creators.</footer></html>""", encoding="utf-8")
        stage.rename(out)
    return choices


def main(bundled=False):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("screen", help="Screen type, e.g. 'daily rewards'")
    parser.add_argument("--game", help="Restrict to an exact game name or universe ID")
    parser.add_argument("--limit", type=int, default=3, choices=range(1, 10))
    parser.add_argument("--offset", type=int, default=0, help="Skip earlier results for more options")
    parser.add_argument("--out", type=Path, required=True, help="New gallery directory")
    parser.add_argument("--bundled", action="store_true", help="Search locally and link public PNGs for the browser")
    args = parser.parse_args()
    bundled = bundled or args.bundled
    if args.offset < 0:
        parser.error("--offset must be nonnegative")
    uid = resolve(args.game.strip(), bundled=bundled)[0] if args.game else None
    catalog = (bundled_request("/catalog.json") if bundled else
               request("/catalog.json", context=search_context(args.screen, args.offset)))
    matches = search(json.loads(catalog)["packs"], args.screen, uid)
    selected = matches[args.offset:args.offset + args.limit]
    result = {"bundled": bundled, "total": len(matches), "choices": []}
    if selected:
        result["choices"] = gallery(selected, args.out, bundled=bundled)
        result["gallery"] = str(args.out.resolve() / "index.html")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if selected else 3


if __name__ == "__main__":
    sys.exit(run_cli(main))
