# Studio loop (Roblox Studio MCP)

The official Studio MCP (Studio: Assistant ⋯ > Manage MCP Servers > turn on Studio as MCP server) gives Claude these
tools. Names can differ a little between versions, so look at the tool list first.

| Step | Tool | Notes |
|---|---|---|
| Which Studio | `list_roblox_studios` | Several Studios can be open. Pick the place the user means, by name, and never a live game without asking |
| Save first | `save_place` | Saves with a note in version history, without publishing (added Nov 2026) |
| Build | `execute_luau` (Edit) | Small chunks; `task.wait()` between big batches |
| Play | `start_stop_play` | `is_start=true`, then work in the Client datamodel |
| Record | `video_capture` (Client) | `is_start=true`, do the action, then `is_start=false`. It returns the video's file path. "partial" status = it hit the length limit |
| Move the player | `character_navigation` (Client) | Walks to a position or instance |
| Errors | `get_console_output` | Read it after every playtest |
| Still picture | `screen_capture` | Cheaper than video; good for "is it there / does it look right" |
| Stop | `start_stop_play` | `is_start=false` |

## A rebuild, start to finish
1. `eyes` overview + zoom on the reference → `notes.md` timeline.
2. `save_place` ("before claude-eyes rebuild").
3. Build the pieces in order of the timeline. Name them clearly (e.g. a folder `EyesRebuild`).
4. Playtest → walk to just before the trigger → `video_capture` start → walk onto the trigger → wait (a
   **Server** `execute_luau` with `task.wait(n)`, not the Client) → `video_capture` stop. The recording sits in
   Roblox's temp folder: copy it next to the reference first.
5. Zoom on your recording to find where the action starts, then
   `eyes -Video <reference> -Compare <recording> -CompareStart <s> -CompareEnd <s>` → Read the compare sheets → fix
   the biggest difference.
6. Up to 3 rounds. Then `get_console_output` (no red errors), stop Play, and `save_place` ("claude-eyes rebuild done").

## Camera and cutscene tips (the most common rebuild)
- Cuts: set `workspace.CurrentCamera.CameraType = Enum.CameraType.Scriptable` and set `CFrame` at each cut time; put it
  back to `Custom` at the end.
- Moves: `TweenService` on the camera `CFrame`, with the duration read from the frames.
- Subtitles: a `ScreenGui` with a bottom bar `TextLabel`; show and hide each line at the times in the timeline.
- Trigger: a `Touched` part or a `ProximityPrompt`, so the recording can trigger it the same way every time.
