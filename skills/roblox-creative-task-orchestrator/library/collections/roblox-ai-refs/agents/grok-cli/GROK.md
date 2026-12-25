# Grok CLI — Roblox project instructions

Place this file at the root of the Roblox project as `GROK.md`, alongside the
code you want changed.

Reference library: `<path-to-roblox-ai>` (or `$ROBLOX_REFS_ROOT`). It is a local
clone; no network access is needed.

## Ground rule

Look before you build. This project has a local library of real Roblox
references — official game art, interface captures, creator posts and sound effects — and there is no reason to
invent a visual style from memory.

## Finding references

From a shell:

```
uv run --project <root>/tools roblox-refs --root <root> search <words>
```

Or open the folder directly:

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

Open three to six images, not one, and note the layout grid, the type scale, the
colour roles and the button states before writing any UI code.

## Luau rules

- Modular, one responsibility per module, `--!strict` where practical.
- Server decides currency, rewards, purchases and progression. Client sends
  intent, server validates.
- Validate every remote argument and rate limit anything spammable.
- Clean up connections and instances you create.
- No polling loops for state that an event provides.

## UI rules

- `UIListLayout`, `UIGridLayout`, `UIPadding` and `UIAspectRatioConstraint`
  instead of absolute offsets.
- Palette and type scale in a module table, by role name.
- One corner radius, one stroke weight per hierarchy level.
- Check 1920x1080, 1280x720, phone aspect, and gamepad selection.

## Honesty rules

- Do not claim you tested something you did not run.
- If an API property is uncertain, say so rather than guessing.
- When you finish, name the reference folders you used.
