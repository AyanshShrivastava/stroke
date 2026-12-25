---
tags: [animation, r15, r6, keyframes, ik, easing, ai-animation, type/guide, area/animation, level/intermediate]
source: "github.com/hildlabs/openrig-studio (prompts/system.md, prompts/system-r6.md, docs/how-it-works.md), reviewed 2026-12-08"
---
# Animation Rules - OpenRig Studio

<!-- tldr:start -->
> [!tldr] TL;DR
> - OpenRig Studio lets an AI write R15/R6 clips as JSON keyframes, solves IK, grounds the feet and previews them **with Roblox's own playback math** (measured in Studio).
> - Most useful part for us: its system prompts. They give exact R15 landmarks, joint sign tables, the Euler trap, tested poses, timing values and a "what makes it look good" checklist.
> - Roblox playback quirks it measured: easing comes from the **earlier** key, legacy `Cubic` runs reversed, `Constant` needs direction `Out`, rotations always blend the short way (so split turns into ≤120° steps), root offsets are **not** scaled on bigger rigs.
>
> Cost: TL;DR ~170 tok · whole note ~1.3k tok.
<!-- tldr:end -->

## R15 frame of reference (default rig, studs)

- Faces −Z, right is +X, up is +Y, ground y = 0.
- Head centre (0, 4.87, 0) · shoulders (±0.97, 4.04, 0) · chest centre (0, 3.4, 0) · hips (±0.5, 2.19, 0) · hanging hand (±1.47, 2.33, 0) · feet (±0.5, 0, 0).
- Hand reach ≈ 1.8 studs from the shoulder; highest hand y ≈ 5.8. Straight leg ≈ 2.0 studs hip-to-foot.
- `rot` = [x, y, z] degrees from rest, applied like `CFrame.Angles` (z, then y, then x). Elbows only 0…150, knees only −150…0.
- **Euler trap:** with an arm raised sideways (large z), x+ tilts it **backwards**. Arms up → use x; sideways → use z; when in doubt use IK.

## Tested poses worth copying

| Pose | Values |
|---|---|
| Victory V | RightUpperArm [160,0,20], LeftUpperArm [160,0,−20], elbows ≤ 15°, hands wide (abs x ≥ 1.7) |
| Wave | RightUpperArm [80,0,70], RightLowerArm [90,0,0]; swing upper-arm y −25↔+25, 3–4 swings of 0.18–0.22 s; head/torso tilt z −5 |
| Bow | UpperTorso [−40,0,0], Head [−15,0,0] |
| Squat, feet planted | LowerTorso rot [−15,0,0] pos [0,−0.9,0.2], UpperTorso [−10,0,0], Head [12,0,0] |
| Ready stance | LowerTorso pos [0,−0.12,0], knees slightly bent, UpperTorso [−3,0,0] |

R6 is one-piece limbs (no IK): arms pivot at the inner top, legs at the outer top; turning `Torso` swings the legs, so counter-rotate legs to bend only the upper body.

## Timing guide

Anticipation 0.12–0.25 s · fast action 0.08–0.2 s · hold 0.15–0.4 s with 2–5° drift · settle 0.2–0.4 s · jump: squat 0.15–0.2, air 0.35–0.5, landing 0.08–0.12, recovery 0.25. Emotes 1.5–3 s, reactions 0.5–1.5 s, loops 0.8–2 s. Joint changes over 90° need ≥ 0.12–0.15 s; limbs over 1600°/s read as snaps.

## Looks-good checklist

Clear silhouettes · anticipation · overshoot and settle · whole body moves (torso leads, arms follow, head and hands 0.03–0.1 s later) · weight shifts over the standing leg · slight left/right asymmetry · 8–16 good keys beat 40 random ones · don't add moves nobody asked for.

## Roblox playback facts (measured)

- Each joint is its own track; missing joints interpolate between their neighbours.
- `CubicV2`: In = a³, Out = 1 − (1 − a)³. Legacy `Cubic` + `In` behaves like `CubicV2` + `Out`.
- `InOut` on every key stops motion at every key: use pass-through easing on keys a joint moves through in one direction.
- Between two `Linear` poses Roblox nlerps quaternions; otherwise it lerps rotation vectors. Both take the shorter way.
- New R15 rigs from `CreateHumanoidModelFromDescription` use AnimationConstraints, same math as Motor6D.
- After `RegisterKeyframeSequence`, wait for `track.Length > 0` before stepping.

## Where it is

library/collections/openrig-studio/: `prompts/system.md` (R15), `prompts/system-r6.md`, `prompts/presets.json`, `docs/how-it-works.md`, five example clips (idle, walk, wave, cheer, jump). The app itself (Node 22, local web editor with a Studio bridge) stays in the original repo. Pair with library/skills/roblox-animation.

## License

MIT, © 2026 OpenRig Studio contributors.
