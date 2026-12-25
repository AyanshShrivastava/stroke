---
tags: [luau, parallel, actors, performance, multithreading, type/technique, area/code, level/advanced]
source: "github.com/MaximumADHD/Roblox-Parallel-Worker, reviewed 2026-12-08"
---
# Parallel Luau - Roblox-Parallel-Worker

<!-- tldr:start -->
> [!tldr] TL;DR
> - Hides the Actor model behind a task API: write a TaskModule with `Execute`, `Update`, `IsFinished`, `GetResults`; dispatch it with `ParallelWorker.new(module):Dispatch(...)` or wait for results with `:Invoke(...)`.
> - `Execute`, `Update` (every Heartbeat) and `IsFinished` run in parallel; `GetResults` runs serial to hand data back.
> - Bundled at library/collections/luau-modules/ParallelWorker/. Read the vault note "Parallel Luau and Actors" first for the rules on what is safe in parallel.
>
> Cost: TL;DR ~130 tok · whole note ~0.4k tok.
<!-- tldr:end -->

API: `ParallelWorker.new(taskModule, allocate?)` (pre-allocate actors) · `:Dispatch(...) -> Dispatch` · `:Invoke(...) -> (ok, ...results)` (yields) · `Dispatch:Cancel()` · inside a task `self:Finish()`.

Use for pathfinding batches, procedural generation, raycast-heavy AI or terrain math. Don't use it to write to the DataModel from parallel phases.

## License

MIT, © 2022 MaximumADHD.
