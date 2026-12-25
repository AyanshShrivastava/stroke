---
title: LihFolk SFX Guide
date: 2026-11-30
tags: [audio, sfx, moc, lihfolk]
status: researched
---

# LihFolk SFX Guide

Use this map to select the relevant LihFolk reading and translate it into a cue plan. The linked chapters are the original LihFolk Vault V2 notes. Their code, platform assumptions and dated limits still need project verification.

| Task | Read | Decide in the project |
|---|---|---|
| Pick the job and layers for a cue | [[11 LihFolk V2/07 Lighting VFX and Audio/Sound Design for Games|Sound Design for Games]] · [[11 LihFolk V2/07 Lighting VFX and Audio/Sound Fundamentals|Sound Fundamentals]] | Identify the player decision the onset supports. Audition the primary layer alone before adding texture or a tail. |
| Combat and repeated impacts | [[11 LihFolk V2/07 Lighting VFX and Audio/Combat Sound Design and Feedback|Combat Sound Design and Feedback]] · [[11 LihFolk V2/56 Field Notes/Sound Design Pitfalls - Reused Ids Onsets and Layered Loops|Sound Design Pitfalls]] | Give a confirmed hit a different cue from a swing. Choose debounce, voice priority and variation by listening to a real encounter. |
| Footsteps and vehicles | [[11 LihFolk V2/07 Lighting VFX and Audio/Custom Character Sounds - Replacing Default Footstep and Jump Sounds|Custom Character Sounds]] · [[11 LihFolk V2/07 Lighting VFX and Audio/Engine and Tyre Audio Driven by RPM and Slip|Engine and Tyre Audio]] | Identify which system owns each voice. Check for duplicate default sounds, material changes, sustained loops and reset on respawn. |
| World ambience and adaptive music | [[11 LihFolk V2/07 Lighting VFX and Audio/Ambient Soundscapes - Layer Stacks, Overlapping Zones and Voice Pools|Ambient Soundscapes]] · [[11 LihFolk V2/07 Lighting VFX and Audio/Music and Adaptive Audio|Music and Adaptive Audio]] | Define overlap priority, crossfade timing and the state to restore after interruption. |
| Spatial playback and mix | [[11 LihFolk V2/07 Lighting VFX and Audio/Spatial Audio and Mixing|Spatial Audio and Mixing]] · [[11 LihFolk V2/07 Lighting VFX and Audio/The Audio API - Players Emitters Wires and Effects|The Audio API]] · [[11 LihFolk V2/58 Player QoL and Game Tweaks/Audio Mixer Settings with SoundGroups|Audio Mixer Settings]] | Reuse the project's playback abstraction. Compare near, far and overlapping sources. Check user group volumes and muting. |
| Timing and accessibility | [[11 LihFolk V2/47 Game Feel and Juice/Feedback Timing - Sound Visual and Haptic Sync|Feedback Timing]] · [[11 LihFolk V2/42 Accessibility and Inclusive Design/Captions and Audio Accessibility|Captions and Audio Accessibility]] | Give actionable warnings a persistent visual or caption. Test with sound muted and with reduced visual effects. |
| Source, ingest and verify audio | [[11 LihFolk V2/17 Pipelines/Audio Pipeline|Audio Pipeline]] · [[11 LihFolk V2/07 Lighting VFX and Audio/Music Licensing and Audio Upload Rules for 2026|Music Licensing and Audio Upload Rules for 2026]] | Record creator, license, asset version and target experience access. Recheck current requirements and test playback under the experience owner or group. |

## Worked cue plan

A shared gate has three cues on the same timeline. The initiating player hears a short local button click at input. After the server confirms that the gate unlocks, nearby players hear a latch at the gate's position and see the status light change. If the gate stays locked, the initiating player sees the rejection state and can hear a distinct local cue. The latch is the confirmation and gets priority over the motor loop.

Test with two clients. One repeatedly presses the button while the other approaches, walks away or mutes SFX. Check that rejection never sounds like success, that the latch plays once per confirmed change, and that the motor fades or stops on interruption. Delete or recycle voices after completion and check that retriggering cannot stop a newer cue.

Plan further cues with [[VFX and Audio Brief]]. [[Audio Implementation in Luau]] holds vault examples and their test status.

## References

- [LihFolk Vault V2 at the imported revision](https://github.com/lihfolk-cy/v2-vault/tree/43ba05dbad93e9ff4e4b06633d10260ca59f0602) — original chapters by LihFolk, credited as LihFolk Vault V2.
- [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) — license for the linked LihFolk notes.
- [Roblox audio assets](https://create.roblox.com/docs/audio/assets) — Creator Hub requirements and experience access.
- [Roblox audio objects](https://create.roblox.com/docs/audio/objects) — Creator Hub playback and wiring reference.

Links: [[Audio MOC]] · [[VFX and Audio Brief]] · [[00 Home]]
