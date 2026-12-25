---
tags: [admin, admin-panel, live-events, world-events, vfx, lighting, ui, video-lesson, type/guide, area/security, area/ui, level/intermediate]
source: "2026-11-16 04-46-26.mp4 (18.5 s, Studio playtest recording, local file, analysed 2026-12-07)"
---
# Admin Panel Event Runner - Multi-Select Server Events

<!-- tldr:start -->
> [!tldr] TL;DR
> - An in-game admin panel (owner only) with a left category rail and an **Events** page: a 4×3 grid of world events you can multi-select, an optional duration, a Server/Global target, Start and Stop.
> - Starting "Lava Rain" shows a toast, a right-side "Lava Rain · Live for 0:0X" badge, turns the sky red-orange and drops meteors with smoke trails and explosions.
> - The permission and audit rules are in [[Admin Commands Done Safely - Permissions and Audit Logs]]; this note is the UI and event-runner shape.
>
> Cost: TL;DR ~130 tok · whole note ~1.1k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]].

## 1. Panel anatomy (OBSERVED)

- Header: crown icon, "Admin Panel", a gold **OWNER** role badge, red X. Purple striped header, dark studded body (stud texture on the background).
- Left rail (icon + label, active item purple): Home, Players, Broadcast, Events, Character, Troll, Tools, Sounds, Prompts, Roles, Server.
- Events page: helper text "Select events, then press Start. You can run several at once." + **Select all** (green) and **Clear** (grey).
- Event tiles, each its own colour + icon: Disco, Blood Moon, Galaxy, Snow, Storm, Lava Rain, Toxic, Golden Hour, Underwater, Space, Blossom, Spooky. Selected tile gets a green check badge on its corner.
- "Selected events: LavaRain" summary line under the grid.
- **Duration (s)** input with placeholder "Empty = until stopped".
- **Send to**: segmented Server | Global.
- Big **Start** (green) and **Stop** (red) buttons; footnote "Stop with nothing selected stops every event."
- Right column: **Players** list with search box and avatar rows (display name + @username).
- A floating purple crown "Admin" button on the right edge opens the panel.

## 2. Event run (OBSERVED timeline)

| Time | Beat |
|---|---|
| 3.1 s | Lava Rain tile selected, Start clicked |
| 4.1 s | Top-centre toasts with green checks: "1 event(s) started", "LAVA RAIN EVENT!"; a "LIVE" badge appears on the tile; right-side card "Lava Rain · Live for 0:00" |
| 5.2 s | Panel closed with X |
| 6.2 s | Lighting shifts to dark red-orange sky; badge counts up (0:03, 0:04…) |
| 7-17 s | Meteors fall at an angle with fire head and grey smoke trail; impacts make a red-orange cartoon explosion, rock chunks, scorch marks, lingering smoke puffs and red sparkle embers |

## 3. Design takeaways

- **Multi-select + one Start** is faster than one button per event, and "Stop with nothing selected = stop all" is a clear rule (OBSERVED).
- **Duration empty = until stopped** avoids a required field (OBSERVED).
- **Server vs Global** maps to the current server vs all servers (INFERRED: Global via `MessagingService`).
- The "Live for" counter tells everyone (not only the admin) that an event is running; useful for streams and admin abuse events (INFERRED).
- Each event = a preset: Lighting/Atmosphere/Sky changes + spawner + music. Store presets as data so new events are tiles, not code (INFERRED).

## 4. Implementation notes (INFERRED, not tested)

- Server `EventService` with `Start(eventIds, duration, scope)` and `Stop(eventIds?)`; the panel only sends a request through one remote, the server checks the caller's role on every call and logs it.
- Global scope: publish `{ids, duration, startedAt}` on a MessagingService topic; every server runs the same preset.
- Meteor: anchored part tweened along a diagonal (or a `LinearVelocity` projectile), `Trail` + smoke `ParticleEmitter`, on impact a burst emitter (`Emit(n)`), debris and a short-lived decal. Spawn on the server as positions only; let clients render the VFX (cheaper, smoother).
- Restore lighting from a saved snapshot when the event ends.

## 5. Second example: simulator admin panel with live control (ssstik 1796685498667, OBSERVED)

A TikTok of another game's panel ("ADMIN PANEL UI, what do you think?", plan: "giving free OG and doing crazy events on live when game releases"). Orange stud header with crown, role badge "DEVELOPER · <name>", X. Left rail: Dashboard, Players, Economy, Elves, Progression, Events, Live Control, Server, Dev Tools, Logs, OG Ranks. Pages seen:

- **Dashboard:** tiles Players (all servers), Money generated, Elves owned, Rebirths, Active boosts, Server uptime; "Active boosts & events" ("No boosts are active. Start one in Events or Live Control"); "Recent admin actions".
- **Progression:** "Change player" dropdown, current progression line (rebirths, floors, benches, backpack), set rebirth count with SET and red RESET TO 0, factory floor buttons FLOOR 1/2/3.
- **Events:** "Every event starts on ALL servers at the same time (new servers join running events too)"; rows ×MONEY and ×SPEED each with a multiplier dropdown (x2…), a duration dropdown (15 minutes), START and STOP, and a state line (Inactive).
- **Live Control:** "Live game control — these values change the running game instantly for every player on ALL servers, without restarting"; rows Earnings, Production speed, Walk speed, each with chips x1, x1.5, x2, x3, x5, x10, Custom and APPLY, current value badge (x1) on the right.
- **Dev Tools:** "These tools act on your own account and are only for Developers. Every use is logged." Quick tests: Unlimited money, All rarities, Spawn any elf, Production x10, Production x1, Test rebirth; Teleport between areas: Plaza, My Base, Floor 2, Floor 3, Sky Garden.
- **OG Ranks:** preview of the tag (gold "OG" badge above the head + [OG] in chat, "saved forever, stays after rejoining"), a player nickname box with GIVE OG RANK ("works for players on ANY server, type their username or display name; the first letters are enough"), and a "Players on all servers" list with per-player GIVE OG.

**What this adds to §3 (INFERRED):** separate *events* (temporary, timed) from *live control* (persistent tuning values); scope dev tools to the caller's own account and log every use; show a Recent admin actions feed on the dashboard; cross-server grants need the target's userId resolved on the server and a DataStore write, not a remote to a client.

## Related
[[Admin Commands Done Safely - Permissions and Audit Logs]] · [[Rate Limiting and Abuse Prevention]] · [[Video Lessons Start Here]]
