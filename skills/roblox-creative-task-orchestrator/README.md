# Roblox Creative Task Orchestrator

Production orchestrator for Roblox Studio and Blender. It breaks a request into phases (Plan → Blender → Studio import/layout → VFX + SFX + animation → UI/HUD → QA), coordinates Studio MCP and Blender MCP, reads its own expert manuals first and its large library only for depth, and never goes beyond what the user asked.

## Install

Copy this whole folder (the one containing SKILL.md) to:

- Claude Code: ~/.claude/skills/roblox-creative-task-orchestrator/
- Codex: ~/.codex/skills/roblox-creative-task-orchestrator/ (or $CODEX_HOME/skills/)

On Windows, ~ is C:\Users\<user>. Restart the agent or open a new session. You can also use install.ps1 / install.sh from the repository root.

## Contents

- SKILL.md: phase pipeline, decomposition rules, MCP rules and checklists, resource map.
- references/*.md manuals (v1.4.0): vfx-guide, sfx-audio-guide, blender-3d-pipeline, lego-stud-style-guide, maps-level-design, ui-hud-architecture, luau-animations-cinematics, qa-optimization-checklist, production-playbooks (island, boss, chest/roulette, UI pack, full scene), mcp-coordination.
- references/traps-and-limits.md (v1.5.0): symptom → cause → fix tables and engine limits per domain.
- references/production-hardening.md (v1.6.0): platform changes Oct-Dec 2026 and live-server traps (data, security, monetization, policy), each with priority, detection, fix, sources and certainty.
- scripts/: roblox_export_check.py, visual_check.py and stud_brick.py (Blender), qa_audit.luau, vfx_play.luau and sfx_play.luau (Roblox). See scripts/README.md.
- CREDITS.md: authors and licenses of everything included.
- references/: routing matrix, skill catalog, resources, visual references, indexes, notes and original licenses.
- library/skills/: 34 full skills to read selectively (33 contributed + learn-from-videos).
- library/collections/: 28 EL4CTEO Blender skills, OpenRig Studio animation prompts, RoClicks meshlab (stud props as Luau code), Luau modules (ViewportStencil, Module3D, ParallelWorker) and roblox-ai reference data. Index: references/collections-index.md.
- library/agents/syphodev/: 7 SyphoDev subagents (copy to ~/.claude/agents/ to use them).
- library/archive-guides/: 274 extra SKILL.md guides from 16 collections.
- library/knowledge-vault/: 1,858 Markdown notes: 1,633 from fwjelaa vault (CC BY 4.0, without its images or binaries), 13 in 63 Video Lessons, 18 in 64 Open Source Repos (written for this repo) and 194 in 65 Top Games Vault (Filhao2019, MIT, without images).
- assets/visual-references/: 37 reference images for Expedición Prisma and the related voxel style.

Large RBXL/RBXM/ZIP/RAR packs are not included; they are listed by name in references/asset-reference-catalog.md.
