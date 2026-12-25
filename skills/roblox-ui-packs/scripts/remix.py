#!/usr/bin/env python3
"""Compile a selection of checked pack data into editable Figma Plugin API code."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys
from xml.etree import ElementTree


def walk(node):
    yield node
    for child in node.get("children", []):
        yield from walk(child)


def options(items):
    result = {}
    for arg in items:
        key, equal, value = arg.partition("=")
        if not equal or not value or key in result:
            raise ValueError(f"Expected unique KEY=VALUE, got {arg}")
        result[key] = value
    return result


def apply_icons(args, meta, parts, active):
    """Import only explicitly requested vectors from this game's chosen style."""
    source = getattr(args, "icons_from", None)
    swaps = options(getattr(args, "icon", []))
    additions = options(getattr(args, "add_icon", []))
    if not source and not swaps and not additions:
        return {}
    if not source or not (swaps or additions):
        raise ValueError("Use --icons-from with --icon NODE=KEY or --add-icon KEY=X,Y,SIZE")
    sheet = json.loads((source / "pack.json").read_bytes())
    if (sheet["schema"] != 1 or sheet.get("styleName") not in ("Simple", "Refined")
            or sheet["game"]["universeId"] != meta["game"]["universeId"]):
        raise ValueError("Choose an icon style from the same game as the layout")
    imported = {}

    def vector(key):
        if not re.fullmatch(r"[a-z0-9-]{1,64}", key) or key not in sheet["art"]:
            raise ValueError(f"Unknown icon {key}")
        slug = "selected-" + key
        if slug in meta["art"]:
            raise ValueError(f"Icon name collision for {key}")
        imported[slug] = (source / "art" / (key + ".svg")).read_text()
        return dict(asset=slug, name=sheet["styleName"] + " / " + key, swapped=True)

    for node_key, key in swaps.items():
        node = active[node_key]
        if node["type"] != "ART" or node.get("swapped"):
            raise ValueError(f"Choose an unswapped ART node for {node_key}")
        preserve_size(args.folder, node)
        node.update(vector(key))
    for key, placement in additions.items():
        if len(parts) != 1 or parts[0]["type"] != "FRAME":
            raise ValueError("Select a single frame to add icons")
        x, y, size = map(int, placement.split(","))
        frame = parts[0]
        if size <= 0 or min(x, y) < 0 or x + size > frame["width"] or y + size > frame["height"]:
            raise ValueError("Keep the entire icon inside the frame")
        node = dict(type="ART", x=x, y=y, width=size, height=size, opacity=1, **vector(key))
        frame.setdefault("children", []).append(node)
    return imported


def preserve_size(folder, node):
    if not re.fullmatch(r"[a-z0-9-]{1,64}", node["asset"]):
        raise ValueError("Invalid artwork name")
    bounds = ElementTree.parse(folder / "art" / (node["asset"] + ".svg")).getroot()
    for dim in ("width", "height"):
        if dim not in node:
            node[dim] = float(bounds.attrib[dim])


def compile_pack(args):
    folder = args.folder
    meta = json.loads((folder / "pack.json").read_text())
    if meta["schema"] != 1:
        raise ValueError("Unsupported pack schema")
    layout = json.loads((folder / "layout.json").read_text())
    tokens = json.loads((folder / "tokens.json").read_text())
    nodes = {n["key"]: n for n in walk(layout)}
    if len(nodes) != sum(1 for _ in walk(layout)):
        raise ValueError("Duplicate node key in layout")
    selected = args.part or [layout["key"]]
    groups = meta.get("groups", {})
    keys = [k for p in selected for k in groups.get(p, [p])]
    if len(set(keys)) != len(keys):
        raise ValueError("Duplicate parts")
    parts = [nodes[key] for key in keys]
    if not parts:
        raise ValueError("Empty selection")
    if any(n["key"] in keys for p in parts for n in list(walk(p))[1:]):
        raise ValueError("Choose either a parent or its child")
    active = {n["key"]: n for p in parts for n in walk(p)}
    for key, value in options(args.text).items():
        node = active[key]
        if node["type"] != "TEXT":
            raise ValueError(f"{key} isn't a label")
        node.update(text=value, edited=True)
    for key, value in options(args.place).items():
        if key not in keys:
            raise ValueError(f"Select {key} as a top-level part before moving it")
        x, y = map(int, value.split(","))
        node = active[key]
        if "center" in node:
            node["center"] = [x, y]
        else:
            node.update(x=x, y=y)
    for key, asset in options(args.art).items():
        if active[key]["type"] != "ART" or asset not in meta["art"]:
            raise ValueError(f"Invalid artwork swap {key}={asset}")
        node = active[key]
        preserve_size(folder, node)
        node.update(asset=asset, name=asset, swapped=True)
    colors = {}
    for key, value in options(args.color).items():
        original = tokens.get(key, key)
        source = original if isinstance(original, list) else [original]
        target = value.split(",")
        if len(source) != len(target) or not all(isinstance(h, str) and re.fullmatch("#[a-fA-F0-9]{6}", h)
                                                 for h in source + target):
            raise ValueError("Supply one #RRGGBB per original stop, separated by commas")
        colors.update(zip(map(str.lower, source), target))
    art = apply_icons(args, meta, parts, active)
    for n in active.values():
        if n["type"] == "ART":
            slug = n["asset"]
            if slug in art:
                continue
            if not re.fullmatch(r"[a-z0-9-]{1,64}", slug):
                raise ValueError("Invalid artwork name")
            art[slug] = (folder / "art" / (slug + ".svg")).read_text()
    data = json.dumps(dict(name=args.name or meta["source"]["screen"], parts=parts, art=art,
                           pageId=args.page), separators=(",", ":"), allow_nan=False)
    data = re.sub(r"#[0-9a-fA-F]{6}\b", lambda m: colors.get(m[0].lower(), m[0]), data)
    renderer = Path(__file__).with_name("render.js").read_text()
    return "const pack = JSON.parse(" + json.dumps(data) + ");\n" + renderer


def compact_script(script):
    """Share repeated data in large packs without changing the renderer."""
    if len(script) < 49000:
        return script
    payload, renderer = script.split(";\n", 1)
    data = json.loads(payload[len("const pack = JSON.parse("):-1])
    # Pick common JSON and SVG fragments, including repeated field names.
    pieces = Counter(re.findall(r'"[^"\\]{1,80}":|\b[a-zA-Z0-9_.-]{4,50}\b|[a-zA-Z]+=\\"', data))
    # Repeated shapes and paint definitions in detailed vector illustrations.
    pieces.update(re.findall(r"<(?:path|ellipse|rect|stop|circle|polygon) [^<>]{8,400}/>", data))
    for token in [' stroke-linecap=\\"round\\" stroke-linejoin=\\"round\\"/>',
                  '<path d=\\"', '\\" fill=\\"#', '\\" stroke=\\"', '\\" stroke-width=\\"',
                  '{"type":"SOLID","color":{"hex":"#', '","opacity":1}', '"strokeAlign":"OUTSIDE"',
                  '"type":"TEXT","text":"', '","name":"', ',"width":',',"height":',
                  '"font":{"family":"', '","style":"', '","key":"', '","center":[', ',"fills":[',
                  '{"type":"RECTANGLE","x":', '{"type":"FRAME","x":', ',"cornerRadius":0',
                  '"type":"ART","x":', ',"y":','"opacity":1,','"strokeJoin":"ROUND"',
                  '"type":"DROP_SHADOW","color":{"hex":"#', ',"visible":true,"blendMode":"NORMAL"']:
        pieces[token] = data.count(token)
    if re.search(r'[\uE000-\uE3FF]', data):
        raise ValueError('Private-use characters are reserved in compact packs. Select smaller groups with --part.')
    table = []
    for token in sorted(pieces, key=lambda s: -len(s)):
        if len(token) < 4 or pieces[token] < 3 or data.count(token) * (len(token)-1) < len(token)+9:
            continue
        code = chr(0xE000 + len(table))
        table.append(token)
        data = data.replace(token, code)
        if len(table) == 1024:
            break
    js = ("const fragments=" + json.dumps(table, separators=(",", ":")) + ";\n"
          "const pack = JSON.parse(" + json.dumps(data, ensure_ascii=False) +
          ".replace(/[\\uE000-\\uE3FF]/g, c=>fragments[c.charCodeAt(0)-57344]));\n" + renderer)
    if len(js) > 50000:
        raise ValueError("This layout exceeds the Figma call size. Select smaller groups with --part.")
    return js


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("folder", type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--local", action="store_true", help="Skip the cloud request size limit and compression for local_figma")
    p.add_argument("--page", help="Target Figma page ID")
    p.add_argument("--name", help="New frame name")
    p.add_argument("--icons-from", type=Path, help="Selected same-game icon pack")
    p.add_argument("--icon", action="append", default=[], metavar="NODE=KEY")
    p.add_argument("--add-icon", action="append", default=[], metavar="KEY=X,Y,SIZE")
    for name in ["part", "text", "place", "art", "color"]:
        p.add_argument("--" + name, action="append", default=[])
    try:
        args = p.parse_args()
        script = compile_pack(args)
        if not args.local:
            script = compact_script(script)
        with args.out.open("x") as f:
            f.write(script)
        print(args.out.resolve())
    except (OSError, KeyError, ValueError) as exc:
        sys.exit("Remix failed (check selection and keys in pack.json and layout.json): " + str(exc))
