# Roblox visual reference library

You have access to a local library of Roblox reference material: GUI styles,
HUDs, icons, buttons, shop and inventory screens, game thumbnails by genre,
logos, VFX, animation, cutscenes, map references, and screenshots of the Roblox
Studio documentation.

Library root: the clone of `github.com/isaiahagi/roblox-ai`, or `$ROBLOX_REFS_ROOT`
if that variable is set.

## When to use it

Use it **before** you design or build any of the following:

- a GUI, menu, HUD, shop, inventory, settings panel or reward screen
- an icon, button, logo or game thumbnail
- a visual effect, animation, cutscene or camera move
- a map, environment, lighting pass or set-dressing layout

Do not guess a style when there are six shipped examples on disk.

## How to search

1. **If the `roblox-refs` MCP tools are available**, call
   `search_references` with two or three words, for example `pet shop` or
   `dark settings`. Then call `view_references` on the best two to six paths.
2. **From a shell**, run:
   ```
   uv run --project <root>/tools roblox-refs --root <root> search pet shop
   ```
3. **By folder**, use the table below. Folder and file names carry the subject.
4. Open three to six images and read them, rather than one.

## Where to look

| Task | Folder |
| :--- | :--- |
| What a genre looks like (official icons and thumbnails) | `game-refs/`, `thumbnails/` |
| Real in-game menus, shops and HUDs | `ui-styles/` |
| Stud HUDs and sports menus | `visual-refs/studs-ui/`, `visual-refs/sports/` |
| Icons and logos | `visual-refs/icons/`, `logos/` |
| Maps, environments, lighting | `map-refs/`, `x-refs/maps.md` |
| VFX | `x-refs/vfx.md` |
| Animation and combat feel | `x-refs/animation.md`, `x-refs/combat.md`, `motion-references/animation/` |
| Cutscenes and camera | `x-refs/cinematics.md`, `motion-references/camera/` |
| Interface motion and tooling | `x-refs/ui.md` |
| Models | `x-refs/models.md` |
| Systems and physics | `x-refs/systems.md` |
| Studio feature screenshots | `roblox-docs/` |
| Sound | `sfx/cc0-audio/` (CC0), `x-refs/audio.md` |

## Real games and creator posts

- `roblox-refs games <words>`, or the `search_games` MCP tool: real Roblox
  experiences with their link, official art and a note on what the art does well.
- `roblox-refs posts <words>`, or `search_posts`: posts by Roblox creators on X.
- `roblox-refs fetch --category <name>` downloads their videos and images into
  `x-refs/media/` (ask first: it is large). Then open the files, or use the
  `view_post` MCP tool. If you only saw a still, do not describe the motion.

## What to extract from a reference

Read these in order and write them down before you build:

1. **Layout** — the grid, the gutters, where the eye goes first.
2. **Type scale** — how many sizes appear, and which one carries numbers.
3. **Colour roles** — background, surface, stroke, text, accent, danger.
4. **Shape language** — corner radius, stroke weight, solid or glass.
5. **States** — hover, pressed, disabled, locked, cooldown.

## Rules

- **Build an original version.** Take the structure and the principles; do not
  copy another game's logo, artwork, icons, fonts or exact layout.
- **If the user has a house style, that style wins.** Use the library only for
  composition and layout ideas.
- **Never reuse audio except `sfx/cc0-audio/`**, which is CC0. Everything else is
  inspiration only unless its own licence says otherwise.
- **Say what you used.** When you finish, name the reference folders you looked
  at, so the next person can find them.
- **Do not fetch from the internet** to extend the library. References are added
  by a human who has the rights to them; see `references/README.md`.
