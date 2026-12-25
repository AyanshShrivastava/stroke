---
tags: [donation, leaderboard, world-ui, surfacegui, social-proof, monetization, video-lesson, type/guide, area/monetization, area/ui, level/intermediate]
source: "DPZeyAc.mp4 (10 s, no audio, local file, analysed 2026-12-07)"
---
# Top Donator Shrine - Donation Leaderboards with a Live Statue

<!-- tldr:start -->
> [!tldr] TL;DR
> - A themed 3D shrine (torii gate) frames the **#1 donator's live avatar** posing on a pedestal with falling gold leaves.
> - Two standing banners flank it: "TOP DONATED" and "TOP RAISED", each with All / Month / Week / Day tabs, top 10 rows and a big DONATE button.
> - Pedestal plate: "TOP DONATOR · <name> · donate to take this spot" — the CTA is the status itself.
>
> Cost: TL;DR ~110 tok · whole note ~1.0k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. The clip is 10 s with no audio track.

## 1. What the video shows

- **Structure (OBSERVED):** red torii gate with lanterns, shimenawa rope with paper streamers and a mitsudomoe drum on top; the statue stands in the gate on a round pedestal with an orange glow ring.
- **Statue (OBSERVED):** the donator's real avatar (hat and clothes match the player), cycling through poses/emotes every ~1-2 s (arms out, hands on hips, waving). Billboard above: crown icon + "TOP DONATOR".
- **Particles (OBSERVED):** yellow ginkgo-like leaves and gold sparkles falling continuously around the statue.
- **Plate (OBSERVED):** "TOP DONATOR / SUNG (PREVIEW) / DONATE TO TAKE THIS SPOT".
- **Banners (OBSERVED):** dark board, red-orange header logo ("TOP DONATED", "TOP RAISED"), tabs ALL / MONTH / WEEK / DAY, 10 rows with rank, avatar headshot, name, amount in Robux (e.g. 25K, 13.5K…), red DONATE button at the bottom. Ranks 1-3 have coloured badges.
- **HUD (OBSERVED, same game):** left buttons SHOP (NEW), INDEX, REBIRTH, SLOW MODE toggle; right PACK, UNITS, INV.; top TRADE, DAILY, CODES, TITLES; bottom "FRIEND BOOST +0%" and a NIGHT timer.

## 2. Why it works (INFERRED)

- Social proof plus status: the reward for donating is being *physically displayed* in the world to everyone, which costs the developer nothing.
- Time tabs (Day/Week/Month) let small donors win something; an All-time board alone becomes unreachable.
- "Top Raised" (received) beside "Top Donated" (given) suggests a donation game where players also receive (PLS DONATE-style). See [[Teardown - PLS DONATE]].

## 3. Implementation notes (INFERRED, not tested)

- Statue: `Players:CreateHumanoidModelFromUserId(userId)` (server), anchored on the pedestal, an `Animator` playing a list of emote animations on a timer. Refresh when the #1 changes.
- Boards: `SurfaceGui` on each banner part; data from `OrderedDataStore` per period (key per day/week/month, e.g. `donated_week_2026W49`), cached and refreshed every 60 s or so to respect DataStore budgets. See [[World-Space UI - BillboardGui and SurfaceGui]].
- DONATE button: developer products at fixed tiers; record the amount only in `ProcessReceipt`.
- Leaves: one `ParticleEmitter` on a part above the gate, slow fall, rotation, low rate (≤ 20/s) to stay cheap.

## 4. Common mistakes

| Mistake | Fix |
|---|---|
| Querying OrderedDataStore per player join | One server loop with a cache |
| Statue built on the client from a remote's userId | Build on the server; never trust client data |
| Only an all-time board | Add day/week tabs so new players can rank |
| Showing unfiltered usernames from text input | Use the Roblox name/display name only |

## Related
[[Teardown - PLS DONATE]] · [[World-Space UI - BillboardGui and SurfaceGui]] · [[Developer Products and ProcessReceipt]] · [[Video Lessons Start Here]]
