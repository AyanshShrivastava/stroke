---
tags: [ai-agents, pipeline, automation, studio-mcp, judge-loop, kits, type/case-study, area/ai, level/advanced]
source: "github.com/Hcoder10/blocksfield, reviewed 2026-12-08"
---
# Agent Game Pipeline - Blocksfield

<!-- tldr:start -->
> [!tldr] TL;DR
> - Open-source "prompt → playable game" on one GPU: a local 27B model plans, builds in Studio edit mode (real instances, not runtime scripts), plays the game, looks at framed survey shots and a judge score, and repairs until it reads right. Art, music, SFX and props come from ComfyUI.
> - Lesson 1: a model **composes tested kits well but can't tune a look**. Give it one-call kits (LookKit, LevelKit, WorldKit, ControllerKit, GameplayKit, UIKit, FXKit, PropKit) instead of free rein.
> - Lesson 2: prompt advice did not stop bad habits (fogging the world, orange grading, flat terrain slabs, wiping the world each round); **hard refusals inside the tools** did.
>
> Cost: TL;DR ~180 tok · whole note ~0.6k tok.
<!-- tldr:end -->

## Ideas to reuse in our workflow

- Keep the best version: fewer runtime errors first, then playtest result, then visual judge; a repair must never ship a regression.
- Judge against a concept board generated or chosen up front; score player view plus overview, side and top views.
- Log every human intervention (`OPERATOR_NOTES.md`) so results stay honest.
- Procedural props as plain Luau modules of Parts (re-tintable, scalable) instead of uploaded meshes.

These match the vault's AI notes ("Working with AI Assistants in Studio", 16 MCP and Agents) and SyphoDev's build orchestrator.

## License

MIT, © 2026 Hcoder10. The Studio kits live in a separate harness repo; nothing is bundled.
