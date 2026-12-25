"""Contact sheets and exports for the roblox-thumbnails scripts. Uses Pillow when it is installed; without it the
functions say so and return None, and the scripts carry on (the single images are still saved)."""
import os
import re
import shutil
import subprocess
import sys

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:  # optional
    Image = None


def have_pillow():
    return Image is not None


def _font(size):
    for name in ("DejaVuSans-Bold.ttf", "Arial Bold.ttf", "Arial.ttf", "Helvetica.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            pass
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def plain(text):
    """Drop emoji and symbols most fonts can't draw, and the empty brackets they leave ("[🔥] Game" -> "Game")."""
    text = re.sub(r"[\U0001F000-\U0001FFFF\u2190-\u2BFF\uFE0F\u200D]", "", text)
    text = re.sub(r"[\[(]\s*[\])]", "", text)
    return re.sub(r"\s{2,}", " ", text).strip()


def contact_sheet(items, out_path, cols=4, tile_w=480, title=None):
    """items: [(image_path, caption)] -> one labelled grid image. Returns out_path, or None without Pillow."""
    if Image is None or not items:
        return None
    tiles = []
    for path, caption in items:
        try:
            im = Image.open(path).convert("RGB")
        except Exception:
            continue
        h = round(tile_w * im.height / im.width)
        tiles.append((im.resize((tile_w, h)), caption))
    if not tiles:
        return None
    tile_h = max(t.height for t, _ in tiles)
    pad, label_h = 12, 44
    head = 56 if title else 0
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (tile_w + pad) + pad, head + rows * (tile_h + label_h + pad) + pad), (245, 244, 240))
    draw = ImageDraw.Draw(sheet)
    if title:
        draw.text((pad, 14), title, fill=(20, 20, 20), font=_font(26))
    small = _font(15)
    for i, (im, caption) in enumerate(tiles):
        x = pad + (i % cols) * (tile_w + pad)
        y = head + pad + (i // cols) * (tile_h + label_h + pad)
        sheet.paste(im, (x, y))
        lines = [plain(line) for line in (caption or "").split("\n")[:2]]
        for j, line in enumerate(lines):
            while line and draw.textlength(line, font=small) > tile_w:
                line = line[:-2]
            draw.text((x, y + im.height + 4 + j * 19), line, fill=(30, 30, 30), font=small)
    sheet.save(out_path, quality=88)
    return out_path


def export(src, dst, width, height):
    """Crop to the target aspect (centered) and resize: 1920x1080 JPG for thumbnails, 512x512 PNG for icons."""
    if Image is not None:
        im = Image.open(src).convert("RGB")
        target = width / height
        if im.width / im.height > target:
            w = round(im.height * target)
            im = im.crop(((im.width - w) // 2, 0, (im.width - w) // 2 + w, im.height))
        elif im.width / im.height < target:
            h = round(im.width / target)
            im = im.crop((0, (im.height - h) // 2, im.width, (im.height - h) // 2 + h))
        im = im.resize((width, height), Image.LANCZOS)
        if dst.lower().endswith((".jpg", ".jpeg")):
            im.save(dst, quality=92)
        else:
            im.save(dst)
        return dst
    if sys.platform == "darwin" and shutil.which("sips"):  # macOS without Pillow: resize only (no crop)
        fmt = "jpeg" if dst.lower().endswith((".jpg", ".jpeg")) else "png"
        subprocess.run(["sips", "-s", "format", fmt, "-z", str(height), str(width), src, "--out", dst],
                       check=True, capture_output=True)
        return dst
    return None


def pillow_hint():
    return "Install Pillow for contact sheets and exports: python3 -m pip install pillow"


if __name__ == "__main__":
    # usage: sheet.py out.jpg img1.png img2.png ...   (a quick grid of any images, captioned with their file names)
    out, paths = sys.argv[1], sys.argv[2:]
    made = contact_sheet([(p, os.path.basename(p)) for p in paths], out)
    print(made or pillow_hint())
