# Working with Roblox Studio MCP and Blender MCP

## 0. Detect what is available (every session)

| Mode | How to tell | What to do |
|---|---|---|
| Studio MCP | Tools named like `execute_luau`, `inspect_instance`, `search_game_tree`, `multi_edit`, `screen_capture`, `start_stop_play`, `get_console_output`, `insert_asset` (prefix varies by client, e.g. `mcp__Roblox_Studio__*`; some may be deferred and need loading) | Build and verify inside the open place |
| Blender MCP | `execute_blender_code`, `get_objects_summary`, `get_object_detail_summary`, `render_viewport_to_path`, `get_screenshot_of_window_as_image`, `search_api_docs` | Model, check and export in the open Blender |
| Neither | No such tools | Produce files: Luau modules, Blender Python scripts (`scripts/`), step lists. Say clearly that nothing was run |

Studio's built-in MCP server ships with Studio (the old standalone `studio-rust-mcp-server` is archived). Setup: Studio → Assistant → … → Manage MCP Servers → *Enable Studio as MCP server*, then quick-connect the client; or add a stdio server running `cmd.exe /c %LOCALAPPDATA%\Roblox\mcp.bat` (Windows) or `/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP` (macOS). Tools missing → restart Studio and the client. Studio must be open with the place loaded. Every call targets a `studio_id` from `list_roblox_studios`: with several Studios open, check the place name before writing.

Built-in tools worth knowing (names change between releases; trust the live list):

| Need | Tool |
|---|---|
| Find/read/edit code | `script_search`, `script_grep`, `script_read`, `multi_edit` (atomic exact-match edits) |
| Explore | `search_game_tree`, `inspect_instance` |
| Run Luau | `execute_luau` (`Edit`, or `Server`/`Client` during play) |
| Playtest | `get_studio_state`, `start_stop_play`, `get_console_output` |
| See it | `screen_capture` (camera position + look-at), `video_capture` (motion, stutter, timing) |
| Drive a player | `character_navigation`, `user_keyboard_input`, `user_mouse_input` |
| Generate | `generate_mesh`, `generate_texture`, `generate_material`, `generate_procedural_model`, `generate_scene`, `generate_animation` (R15, ≤ 10 s), `auto_setup_avatar`, `segment_mesh`; then `wait_job_finished` |
| Assets | `search_asset`, `insert_asset`, `upload_image`, `store_image` |
| Open Cloud without an API key | `open_cloud_invoke` (§1b) |
| Roblox's own skills | `list_roblox_skills` / `get_roblox_skill`: `rbx-debug`, `rbx-perf-profiling`, `rbx-scene-analysis`, `rbx-device-simulator-lua`, `rbx-network-simulator`, `rbx-import-asset`, `rbx-permissions`, `rbx-open-cloud-usage`… (the `rbx-` prefix is reserved: never name a custom skill like one) |
| Save | `save_place` (never publishes; still only when asked) |

## 1. Studio MCP rules

1. **Read before write:** `get_studio_state` / `search_game_tree` / `inspect_instance` to find the real paths; never assume `workspace.Map` exists. Re-find things before each step: users move folders while you work.
2. **Small, reversible steps:** create inside a clearly named Model/Folder (`_Agent_<Task>`), so the user can delete or move it. Parent last.
3. **Idempotent code:** scripts you run via `execute_luau` should find-or-create, not duplicate on re-run.
4. **Fresh requires:** ModuleScripts are cached per Studio session in edit mode; after changing a module, recreate it (or require a clone) before testing, otherwise the old code runs.
5. **Verify visually:** `screen_capture` from the player's view (not from inside a model). A black capture usually means the window is minimised.
6. **Playtest only when needed:** `start_stop_play` → `get_console_output` → stop. Edit-mode checks are faster; some things (particles aging in unfocused windows, character-dependent code) need play mode.
7. **Don't save or publish** unless the user asked (`save_place` changes their file). Don't insert Toolbox assets without inspecting their scripts.
8. **Report** created instance paths, counts and what remains unverified.
9. **`execute_luau` blocks Studio until it yields.** Chunk heavy work (~1,000 items per chunk with `task.wait()`), build each chunk detached and parent it once.
10. **A bare "Unknown error" may still have run.** Read the target back before retrying; never blind-retry a mutation after a timeout.
11. **Scripts over ~200,000 characters are refused** (only "Unknown error"): split generated data into ~180 KB child modules.
12. **Rojo / Script Sync projects: files own the code.** Edit files on disk; use MCP to inspect, run and playtest only.
13. **Captures lie when Studio isn't rendering** (minimised or covered): black frames, no ProximityPrompts, Device Simulator 1×1. Never report something missing from a capture alone.
14. **Undo doesn't restore what MCP destroyed.** Before deleting anything big, back it up with `SerializationService:SerializeInstancesAsync` (restore with `DeserializeInstancesAsync`).
15. **Server/Client contexts exist only during play**; Edit writes don't reach a running playtest. A playtest you didn't start is the user's: don't stop it.
16. **Hand back clean:** stop sessions you started, reset the Network and Device Simulators, restore cameras and time scale.

### 1a. Playtest loop

1. Write down the one assertion the playtest must answer that reading code can't; batch all runtime checks into one session.
2. While stopped, add a temporary script that prints `START` / `PASS` / `FAIL` markers.
3. `start_stop_play(true)`, poll `get_studio_state` until the needed context exists, drive the player with the input tools.
4. Poll `get_console_output` for the markers with a timeout; print per-phase summaries, not per-frame spam.
5. Stop, confirm the stop with `get_studio_state`, delete the temp script, report the log tail.
There is no multi-client tool: for replication and co-op use Studio *Test → Server & Clients* and say what was not verified.

### 1b. Open Cloud through Studio MCP

`open_cloud_invoke` calls Open Cloud with a Studio-managed token (no API key) for a place in a published game the user manages. The **user** grants scopes in Studio (MCP Permissions: Safe / Balanced / Full / Custom); the agent can't grant itself anything. A 403 or missing scope → ask the user, never work around it. Uploads are permanent and owned by the game owner. Data stores reached through `execute_luau` are the **live** stores. Anything that spends Robux, affects players (bans), changes the live game or uploads assets needs a yes per action.

## 2. Blender MCP rules

1. `get_objects_summary` first; respect existing names and collections; don't delete user objects without confirmation.
2. Set units at the start (Unit System None or Metric scale 1, 1 unit = 1 stud) and keep a 2×5×1 character proxy box in a `REF` collection (excluded from export).
3. Build in small `execute_blender_code` calls returning structured data (dimensions, tri counts), not prints.
4. Mode matters: many operators need Object or Edit mode and an active object; set both explicitly. In Edit mode use bmesh and flush changes.
5. Check visually with `render_viewport_to_path` / screenshots from front, side and 3/4.
6. Run `scripts/blender/roblox_export_check.py` in report mode, fix issues, then export mode.
7. **Look before exporting:** `scripts/blender/visual_check.py` renders a contact sheet of the object from front, back, left, right, top and three-quarter, in solid and wireframe (or X-ray) shading, plus an optional animation strip. Check floating or sunk pieces, holes, inverted faces, wrong front (Roblox front is −Z in Studio), proportions against the 5-stud character, and density of edges where detail is wasted.

## 3. Hand-off between the two

| Step | Blender | Studio |
|---|---|---|
| Scale | 1 unit = 1 stud, transforms applied | Import Scale Unit = Stud, World Up = Top; check `GetExtentsSize()` |
| Pivot | Origin at base centre / hinge / grip | `WorldPivot` matches; `PivotTo` places it |
| Normals | Recalculated outside, Face Orientation all blue | Look from several angles for holes |
| Materials | Palette atlas or PBR maps (OpenGL normals) | `SurfaceAppearance` or `TextureID`; or `Color` + `Material` |
| Triangles | ≤ 20k per mesh, budget per asset type | Check in importer preview / Scene Analysis |
| Collision | Optional simple proxy meshes named `*_COL` | `CollisionFidelity` set; proxies as invisible parts |
| Re-export | Same file name, same object names | Re-import replaces; never "fix" scale by resizing in Studio |

## 3b. Optional: project vault through MCP

If the user keeps design notes in Obsidian, the community plugin *MCP Notes Tools* (msnp1381, 0BSD, desktop) exposes a local MCP server (default `http://127.0.0.1:39399/mcp`) with three tools: search notes, read a note, and append a confirmed, timestamped change note. Add it as an HTTP MCP server only if the user asks; read design decisions from it before building and append what changed afterwards. Review a third-party plugin before recommending it for a real vault.

## 4. Typical error checklist

- [ ] Scale off by ×100 or ×0.01 → unit settings (see `blender-3d-pipeline.md` §0).
- [ ] Model lying down → World Up / applied rotation.
- [ ] Invisible faces → normals.
- [ ] UI fine in Studio, broken on phone → Offset sizes, missing constraints, safe insets.
- [ ] Particles invisible → emitter under an Attachment without a part ancestor, `Rate` 0 with no `Emit`, Transparency 1 from start, `LightEmission` 1 over a white background, or window unfocused in edit mode.
- [ ] Particles saturated/blown out → stacked additive layers with high Brightness; reduce `LightEmission`/Brightness or add a dark backing layer.
- [ ] Sound silent → no permission, RollOffMinDistance ~0 with Inverse modes, parent streamed out, played on server with `RespectFilteringEnabled` expectations wrong.
- [ ] Sound ignores volume settings → no `SoundGroup`.
- [ ] Animation not playing live → asset not owned by the experience owner.
- [ ] Changes not showing → cached ModuleScript; restart playtest or recreate the module.
