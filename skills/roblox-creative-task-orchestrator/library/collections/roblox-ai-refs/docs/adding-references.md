# Adding references

How to put a new image, clip or sound into the library so it is searchable, and
so the next person can tell where it came from.

Read [`references/curation-standard.md`](../references/curation-standard.md)
first. This page is the mechanics; that page is the bar.

## Before you start

Ask the four questions from the curation standard. If you cannot answer "what
does it teach" in one sentence, do not add the file.

## 1. Choose the collection

| The file shows | Collection |
| :--- | :--- |
| A screen, menu, HUD, shop, inventory, icon, button | `ui-styles/` |
| A game that is not in the library yet | `game-refs/<genre>/<game>/` with a `game.json` |
| A map, environment, lighting pass, set dressing | `map-refs/` |
| A creator's post about an effect, animation or build | one line in `x-refs/<category>.jsonl` |
| A camera or animation frame from Roblox's docs | `motion-references/` |
| A game thumbnail or icon | `game-refs/`, `thumbnails/` |
| Branding | `logos/` |
| A sound | `sfx/` |
| A Studio panel or documentation page | `roblox-docs/` |

If it fits none of them, it does not belong in the library. Adding a new
top-level folder also means adding it to `COLLECTIONS` in
`tools/src/roblox_refs/catalog.py`, or `roblox-refs verify` will reject it.

## Games and posts

**A game** is a folder `game-refs/<genre>/<slug>/` holding the official icon and
thumbnails, a `game.json` and a `README.md`. Copy an existing folder, change every
field, and record the date you read the numbers.

**A post** is one line in `x-refs/<category>.jsonl` with `id`, `url`, `handle`,
`date`, `media`, `category`, `note` and `preview` (the post's own picture on
`pbs.twimg.com`), plus its row in the matching `.md` table. Do not commit the
video or image: `roblox-refs fetch` downloads them locally.

Then run `uv run --project tools roblox-refs records`.

## 2. Choose the folder

One folder per subject or technique, not per source. `shrine-parking-lot/` is a
folder; `references-from-x/` is a dump.

Inside a collection the folder name is what search ranks second, after the
filename. Name it the way someone would search: `43-dark-mode-pro` beats
`batch-3`.

## 3. Name the file

- Lowercase, hyphen-separated, ASCII only.
- Describe the subject, not the source: `shrine-gate-close-up.jpg`, not
  `tweet-12.jpg`.
- Keep a numeric prefix only when the folder is an ordered sequence.
- Do not put a creator's handle in the filename. Attribution goes in the folder
  `README.md`, where it can carry a link and a licence.

## 4. Strip the metadata

Screenshots and saves carry EXIF, colour profiles, XMP blocks and sometimes a
trailing payload after the image data. None of that belongs in a reference
library.

```python
from PIL import Image

with Image.open(source) as image:
    image.convert("RGB").save(target, "JPEG", quality=88, optimize=True, progressive=True)
```

Re-encoding rather than copying is deliberate: it drops the metadata and proves
the file is a real image rather than a renamed archive.

Rules of thumb:

- Long edge at least 1200 px for a full-screen reference.
- Keep stills under about 2 MB. Quality 85-90 is usually indistinguishable at
  that size.
- Video under 25 MB, trimmed to the seconds that matter.
- Audio under 5 MB per clip.
- Never commit an SVG, an HTML file, a `.url` shortcut or an archive. `verify`
  rejects anything that is not in `KINDS`.

## 5. Write the folder README

Every media folder gets a `README.md`. The shape:

```text
# <Subject>

One paragraph on what this folder is for.

## Source
Creator, link, licence status.

## What to learn
Two to six concrete, named observations.

## What to change
What not to copy.
```

If the folder holds several shots of the same thing, add a table of files and
what each one is for. See
[`map-refs/japanese-shrine-parking/README.md`](../map-refs/japanese-shrine-parking/README.md)
for a worked example.

## 6. Check it

```bash
uv run --project tools pytest tools
uv run --project tools roblox-refs verify --images
```

`verify` reports media outside the catalog, collections with no README, empty
files and undecodable images. `pytest` also checks that the README's file counts
still match what is tracked.

## 7. Commit

One subject per commit. The message should say what the file teaches, not just
that it was added:

```text
Add close-up shrine gate map reference

Companion shot at player eye level, centred on the gate. Shows the
focal-point treatment and prop grouping that the wide shot cannot.
```

If the file came from someone else, name them and say that it is inspiration
only.

## What not to commit

- Anything you had to log in to capture, and any file that came with a cookie,
  token or session.
- A screenshot of a screenshot.
- Ten frames of the same effect that are visually identical.
- A file whose only value is the creator's name.
- Anything with a script, macro or embedded link.
