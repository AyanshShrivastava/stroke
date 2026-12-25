---
tags: [cutscene, camera, live-events, server-events, minigame, tutorial, ai-agents, video-lesson, type/guide, area/animation, area/design, level/intermediate]
source: "ssstik 1796685730571 (fishing intro), 1796685700496 (race game rare events), 1796685669562 (void crystal), 1796685796145 (burger throw game); TikTok clips, analysed 2026-12-07"
---
# Short Gameplay Cutscenes, Event Intros and Skill-Check Minigames

<!-- tldr:start -->
> [!tldr] TL;DR
> - Four AI-assisted Roblox games show the same idea: **5-15 s cutscenes that interrupt play for one big moment** (intro, rare event, power-up), then hand control back with a HUD element that keeps the moment alive (timer, banner, buff text).
> - Rare server events each get their own intro shot, a two-line banner ("VERY RARE EVENT · METEOR SHOWER · COSMIC CHANCE X3") and a HUD countdown pill.
> - Interactive beats are simple skill checks: **CLICK FAST** fill bar, vertical **TAP TO THROW** power meter, depth counter while falling.
> - One clip shows the agent's to-do list for a cutscene: build the ending, add sounds/particles/camera polish, **playtest every shot and path**, update the vault note.
>
> Cost: TL;DR ~170 tok · whole note ~1.8k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. Clips are phone recordings or edits with captions and music; audio not transcribed (PENDING). Captions claim the cutscenes were made with Claude models ("Opus 5.5 cutscenes", "New Fable 5.2 Cutscene!", "Claude is the best cutscene maker"); that claim is the creators', not verified.

## 1. Fishing game intro (ssstik …730571, OBSERVED)

| Beat | What happens |
|---|---|
| Cast | Over-the-shoulder shot of the avatar on a dock casting a glowing purple rod; golden light flare on the water |
| Bite | Close-up low angle on the avatar holding the rod, green bar "GOT IT!" |
| Struggle | Wide shot of the pond with a sailboat, **"CLICK FAST!"** with a yellow fill bar and a green target zone on the right |
| Pulled under | First-person: the hook (or player) is dragged down a rock shaft, **DEPTH 335 m → 6,701 m → 12,500 m** counter, the walls change from green water to red/orange lava and fire, speed lines |
| Return | Flash to white, back on the dock, rod reeled in; the avatar falls in the water, swims, climbs the dock ladder and stands up dripping |

Agent task list visible on screen (OBSERVED, blurred text, partial): "…dock pull, splash and ladder ending", "add sounds, particles and camera polish", "playtest every shot and path", "update the vault note"; run summary "2m 14s · 64.7K tokens". **Takeaway:** list each shot as a task, then a dedicated playtest-every-shot pass — the same loop as [[Cameras and Cutscenes]] and claude-eyes' compare step (INFERRED).

## 2. Rare server events with intros (race game, ssstik …700496, OBSERVED)

- Base HUD: "NEXT RACE 0:24", WATCH / AUTO toggles, bottom **ROLL (100)** big yellow button, MY HUSSERS, HOME TRACK, BOOST meter 1/10, AUTO: OFF.
- **VOID BREACH** (RARE EVENT, VOID CHANCE X3): sky turns purple, a figure crackling with lightning flies over the track, a purple **portal ring** opens in the sky, the banner appears over the scene.
- **METEOR SHOWER** (VERY RARE EVENT, COSMIC CHANCE X3): cut to space — the moon, then a flaming meteor heading to a stylised Earth; banner over the space shot; back on the track, meteors streak across the night sky and a HUD pill "METEOR SHOWER · COSMIC CHANCE X3 · 4:53" sits above the race timer.
- Variant showcase: rows of the same collectible in different variants with a big label each: **SHINY**, **FRACTURED**, **COSMIC**.
- **VARIANT SURGE** (RARE EVENT, VARIANT LUCK X3): confetti on black, banner; back in game a rainbow arcs over the track, HUD pill with timer.

**Pattern:** tier word (RARE / VERY RARE) → event name → *what it does for you* (CHANCE X3). The intro sells the buff, the HUD pill reminds you it is running (INFERRED).

## 3. Mood reveal (void crystal, ssstik …669562, OBSERVED)

Letterboxed (cinemascope bars), all violet/indigo: slow push through a spiked ring mechanism with a purple eye-shaped core → chains rattle and swing → camera orbits a chained crystal → a **purple energy burst** fills the frame → reveal of a crystal cluster with a glowing core and a **black eclipse ring** hovering above. ~14 s, one colour family, no UI. **Takeaway:** strict single-hue grading + letterbox makes simple parts read as "cinematic" (INFERRED).

## 4. Tutorial-to-power-up (burger throw game, ssstik …796145, OBSERVED)

- Tutorial pill at the bottom with step counter: "1/3 Wrap a burger at your table!", "2/3 Tap EXIT, then throw your burger!", "2/3 Throw your burger down the lane!"; yellow chevron arrows and a dashed circle guide the path. Hint line: "Any wrap could be a LUCKY BURGER!".
- Short story cutscene: NPCs dancing ("HUSS!") in a hall leading to a golden gate; captions "While they are out partying…", "…trusting the wall to hold forever."; black screen dialogue "??? – My lord, we wish to aid you.."; a golden light beam; an angel silhouette; back in game with a gold aura and **"+150,000,000 Temporary Strength!"**.
- Throw minigame: vertical meter green (top) → red (bottom) with a moving white marker and live value (+18, +12, +7, +3), **"TAP TO THROW!"**.

## 5. Build notes (INFERRED, not tested)

- Camera shots as data: `{cframe, fov, duration, easing, event}`; one runner tweens Camera.CFrame per shot and cancels the previous tween before each cut (see the claude-eyes gotcha in [[Cameras and Cutscenes]]).
- Events: server picks and announces `{id, endsAt}`; every client plays the intro locally, late joiners skip it and only get the HUD pill ([[Multiplayer Cutscene Sync - Server Clock, Late Joiners and Skip Votes]]).
- CLICK FAST: bar value += k per click, -= decay·dt; success when it reaches the target zone. Power meter: marker position = ping-pong(t); result read on tap; server validates the reported value range or computes it from the tap timestamp.
- Always offer skip after the first view; never block input for more than ~15 s.

## Related
[[Cameras and Cutscenes]] · [[Multiplayer Cutscene Sync - Server Clock, Late Joiners and Skip Votes]] · [[Live Ops Events and Updates]] · [[Tutorial Step Design Patterns - Teach by Doing]] · [[Admin Panel Event Runner - Multi-Select Server Events]] · [[Video Lessons Start Here]]
