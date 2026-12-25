---
name: roblox-visual-refs
description: Local library of real Roblox game art, interface captures, creator posts on X and sound effects (GUI styles, HUDs, icons, buttons, game thumbnails by genre, logos, VFX, animation, cutscenes, map references, Roblox docs screenshots). Use BEFORE designing or building any Roblox GUI, menu, HUD, icon, button, shop, thumbnail, logo, VFX, animation or map, to look at real examples instead of guessing a style.
---

# Roblox visual reference library

Library root: `<path-to-roblox-ai>` (github.com/isaiahagi/roblox-ai), or
`$ROBLOX_REFS_ROOT` if set.

## How to use

1. Find candidates with `roblox_refs_search` if the plugin is installed, or with
   `search_references` if the MCP server is running. Otherwise use `glob` on the
   folder that fits the task.
2. Open three to six of the results with the `read` tool and look at them. One
   image is not enough to see a convention; six is enough to see which parts are
   universal.
3. Note the layout grid, the type scale, the colour roles, the shape language and
   the button states before writing any code.
4. Build an ORIGINAL version. Never copy another game's logo, artwork, icons or
   fonts 1:1.

If the user has a fixed house style, that style wins. Use the library only for
layout and composition ideas.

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

## Rules

- Take the structure, not the artwork.
- `sfx/cc0-audio/` is CC0. Everything else is inspiration only unless its own
  licence says otherwise.
- When you finish, name the reference folders you used.
- Do not fetch references from the internet. A human adds them, because only a
  human can check the rights.
