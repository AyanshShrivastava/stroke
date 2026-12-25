# Resource and attachment catalog

The large originals stay wherever they were on the machine of the person who assembled this skill, except the 37 reference images copied into assets/visual-references/. Don't extract or import a whole pack by default: locate the specific resource, inspect its provenance, license, structure and scripts before using it.

## Self-contained full skills

- 29 .skill packages are complete under library/skills/ (with their local references and resources).
- claude-eyes-v1.zip is included as library/skills/claude-eyes/ for video analysis tasks.
- The packages are listed in references/internal-skill-catalog.md.
- Skill collections arrived inside ZIPs and their selected SKILL.md files are in library/archive-guides/, indexed in references/archive-skill-index.md. Those copies do not include the scripts or materials that came with the original guides.
- fwjelaa-vault-0.1.0.zip contributed 1,633 Markdown notes, included in library/knowledge-vault/ (the vault now has 1,858 with 63 Video Lessons, 64 Open Source Repos and 65 Top Games Vault); its images, models and other media were not copied. The original ZIP is still needed for those binaries.

## Delivered skill collections and pipelines

- roblox-art-pipeline.zip: Blender → Roblox pipeline with prop, icon, 9-slice panel examples and Luau table generation. Its main guide is the original archive's README; use it only if the project needs that pipeline.
- skills-main.zip: broad multi-domain collection. Only the Roblox, Blender and asset/game creation guides were copied.
- roclicks-skills-main.zip, roblox-game-skill-main.zip, roblox-suite-main.zip, roblox-skills-main.zip and roblox-ai-skills-main.zip: Roblox development, systems, UI, VFX and production guides; compare with the full self-contained skill before choosing a variant.
- cc-blender-skill-main.zip and blender-skills-main.zip: Blender workflows for modeling, UV, reference to 3D, rendering, animation and export.
- claude-roblox-blender-skill-uiverse-main.zip: creature guide for Blender/Roblox.
- cutscene skill by fwjelaa.zip: cutscene direction, animation and production guides.
- Roblox-Maps-by-fwjelaa.zip and Roblox-Animations-by-fwjelaa.zip: map and animation pipelines with extra documentation and tools in the original ZIPs.
- Picture-to-Roblox-Model-by-fwjelaa.zip: guide/reference project for going from images to models.
- claude-eyes-v1.zip: local video analysis through frame sheets. The included copy has its scripts; inspect them before running.
- voxel-game-art.zip: voxel style guides and the catalog of the visual references; the text notes are in references/voxel-game-art/.
- learn.md: workflow for analyzing videos and documenting knowledge in an Obsidian vault. Use it as reference only if the user asks to learn/document a technique; don't write to a vault just because this file exists.
- fwjelaa-vault-0.1.0.zip: large knowledge base. Use references/fwjelaa-vault-index.md to find a topic inside the extracted notes.

## Roblox UI kits and models

- UIVERSE SKILL TREE.rbxm
- UIverse Ready to Use HUD Kit Free.rbxm
- UIverse Ready to Use HUD Kit Free (1).rbxm
- UIverse Ready to Use HUD Kit Free (2).rbxm
- UIverse Limited Store (Free).rbxm
- UIverse Christmas UI Kit.rbxm
- UIverse Nametag Kit Free.rbxm
- roblox ui references.rar
- UI-Icon-Pack.zip
- Icons Pack.zip

Use them to compare hierarchy, icons, cards or interaction when the request calls for it. RBXM files are content to inspect in an isolated copy before inserting; packs may contain scripts. Check credits and licenses in the catalog included in the ZIPs.

## Animations, audio, VFX and sample places

- 35+ General Movement Animations Pack.rbxm; walk.rbxm; M1 open source.rbxm
- SFX (2).zip: contains another file named SFX.zip of about 99 MB; look up only the audio you need.
- SoulShroud Ultimate VFX Pack V1.9 (1).zip; Woken's Revival - Free VFX Skill.zip
- A Ton Of VFX (1).rbxl; going crazy VFX (1).rbxl; Lightning & Fire skills.rbxl
- Advanced Dynamic Movement System V4.1 (1).rbxl; OnePieceKit.rbxl; redcube (1).rbxl; Rivals Modded (1) (1).rbxl; Smash Eggs For Animals v7 (Newest).rbxl
- Throw Food For Animals: attached folder, no visible files during inspection.

## Public repositories (v1.3.0)

The MIT parts of several public repos are bundled in library/collections/, library/agents/ and the vault (see references/collections-index.md). Repos with GPL, research-only or unclear licenses are described in `library/knowledge-vault/64 Open Source Repos/` but not copied: fetch them from their own GitHub page and check their license before using them. Never download RBXL archives or "free tool" executables without inspecting them; one listed repo (DataForge-Lua) was excluded as a likely malware lure.

RBXL files are complete reference places, not targets to modify. Open a copy, locate the specific system and review scripts before reusing any content.

## Additional models and visual packs

- Lift Rock Models.zip
- Porcelain-Line-FREE-kit.zip
- The folder of attached visual references is copied inside this skill.
- There are packs of sounds, VFX, icons, models, trees, animations, maps and import tools. Use the task-specific guide and never turn a visual reference into an instruction to replicate it literally.

## Integration rules

- An attached file may be an example, not a suitable resource for the current game. Check scale, license, style, technical compatibility and performance before suggesting it.
- Don't publish, upload, buy, distribute or overwrite pack content without the user's authorization.
- Keep the originals untouched. For import or editing tests, use a copy of the project/asset and the project the user named.
- If the user needs a file that is not available in the current environment, say which one is missing and continue with the included references when useful.
