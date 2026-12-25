---
tags: [ai-skills, claude-code, pipeline, agents, syphodev, type/reference, area/ai, level/intermediate]
source: "github.com/SyphoDev-yt/roblox-ai-skills (commit of 2026-11-04), reviewed 2026-12-08"
---
# AI Skill Pack - SyphoDev roblox-ai-skills

<!-- tldr:start -->
> [!tldr] TL;DR
> - The public repo matches the 9 SyphoDev skills already in library/skills byte for byte; it adds **create-roblox-game** (the front door), **roblox-skills-setup** (per-machine setup) and **7 sub-agents**.
> - Run `roblox-skills-setup` first on a new machine: it writes a `LOCAL.md` per skill with your folders and tool paths.
> - `roblox-build-orchestrator` hands asset stages to the agents in library/agents/syphodev/.
>
> Cost: TL;DR ~110 tok · whole note ~0.7k tok.
<!-- tldr:end -->

## What each piece does

| Piece | Role |
|---|---|
| create-roblox-game | One design file → playable game, stage by stage (research, design, build, playtest) |
| roblox-build-orchestrator | Runs asset stages in parallel with sub-agents and logs the build |
| roblox-code | Rojo + Knit project proven by four no-Studio gates: rojo build, lune test, selene, stylua |
| roblox-ui / roblox-map / roblox-vfx / roblox-3d-model / roblox-animation / roblox-sfx / roblox-texture-gen | Asset skills, each with its own scripts |
| roblox-skills-setup | Checks installed tools, explains what each missing one is for, writes LOCAL.md files |
| agents: roblox-asset-anim, -map, -mesh, -sfx, -ui, -vfx, roblox-market-scout | Sub-agents the orchestrator delegates to |

## Using the agents

To let Claude Code use them, copy `library/agents/syphodev/*.md` to `~/.claude/agents/`. Without them the orchestrator still works, one stage at a time.

## License

SyphoDev free licence: use and change freely, share for free with a link to the SyphoDev YouTube channel, never sell or bundle in a paid pack.
