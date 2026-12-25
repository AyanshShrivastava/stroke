# Playtest protocol

Only after opt-in. Use an isolated test place or disposable project copy with fresh in-memory profiles. Preserve existing Studio sessions, disable writes to production services, and keep harness code out of shipping builds. Reuse a project's own lab and collector when available.

## Exercise the real code

Run the normal server and player lifecycle. Observe authoritative rewards, purchase results, inventory, balances, progression levels and zone changes. Let an agent choose among actions visible and affordable in the current state. Route choices through the same movement, interactions and server validation as gameplay. Never set a balance or award a milestone to force a match. Avoid real paid transactions. If an experience cannot run without unsafe live services, isolate the dependency or mark the affected interval untested.

Use the same initial save, time budget, RNG seeds where available and decision rules before and after each balance change. Vary decision policies independently. Include tutorial following with normal reaction time, an efficient reinvestment route and an exploratory player who delays purchases or retries. Exercise realistic travel and failure costs. For random drops repeat paired seeds as time permits. Bound attempts by the observed reference window plus a disclosed allowance. Keep stalled, failed and timed-out sessions in the denominator.

## Studio by default

Use the project's Studio bridge or connected Studio tools to open a temporary local test place, enable a test-only harness, start Play, wait for the real player and profile, then exercise normal actions. For multiplayer use separate clients and a test server when required. Collect timestamped server transitions from Output or a local test collector. Use elapsed game time from first control, with pauses and any acceleration documented. Stop each test you started, export logs before teardown, reset the profile and repeat. If Studio access is missing ask to connect it. Do not silently substitute a numerical model or another runner.

## Explicit headless choice

Follow the installed rbx-headless skill if present. Check `rbx-headless --version` and the checkout’s project and harness. For play-based tests use `rbx-headless --play -p default.project.json --players 1 --json tests/headless/progression.test.luau` from the trusted project root, adapting the path and players. For manual-boot tests omit --play. Advance simulated time and read authoritative state at transitions. Inspect test failures, warnings, waiting scripts, missing assets, logs and physics limitations. A successful boot is insufficient. Flag unsupported behavior, particularly physics, client input, multiplayer and service calls. No video capture required.

## Measure

Use [the Luau recorder](../scripts/recorder.luau) in a disposable test copy, or adapt existing instrumentation to the same fields. Pass an elapsed-game clock, start at first control, and emit the mapped key only after its transaction succeeds. Save raw transitions including failed attempts separately. Export `strategy,run_id,game_event,seconds` to a CSV. Include a start row with game_event=start and seconds=0 for every run, even if it stalls. Use distinct run IDs per seed and unique mapped keys for repeat occurrences. Capture end reason and elapsed time.

Run `python3 scripts/curve.py reference.csv --segment 1 --mapping mapping.csv --observed baseline.csv --out comparison-before.csv` and repeat for the tuned trials using the same mapping. Report timing deltas and missing beats together. Inspect actual trajectories if a median improves while coverage falls. Stop when the agreed tolerance is reached or another iteration would require changing the game’s design. Never claim observed results from a mock or a calculated schedule.
