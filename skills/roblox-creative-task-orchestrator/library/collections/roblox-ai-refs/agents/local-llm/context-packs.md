# Context packs for local models

A context pack is a small, task-specific slice of the library: a handful of
filenames plus a written breakdown. It is what you paste into a local model
instead of the whole index.

Target 400-800 tokens. Past about 2,000 the model starts ignoring the middle of
the prompt, which is exactly where your reference description will be.

## Building one

Search, then trim:

```bash
# 1. What is there? Eight results is plenty.
uv run --project <root>/tools roblox-refs --root <root> search "shop grid" --json \
  | head -c 4000

# 2. Which collection is richest for this task?
uv run --project <root>/tools roblox-refs --root <root> stats

# 3. Only the paths, when you just want to list them for the model.
uv run --project <root>/tools roblox-refs --root <root> search "dark hud"
```

Then write the pack by hand. Do not paste raw JSON; it wastes tokens on fields
the model cannot use.

## Template

```text
TASK
Build a shop screen for a simulator game. Currency at the top right, a 4x3 grid
of items, one featured item, and a close button.

REFERENCES
visual-refs/studs-ui/Stud-Shop.png
ui-styles/130-real-game-guis/<one-shipped-shop>.png
ui-styles/120-community-shops/<one-product-card>.webp

STYLE
Palette   bg #1b1f2a, surface #232936, stroke #303849,
          text #eef2f9, accent #ffcc4d, danger #e05a5a
Shape     radius 12, stroke 2, one drop shadow at 0 4 12
Type      title 28 bold, heading 20 bold, body 16, price 18 bold
Spacing   8 px grid, panel padding 16, grid gutter 12
States    normal, hover (lighten 8%), pressed (scale 0.96),
          locked (50% alpha + padlock icon), owned (checkmark, no price)

RULES
Layout with UIGridLayout and UIPadding. No absolute offsets.
Palette in a ModuleScript table.
```

That pack is about 180 tokens and carries more usable information than three
screenshots.

## If the model has vision

Add one image, not four. A local vision model given four images will average
them into a description of none of them.

Ask for the five extraction points explicitly, and check the answer. If it says
"a modern UI with buttons" you have the wrong model or the wrong prompt, and no
amount of extra context will fix it.

## What not to put in a pack

- The full `README.md` of a collection. It is written for humans choosing a
  direction, not for a model implementing one.
- More than five filenames. The model will pick the first one and ignore the
  rest.
- Raw search JSON.
- Any instruction that starts with "be creative". Local models interpret that as
  "use a purple gradient".
