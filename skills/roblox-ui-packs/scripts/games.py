#!/usr/bin/env python3
"""Compare distinct games using NAAG Studio's public screens and installed vector assets."""
import argparse
import base64
from html import escape
import json
from pathlib import Path
import re
import tempfile
import urllib.error

import icons
import packs
import styles


def shortlist(entries, query, games=()):
    """Keep one matching screen per game. HUDs use the latest Refined sheet."""
    sheets = {p["universeId"]: p for p in entries if p.get("styleName") == "Refined"}
    wanted = styles.terms(query) - {"game", "my", "for", "make", "create", "design", "me"}
    hud = {"hud", "icon", "button"}
    # Rank the requested screen first. Use the theme to break ties among games.
    screen = {"hud"} if wanted & hud else wanted & {
        "shop", "inventory", "reward", "quest", "setting", "upgrade", "trade",
        "leaderboard", "battlepass", "gamepass", "map", "customization", "code",
    }
    matches = styles.search(entries, " ".join(sorted(screen or wanted))) if wanted else []
    if screen and not (wanted & hud):
        matches.sort(key=lambda p: len(wanted & styles.terms(p["screen"])), reverse=True)
    best = {}
    for p in matches:
        uid = p["universeId"]
        if uid in sheets:
            best.setdefault(uid, sheets[uid] if p["category"] == "hud" else p)
    if games:
        ids = list(dict.fromkeys(packs.resolve(g.strip(), bundled=True)[0] for g in games))
        if not all(uid in sheets for uid in ids):
            raise ValueError(f"Unknown game. Browse the catalog at {packs.CATALOG}")
        return [best.get(uid, sheets[uid]) for uid in ids], False
    if not best:
        ids = dict.fromkeys(p["universeId"] for p in styles.search(entries, "hud")
                            if p["category"] == "hud" and p["universeId"] in sheets)
        return [sheets[uid] for uid in ids], True
    theme = wanted - (hud if screen == {"hud"} else screen)
    if not theme:
        return list(best.values()), False
    evidence = {uid: set() for uid in best}
    for p in entries:
        if p["universeId"] in best and not p.get("styleName"):
            evidence[p["universeId"]].update(styles.terms(p["screen"]))
    ranked = sorted(best, key=lambda uid: (
        len(theme & styles.terms(best[uid]["screen"])),
        len(theme & styles.terms(best[uid]["game"])), len(theme & evidence[uid])
    ), reverse=True)
    return [best[uid] for uid in ranked], False


def uri(data, mime):
    return f"data:image/{mime};base64," + base64.b64encode(data).decode("ascii")


def card(entry, number, stage, bundled, context):
    uid = entry["universeId"]
    index, _, rows = icons.load_styles(str(uid))
    digest = entry["sha256"]
    if (index["game"] != entry["game"] or not re.fullmatch("[0-9a-f]{64}", digest)
            or entry["preview"] != f"previews/{digest}.png"):
        raise ValueError("Invalid public game preview")
    path = "/" + entry["preview"]
    image = None
    if not bundled:
        try:
            png = packs.request(path, timeout=5, context=context)
            if png.startswith(b"\x89PNG\r\n\x1a\n"):
                image = f"{number}.png"
                (stage / image).write_bytes(png)
        except packs.NetworkUnavailable:
            bundled = True
        except urllib.error.HTTPError:
            pass  # A missing preview never prevents showing installed artwork.
    row = rows[icons.STYLES.index("Refined")]
    keys = [k for k in row if icons.is_control(index["game"], k)][:5]
    if not keys:
        raise ValueError("No public artwork available for this game")
    artwork = [uri(row[k], "svg+xml") for k in keys]
    choice = {k: entry[k] for k in ("game", "screen", "slug", "version", "universeId", "sha256")}
    choice.update(number=number, image=image, previewUrl=packs.BASE + path, assets=keys,
                  gameUrl=f"{packs.CATALOG}/game/{uid}")
    return (choice, artwork), bundled


def comparison(cards, stage):
    """A portable contact sheet for chat clients, including disconnected ones."""
    height = 112 + 232 * len(cards)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
           f'width="1120" height="{height}" viewBox="0 0 1120 {height}" font-family="Arial,sans-serif">',
           '<rect width="100%" height="100%" rx="24" fill="#f7f5ef"/>',
           '<text x="32" y="49" font-size="32" font-weight="bold" fill="#211f25">Choose a reference game</text>',
           '<text x="1088" y="46" text-anchor="end" font-size="17" fill="#aa421a">INTELFY  /  ROBLOX UI</text>']
    for i, (c, art) in enumerate(cards):
        y = 76 + 232 * i
        has_screen = bool(c["image"])
        width = 612 if has_screen else 1060
        size = 88 if has_screen else 100
        title = escape(c["game"])
        font = min(27, 830 // max(1, len(c["game"])))
        svg += [f'<g transform="translate(28 {y})">',
                '<rect width="1064" height="214" rx="18" fill="#ffffff"/>',
                '<circle cx="38" cy="37" r="20" fill="#292635"/>',
                f'<text x="38" y="44" font-size="20" text-anchor="middle" fill="white">{i+1}</text>',
                f'<text x="72" y="45" font-weight="bold" font-size="{font}" fill="#211f25">{title}</text>',
                f'<text x="72" y="73" font-size="17" fill="#655f65">{escape(c["screen"])}</text>',
                f'<rect x="16" y="90" width="{width-30}" height="108" rx="12" fill="#56647b"/>']
        for j, src in enumerate(art):
            x = 16 + (j + .5) * (width - 30) / len(art) - size / 2
            svg.append(f'<image x="{x}" y="{144-size/2}" width="{size}" height="{size}" xlink:href="{src}"/>')
        if has_screen:
            src = uri((stage / c["image"]).read_bytes(), "png")
            svg += ['<rect x="612" y="16" width="436" height="182" rx="12" fill="#eeeef2"/>',
                    f'<image x="621" y="23" width="418" height="168" xlink:href="{src}"/>']
        svg.append('</g>')
    svg.append(f'<a xlink:href="{packs.CATALOG}"><text x="32" y="{height-17}" font-size="18" '
               'fill="#984017">Browse the full UI catalog ↗</text></a></svg>')
    return "".join(svg)


def gallery(query, out, *, games=(), offset=0, bundled=False):
    catalog = json.loads(packs.bundled_request("/catalog.json"))
    entries, fallback = shortlist(catalog["packs"], query, games)
    entries = entries[offset:offset+3]
    if out.exists():
        raise ValueError("Use a fresh output folder")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        stage = Path(tmp) / "shortlist"
        stage.mkdir()
        cards = []
        offline = bundled
        for number, entry in enumerate(entries, 1):
            context = styles.search_context(query, offset) if number == 1 and not offline else None
            item, offline = card(entry, number, stage, offline, context)
            cards.append(item)
        choices = [c for c, _ in cards]
        (stage / "games.json").write_text(json.dumps(choices, ensure_ascii=False, indent=2), encoding="utf-8")
        if cards:
            (stage / "comparison.svg").write_text(comparison(cards, stage), encoding="utf-8")
        items = []
        for c, art in cards:
            screen = escape(c["screen"])
            preview = c["previewUrl"]
            picture = ""
            if c["image"]:
                src = uri((stage / c["image"]).read_bytes(), "png")
                picture = f'<a href="{preview}"><img class="panel" src="{src}" alt="{screen}"></a>'
            strip = "".join(f'<img src="{src}" alt="{escape(key)}">' for src, key in zip(art, c["assets"]))
            items.append(f'<article><h2><b>{c["number"]}</b>{escape(c["game"])}</h2>'
                         f'<a href="{preview}">{screen} ↗</a>{picture}<div class="strip">{strip}</div>'
                         f'<a href="{c["gameUrl"]}">View all assets for this game ↗</a></article>')
        heading = "Choose a reference game" if cards else "No more matches"
        note = "Reply with a number or game name. You’ll choose an icon style next." if cards else ""
        if fallback and cards:
            note = "Here are some example HUDs to start from. " + note
        html = """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Choose a game · NAAG Studio</title><style>
*{box-sizing:border-box}body{background:#f7f5ef;color:#211f25;font:16px/1.5 system-ui;margin:4vw auto;padding:0 4vw;max-width:1500px}
header{color:#ad4526;font-weight:750}h1{font-size:clamp(30px,4vw,52px);line-height:1.1;letter-spacing:-.04em;margin:12px 0}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(315px,100%),1fr));gap:18px;margin:24px 0}
article{background:white;border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px}
h2{font-size:21px;line-height:1.3;display:flex;align-items:center;gap:10px;margin:0}
b{flex:none;color:white;background:#292635;width:32px;line-height:32px;text-align:center;border-radius:100%}
.panel{width:100%;height:235px;object-fit:contain;background:#eeeef2;padding:8px;border-radius:12px;display:block}
.strip{display:flex;background:#56647b;padding:12px;justify-content:space-around;border-radius:12px;margin-top:auto}
.strip img{width:19%;height:68px;object-fit:contain}a{color:#984017;font-weight:600}footer{color:#655f65;font-size:13px;margin-top:28px}
</style><header>INTELFY / ROBLOX UI</header>"""
        html += (f'<h1>{heading}</h1><p>{note}</p><main>{"".join(items)}</main>'
                 f'<p>Nothing you like? <a href="{packs.CATALOG}">Browse the full UI catalog ↗</a></p>'
                 f'<footer>{escape(catalog["disclaimer"])}</footer></html>')
        (stage / "index.html").write_text(html, encoding="utf-8")
        stage.rename(out)
    return dict(gallery=str(out.resolve() / "index.html"), catalog=packs.CATALOG, choices=choices,
                image=str(out.resolve() / "comparison.svg") if cards else None, examples=fallback)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", help="Screen or theme, e.g. 'pet HUD' or 'daily rewards'")
    parser.add_argument("--game", action="append", default=[], help="Specify up to three games to compare")
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--bundled", action="store_true", help="Only use local icons and link to screen previews")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.offset < 0 or len(args.game) > 3:
        parser.error("Use a nonnegative offset and at most three games")
    result = gallery(args.query, args.out, games=args.game, offset=args.offset, bundled=args.bundled)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["choices"] else 3


if __name__ == "__main__":
    raise SystemExit(packs.run_cli(main))
