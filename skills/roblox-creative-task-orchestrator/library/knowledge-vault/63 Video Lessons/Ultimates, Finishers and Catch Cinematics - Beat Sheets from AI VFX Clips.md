---
tags: [vfx, ultimate, finisher, combat, fishing, cinematic, camera, screen-flash, video-lesson, type/guide, area/vfx, area/animation, level/intermediate]
source: "ssstik 1796687319643 (15 s), 1796687345107 (29 s), 1796687216842 (11 s), 1796687117114 (15 s), 1796687281262 (11 s); music only, analysed 2026-12-07"
---
# Ultimates, Finishers and Catch Cinematics - Beat Sheets from AI VFX Clips

<!-- tldr:start -->
> [!tldr] TL;DR
> - Every strong clip follows **calm → build-up → title card or close-up → whiteout flash → aftermath**. The flash hides the cut back to gameplay.
> - Ultimates add a **name card** ("ATOMIC"), finishers add a **comedic or brutal last beat** with face changes, catch cinematics end on a **name + rarity reveal** inside a radial frame.
> - Several were made by AI assistants in one session; the beats, not the particle count, are what make them read.
>
> Cost: TL;DR ~120 tok · whole note ~1.2k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. Timings are read from frame sheets (±0.5 s).

## 1. "Atomic" ultimate (…319643, OBSERVED)

| t | Beat |
|---|---|
| 0-2 s | dark void, hooded character small in frame; blue vertical streak lines fall (rain of light) |
| 2-4 s | camera push to a face close-up (glowing eyes) |
| 5 s | slash storm: dozens of white-violet crescent slashes across the screen |
| 7 s | title card "A T O M I C" in spaced serif above the character, sword raised |
| 9 s | full white flash |
| 11-13 s | violet energy pillar erupts from the ground with fog ring; character centred, crouched |
| 15 s | white fade with the silhouette, back to gameplay |

## 2. Finisher with a twist (…345107, OBSERVED)

- Test dummy with FRONT/BACK/L/R labelled limbs (the author's way to check orientation); pistol pose, recoil.
- Face swaps per beat: neutral → surprised → laughing → shouting → angry (decal changes timed with the action).
- Body breaks into loose parts on the floor; a **gift box** drops in, then a close-up of the character eating a cookie: a joke ending after the kill.
- Takeaway (INFERRED): finishers are emotes for the winner; a light comedic ending keeps violence low for younger players.

## 3. Fighting hit loop (…216842, OBSERVED)

- Sword character vs a row of dummies; every hit is ~1.3 s: wind-up → orange-red impact burst with sparks, shock rings and debris → reset. A row of small diamond pips under the impact (combo counter).

## 4. Sky-burst VFX (…117114, OBSERVED)

- Player on a baseplate, camera tilts to the sky, light streaks fall, dark rock debris floats with a ground ring, star-burst flare, then violet then cyan **whiteout** with a short code label ("XT 16"). Caption says Sonnet 5.5 in 12 minutes (unverified).

## 5. Fishing catch cinematic (…281262, OBSERVED)

- Reel bar at the bottom ("Unusual Catch…" → "Legendary…") with a marker; the line glows, sparks orbit, a light beam shoots up.
- Cut to night: lightning crystal inside a circle frame, then starfield with streaks, then the fish silhouette inside a **radial tick ring** with light rays, then the coloured model with "MYTHIC" tag and name "ASTRAL LEVIATHAN".
- Same reveal grammar as [[Reward Reveals - Silhouettes, Odds Callouts, Hatches and Pass Unlocks]]: silhouette first, colour second, name last.

## 6. Build notes (INFERRED, not tested)

- Drive beats from one timeline (AnimationEvent markers or a table of `{t, action}`); camera, decals, emitters and the flash read the same clock.
- The whiteout is a full-screen Frame tween (0 → 1 in 0.1 s, hold 0.2 s, out 0.4 s); swap camera and world while it is opaque.
- Lock input and set the player's CameraType to Scriptable only for the owner; other players see the world VFX without the camera move.
- Respect a reduced-flash setting for the whiteouts ([[Accessibility]]).

## Related
[[Escalation and Grandeur Without Clutter]] · [[Slash VFX Recipes - Crescent and Ring]] · [[Game Feel and Juice]] · [[Short Gameplay Cutscenes, Event Intros and Skill-Check Minigames]] · [[Cameras and Cutscenes]] · [[Video Lessons Start Here]]
