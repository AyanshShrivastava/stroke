# Antigravity workspace rules — Roblox

Copy this file into the rules location your Antigravity workspace reads, or
paste the sections into an existing rules file. It is plain Markdown on purpose,
so it survives being copied between editors.

The reference library is at `<path-to-roblox-ai>` (or `$ROBLOX_REFS_ROOT`). It is
a local clone and needs no network access.

## Reference-first workflow

Before writing UI, art, VFX, animation or map code:

1. Choose a folder from the table below and open three to six images.
2. Extract, in writing: the layout grid, the type scale, the colour roles, the
   corner radius and stroke weight, and the button states.
3. Rebuild the structure with your own artwork.
4. Never copy another game's logo, icons, fonts or exact layout.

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

Search from a shell with:

```
uv run --project <root>/tools roblox-refs --root <root> search <words>
```

## Implementation rules

- **Server authority.** Currency, rewards, purchases, progression and inventory
  are decided on the server. The client sends intent.
- **Validate remotes.** Check argument types, ranges and ownership, and rate
  limit anything a player can spam.
- **No invented APIs.** If you are not sure a property or method exists, check
  `roblox-docs/` or the API reference. A plausible-looking property that does
  not exist is worse than a comment saying you were unsure.
- **No silent fallbacks.** If a DataStore read fails, log it and tell the
  player; do not quietly reset their save.
- **Prefer layouts to offsets** in every `ScreenGui`.
- **Keep the diff small.** Do not reformat files you were not asked to change.

## Before you say you are done

- List the reference folders you opened.
- List what you actually ran or tested in Studio, and what you did not.
- Do not claim something works if you only reasoned about it.
