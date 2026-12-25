---
tags: [tooling, lune, remodel, ci, bundler, rbxm, file-format, rojo, type/tool, area/tooling, level/intermediate]
source: "github.com/rojo-rbx/remodel, rojo-rbx/run-in-roblox, latte-soft/wax, fiveman1/rbxm-parser-ts; reviewed 2026-12-08"
---
# File and CI Tooling - Lune Remodel run-in-roblox Wax rbxm-parser

<!-- tldr:start -->
> [!tldr] TL;DR
> - **Remodel** (edit .rbxl/.rbxm from scripts) is **deprecated: use Lune** (lune-org.github.io), which has a Remodel migration guide.
> - **run-in-roblox** opens a place in Studio, runs one script and pipes its output to your terminal: `run-in-roblox --place MyPlace.rbxlx --script test.lua` (CI tests inside the real engine).
> - **Wax** bundles a Rojo project or .rbxm into one Luau/Lua file with Roblox-style `require` (`lune run wax bundle input=default.project.json`). **rbxm-parser** reads/writes binary .rbxm from TypeScript.
>
> Cost: TL;DR ~150 tok · whole note ~0.6k tok.
<!-- tldr:end -->

| Tool | Use it for | Notes |
|---|---|---|
| Lune | Scripts that open, edit and save place/model files; asset pipelines; tests | Successor of Remodel; also runs Wax and SyphoDev's `lune run test` gate |
| Remodel | Old scripts only (extract models for Rojo, copy terrain between places) | Install via Foreman: `remodel = { source = "rojo-rbx/remodel", version = "0.11.0" }` |
| run-in-roblox | Run a script inside real Studio from CI, read its output | `--script` required, `--place` optional; Foreman or `cargo install run-in-roblox` |
| Wax | One-file bundles of a Rojo project (plugins, executors-free test harnesses, distribution) | Options use `key=value`: `input`, `output`, `minify` (full minify needs darklua), `env-name` |
| rbxm-parser (TS) | Node tools that inspect or generate .rbxm (binary only, not .rbxmx) | `RobloxFile.ReadFromAssetId(id)` works only for free distributed models |

Pair with library/skills/roblox-code (Rojo/Wally/selene/StyLua gates) and the vault note "External Tooling - Rojo Wally Selene StyLua".

## Licenses

All MIT (Remodel and run-in-roblox © Lucien Greathouse; Wax © Latte Softworks; rbxm-parser © fiveman1). Not bundled.
