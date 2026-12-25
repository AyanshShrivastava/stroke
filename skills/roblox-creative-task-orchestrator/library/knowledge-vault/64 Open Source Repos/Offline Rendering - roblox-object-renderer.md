---
tags: [tooling, rendering, vfx-preview, video, performance, draw-calls, type/tool, area/tooling, level/advanced]
source: "github.com/Anime-Vanguards/roblox-object-renderer (ror), reviewed 2026-12-08"
---
# Offline Rendering - roblox-object-renderer

<!-- tldr:start -->
> [!tldr] TL;DR
> - `ror` renders models, places, asset ids and `.luau` scripts **at Studio's max quality** (Future lighting) offline, and was calibrated pixel by pixel against Studio captures.
> - `ror video` simulates particles, beams, trails and tweens over time and exports MP4/GIF/PNG frames: a way to preview VFX without a playtest.
> - `ror cost` estimates draw calls, triangles and phone milliseconds per instance, and can export accepted fixes as Lune scripts.
>
> Cost: TL;DR ~140 tok · whole note ~0.5k tok.
<!-- tldr:end -->

Needs Rust 1.90+ and a Vulkan/D3D12/Metal GPU; a local Roblox install improves textures and skies. Limits: no smooth terrain or water, no layered-clothing fitting. Parity tools need Studio on Windows plus a Studio MCP bridge. Credentials (Open Cloud key, cookie) are optional and only for private assets: never paste a `.ROBLOSECURITY` cookie into a chat.

Choose `rhr` for quick UI/build checks; choose `ror` for showcase renders, effect videos and render-cost work.

## License

GPL-2.0-or-later (binaries GPL-3.0-or-later). Not bundled; use from its repo.
