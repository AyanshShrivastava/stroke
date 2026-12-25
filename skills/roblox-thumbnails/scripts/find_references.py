#!/usr/bin/env python3
"""Find what the most-played Roblox games in a niche put on their thumbnails or icons.

Searches the free NAAG Studio API (https://naagstudio.com/api/public, no key needed), downloads the images as PNG from
Roblox's CDN, and writes a contact sheet plus a table of the games behind them.

  python3 find_references.py --q "ragdoll" --q "physics" --out refs/niche
  python3 find_references.py --genre "Tycoon" --kind icon --top 24 --bottom 12 --out refs/icons
  python3 find_references.py --genres             # list Roblox's genres and subgenres in the library

Each --q is one search (every word in it must match the game's genre, subgenre or name as a whole word); several
--q and --genre searches are merged, one image per game, ranked by the most players the game was seen with while
the image was live. --bottom adds the least-played games of the same searches, for contrast. Standard library only;
Pillow (optional) adds the contact sheets.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sheet  # noqa: E402

API = os.environ.get("INTELFY_API", "https://naagstudio.com/api/public").rstrip("/")
UA = {"user-agent": "virality-skills/roblox-thumbnails (+https://github.com/Intelfy-Co/virality-skills)"}


def get_json(url, tries=5):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < tries - 1:  # the API allows 30 requests a minute per address
                wait = int(e.headers.get("Retry-After") or 0) or 20
                print(f"  rate limited, waiting {wait}s", file=sys.stderr)
                time.sleep(wait)
                continue
            raise SystemExit(f"API error {e.code} for {url}: {e.read()[:300].decode(errors='replace')}")
        except urllib.error.URLError as e:
            if attempt < tries - 1:
                time.sleep(3)
                continue
            raise SystemExit(f"Could not reach {url}: {e}")


def search(params):
    return get_json(f"{API}/roblox/thumbnails?{urllib.parse.urlencode(params)}")


def png_url(url):
    # Roblox's CDN serves the same image as PNG at the same address with /Png/ in place of /Webp/
    return re.sub(r"/(Webp|Jpeg)/", "/Png/", url)


def slug(s):
    s = re.sub(r"[^\w]+", "_", re.sub(r"\[.*?\]|\(.*?\)", "", s), flags=re.ASCII).strip("_").lower()
    return s[:40] or "game"


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return True
    for candidate in (png_url(url), url):
        try:
            with urllib.request.urlopen(urllib.request.Request(candidate, headers=UA), timeout=60) as r:
                data = r.read()
            with open(path, "wb") as f:
                f.write(data)
            return True
        except Exception:
            continue
    return False


def gather(args, order, limit):
    """Run every search, merge them one image per game, best (or worst, order=asc) first."""
    searches = [{"q": q} for q in args.q] + [{"genre": g} for g in args.genre]
    if not searches:
        raise SystemExit("Give at least one --q or --genre (try --genres to see Roblox's genres).")
    seen, merged, totals = set(), [], []
    for s in searches:
        params = {**s, "kind": args.kind, "order": order, "limit": min(100, limit), "live": "1"}
        if args.min_players:
            params["limit"] = 100
        r = search(params)
        totals.append((s, r["total"]))
        for img in r["images"]:
            gid = img["game"]["universeId"]
            if gid in seen:
                continue
            if args.min_players and order == "asc" and (img["game"]["peakPlayers"] or 0) < args.min_players:
                continue
            seen.add(gid)
            merged.append(img)
    key = lambda x: (x["peakPlayers"] or 0, x["game"]["visits"] or 0)
    merged.sort(key=key, reverse=(order == "desc"))
    return merged[:limit], totals


def save(images, folder, label, kind):
    os.makedirs(folder, exist_ok=True)
    rows, items = [], []
    for i, img in enumerate(images, 1):
        g = img["game"]
        path = os.path.join(folder, f"{i:02d}_{slug(g['name'])}.png")
        ok = download(img["url"], path)
        rows.append({
            "rank": i,
            "file": os.path.relpath(path, os.path.dirname(folder)) if ok else None,  # relative to --out
            "game": g["name"],
            "url": g["url"],
            "genre": " / ".join(x for x in (g["genreL1"], g["genreL2"]) if x),
            "peakPlayers": img["peakPlayers"],
            "visits": g["visits"],
            "likeRatio": g["likeRatio"],
            "creator": g["creator"],
            "imageUrl": img["url"],
        })
        if ok:
            items.append((path, f"#{i} {g['name']}\n{short(img['peakPlayers'])} players  {short(g['visits'])} visits"))
    icon = kind == "icon"
    sheet_path = sheet.contact_sheet(items, os.path.join(folder, "sheet.jpg"), cols=6 if icon else 4,
                                     tile_w=260 if icon else 420, title=label)
    return rows, sheet_path


def short(n):
    if n is None:
        return "?"
    for size, suffix in ((1e9, "B"), (1e6, "M"), (1e3, "K")):
        if n >= size:
            return f"{n / size:.1f}".rstrip("0").rstrip(".") + suffix
    return str(n)


def table(rows):
    out = ["| # | game | genre | players | visits | likes | file |", "|---|---|---|---|---|---|---|"]
    for r in rows:
        like = f"{round(r['likeRatio'] * 100)}%" if r["likeRatio"] is not None else "?"
        name = r["game"].replace("|", "/")
        out.append(f"| {r['rank']} | [{name}]({r['url']}) | {r['genre']} | {short(r['peakPlayers'])} | "
                   f"{short(r['visits'])} | {like} | {r['file'] or 'download failed'} |")
    return "\n".join(out)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--q", action="append", default=[], help="search words (repeatable): genre words or the game's hook")
    p.add_argument("--genre", action="append", default=[], help="an exact Roblox genre or subgenre (repeatable)")
    p.add_argument("--kind", choices=["thumbnail", "icon"], default="thumbnail")
    p.add_argument("--top", type=int, default=24, help="how many of the most-played games to keep (default 24)")
    p.add_argument("--bottom", type=int, default=0, help="also keep this many of the least-played, for contrast")
    p.add_argument("--min-players", type=int, default=0, help="with --bottom: skip games below this many players")
    p.add_argument("--out", default="thumbnail-references", help="folder to write into")
    p.add_argument("--genres", action="store_true", help="list the genres in the library and exit")
    args = p.parse_args()

    if args.genres:
        for g in get_json(f"{API}/roblox/genres")["genres"]:
            print(f"{g['games']:6d}  {g['genre']}" + (f" / {g['subgenre']}" if g["subgenre"] else ""))
        return

    os.makedirs(args.out, exist_ok=True)
    report = {"api": API, "kind": args.kind, "searches": [], "top": [], "bottom": []}
    top, totals = gather(args, "desc", args.top)
    report["searches"] = [{**s, "matches": n} for s, n in totals]
    what = "icons" if args.kind == "icon" else "thumbnails"
    report["top"], top_sheet = save(top, os.path.join(args.out, "top"), f"Most-played games: {what}", args.kind)
    bottom_sheet = None
    if args.bottom:
        bottom, _ = gather(args, "asc", args.bottom)
        report["bottom"], bottom_sheet = save(bottom, os.path.join(args.out, "bottom"), f"Least-played games: {what}", args.kind)

    with open(os.path.join(args.out, "references.json"), "w") as f:
        json.dump(report, f, indent=2)
    md = [f"# Roblox {what} in this niche", "",
          "Searches: " + ", ".join(f"{s.get('q') or s.get('genre')} ({n} games)" for s, n in totals), "",
          "Players = the most players online seen while this image was live (a weekly ballpark).", "",
          "## Most-played", "", table(report["top"])]
    if report["bottom"]:
        md += ["", "## Least-played (same searches)", "", table(report["bottom"])]
    with open(os.path.join(args.out, "references.md"), "w") as f:
        f.write("\n".join(md) + "\n")

    print("Searches: " + ", ".join(f"{s.get('q') or s.get('genre')}: {n} games" for s, n in totals))
    print(f"Saved {len(report['top'])} most-played" + (f" and {len(report['bottom'])} least-played" if args.bottom else "")
          + f" {what} in {args.out}/")
    for s in (top_sheet, bottom_sheet):
        if s:
            print(f"Contact sheet: {s}")
    if not sheet.have_pillow():
        print(sheet.pillow_hint())
    print(f"Table: {os.path.join(args.out, 'references.md')}")
    if not top:
        print("Nothing matched. Try broader words, a subgenre from --genres, or the singular form of a word.")


if __name__ == "__main__":
    main()
