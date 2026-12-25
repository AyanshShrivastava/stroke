---
title: VFXmith Source and Security Review
date: 2026-11-30
tags: [vfx, provenance, security, asset-review]
status: researched
---

# VFXmith Source and Security Review

Reviewed source: Frxctured/roblox-vfxmith at commit `4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7`. The vault imports the 1,188-record metadata index and the accompanying MIT license. Upstream cards, studies and authoring documentation are linked at the same commit.

| Material | Decision |
|---|---|
| Library metadata | Publish the unchanged index with Frxctured's copyright and license. Source paths, effect names, IDs and links are evidence for study. |
| Upstream Claude plugin and helper scripts | Link documentation for reference. The repository contains paths for archive downloads, clipboard/window capture, subprocesses and Roblox asset uploads. Each of those operations needs a separate review before use. |
| Effects, textures, screenshots and release pack | Keep access upstream under the individual creators' terms. Check the owner, license and experience access before reusing an asset. The pack includes material with separate terms, including the VFX Forge Developer License. |

## Findings

The source review inventoried tracked files and searched Python, shell, Luau and skill text for execution, network access and Roblox asset loading. The only imported artifacts are UTF-8 JSON Lines and the license notice. The index is parsed as data, with outbound links built from the expected card path format. No upstream script or model was executed during this review.

Upstream's separate pack audit reports hidden remote-module loaders, plugin-virus markers, a webhook token and live-game dumps. It also reports that some flagged dependencies remained in the pack. Those are upstream findings. The downloadable pack was outside this integration's validation scope. Use [[Third Party Asset Intake Review]] before separately bringing any pack model, plugin or script into a project.

## References

- [VFXmith MIT license and scope](https://github.com/Frxctured/roblox-vfxmith/blob/4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7/LICENSE) — copyright, permission notice and exclusions.
- [VFXmith third-party terms](https://github.com/Frxctured/roblox-vfxmith/blob/4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7/THIRD_PARTY.md) — pack, gallery, assets and VFX Forge terms.
- [VFXmith upstream pack security report](https://github.com/Frxctured/roblox-vfxmith/blob/4c21a57273bd04ea91d8f333d0c3f2e6aec3b1f7/SECURITY.md) — findings and actions reported by the project.

Links: [[VFXmith Reference Library]] · [[VFX MOC]] · [[00 Home]]
