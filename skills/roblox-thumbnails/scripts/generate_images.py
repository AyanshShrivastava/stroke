#!/usr/bin/env python3
"""Generate Roblox thumbnails and icons with Google's Nano Banana image models (Gemini image generation).

  GEMINI_API_KEY=... python3 generate_images.py briefs.json --out generated
  python3 generate_images.py briefs.json --dry-run        # print the full prompts, call nothing
  python3 generate_images.py briefs.json --only t2,t5     # regenerate some

The key is read from GEMINI_API_KEY (or GOOGLE_API_KEY) and never printed or saved. A Google AI Studio key
(starts with "AIza", from https://aistudio.google.com/apikey) uses the Gemini API; any other key is treated as a
Vertex AI express-mode key. The model defaults to Nano Banana Pro (gemini-3-pro-image) and falls back through
newer and older ids if your key doesn't have it; pass --model to choose.

briefs.json:
{
  "game": "What the game is and how it looks: characters, colors, materials, setting. Prefixed to every prompt.",
  "images": [
    {"id": "t1", "aspect": "16:9", "refs": ["screens/hero.png"], "prompt": "One idea for this image..."},
    {"id": "icon1", "aspect": "1:1", "refs": ["screens/hero.png"], "prompt": "...", "text": false}
  ]
}
Paths in "refs" are relative to the briefs file. "aspect" defaults to 16:9; 1:1 images are treated as icons.
"text": true allows words on the image (default: none). "rules": false drops the default style rules for one image.

Writes <out>/<id>.png, then (with Pillow, or sips on macOS) <out>/upload/<id>.jpg at 1920x1080 for thumbnails and
<out>/upload/<id>.png at 512x512 for icons, and <out>/sheet.jpg with every image.
"""
import argparse
import base64
import json
import mimetypes
import os
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sheet  # noqa: E402

MODELS = ["gemini-3-pro-image", "gemini-3-pro-image-preview", "gemini-3.1-flash-image", "gemini-2.5-flash-image"]

THUMB_RULES = (
    "Make a 16:9 Roblox game thumbnail. Style: a polished, softly lit 3D render that stays faithful to the game's own "
    "look in the reference images (same characters, shapes, colors and materials), only cleaner and brighter. Keep it "
    "simple and readable at a small size: one main subject, at most one or two supporting elements, big shapes, a "
    "clean uncluttered background with plenty of empty space. No crowds, no clouds of debris, no confetti, no piles of "
    "coins, no busy scenery. Ignore all UI, HUD, signs and text in the references. No blood or gore. ")
ICON_RULES = (
    "Make a square Roblox game icon. Style: a polished, softly lit 3D render faithful to the game's own look in the "
    "reference images. One subject, big and centered, filling most of the square, with a strong silhouette on a plain "
    "bright background. Readable at 50 pixels wide. Ignore all UI, HUD and text in the references. No blood or gore. ")
NO_TEXT = "No text, words, letters, numbers or logos anywhere in the image. "


def api_key():
    key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not key:
        raise SystemExit("Set GEMINI_API_KEY first (a Google AI Studio key from https://aistudio.google.com/apikey).")
    return key.strip()


def endpoint(key, model):
    if key.startswith("AIza"):
        return f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    return f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent"


def image_part(path):
    mime = mimetypes.guess_type(path)[0] or "image/png"
    if mime not in ("image/png", "image/jpeg", "image/webp"):
        raise SystemExit(f"{path}: use PNG, JPEG or WebP references")
    with open(path, "rb") as f:
        return {"inlineData": {"mimeType": mime, "data": base64.b64encode(f.read()).decode()}}


def prompt_for(brief, game):
    icon = brief.get("aspect", "16:9") == "1:1"
    text = game.strip() + " " if game else ""
    if brief.get("rules", True):
        text += ICON_RULES if icon else THUMB_RULES
    if not brief.get("text", False):
        text += NO_TEXT
    return text + brief["prompt"].strip()


class ModelMissing(Exception):
    pass


def call(key, model, parts, aspect, size):
    config = {"aspectRatio": aspect}
    if size and not model.startswith("gemini-2.5"):
        config["imageSize"] = size
    body = {"contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"responseModalities": ["TEXT", "IMAGE"], "imageConfig": config}}
    data = json.dumps(body).encode()
    for attempt in range(6):
        req = urllib.request.Request(endpoint(key, model), data=data,
                                     headers={"x-goog-api-key": key, "content-type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            detail = e.read()[:2000].decode(errors="replace")
            try:
                detail = json.loads(detail)["error"]["message"]
            except Exception:
                detail = detail[:400]
            if e.code in (400, 401, 403) and ("api key" in detail.lower() or "permission" in detail.lower()
                                              or "billing" in detail.lower()):
                raise SystemExit(f"Google refused the key (HTTP {e.code}): {detail}")
            if e.code == 404 or (e.code == 400 and "model" in detail.lower() and "not" in detail.lower()):
                raise ModelMissing(detail)
            if e.code in (429, 500, 502, 503, 504) and attempt < 5:
                wait = int(e.headers.get("Retry-After") or 0) or 20 * (attempt + 1)
                print(f"    HTTP {e.code}, waiting {wait}s", flush=True)
                time.sleep(wait)
                continue
            raise RuntimeError(f"HTTP {e.code}: {detail}")
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt < 5:
                print(f"    {e}, retrying", flush=True)
                time.sleep(15)
                continue
            raise RuntimeError(str(e))
    raise RuntimeError("gave up after retries")


def first_image(response):
    for c in response.get("candidates", []):
        for p in c.get("content", {}).get("parts", []):
            if "inlineData" in p:
                return base64.b64decode(p["inlineData"]["data"])
    reason = (response.get("candidates") or [{}])[0].get("finishReason") or response.get("promptFeedback")
    raise RuntimeError(f"no image in the answer ({reason})")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("briefs")
    p.add_argument("--out", default="generated")
    p.add_argument("--only", help="comma-separated ids to (re)generate")
    p.add_argument("--model", help=f"image model id (default: first that works of {', '.join(MODELS)})")
    p.add_argument("--size", default="2K", help="1K, 2K or 4K where the model supports it (default 2K)")
    p.add_argument("--dry-run", action="store_true", help="print the prompts and exit")
    args = p.parse_args()

    with open(args.briefs) as f:
        spec = json.load(f)
    base = os.path.dirname(os.path.abspath(args.briefs))
    briefs = spec["images"]
    if args.only:
        wanted = set(args.only.split(","))
        briefs = [b for b in briefs if b["id"] in wanted]
        if not briefs:
            raise SystemExit(f"No briefs with ids {args.only}")
    for b in briefs:
        for r in b.get("refs", []):
            if not os.path.exists(os.path.join(base, r)):
                raise SystemExit(f"{b['id']}: reference not found: {r}")

    if args.dry_run:
        for b in briefs:
            print(f"--- {b['id']} ({b.get('aspect', '16:9')}, refs: {', '.join(b.get('refs', [])) or 'none'})")
            print(prompt_for(b, spec.get("game", "")) + "\n")
        return

    key = api_key()
    models = [args.model] if args.model else MODELS
    os.makedirs(os.path.join(args.out, "upload"), exist_ok=True)
    made, failed = [], []
    for b in briefs:
        aspect = b.get("aspect", "16:9")
        parts = [image_part(os.path.join(base, r)) for r in b.get("refs", [])]
        parts.append({"text": prompt_for(b, spec.get("game", ""))})
        print(f"{b['id']}: generating ({aspect})", flush=True)
        try:
            while True:
                try:
                    data = first_image(call(key, models[0], parts, aspect, args.size))
                    break
                except ModelMissing:
                    if len(models) == 1:
                        raise RuntimeError(f"model {models[0]} isn't available to this key")
                    print(f"    {models[0]} isn't available to this key, trying {models[1]}", flush=True)
                    models.pop(0)
        except RuntimeError as e:
            print(f"    failed: {e}", flush=True)
            failed.append(b["id"])
            continue
        path = os.path.join(args.out, f"{b['id']}.png")
        with open(path, "wb") as f:
            f.write(data)
        icon = aspect == "1:1"
        upload = os.path.join(args.out, "upload", f"{b['id']}.png" if icon else f"{b['id']}.jpg")
        exported = sheet.export(path, upload, 512, 512) if icon else sheet.export(path, upload, 1920, 1080)
        print(f"    saved {path}" + (f" and {upload}" if exported else ""), flush=True)
        made.append((path, b["id"]))

    print(f"Model: {models[0]}")
    if made:
        everything = sorted(f for f in os.listdir(args.out) if f.endswith(".png"))
        s = sheet.contact_sheet([(os.path.join(args.out, f), f[:-4]) for f in everything],
                                os.path.join(args.out, "sheet.jpg"), cols=3, tile_w=560)
        print(f"Contact sheet: {s}" if s else sheet.pillow_hint())
    if failed:
        print(f"Failed: {', '.join(failed)} (rerun with --only {','.join(failed)})")
        sys.exit(1)


if __name__ == "__main__":
    main()
