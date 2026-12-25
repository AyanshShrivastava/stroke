---
tags: [world-building, voxel, biomes, islands, hub, lobby, ai-workflow, blender-mcp, video-lesson, type/guide, area/world, area/ai, level/intermediate]
source: "ssstik 1796687381172 (7 s), 1796687369028 (64 s), 1796687293011 (16 s); music only, analysed 2026-12-07"
---
# AI World Building - Voxel Lanes, Island Chains and Hub Clearings

<!-- tldr:start -->
> [!tldr] TL;DR
> - Three world layouts seen: a **chain of themed biome islands** joined by bridges, **side-scrolling voxel lanes** (one per biome) and a **walled hub clearing** with a round plaza.
> - The tutorial clip gives a 4-step workflow: **name the style → gather image references per world → connect Blender MCP → one prompt with the reference images attached**.
> - Voxel look = checkered 2-tone ground, stepped cliff walls with a lighter top lip, chunky stud trees, one landmark per biome.
>
> Cost: TL;DR ~120 tok · whole note ~1.1k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. Prompts are not shown in full; "one prompt" claims are not trusted.

## 1. Biome island chain (…381172, OBSERVED)

- Seen from above on flat green water: ~10 square islands in two columns, each a walled arena with a central play area. Themes: grass town (white plaza, fountain, red-roof houses), autumn forest (orange trees, pink crystal field), desert/beach (blue ore field), jungle, mushroom/purple swamp, dark stone, two ice/snow islands, space/purple.
- Islands are linked by short wooden or stone bridges; each one has the same footprint, so the theme does the variety work.
- INFERRED use: zone ladder for a simulator (each island = next zone, unlock gate at the bridge).

## 2. Voxel lanes and workflow (…369028, OBSERVED)

- Results: long horizontal lanes in very "studdy" voxel style: desert with palms and cactus, autumn farm with windmill, candy world with a candy-cane arch and "3" marker, snow lane with string lights and a cabin, ocean lane with a lighthouse and coral, and a green field with fences and stalls (the "front base").
- Steps on screen: **Step 1** name the style ("studdy, voxel style, popular in other Roblox games"); **Step 2** gather references for each world (Google Images grids for underwater, lava, candy, space…) because "it helps the AI build models and ideas"; **Step 3** be connected to Blender MCP ("the best tool for model making in Roblox"); **Step 4** write the prompt with 4 reference images attached.
- Ground recipe (OBSERVED): 2-tone checker on every surface (sand, grass, snow, water), cliff walls built as stepped columns with a contrasting lip.

## 3. Walled hub clearing (…293011, OBSERVED)

- Square plot sunk between tall stepped blue-grey cliff walls with stud trees on top and two waterfalls; inside: grass plots split by stone paths, a large engraved circular plaza in the centre, mushroom clusters and a glowing yellow portal arch in a stone gate.
- In play: HP bar "1,000 HP", 1-slot hotbar with a bat, top timer "Night in 4m 41s", leaderboard board and a daily-reward stand near the plaza (survival/night loop).

## 4. Build notes (INFERRED, not tested)

- Keep one **footprint template** and theme it per biome; it makes balancing and teleport points identical.
- Reference images per biome beat adjectives (matches [[Working with AI Assistants in Studio]] → "Give references").
- Checker ground can be a 2-colour texture on big parts instead of thousands of tiles.
- Walled clearings read well as spawn hubs: sightlines end at the portal; walls hide the map edge.

## Related
[[Voxel Props Environments and Modular Tiles]] · [[Voxel Scale Grids and Stud Alignment]] · [[AI-Built Brick Creatures and Props - Concept Sheet to Part Model]] · [[Title Screens and Lobby Menus - Prop Swap Menu and Arena Lobby]] · [[Video Lessons Start Here]]
