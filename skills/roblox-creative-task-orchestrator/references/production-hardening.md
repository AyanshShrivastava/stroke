# Production hardening: platform changes and live-server traps (December 2026)

Read this before publishing, after a Roblox platform update, and whenever a game that used to work starts losing data, granting free items or breaking only on live servers.

This manual covers what changed between late October and early December 2026, and the doc facts that the knowledge vault had left open. The older, stable material is already in the vault. Each finding links to the vault note that holds the full treatment, so read that note too:

- Security: `library/knowledge-vault/22 Anti-Exploit and Security/`
- Data: `library/knowledge-vault/04 Data and Persistence/`
- Debugging: `library/knowledge-vault/23 Debugging Deep Dives/`

**Certainty labels**
- **Confirmed:** read on the official page or announcement on the date given.
- **Inferred:** follows from confirmed facts but is not stated.
- **Pending:** not found on any official page.

Nothing here was reproduced in a live place by this repository. The "How to verify" steps are what you run in your own test place.

**Priority order**
1. Critical: H1 (trial passes), H2 (Player destroyed after leaving), H5 (DataStore budget shared with Open Cloud).
2. High: H3 (Avatar Joint Upgrade), H4 (Content properties and Rojo), H8 (IARC), H12 (prompts and touches).
3. Then the rest.

---

## H1. Pass free trials make `UserOwnsGamePassAsync` return true for non-buyers

- **Area:** Monetization, economy. **Priority:** critical for games that grant permanent items from a pass.
- **What can fail:**
  - Since 2 December 2026, a creator can enable a free trial on a game pass. During the trial, `UserOwnsGamePassAsync` returns `true` and `PromptGamePassPurchaseFinished(player, passId, true)` fires on client and server, exactly as for a purchase.
  - Code that treats "owns the pass" as "paid for the pass" grants permanent rewards (currency, pets, a saved "VIP" flag) to players who never paid. That code includes:
    - a one-time grant on `PromptGamePassPurchaseFinished`;
    - a check at join that writes a flag to the profile.
  - When the trial ends, no event fires and ownership checks return false, but the saved items stay.
- **Conditions:** you opt in under Monetization → Shop → Free Trials, and the grant code reacts to ownership rather than to payment.
  - A trial lasts one game session, at least one hour.
  - A crash and rejoin within the hour continues it.
  - One trial per pass per player; owners are not eligible.
- **Detect or reproduce:**
  - In a Studio playtest, enable a trial on a test pass. The minimum trial in Studio is 10 minutes and can be redeemed repeatedly.
  - Start the trial, then check what your save data says after the session ends.
- **Fix (server decides):**
  - Use `MarketplaceService:GetPassOwnershipAsync(player, passId)`. It returns `Owned`, `Active` and, during a trial, `StartTime`/`EndTime`. The server can query any player; the client only `LocalPlayer`.
  - Grant **permanent or saved** rewards only when `Owned` is true.
  - Grant **session perks** while `Active` is true.
  - Re-check ownership when it matters (shop open, join, respawn) instead of caching "true" in the profile.

```lua
-- Server. Session perks follow Active; anything saved follows Owned.
local MarketplaceService = game:GetService("MarketplaceService")

local function passState(player: Player, passId: number): (boolean, boolean)
	local ok, info = pcall(MarketplaceService.GetPassOwnershipAsync, MarketplaceService, player, passId)
	if not ok or type(info) ~= "table" then
		return false, false -- web call failed: grant nothing, retry later
	end
	return info.Owned == true, info.Active == true
end

local owned, active = passState(player, VIP_PASS_ID)
if active then applySessionPerks(player) end      -- ends with the session
if owned then grantPermanentOnce(player, "VIP") end -- idempotent: keyed by pass id in the profile
```

- **Edge cases and side effects:**
  - A trial user who buys mid-trial keeps the pass, so `Owned` becomes true later in the same session. Re-check after `PromptGamePassPurchaseFinished`; don't rely only on the join check.
  - The exact types of `StartTime`/`EndTime` are not stated in the thread (pending).
- **How to verify:** in a Studio trial, confirm that the profile has no permanent flag after the session ends, and that a real purchase in a test account does write it.
- **Sources:**
  - DevForum "Introducing Pass Free Trials" (announced 18 Nov 2026, live 2 Dec 2026): https://devforum.roblox.com/t/introducing-pass-free-trials/4995943
  - Read 2026-12-09. **Confirmed** (announcement). The `GetPassOwnershipAsync` reference page was not fetched.
- **Vault:** `11 Monetization Publishing and Live Ops/Game Passes.md`.

## H2. The Player is destroyed 5 s after `PlayerRemoving`; the Character right after `CharacterRemoving`

- **Area:** Data, lifecycle. **Priority:** critical.
- **What can fail:**
  - Since 11 November 2026, `Workspace.PlayerCharacterDestroyBehavior = Default` behaves as `Enabled`:
    - the engine calls `Destroy()` on a `Player` 5 seconds after the `PlayerRemoving` handlers run;
    - it destroys a `Character` right after the `CharacterRemoving` handlers run.
  - Save code that yields first (a `DataStore` call, `task.wait`, a retry loop) and then reads leaderstats, attributes or children of the Player gets empty values or errors. The result is a partial or zeroed save.
  - Code that re-parents or reuses a destroyed Character breaks too.
- **Conditions:** any handler that reads Instances after its first yield. The opt-out (`Disabled`) disappears in "phase 3", announced for the end of February 2027.
- **Detect:**
  - Add a `task.wait(6)` before the read in a test copy of your `PlayerRemoving` handler, leave the game in a Team Test, and watch the saved value.
  - Search the code for `PlayerRemoving` and `CharacterRemoving` handlers that touch `player:FindFirstChild`, `leaderstats` or `GetAttribute` after a yield.
- **Fix:**
  - Keep authoritative state in a server-side table (the profile), not in Instances.
  - In `PlayerRemoving`, copy everything you need **before** the first yield, then save the copy.
  - Release session locks and connections the same way.

```lua
Players.PlayerRemoving:Connect(function(player)
	local profile = Profiles[player]            -- server table, not Instances
	if not profile then return end
	Profiles[player] = nil
	local snapshot = table.clone(profile.Data)  -- copy before any yield
	saveWithRetry(player.UserId, snapshot)      -- yields; the player may already be destroyed
end)
```

- **Edge cases:**
  - `table.clone` is shallow. Deep-copy nested tables if another thread can still mutate them.
  - `BindToClose` has its own time limit; keep the snapshot approach there too.
  - Leaving `Disabled` on now only postpones the problem until February 2027.
- **How to verify:** the delayed-read test above saves the correct values, and no "attempt to index nil" errors appear in the server output when players leave.
- **Sources:**
  - DevForum "PlayerCharacterDestroyBehavior will be default on November 11" (posted 4 Nov 2026): https://devforum.roblox.com/t/playercharacterdestroybehavior-will-be-default-on-november-11/4975616
  - Read 2026-12-09. **Confirmed.**
- **Vault:** `04 Data and Persistence/Saving Correctly - Autosave and BindToClose.md`.

## H3. Avatar Joint Upgrade is forced on all R15 games on 18 February 2027

- **Area:** Animation, avatars. **Priority:** high.
- **What changes:**
  - `StarterPlayer.AvatarJointUpgrade` is removed and there is no opt-out.
  - Rigs gain `AnimationConstraint`, `BallSocketConstraint` and `RigidConstraint`.
  - Rigid accessories use `AccessoryRigidConstraint` instead of `AccessoryWeld`.
  - Motor6Ds are not removed.
  - **Do not animate `Attachment.CFrame`.**
- **What can fail:**
  - scripts that look for `AccessoryWeld`;
  - procedural code that moves attachments;
  - tools that rebuild welds on accessories.
- **Detect:** enable the upgrade in a test copy now and run every animation, emote, tool and accessory path.
- **Fix:** search for `AccessoryWeld`, writes to `Attachment.CFrame` and weld rebuilding. Use the new constraints, or `Motor6D.Transform` for procedural motion.
- **Sources:**
  - DevForum "[Action required] Avatar Joint Upgrade on February 18" (1 Dec 2026): https://devforum.roblox.com/t/action-required-avatar-joint-upgrade-on-february-18/5011479
  - **Confirmed.**
- **Vault:** `08 Animation/` and `18 Rigs and Skeletons/`.

## H4. Asset properties now serialize as `*Content`, which breaks old Rojo and custom parsers

- **Area:** Studio, pipelines. **Priority:** high for Rojo or file-based workflows.
- **What changes (rollout complete 16 Nov 2026):**
  - Studio saves `MeshContent`, `TextureContent`, `AudioContent` (Sound), `ImageContent` and similar instead of the `*Id` strings.
  - The legacy names still work from Luau and will not become read-only.
- **What can fail:**
  - Rojo older than **7.7.1** errors on migrated files, for example "Property type mismatch … SharedString".
  - A file with both `X` and `XContent` set to different values fails with **"Content property conflict"**.
  - Parsers must handle `<Content name="…"><uri>…</uri></Content>` and `<null />`.
  - `Content` does not expose the asset type. Use `MarketplaceService:GetProductInfoAsync` (see H11).
- **Fix:**
  - Pin Rojo ≥ 7.7.1 in `rokit.toml`/`aftman.toml`.
  - In project files, set one of the pair, never both.
  - In code, `Content.fromUri("rbxassetid://…")`.
- **Pending:** what happens when an `rbxassetid://` string is assigned to a `*Content` property is not documented in the thread.
- **Sources:**
  - DevForum "Upcoming changes to asset properties: Content property serialization switch" (4 Nov 2026): https://devforum.roblox.com/t/upcoming-changes-to-asset-properties-content-property-serialization-switch/4975546
  - **Confirmed.**

## H5. DataStore budgets are per experience and shared with Open Cloud

- **Area:** Data. **Priority:** critical for games with external tools.
- **Facts (error-codes-and-limits page, read 2026-12-09, confirmed):**
  - Experience-level limits are shared between game servers and Open Cloud:
    - standard read `300 + concurrentUsers × 40` per minute;
    - standard write `300 + concurrentUsers × 20` per minute.
  - Each server also has defaults of `60 + numPlayers × 40` per minute, plus a one-time burst at startup. `DataStoreService:SetRateLimitForRequestType(requestType, baseLimit, perPlayerLimit)` changes the per-server limits (allowed range: pending).
  - Per key: 25 MB/min read, 4 MB/min write.
  - Throttled requests wait in a queue of 30. Beyond that they are dropped with errors 301–306.
  - Storage: `500 MB + 1 MB × lifetime user count`, measured on the compressed latest version of each key. What happens past the limit: pending.
  - **A failed write may still have reached the backend.**
- **What can fail:**
  - An Open Cloud job (back-office script, migration, analytics export) running against production at peak eats the same budget. Live servers then hit 301–306 and drop saves.
  - Retry loops that resend a non-idempotent write after a "failure" apply it twice.
- **Detect:** watch the DataStore budget and error dashboards during the job, and log the 301–306 codes on servers.
- **Fix:**
  - Run Open Cloud jobs off-peak and throttle them below a set share of the budget.
  - Make every write idempotent: use `UpdateAsync` with a transaction id or version stored in the same key, so a repeat is a no-op.
- **Sources:**
  - https://create.roblox.com/docs/cloud-services/data-stores/error-codes-and-limits
  - DevForum "Unifying Data Stores Open Cloud and Game APIs, and Increasing Storage Limits": https://devforum.roblox.com/t/unifying-data-stores-open-cloud-and-game-apis-and-increasing-storage-limits/4739240
  - The DevForum thread was not opened; the facts come from the docs page.
- **Corrections to vault notes:**
  - There is no documented "6-second per-key write cooldown" on the current page; the per-key limit is now throughput. Treat 6 s as **pending**.
  - Whether DataStores accept `buffer` values is still **pending** (error 104 covers values that do not serialize).

## H6. Studio teleports now run, with differences

- **Area:** Multiplayer, testing. **Priority:** medium.
- **Facts (5 Nov 2026, confirmed):**
  - Teleports work in Test and Team Test without publishing, but only `TeleportAsync`. `Teleport`, `TeleportPartyAsync`, `TeleportToPlaceAsync` and `GetPlayerPlaceInstanceAsync` are unsupported in testing.
  - Teleports only work within the same experience.
  - In Local Test, `game.JobId` and `game.PrivateServerId` are always empty.
  - In Team Test, `PrivateServerId` is never empty, and `ReservedServerId` may not match it.
  - VIP teleports fail in Team Test.
- **What can fail:** branching on `game.PrivateServerId ~= ""` to detect reserved or private servers takes the wrong path in Team Test. A passing Studio test then proves nothing about live behaviour.
- **Fix:** pass the server's role explicitly in `TeleportOptions:SetTeleportData` or in a MemoryStore entry, and treat Studio results as smoke tests only.
- **Source:** DevForum "Test Teleports in Studio": https://devforum.roblox.com/t/test-teleports-in-studio/4977640
- **Vault:** `03 Architecture and Networking/Teleporting and Multi-Place Games.md`.

## H7. `game.ServerRegion` for live diagnostics

- **Area:** Observability. **Priority:** low.
- **Facts (19 Nov 2026, confirmed):**
  - A string with a three-letter uppercase IATA code ("IAD", "SYD", "LHR").
  - Server-only. It is empty in Studio, play solo and client scripts.
  - The same data appears in Creator Hub → Server Management and in the Open Cloud ListGameServers filter.
- **Use:** tag error and latency logs by region to separate "bug" from "far server".
- **Pitfall:** never gate gameplay on it; it is empty in Studio.
- **Source:** https://devforum.roblox.com/t/read-your-games-server-region-with-new-api/4996710

## H8. IARC age ratings in Australia: deadline 26 January 2027

- **Area:** Policy. **Priority:** high for Kids & Select experiences.
- **Facts (10 Nov 2026, confirmed):**
  - Kids & Select games need a completed IARC questionnaire to stay playable in Australia from 26 January 2027.
  - Roblox reviewers pre-fill existing ones and notify creators by the end of December. The creator reviews and accepts in Configure.
  - A game not accepted in time "may be removed" from the Kids & Select catalog in Australia.
  - Other games answer the simple questionnaire, and the full IARC one only if they have restricted content.
- **Pending:** how PolicyService-gated loot boxes are treated. The question is open in the thread.
- **Source:** https://devforum.roblox.com/t/introducing-iarc-age-ratings-in-australia/4985897
- **Vault:** `11 Monetization Publishing and Live Ops/Age Checks and Safety Features.md`.

## H9. Cross-game ban lists from 29 January 2027

- **Area:** Moderation. **Priority:** medium.
- **Facts (9 Nov 2026, confirmed):**
  - `Players:BanAsync` gains an optional `BanListIds` array.
  - Lists are created, shared (with named creators or publicly) and linked in Creator Dashboard. Linking starts propagation at once; the time depends on list size.
  - Shared lists are read-only to recipients, and there is no per-game override.
  - Appeals go to your game first and can be forwarded to the list owner.
  - External lists can be imported through Open Cloud.
- **Risk:** a linked public list bans players in your game for decisions you did not make, and you cannot exempt them per game. Link only lists whose owner and criteria you trust, and log which list caused each ban so support can answer appeals.
- **Pending:** limits and Studio behaviour are not stated.
- **Source:** https://devforum.roblox.com/t/cross-game-player-moderation-improvements/4984348
- **Vault:** `22 Anti-Exploit and Security/Logging Bans and Appeals.md`.

## H10. Rendering distance and quality levels changed under you

- **Area:** Performance, streaming. **Priority:** medium.
- **Facts (5 Nov 2026, confirmed):**
  - The lowest auto-quality draw distance rose from 200 to 500 studs on all platforms, automatically.
  - `UserGameSettings.SavedQualityLevel` is slated for deprecation.
  - The announcement warns to check `StreamingTargetRadius`: low-end devices now draw farther, and with a small streaming radius they show empty space where content has not streamed in.
  - Separately, a streamed-out instance is **parented to nil, not destroyed** (streaming docs). Client references stay alive, and local-only changes made to it can be lost when it streams back.
- **Fix:**
  - Review `StreamingTargetRadius` against 500 studs.
  - Don't cache client references to streamable parts without listening to `ChildRemoved`/`DescendantRemoving`.
  - Re-apply local cosmetic changes when the part streams back.
- **Sources:**
  - https://devforum.roblox.com/t/increasing-the-minimum-draw-distance-to-500-studs-and-other-auto-quality-level-improvements/4977292
  - https://create.roblox.com/docs/workspace/streaming
- **Note:** the mid levels (250→800, 300→1200, 450→1600) came from a garbled table extraction. **Pending** exact values.

## H11. API changes that silently change behaviour (Oct–Nov 2026)

- **Area:** Maintenance. **Priority:** medium. All confirmed on the weekly update pages of 2026-10-26, 11-02, 11-09, 11-16 and 11-30. The weeks of 11-23 and 12-07 returned 404 and were not read.

| Change | What breaks or changes |
|---|---|
| `AudioFader.Volume` range `[0, 3]` → `[0, 10]` (Oct 26) | Sliders or math that assumed 3 is the maximum |
| `StarterPlayer.CreateDefaultPlayerModule` now `PluginOrOpenCloud` security (Oct 26) | Game scripts that set it may fail (failure mode not stated) |
| `Instance:GetDescendants()` no longer returns services un-sandboxed scripts can't access (Oct 26) | Code that counted or iterated those services |
| Places without `Lighting.Technology` (hand-written `.rbxlx`, Rojo builds) now default to Future (Oct 26) | File-based builds change look on first open |
| `DomainType.Group` exposed, values now PascalCase (Nov 16) | String comparisons against the old casing |
| `ModerationService:BindReviewableContentEventProcessor`: `Enum.ModerationResultLabel` will change (Nov 2) | Remove code depending on the label until the API updates |
| `Workspace.FluidForces`: "Enabled" alias for "Experimental"; rename and a Disabled option planned (Nov 2) | Scripts comparing the enum name |
| `Workspace.AuthorityMode` readable by scripts (Nov 2) | Code can now branch on it |
| `require("@rbx/PlayerModule")` fixed with `PlayerScriptsUseInputActionSystem` (Nov 16) | Remove workarounds |
| Animation Graph memory leak fixed (Oct 26) | Remove workarounds |

- **MarketplaceService (reference page, 2026-12-09):**
  - `GetProductInfo`, `PlayerOwnsAsset`, `PlayerOwnsBundle` and `PromptPremiumPurchase` are marked **Deprecated**.
  - The page has non-deprecated `GetProductInfoAsync(assetId, infoType)`, `PlayerOwnsAssetAsync` and `PlayerOwnsBundleAsync`. That these replace the deprecated methods is **inferred** from the names; the page does not say so.
  - **`PromptProductPurchase` is not marked deprecated** (this corrects Round 3 of the vault's Open Questions; see Round 10).
  - `PromptRobuxTransferAsync(sender, receiverUserId, amount)` exists. Its rules were not researched (**pending**); treat any Robux transfer flow as payment code with server-side checks.
- **`DataModel.ServerLowMemoryWarning`:** event, no parameters (confirmed on the DataModel page). The trigger condition is not documented (pending).
  - Use it to shed cosmetic load: debris, pooled effects, cached models.
  - Never use it to skip saves.
- **Sources:**
  - https://create.roblox.com/docs/updates/2026-10-26.md and the 11-02, 11-09, 11-16 and 11-30 pages
  - https://create.roblox.com/docs/reference/engine/classes/MarketplaceService
  - https://create.roblox.com/docs/reference/engine/classes/DataModel

## H12. Prompts and touches are client-triggerable at any range: the server decides

- **Area:** Security. **Priority:** high.
- **Facts (confirmed):**
  - Exploiters can "trigger client-initiated events such as Touched events or ProximityPrompt activations at any range or frequency" (security-tactics page).
  - A client that owns a part's physics can fire `Touched` for it, and Roblox "cannot verify physics calculations" on client-owned parts (network-ownership page).
  - The ProximityPrompt reference states no server-side distance or line-of-sight check (**pending**: treat as not checked).
- **Fix (server):** on every `Triggered`/`Touched` handler that grants anything:
  - check the distance from the character's root to the prompt's parent against `MaxActivationDistance` plus a lag margin;
  - require a cooldown per player and per prompt;
  - reject while the player is dead or teleporting;
  - for rewards, re-check game state (already claimed, quest step).
- **Side effect:** too small a margin produces false rejects on high-ping players. Log rejects for a while before enforcing; see `22 Anti-Exploit and Security/False Positives Lag and Fair Enforcement.md`.
- **Sources:**
  - https://create.roblox.com/docs/scripting/security/security-tactics
  - https://create.roblox.com/docs/physics/network-ownership

## H13. Server authority mode: extra limits found in the docs

- **Area:** Networking. **Priority:** medium (opt-in).
- **Facts (confirmed on https://create.roblox.com/docs/projects/server-authority, 2026-12-09):**
  - Setting `AuthorityMode = Server` also sets:
    - `NextGenerationReplication`;
    - `PlayerScriptsUseInputActionSystem`;
    - `SignalBehavior = Deferred`;
    - `UseFixedSimulation`;
    - `StreamingEnabled`.
  - Core logic goes in `RunService:BindToSimulation()`. `Instance:Destroy()` and parent changes inside bound functions **error**.
  - Tools are not fully supported.
  - Attributes replicate only for the first 64 per instance, with names and string values up to 50 characters.
  - `tick()` and `os.time()` are not synchronized between client and server.
- **What can fail:**
  - The switch to Deferred signals changes the order of event handlers.
  - Spawning or destroying projectiles inside the simulation step throws.
- **Fix:**
  - Queue creations and destructions outside the bound function.
  - Use the simulation's own time, not `os.time()`, for anything compared between client and server.

---

## Sources consulted (2026-12-09)

- **Official docs:**
  - Data: data-stores/error-codes-and-limits; DataStoreService; data-stores-vs-memory-stores
  - Monetization: MarketplaceService; developer-products
  - Networking and security: MessagingService; cross-server-messaging; scripting/events/remote; RemoteFunction; UnreliableRemoteEvent; physics/network-ownership; workspace/streaming; ProximityPrompt; scripting/security/security-tactics; projects/server-authority
  - Engine classes: PhysicsService; Humanoid; DataModel
  - Weekly updates: 2026-10-26, 11-02, 11-09, 11-16, 11-30
- **DevForum announcements:** weekly recaps for 2–6, 9–13, 16–20 Nov and 30 Nov–4 Dec 2026, and the threads linked above.
- **Not reachable:** weekly update pages for 2026-11-23 and 2026-12-07 (404).

Roblox changes these behaviours often. Re-check the dated items after each monthly platform update.
