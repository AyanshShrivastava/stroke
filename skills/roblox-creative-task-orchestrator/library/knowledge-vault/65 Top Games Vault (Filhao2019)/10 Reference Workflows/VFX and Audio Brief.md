---
title: VFX and Audio Brief
date: 2026-11-02
tags: [reference-workflow]
status: researched
---

# VFX and Audio Brief

A reusable brief for one synchronized gameplay cue. This is an original planning tool; no runnable system or tested Studio implementation is supplied by this note.

## Prepare the references

Choose references for the visible silhouette and phase structure. Use [[VFXmith Reference Library]] for layer studies and [[LihFolk SFX Guide]] for onset, voice priority and mix decisions. Audition playable, appropriately sourced audio before selecting sounds. The external sfx collection contains visual references, not an audio library.

Example task: an interactable service bell with a short response cue. Keep the cue restrained enough to preserve speech, navigation and other important signals.

## Ask for a concrete deliverable

An event timeline, effect hierarchy, sound-source location, lifecycle and cleanup rules, concurrency behavior and any accessibility settings the project supports. Separate a gameplay event from cosmetic presentation and identify which side of the network owns each responsibility.

## Give the cue one timeline

| Phase | Define and verify |
|---|---|
| Anticipation | State what players need to notice before the event. Use an outline, motion or caption when it must be readable with sound muted. |
| Event | Name the authoritative trigger and identify who should see or hear the cue. Align the primary visual change and audio onset. For predicted feedback, define how a later confirmation is deduplicated. |
| Decay | Set the time to visual cleanup, the audio tail or fade, and how cancellation, respawn or retriggering releases the old cue. |

Reuse the project's presentation and audio systems where possible. Record the event key, cue origin and audience, and the source and usage rights for each asset. Review an outside model or executable with [[Third Party Asset Intake Review]] before bringing it into the project.

## Copyable task frame

```text
Build the feature described below in the existing Roblox project.
Outcome:
Inspected reference files or URLs, with each one's role:
Observed patterns to adapt:
Authoritative trigger, cosmetic audience and event key:
Cue timeline (anticipation, event, decay):
Asset rights, experience access and replacements:
Overlap, interruption, voice priority and reduced-effects behavior:
Original design choices:
Target devices, input methods and rig:
Existing project structure and tool access:
Measured constraints and unresolved decisions:
Required interactions and failure states:
Deliverables and asset locations:
Acceptance checks:

Inspect the selected references before drawing visual conclusions.
Implement within the available project tools and report exact changed files.
Distinguish static review, executed tests and checks still pending.
```

## Acceptance review

Capture anticipation, event and decay from a gameplay camera. Listen to the cue in context with music, ambience and competing feedback. Check repeats, overlaps, interruption, respawn, distance and cleanup. In a two-client test, verify that observers receive the expected cue and that local prediction does not double the confirmation. Inspect bright and dark backgrounds and test representative mobile playback, muted audio and reduced effects where applicable. Record the environment, result and evidence in [[Evidence Record]].

## References

- [[Particles and Beams Visual Study]] — vault reference · supporting examples or research.
- [[Spatial Audio Visual Study]] — vault reference · supporting examples or research.
- [[Combat and Impact Sounds]] — vault reference · supporting examples or research.
- [[Reference Driven Roblox Workflow]] — method · selection, implementation and evidence.


Links: [[Reference Workflows MOC]] · [[Visual References MOC]] · [[00 Home]]
