---
tags: [blender, ai-skills, rigging, retopology, baking, geometry-nodes, npr, type/reference, area/3d, level/intermediate]
source: "github.com/EL4CTEO/blender-skills v1.3.0, reviewed 2026-12-08"
---
# Blender Agent Skills - EL4CTEO

<!-- tldr:start -->
> [!tldr] TL;DR
> - 28 tested Blender skills for agents, written for **Blender 5.2 LTS+** (verified on 5.3). Works live through a Blender MCP or headless via the CLI.
> - Start with `blender-core` (bpy via MCP or CLI, context overrides, locale-safe node lookup, 5.x API changes); it routes to the rest.
> - Deeper than library/skills/blender-*: rigging, facial shape keys, clothing, hair, retopo/UV, texture baking, sculpting, simulation, weather, time of day, NPR, game optimization, asset QA, add-on development, video editing.
>
> Cost: TL;DR ~140 tok · whole note ~0.6k tok.
<!-- tldr:end -->

## When to use which Blender source

- Quick prop or scene work: library/skills/blender-* (shorter guides).
- Anything needing Blender 5.x API details, rigs, baking or QA gates: this collection.
- Roblox-specific export rules still come from roblox-asset-import and blender-export-pipelines here.

## Layout

`library/collections/el4cteo-blender-skills/skills/<name>/SKILL.md` plus `references/` and `scripts/`; shared helper `shared/_bpyx.py`. `blender-core/scripts/run_in_blender.py` launches Blender headless with subprocess: read it before use.

## License

MIT, © 2026 EL4CTEO.
