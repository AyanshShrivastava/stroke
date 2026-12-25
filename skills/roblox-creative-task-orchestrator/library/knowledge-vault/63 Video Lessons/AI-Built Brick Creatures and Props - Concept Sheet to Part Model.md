---
tags: [ai-modeling, brick-style, stud-style, creatures, props, concept-sheet, boss, pets, video-lesson, type/guide, area/modeling, area/ai, level/intermediate]
source: "12 TikTok clips (ssstik 1796687415816, …403888, …392793, …358517, …268216, …240232, …228892, …167455, …155803, …149996, …132750, …100854), 7-36 s each, music only, analysed 2026-12-07"
---
# AI-Built Brick Creatures and Props - Concept Sheet to Part Model

<!-- tldr:start -->
> [!tldr] TL;DR
> - The clips that look good all follow the same recipe: **2D concept sheet first** (ChatGPT/Gemini image, several angles), then an AI assistant builds the creature **out of hundreds of Parts** in Studio or in a preview page, then adds idle/attack motion and VFX.
> - The look that sells is **dark brick body + emissive seam lines** (lava orange, cyan, violet), staged on a **studded baseplate with tilted loose plates, glowing crystals and floating cube particles**.
> - "Bad Claude models" (flat blocky pets) come from prompting with words only; the good ones come from **reference sheet + explicit part list + scale in studs + named parts**.
>
> Cost: TL;DR ~140 tok · whole note ~1.8k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. All clips are hype edits with captions like "one prompt" or "5 minutes"; those time claims are **not** trusted. The prompts themselves are never shown in full ("prompt in Discord"), so the recipe below is reconstructed from what is on screen (INFERRED unless marked OBSERVED).

## 1. What the clips show (OBSERVED)

| Clip | Subject | Notable detail |
|---|---|---|
| …100854 | Long storm dragon (eastern style) | ~40 brick segments with white belly plates and spike row; coils in the air with a lightning beam, cloud bricks and cyan crystals on the floor |
| …403888 | Lava serpent coiled on a ring | dark brick segments with orange glowing seams, fire-breath burst of orange cubes, spiked collar |
| …155803 | Christmas dragon boss | built from a 2D concept (red dragon with lights, scarf, bells); stud wings, string lights as small coloured parts; snowy plates, stud pine trees, gifts, igloo; preview window titled "Big Fire Golem — Boss" |
| …240232 | Corrupted Santa | ChatGPT sheet of 6 poses → brick Santa with skull sack, candy-cane staff, purple crystals, dark tilted plates |
| …228892 | Lava crab pet | ChatGPT pet brainstorm → "ask for your chosen pet from many different angles" sheet → prompt in ForgeGUI → Claude writes the crab module (**~600 blocks with glowing cracks**, joint animations) while ForgeGUI makes a seamless lava-rock texture; Claude then critiques the side view ("legs too tall and straight… splay the legs low and wide") and fixes it |
| …132750 | Lava cobra and armoured rhino | Gemini sheet with **Front / Side (Left) / Back / 3/4 views** → model with "62 meshes (26 outlines)", size in studs, **GLB/OBJ download**, and an attack panel: Idle / Walk / Run, Tail Whip, Lava Slam, Magma Spit, each with duration, wind-up frames, hit range, hit area, cooldown |
| …167455 | Nova Devourer (28 studs tall, 61 long), tidal serpent | preview page with tabs 3/4 · Front · Side and Idle · Move · Still; a move timeline ("0.7 s Time Stop: trunk up… 1.9 s steam blast… 3.1 s rewind… 4.4 s rest"); avatar 5-stud scale marker next to the boss |
| …268216 | Cosmic crystal wolf | crystal shards, orbiting golden rings, galaxy texture, run cycle on a neon grid |
| …149996 | Lightning golem mount | player riding on top, violet crack lines, ground-slam ring ("made with Opus and Fable") |
| …415816 | Multi-tailed fox | Blender + preview page; tails fan, ball-attack charge, smoke puff. Fan art of an existing anime character: **technique only, never ship someone else's character** |
| …392793 | Prop pack | chest, gift, safe, potion, crown on cushion, money bag, crystal cluster, lantern, egg on a stand: all stud-bricked, on a studded floor with sky |
| …358517 | Space pieces | rocket, moon, portal ring, planet, UFO… on blue plates (seller brag clip, low value) |

## 2. The recipe (INFERRED from the clips)

1. **Concept first.** Generate a 2D sheet with an image model: front, side, back and 3/4 views on white, plus 1-2 action poses. One creature per sheet.
2. **Write the build brief**, not a wish: total size in studs and the player for scale, the part list (head, jaw, horns, neck segments, legs upper/lower/foot, tail segments, spikes, crystals), the palette (body, seam glow, accents), and **"separate named parts, no merged mesh"** so they can be animated.
3. **Build from bricks.** Segmented bodies (serpents, dragon necks, tails) are chains of brick segments that shrink toward the tip; seams between segments get a thin Neon part or a glowing texture.
4. **Critique by views.** Ask the assistant to compare its side view with the sheet's side view and list what is wrong before fixing (the crab clip shows this loop OBSERVED).
5. **Animate with joints**, then list the moves with numbers: duration, wind-up, hit frame, range, cooldown. The same table later drives the boss AI and the telegraphs.
6. **Stage it** for the screenshot/thumbnail: dark studded floor, tilted loose plates, crystals with PointLight, floating cubes, one rim colour.

## 3. Why some AI models look bad (INFERRED)

- No reference image, so proportions are guessed (the "why are my models so bad?" clip opens with a flat pig/dog made of 5 boxes).
- No segment count or stud size, so the result is either too coarse or a part soup.
- One colour per part with no glow or edge detail; the good ones always add an emissive accent line.
- No scale marker; bosses look tiny without a 5-stud avatar next to them.

## 4. Cost and limits (INFERRED, PENDING tests)

- 600 parts per creature is fine for one boss but not for 30 pets on screen: collapse static detail with unions/MeshParts or export to GLB and re-import as one MeshPart for pets ([[Meshing Voxels for Roblox - Greedy Meshing and Export]]).
- Neon seams on every segment can be expensive on mobile; keep emissive parts few and large.
- Fan art of known characters is a takedown risk ([[Roblox Policies on AI-Generated Content]]).

## Related
[[Matching a Concept Sheet - Boss Creature Case Study]] · [[Low-Poly Creature From a Flat Reference Sheet]] · [[Concept Sheets]] · [[Voxel Characters - Proportions Joints and Rigging]] · [[Prompting and Verifying AI Output]] · [[AI Image Generation for Icons Thumbnails and Concepts]] · [[Video Lessons Start Here]]
