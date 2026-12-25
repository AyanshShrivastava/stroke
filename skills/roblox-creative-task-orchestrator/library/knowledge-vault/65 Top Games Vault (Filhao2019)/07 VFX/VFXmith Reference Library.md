---
title: VFXmith Reference Library
date: 2026-11-30
tags: [vfx, particles, reference, vfxmith]
status: researched
---

# VFXmith Reference Library

Frxctured's VFXmith catalogs 1,188 layered Roblox effects. Use an effect's card and frames to understand its timing, silhouette, layer roles and parameter ranges. Build an original effect with assets cleared for the target experience.

## Find a reference

From a vault checkout, search the bundled metadata by category, tag, source name or layer name. The search is local and returns links to the pinned upstream cards.

```text
python _tools/vault.py effects "shockwave" --category impact -k 4
python _tools/vault.py effects "lightning spark" -k 5 --json
```

In an installed Claude Code plugin, use the pinned library index or category studies below when the vault checkout is unavailable. Each card describes the source instance, emitter or beam layers and firing method. When a card has frames, inspect them from lead-in through decay. Keep one observation per layer, such as what carries the silhouette, when the bright core peaks and which detail survives at gameplay distance.

## Build and review

1. Specify the player-facing cue and sketch anticipation, event and decay on one clock. Pair timing with [[VFX and Audio Brief]].
2. Pick two references with the same job and compare one variable, such as the shockwave's visible lifetime or the contrast between core and accents. Use the values as study data.
3. Prototype in a scratch place with an original asset set. Check the cue at the actual camera distance against bright and dark backgrounds. Capture the same phases and camera again after tuning.
4. Run repeated and simultaneous cues, verify cancellation and cleanup, and check a reduced-effects setting where the project offers one. Compare device performance in a representative scene.

## Provenance and reuse

The offline index and Frxctured's license are under `_Data/vfxmith/`. The index is copied from `library/index.jsonl` at commit `4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7`. See [[VFXmith Source and Security Review]] for the license boundary and intake findings. Access to an ID or model does not establish permission to reuse it.

## References

- [VFXmith library index and cards](https://github.com/Frxctured/roblox-vfxmith/tree/4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7/library) — effect parameters, source metadata and frame links.
- [VFXmith effect category studies](https://github.com/Frxctured/roblox-vfxmith/tree/4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7/archive/knowledge/archive/categories) — layer roles and common effect structures.
- [VFXmith authoring and review guide](https://github.com/Frxctured/roblox-vfxmith/blob/4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7/START.md) — timeline, camera and capture methodology.
- [Roblox ParticleEmitter reference](https://create.roblox.com/docs/reference/engine/classes/ParticleEmitter) — official property and burst behavior reference.

Links: [[VFX MOC]] · [[VFX and Audio Brief]] · [[00 Home]]
