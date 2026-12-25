---
tags: [references, art-direction, ui, maps, vfx, genres, scale, lighting, type/reference, area/art, level/beginner]
source: "github.com/isaiahagi/roblox-ai, reviewed 2026-12-08"
---
# Reference Library - isaiahagi roblox-ai

<!-- tldr:start -->
> [!tldr] TL;DR
> - A reference library, not a model: **257 real games in 15 genres** (link, numbers, "what to study"), **328 creator posts on X** by category, real UI captures, map refs, Roblox docs screenshots and CC0 sound effects, plus a search CLI and MCP server.
> - Bundled here as **text only** (1.5 MB): every README, game.json, x-refs .md/.jsonl, docs (lighting, scale, glossary, search), curation rules and its agent skill. The 845 MB of images/audio stay in the original repo.
> - Use it before designing GUI, HUD, icons, thumbnails, maps or VFX: look at real examples, then build an original version.
>
> Cost: TL;DR ~150 tok · whole note ~0.8k tok.
<!-- tldr:end -->

## Where to look (inside library/collections/roblox-ai-refs/)

| Task | Folder |
|---|---|
| What a genre looks like | `game-refs/<genre>/<game>/README.md` (action 29, simulation 56, survival 22, sports-and-racing 21, rpg 20, roleplay 20, strategy 17, adventure 16, shooter 16, obby 15, party 15, puzzle 9, entertainment 9, shopping 5, social 2) |
| Creator posts by topic | `x-refs/{animation,audio,cinematics,combat,maps,models,showcase,systems,thumbnails,ui,vfx}.md` (+ `.jsonl`) |
| Lighting recipes | `docs/lighting.md` |
| Sizes in studs | `docs/scale.md` |
| Where to find models, maps, UI, VFX | `references/*-sources.md` |
| How the original agent skill uses it | `skill/SKILL.md`, `agents/` |

## Two facts worth memorising

- **Scale anchors:** character 5 studs tall; door 5 × 8; corridor 8–12 wide; interior ceiling 12–16; floor and wall 1 thick; step 0.6–1 high (over 1.2 makes characters hop); crate 3–4; street lamp 16–20. Check sizes from the player camera, not from above.
- **Lighting:** most of a "finished" look is `Lighting`, not more parts. Colour the shadows (`Ambient`, `OutdoorAmbient`), tint with `ColorShift_Top/Bottom`, raise `ExposureCompensation` instead of pushing `Brightness` past 3, and add `Atmosphere` for depth.

## Full library

Clone github.com/isaiahagi/roblox-ai to get the images, thumbnails, UI captures and the CC0 `sfx/` folder; its `tools/` CLI (`roblox-refs search …`) and MCP server search all of it. Official game art is © its owners: reference only.

## License

MIT, © 2026 Isaiah Boyd (text and tools). Game icons and thumbnails belong to their creators.
