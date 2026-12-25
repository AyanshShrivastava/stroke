#!/usr/bin/env python3
"""
Generates crisp monochrome Stroke desktop icons (PNG, ICNS, ICO) using pure Python (struct + zlib)
with supersampled anti-aliasing — zero external image packages required.
"""
import math
import os
import struct
import subprocess
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src-tauri", "icons")
os.makedirs(OUT, exist_ok=True)


def clamp(x, lo=0.0, hi=1.0):
    return lo if x < lo else (hi if x > hi else x)


def sd_rounded_box(px, py, cx, cy, hw, hh, r):
    dx = abs(px - cx) - (hw - r)
    dy = abs(py - cy) - (hh - r)
    return math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0) - r


def sd_capsule(px, py, ax, ay, bx, by, r):
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay))
    return math.hypot(pax - bax * h, pay - bay * h) - r


def render_rgba(size, supersample=3):
    buf = bytearray(size * size * 4)
    inv = 1.0 / (size * supersample)
    # 3 slanted geometric stroke blades in normalized [0, 64] coords
    blades = [
        ((15.8, 43.3), (27.4, 20.5), 4.6, 1.0),
        ((27.5, 47.9), (42.2, 18.7), 5.0, 1.0),
        ((42.8, 46.5), (52.1, 27.9), 4.2, 0.72),
    ]
    for y in range(size):
        for x in range(size):
            r_acc = g_acc = b_acc = a_acc = 0.0
            for sy in range(supersample):
                for sx in range(supersample):
                    nx = (x * supersample + sx + 0.5) * inv * 64.0
                    ny = (y * supersample + sy + 0.5) * inv * 64.0
                    # Rounded square macOS-style app tile
                    bg_d = sd_rounded_box(nx, ny, 32.0, 32.0, 29.0, 29.0, 13.5)
                    bg_a = clamp(0.5 - bg_d * 0.9)
                    if bg_a <= 0.0:
                        continue
                    # Subtle dark obsidian gradient background (#15151a -> #09090c)
                    t = clamp((nx + ny) / 128.0)
                    br = 21.0 * (1.0 - t) + 9.0 * t
                    bg = 21.0 * (1.0 - t) + 9.0 * t
                    bb = 27.0 * (1.0 - t) + 12.0 * t
                    # Subtle hairline inner glow ring
                    rim = clamp(1.0 - abs(bg_d + 0.7) * 1.4) * 0.16
                    pr = br + 200.0 * rim
                    pg = bg + 205.0 * rim
                    pb = bb + 225.0 * rim
                    # Composite subtle aurora wash in top-right corner (Mist DNA)
                    d_orb = math.hypot(nx - 48.0, ny - 14.0)
                    orb = math.exp(-(d_orb * d_orb) / 520.0) * 0.24
                    pr = pr * (1.0 - orb) + 138.0 * orb
                    pg = pg * (1.0 - orb) + 122.0 * orb
                    pb = pb * (1.0 - orb) + 255.0 * orb
                    d_orb2 = math.hypot(nx - 16.0, ny - 52.0)
                    orb2 = math.exp(-(d_orb2 * d_orb2) / 520.0) * 0.18
                    pr = pr * (1.0 - orb2) + 86.0 * orb2
                    pg = pg * (1.0 - orb2) + 204.0 * orb2
                    pb = pb * (1.0 - orb2) + 200.0 * orb2

                    for (ax, ay), (bx, by), rad, alpha in blades:
                        d = sd_capsule(nx, ny, ax, ay, bx, by, rad)
                        fa = clamp(0.5 - d * 1.0) * alpha
                        if fa > 0.0:
                            pr = pr * (1.0 - fa) + 247.0 * fa
                            pg = pg * (1.0 - fa) + 247.0 * fa
                            pb = pb * (1.0 - fa) + 249.0 * fa

                    r_acc += pr * bg_a
                    g_acc += pg * bg_a
                    b_acc += pb * bg_a
                    a_acc += bg_a
            n = float(supersample * supersample)
            i = (y * size + x) * 4
            if a_acc > 0.0:
                buf[i] = int(clamp(r_acc / a_acc / 255.0) * 255)
                buf[i + 1] = int(clamp(g_acc / a_acc / 255.0) * 255)
                buf[i + 2] = int(clamp(b_acc / a_acc / 255.0) * 255)
                buf[i + 3] = int(clamp(a_acc / n) * 255)
    return bytes(buf)


def encode_png(size, rgba):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = size * 4
    for y in range(size):
        raw.append(0)
        raw.extend(rgba[y * stride : (y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")


def write_png(name, size, ss=3):
    path = os.path.join(OUT, name)
    data = encode_png(size, render_rgba(size, ss))
    with open(path, "wb") as f:
        f.write(data)
    return path, data


def write_ico(entries):
    # Modern PNG-in-ICO format supported by Windows Vista+ and Tauri
    header = struct.pack("<HHH", 0, 1, len(entries))
    offset = 6 + 16 * len(entries)
    dirs = bytearray()
    payload = bytearray()
    for size, data in entries:
        w = 0 if size >= 256 else size
        dirs.extend(struct.pack("<BBBBHHII", w, w, 0, 0, 1, 32, len(data), offset))
        payload.extend(data)
        offset += len(data)
    with open(os.path.join(OUT, "icon.ico"), "wb") as f:
        f.write(header + bytes(dirs) + bytes(payload))


def main():
    p32, d32 = write_png("32x32.png", 32, 4)
    _, d128 = write_png("128x128.png", 128, 3)
    write_png("128x128@2x.png", 256, 2)
    _, d256 = write_png("icon.png", 256, 2)
    _, d16 = write_png("16x16.png", 16, 4)
    _, d64 = write_png("64x64.png", 64, 3)
    # Remove helper intermediates after packing ico if not needed
    write_ico([(16, d16), (32, d32), (64, d64), (128, d128), (256, d256)])
    os.remove(os.path.join(OUT, "16x16.png"))
    os.remove(os.path.join(OUT, "64x64.png"))

    # Generate macOS icon.icns via iconutil when available
    iconset = os.path.join(OUT, "stroke.iconset")
    os.makedirs(iconset, exist_ok=True)
    sizes = [16, 32, 128, 256, 512]
    for s in sizes:
        with open(os.path.join(iconset, f"icon_{s}x{s}.png"), "wb") as f:
            f.write(encode_png(s, render_rgba(s, 2 if s >= 256 else 3)))
        with open(os.path.join(iconset, f"icon_{s}x{s}@2x.png"), "wb") as f:
            f.write(encode_png(s * 2, render_rgba(s * 2, 1 if s >= 512 else 2)))
    if subprocess.run(["which", "iconutil"], capture_output=True).returncode == 0:
        subprocess.run(["iconutil", "-c", "icns", iconset, "-o", os.path.join(OUT, "icon.icns")], check=True)
    import shutil
    shutil.rmtree(iconset, ignore_errors=True)
    print("Generated icons in", OUT, sorted(os.listdir(OUT)))


if __name__ == "__main__":
    main()
