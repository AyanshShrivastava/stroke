---
tags: [ui, hud, simulator, shop, upgrades, trade, sell, stock-shop, teleport, rebirth, codes, transition, video-lesson, type/guide, area/ui, level/intermediate]
source: "uiverse new hudkit.mp4 (72.6 s, UIverse Ready to Use HUD Kit demo, local file, analysed 2026-12-07)"
---
# Simulator HUD Kit Anatomy - Panels, Toasts and Teleport Wipe

<!-- tldr:start -->
> [!tldr] TL;DR
> - A complete simulator HUD: top tabs (Shop / Spawn / Plot), left 2×4 icon grid, right boost potions, bottom-left cash, bottom-right gamepass icons.
> - Every panel shares one frame (coloured striped header + icon + X, dark studded body) and **blurs the world behind it**.
> - Feedback is a small top-centre toast under the tabs ("Bought Iron Blade!", "Storage +15 (level 15)", "You got Ember (Rare)!", "Sold for $3000").
> - Teleport uses a **diagonal wipe of rotated black squares** to black, then the area name appears over the new place.
>
> Cost: TL;DR ~150 tok · whole note ~1.6k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. The kit is listed in `references/asset-reference-catalog.md` as `UIverse Ready to Use HUD Kit Free.rbxm` (not bundled).

## 1. HUD layout (OBSERVED)

| Zone | Content |
|---|---|
| Top centre | Three pill tabs: **Shop** (red), **Spawn** (green), **Plot** (yellow) |
| Left | 2-column grid: Store (OFF ribbon), Rebirth, Index, Inventory, Spin (badge), Daily (calendar "31", badge), Settings, Teleport |
| Right | Three potion buttons with "+1" green tags: 2x Cash, 2x Luck, Speed |
| Bottom left | Cash "$968K" and "Friend Boost +0%" |
| Bottom right | Four gamepass squares (crown, cash, star, magnet) with Robux prices |

## 2. Panels seen (OBSERVED)

- **Item Shop** (blue header): rows with weapon icon, name, rarity (Common / Rare / Legendary), stats line, green price ($2.5K, $20K, $150K). Purchase → toast "Bought Iron Blade!" and cash drops.
- **Upgrade** (green): rows Storage, Walk Speed, Income with "Lv 0/15" and three buttons **+1 / +5 / MAX** with escalating prices (green, blue, red). Toast "Storage +15 (level 15)".
- **Trade** (orange): search box, empty state "No other players to trade with".
- **Sell Items** (green): **Sell All** in the header; empty state, then a row "Ember x1 · $3K". Toast "Sold for $3000".
- **Stock Shop** (red): "Restock in 15s" countdown and a **Restock** button in the header; eggs (Basic, Spotted, Ice, Dragon) with rarity, "Stock: 3/4", price in Robux (purple pill) **and** in cash (green pill). Toast "You got Ember (Rare)!".
- **Teleport** (purple): area cards with gradient colour per biome (green Spawn Island, blue Frozen Peaks, orange Lava Lands), each with art and a TELEPORT button.
- **Rebirth** (pink): "Rebirth 0 → Rebirth 1" with multipliers x1.0 → x1.5 for cash and luck, "Rebirth resets your cash!", progress bar "$5K / $5K", **Rebirth** OR **Skip Rebirth** (Robux).
- **Store** (red): sections Packs (Starter Pack 49, Mega Pack 149 with item icons and bullet perks, "Best value!"), Gamepass (VIP Pass 179, 2x Cash 249), Buy Cash (5 tiers $1,000 → $40,000 at 49-999 R$), **Codes** ("Redeem a special code!" input + Redeem). A valid code shows "Code Redeemed", a cash floater and **confetti**.

## 3. Motion and feedback (OBSERVED)

- Open: the panel pops in centre while the world behind gets a **depth-of-field/blur**; close reverses.
- Toasts: small green pill under the top tabs, ~2 s.
- Buying cash from the world: green cash bills burst from the player and fly toward the cash counter (4 s, "$1..." floater).
- Teleport (zoomed 34.5-38.5 s): panel closes → black rotated squares sweep in from the bottom-right corner diagonally (~0.4 s) → full black (~0.5 s) → squares sweep out revealing the new area → large white area title ("Frozen Peaks") over the player.
- Teleport places are within the same server (biome floors change: ice, red-brown, white) (INFERRED: CFrame move, not TeleportService).

## 4. Takeaways

- **One panel shell, many headers colours** keeps a dozen menus consistent; colour identifies the menu at a glance (OBSERVED; matches [[Shared Close Buttons and Headers Across Many Screens]]).
- **+1 / +5 / MAX** removes repetitive clicking in upgrade menus (OBSERVED).
- **Dual pricing** (cash or Robux) on stock items gives a paid shortcut without locking content (OBSERVED; check odds/disclosure rules if eggs are random, see [[Discovery and Monetization Changes 2025-2026]]).
- **Restock timer + manual Restock** button is a live-ops loop that brings players back to the shop (INFERRED).
- The diamond wipe hides the teleport snap and any streaming pop-in (INFERRED).

## 5. Build notes (INFERRED, not tested)

- Wipe: a ScreenGui with `IgnoreGuiInset = true`, a grid of rotated (45°) square Frames; tween each square's `Size` 0 → 1.5 cell with a delay proportional to (x + y) distance from the start corner. Reverse with the same delays. Move the character at full black.
- Blur: `BlurEffect.Size` 0 → ~16 on panel open in Lighting (client), back to 0 on close; only one owner of the blur so two panels don't fight.
- All purchases, upgrades, sells, restocks and code redemptions validated on the server; codes list never shipped to the client (see [[Menu Archetypes - Shop Settings Codes Rewards]] §5).

## Related
[[HUD Design]] · [[Menu Archetypes - Shop Settings Codes Rewards]] · [[Notification and Toast Systems]] · [[UI Motion Language and Timing]] · [[Themed Panel Entrances - Portal, Ribbon Car and Spiky Border]] · [[Video Lessons Start Here]]
