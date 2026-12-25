---
tags: [tooling, headless, rendering, ui-check, verification, ci, security, type/tool, area/tooling, level/intermediate]
source: "github.com/TabooHarmony/roblox-headless-renderer (1.0 RC), reviewed 2026-12-08"
---
# Headless Checks - roblox-headless-renderer

<!-- tldr:start -->
> [!tldr] TL;DR
> - `rhr` looks at a Roblox file (.rbxm/.rbxmx/.rbxl/.rbxlx), a Rojo project, a UI story or a Creator Store link **without Studio** and returns a PNG plus small JSON.
> - Best use for agents: verify your own UI and builds before claiming they work (`rhr check` finds text spilling out, buttons off-screen, unreadable colours) and scan free models for backdoors (`rhr inspect`).
> - Install: `uv tool install roblox-headless-renderer` (or `pip install --pre …`). Runs on Windows/macOS/Linux, no GPU or display.
>
> Cost: TL;DR ~140 tok · whole note ~0.6k tok.
<!-- tldr:end -->

| Question | Command |
|---|---|
| What does my UI look like (phone)? | `rhr ui game.rbxl --device phone --out phone.png` |
| Only one screen, cropped | `rhr ui game.rbxl --only StarterGui/Shop --fit --out shop.png` |
| Anything broken? | `rhr check game.rbxl` |
| Where is every element / what is clickable at a pixel | `rhr layout game.rbxl` · `rhr hitmap game.rbxl --at 960,540` |
| The 3D build from several sides | `rhr scene game.rbxl --views iso,front,top --out build.png` |
| Is this free model safe? | `rhr inspect <asset id or link>` (flags backdoors, `loadstring`, webhooks) |
| Icons for a folder of pets | `rhr icons models/ --out-dir icons` |
| React-lua / Fusion story | `rhr ui src/Shop.story.luau` |

`rhr skill --install ~/.claude/skills` installs its own agent skill. Pair it with roblox-ui, roblox-map and the seguridad/anti-exploit skills. Its first run downloads what it needs: check what it fetches.

## License

Apache-2.0.
