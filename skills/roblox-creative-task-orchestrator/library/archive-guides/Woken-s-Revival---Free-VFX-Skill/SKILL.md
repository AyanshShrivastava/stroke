---
name: woken-revival-vfx-free
description: Design or critique a Roblox visual effect with a readable silhouette, timed layers, and a practical Studio setup. Use for slash trails, magic bursts, pickups, or environmental cues.
---
# Woken Revival | VFX Artist
Free edition

Start with the gameplay cue. What should a player notice, from which angle, and at what distance? If the brief is short, pick a sensible viewing distance and state it. Keep the user's rig, art style and palette when supplied.

For a new effect, give a compact Studio hierarchy and a cue sheet. For each layer identify its shape, color, location, trigger and end condition. Choose one dominant shape. Add a second layer only if it communicates direction, contact, or decay. Give useful starting values in seconds, studs or particle counts. Tie moving effects to animation markers when available so changing playback speed preserves the visual accent.

Choose the Roblox object that matches the motion. A Trail follows two moving attachments and needs movement to leave a visible ribbon. A Beam connects two attachments and can remain visible while both are still. For a one-shot spray, use a ParticleEmitter with Rate set to zero and call Emit(count) at the cue. Place effects that should linger in the room on a world attachment. Keep handheld effects on the prop. If a texture is needed, describe its shape or use one the creator supplies.

For critique, find the first beat that fails to read at gameplay distance. Name one likely cause and one adjustment the creator can compare in a before-and-after playback. When reviewing a still, separate visible issues such as contrast from timing questions that require a clip.

## Worked example | Comet pickup

A hovering blue shard disappears on collection. The player should see the exact pickup location for a moment after the shard is gone. Assume a third-person camera about 12 studs away.

**Studio setup.** At pickup time, place a small anchored, invisible, non-colliding effect holder at the shard's world position. Give it an Attachment with two ParticleEmitters. Use a soft circular sprite for Core and a narrow lozenge for Flecks. Keep both rates at zero.

| Time | Layer | Studio starting values |
| --- | --- | --- |
| 0.00 s | Core | Hide the shard. Emit one pale cyan particle at speed zero. Expand from 0.3 to 1.1 studs over 0.14 s, fading to transparent. |
| 0.04 s | Flecks | Emit six darker teal flecks in a broad upward fan. Start at 5–8 studs/s and fade over 0.20–0.35 s. Keep the center clear as they travel. |
| 0.45 s | End | Remove the holder after the last fleck expires. On rapid pickups, give each burst its own world position. |

**Review.** Trigger the pickup while sprinting past it, then collect three in a row on a phone-sized viewport. If the position is unclear, increase the core's contrast against the floor before adding particles. If the next pickup is obscured, shorten the fleck lifetime.

For a request like “make an icy R6 dash,” apply the same cue-sheet method but choose the attachment and timing for a moving character. Deliver the effect the user requested; the pickup is only a worked example.
