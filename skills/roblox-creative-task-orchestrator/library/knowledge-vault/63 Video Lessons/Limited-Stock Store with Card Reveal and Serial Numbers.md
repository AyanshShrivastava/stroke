---
tags: [ui, shop, limited-items, scarcity, card-reveal, serial-number, seasonal, live-ops, video-lesson, type/guide, area/ui, area/monetization, level/intermediate]
source: "Limited_Store_Recording.mp4 (27 s, UIverse Limited Store kit demo, local file, analysed 2026-12-07)"
---
# Limited-Stock Store with Card Reveal and Serial Numbers

<!-- tldr:start -->
> [!tldr] TL;DR
> - A seasonal store that sells a few numbered units (200/1000) and plays a card reveal on purchase.
> - The open is a themed transition (portal vortex on the character), not a plain pop.
> - The reveal is: dim store → empty card frame → scanline sweeps bottom-to-top painting the art → flash → "NEW LIMITED ..." + serial "201 / 1000" → click to continue → card shows OWNED.
> - Stock and serial numbers must be server-assigned with an atomic counter, never client-side.
>
> Cost: TL;DR ~120 tok · whole note ~1.6k tok.
<!-- tldr:end -->

Labels: **OBSERVED** = seen in the video frames · **INFERRED** = technical judgement, not shown · **PENDING** = not determined. The video has no narration that was analysed (audio PENDING). The kit itself is listed in `references/asset-reference-catalog.md` as `UIverse Limited Store (Free).rbxm` (not bundled).

## 1. What the video shows (timeline)

| Time | Beat | Label |
|---|---|---|
| 0.0-4.5 s | HUD has only one button: a shopping cart with a pumpkin, left-middle of the screen | OBSERVED |
| 4.5-5.2 s | Click → a purple swirling vortex appears **on the character's chest**, the world desaturates | OBSERVED |
| 5.2-5.4 s | Vortex grows to fill the centre, background turns night-purple with stars | OBSERVED |
| 5.6-5.9 s | Store window fades in **semi-transparent and empty** over the fading vortex | OBSERVED |
| 6.0-6.1 s | Contents populate (header, subtitle, first card); decorations appear around the frame: dead tree with lantern, bat, ghost, purple lightning, orange glow under the panel | OBSERVED |
| 6-13 s | Idle: 3 cards (Pumpkin Man, Scarecrow, Headless Rider), each "200/1000" in red top-right, name in green, green price button "540" with a Robux-like icon | OBSERVED |
| 13.2 s | Click a card → store dims to ~30% | OBSERVED |
| 13.7-14.1 s | A dark empty card frame appears centred; a bright cyan horizontal line sits at its bottom edge | OBSERVED |
| 14.1-15.0 s | The line sweeps **upward**, painting the card art below it (scan reveal) | OBSERVED |
| 15.0-15.9 s | Card complete, still shows 200/1000 | OBSERVED |
| 16.3 s | White flash (whole screen washes light) and the counter updates to **201/1000**; title "NEW LIMITED BRAINROT" above, big name + "LIMITED EDITION 201 / 1000" + "CLICK TO CONTINUE" below | OBSERVED |
| 21.2 s | Back in the store, the bought card's button reads **OWNED**; other cards still 200/1000 | OBSERVED |
| 24.3 s | Close (X): the header title fades first, panel fades | OBSERVED |
| 25.8 s | Back to the normal world view | OBSERVED |

## 2. The reusable pattern

1. **Scarcity is visible on every card** (`sold/total` in a contrasting colour, top-right). Copy text states the rule: "Only during spooky season, never coming back!" (OBSERVED).
2. **Opening uses a themed transition** that hides the world (vortex + night sky backdrop). This turns the store into a "place", not a popup (INFERRED intent).
3. **Purchase reveal has four beats**: anticipation (empty frame), progress (scanline paint, ~0.9 s), climax (flash + serial number change), rest (name + "click to continue"). Total ≈ 3 s before the player can continue (OBSERVED timings).
4. **The serial number is the payoff.** The counter visibly ticks from 200 to 201 at the flash, so the player sees *their* number (OBSERVED).
5. **Post-purchase state** replaces the price with OWNED on the same card (OBSERVED).

## 3. Implementation notes (INFERRED, not tested)

- Scanline reveal: put the art in a Frame with `ClipsDescendants = true`, anchor the art at the bottom, tween the clipping frame's `Size.Y.Scale` 0 → 1 while a thin bright Frame (or `UIGradient` bar) rides on its top edge. Quad Out, ~0.9 s.
- Flash: a full-screen white Frame tweened `BackgroundTransparency` 1 → 0.4 → 1 in ~0.3 s; swap the serial text at the peak.
- Portal: an `ImageLabel` with a spiral texture rotating (`Rotation` tween loop) and scaling from ~0.1 to 2, plus a `ColorCorrectionEffect`/`BlurEffect` on the world; or a 3D particle on the character first, then a UI copy (the vortex starts on the character, PENDING which one the kit uses).
- **Stock must be server-side**: a global counter in `MemoryStoreService` (SortedMap/`UpdateAsync`) or a DataStore `UpdateAsync` that refuses when sold ≥ total, assigning the serial inside the same atomic update. Grant from `ProcessReceipt` (idempotent) and only then play the reveal with the server-returned serial. See [[Developer Products and ProcessReceipt]] and [[Idempotency]].
- If the purchase fails or sells out between click and grant, refund path: do not consume the product; show "Sold out" and keep Robux (PENDING how the kit handles this).

## 4. Common mistakes

| Mistake | Fix |
|---|---|
| Client increments the counter | Server assigns serial atomically, client only displays it |
| Reveal plays before the receipt is granted | Play it on the server's confirmation event |
| Counter read once at open | Refresh while open (MessagingService or polling) so 999/1000 is honest |
| "Never coming back" then re-selling | Keep the promise; scarcity copy is a policy commitment |

## 5. Ideas for our game (Expedición Prisma)

- Seasonal limited creatures/props with a serial number shown on the item tooltip and in the index (PENDING design decision).
- Reuse the 4-beat reveal for any rare unlock, not only paid ones.

## Related
[[Menu Archetypes - Shop Settings Codes Rewards]] · [[UI Motion Language and Timing]] · [[Game Feel and Juice]] · [[Developer Products and ProcessReceipt]] · [[Video Lessons Start Here]]
