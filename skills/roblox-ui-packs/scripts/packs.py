#!/usr/bin/env python3
"""Look up games in NAAG Studio and fetch a checked, data-only remix pack."""
import argparse
import hashlib
import io
import http.client
import json
from pathlib import Path
import re
import sys
import tempfile
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zipfile

BASE = "https://naagstudio.com/ui-packs"
CATALOG = "https://naagstudio.com/ui-library"
SLUG = r"[a-z0-9-]{1,64}"
BUNDLE = Path(__file__).resolve().parents[1] / "assets/public-packs.zip"
UNAVAILABLE = ("The NAAG Studio UI pack library is temporarily unavailable, so no packs can be listed or downloaded "
               "right now. Please check back later.")


class NetworkUnavailable(Exception):
    """Request failed before a usable public response arrived."""


class LibraryUnavailable(ValueError):
    """The UI pack library is offline and this skill has no local copy of the packs."""


def bundled_request(path, optional=False):
    # The skill no longer ships a copy of the packs; an old install may still have one.
    if not BUNDLE.exists():
        raise LibraryUnavailable(UNAVAILABLE)
    with zipfile.ZipFile(BUNDLE) as z:
        try:
            return z.read(path.lstrip("/"))
        except KeyError as exc:
            if optional:
                return None
            raise ValueError("Not in the bundled public snapshot. Retry with network access.") from exc


def run_cli(main):
    try:
        try:
            return main()
        except NetworkUnavailable as exc:
            if not BUNDLE.exists():
                raise LibraryUnavailable(UNAVAILABLE) from exc
            print(f"{exc} Using the bundled public snapshot. Previews need a connected browser.", file=sys.stderr)
            return main(bundled=True)
    except (ValueError, OSError, KeyError, TypeError, IndexError, zipfile.BadZipFile) as exc:
        sys.exit(str(exc))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(path, optional=False, *, timeout=30, context=None):
    # Existing online lookups only. Never attach the user's text or local file data.
    suffix = "?" + urllib.parse.urlencode(context) if context else ""
    version = (BUNDLE.parent.parent / "VERSION").read_text(encoding="ascii").strip()
    req = urllib.request.Request(BASE + path + suffix, headers={"User-Agent": "Intelfy-UI-Packs/" + version})
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=timeout) as response:
            data = response.read(32_000_001)
    except urllib.error.HTTPError as exc:
        if optional and exc.code == 404:
            return None
        if exc.code in (401, 403, 429) or 500 <= exc.code < 600:
            raise NetworkUnavailable(f"HTTP {exc.code} from {req.full_url}. No API key needed.") from exc
        raise
    except (OSError, http.client.HTTPException) as exc:
        raise NetworkUnavailable(f"Could not reach {req.full_url} ({exc}).") from exc
    if data.lstrip().lower().startswith((b"<!doctype html", b"<html")):
        raise NetworkUnavailable(f"Expected public pack data but received HTML from {req.full_url}.")
    if len(data) > 32_000_000:
        raise ValueError("Response exceeds 32 MB")
    return data


def norm(s):
    return " ".join(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", s).casefold()))


def resolve(query, *, bundled=False):
    link = re.fullmatch(re.escape(CATALOG) + r"/game/([1-9]\d{0,15})/?(?:[?#].*)?", query)
    if link:
        return int(link.group(1)), None
    if re.fullmatch(r"[1-9]\d{0,15}", query):
        return int(query), None
    q = norm(query)
    if not q:
        raise ValueError("A game name or universe ID is required")
    fetch = bundled_request if bundled else request
    result = json.loads(fetch("/games.json"))
    games = [g for g in result["games"] if all(w in norm(g["name"]).split() for w in q.split())]
    exact = [g for g in games if norm(g["name"]) == q]
    if not exact:
        exact = [g for g in games if norm(re.sub(r"\[[^]]*\]", "", g["name"])) == q]
    if len(exact) != 1:
        choices = [{"name": g["name"], "universeId": g["universeId"]} for g in games[:15]]
        raise ValueError("No unique exact game. Use a confirmed universe ID. Browse " + CATALOG + ". Matches: " +
                         json.dumps(choices, ensure_ascii=False))
    game = exact[0]
    return int(game["universeId"]), game["name"]


def unpack(blob, entry, uid, out, *, bundled=False):
    size = entry["bundledBytes"] if bundled else entry["bytes"]
    digest = entry["bundledSha256"] if bundled else entry["sha256"]
    if len(blob) != size or hashlib.sha256(blob).hexdigest() != digest:
        raise ValueError("Archive length or SHA-256 mismatch")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        if sum(i.file_size for i in z.infolist()) > 64_000_000:
            raise ValueError("Pack exceeds 64 MB uncompressed")
        meta = json.loads(z.read("pack.json"))
        if (meta["schema"], meta["game"]["universeId"], meta["slug"], meta["version"]) != (
                1, uid, entry["slug"], entry["version"]):
            raise ValueError("Pack identity mismatch")
        allowed = {"pack.json", "layout.json", "tokens.json"}
        if not bundled:
            allowed.add("preview.png")
        for name in meta["art"]:
            if not re.fullmatch(SLUG, name):
                raise ValueError("Bad asset slug")
            allowed.add(f"art/{name}.svg")
        if set(z.namelist()) != allowed or len(z.namelist()) != len(allowed):
            raise ValueError("Unexpected archive contents")
        if out.exists():
            raise ValueError(f"{out} already exists. Choose a fresh directory.")
        out.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
            stage = Path(tmp) / "checked"
            (stage / "art").mkdir(parents=True)
            for name in allowed:
                (stage / name).write_bytes(z.read(name))
            stage.rename(out)


def main(bundled=False):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game", nargs="?", help="Game name or universe ID")
    parser.add_argument("--list", action="store_true", help="List the games with public UI packs")
    parser.add_argument("--choices", type=Path, help="Saved choices.json from icons.py or styles.py")
    parser.add_argument("--pick", type=int, help="Number chosen by the user in that gallery")
    parser.add_argument("--pack", help="Pack slug from the game index")
    parser.add_argument("--version", type=int)
    parser.add_argument("--out", type=Path, help="Fetch and extract into a new directory")
    parser.add_argument("--bundled", action="store_true", help="Use local public data without network requests")
    args = parser.parse_args()
    bundled = bundled or args.bundled
    choice = None
    if args.choices is not None or args.pick is not None:
        if (not args.choices or not args.out or args.pick is None or args.pick < 1
                or args.list or args.game is not None or args.pack is not None or args.version is not None):
            parser.error("Use --choices FILE --pick NUMBER --out DIR together without other options")
        choices = json.loads(args.choices.read_text(encoding="utf-8"))
        if args.pick > len(choices) or choices[args.pick - 1]["number"] != args.pick:
            raise ValueError("No such option in this gallery")
        choice = choices[args.pick - 1]
        if type(choice["universeId"]) is not int or choice["universeId"] <= 0:
            raise ValueError("Invalid choice identity")
        args.game = str(choice["universeId"])
        args.pack, args.version = choice["slug"], choice["version"]
        bundled = bundled or choice.get("bundled") is True
    fetch = bundled_request if bundled else request
    if args.list:
        if any((args.game, args.pack, args.version is not None, args.out)):
            parser.error("Use --list on its own")
        print(json.dumps(json.loads(fetch("/games.json")), indent=2, ensure_ascii=False))
        return 0
    if not args.game:
        parser.error("Provide a game or use --list")
    uid, name = resolve(args.game.strip(), bundled=bundled)
    base = f"/packs/{uid}/"
    raw = fetch(base + "index.json", optional=True)
    if raw is None and bundled:
        raise ValueError("Game absent from the bundled snapshot. Check the live catalog when connected.")
    if raw is None:
        print(json.dumps({"universeId": uid, "game": name, "packs": [], "status": "no_pack"}, ensure_ascii=False))
        return 3
    index = json.loads(raw)
    if index["universeId"] != uid:
        raise ValueError("Wrong game index")
    if args.out is None:
        print(json.dumps(index, indent=2, ensure_ascii=False))
        return 0
    options = [p for p in index["packs"] if (args.pack is None or p["slug"] == args.pack)
               and (args.version is None or p["version"] == args.version)]
    if choice and (len(options) != 1 or options[0]["sha256"] != choice["sha256"]):
        raise ValueError("Selected pack changed or is unavailable. Show fresh previews before choosing again.")
    if len({p["slug"] for p in options}) != 1:
        raise ValueError("Choose one available --pack and version from the game index")
    entry = max(options, key=lambda p: p["version"])
    if not re.fullmatch(SLUG, entry["slug"]) or type(entry["version"]) is not int or entry["version"] < 1:
        raise ValueError("Invalid archive path")
    blob = fetch(base + "{slug}/v{version}.zip".format(**entry))
    unpack(blob, entry, uid, args.out, bundled=bundled)
    print(json.dumps({"game": index["game"], "universeId": uid, "out": str(args.out.resolve()),
                      "disclaimer": index["disclaimer"], **entry, "bundled": bundled},
                     ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(run_cli(main))
