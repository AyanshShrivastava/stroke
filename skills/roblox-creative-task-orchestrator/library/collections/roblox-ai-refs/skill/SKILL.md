---
name: roblox-visual-refs
description: Local library of real Roblox game art, interface captures, creator posts on X and sound effects (GUI styles, HUDs, icons, buttons, game thumbnails by genre, logos, VFX, animation, cutscenes, Roblox docs screenshots). Use BEFORE designing or building any Roblox GUI, menu, HUD, icon, button, shop, thumbnail, logo, VFX or animation, to look at real examples instead of guessing a style.
---

# Roblox visual reference library

Library root: `<path-to-roblox-ai>` (github.com/isaiahagi/roblox-ai)

## How to use

1. Find candidates:
   - If the `roblox-refs` MCP tools are available, call `search_references` (e.g. "pet shop").
   - Otherwise, pick the folder that fits the task (table below) and list it. From a shell, `uv run --project <path-to-roblox-ai>/tools roblox-refs --root <path-to-roblox-ai> search pet shop` searches the whole library.
2. Filenames and folders name the subject. Each game folder has a `game.json`
   and a note on what to study.
3. Look at 3-6 matching images, with `view_references` or the Read tool, and note layout, spacing, colors, outline thickness, font weight and hierarchy.
4. Build an ORIGINAL version in the game's own style. Never copy logos, thumbnails or distinctive artwork of other games 1:1.

If the user has a fixed house style, that style wins; use the library only for layout and composition ideas.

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

Find images fast with Glob, e.g. `<path-to-roblox-ai>/ui-styles/**/*shop*`.

From a shell, `roblox-refs show <path>` gives dimensions without opening the file, `palette` gives the colour script, and `pack` writes a short brief for a model that cannot browse. `doctor` checks the checkout is structurally sound and contains none of the patterns in [SECURITY.md](../SECURITY.md).

Other agents have their own copy of this skill under [agents/](../agents/). Keep those in step with this file when the folder table changes.

## Rights

Reference does not mean free to reuse. The audio in `sfx/cc0-audio/` is released under CC0. Treat everything else as inspiration unless its license says otherwise.
