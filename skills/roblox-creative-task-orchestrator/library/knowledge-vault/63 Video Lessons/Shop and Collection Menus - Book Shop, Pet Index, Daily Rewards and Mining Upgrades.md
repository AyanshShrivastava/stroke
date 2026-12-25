---
tags: [ui, shop, gamepass, developer-products, pet-index, collection, daily-rewards, upgrades, simulator, video-lesson, type/guide, area/ui, area/monetization, level/intermediate]
source: "ssstik 1796685452159 (book egg shop), 1796685410613 (mining simulator UI), 1796685472745 (Christmas shop), 1796685560970 (UI studio reel); TikTok clips, analysed 2026-12-07"
---
# Shop and Collection Menus - Book Shop, Pet Index, Daily Rewards and Mining Upgrades

<!-- tldr:start -->
> [!tldr] TL;DR
> - **Book shop:** the shop is a spell book that flies in and opens; tabs Passes / Gems / Eggs are bookmarks on top; left page = one featured offer, right page = 2×2 grid; switching tab **turns the page**.
> - **Pet Index:** one row per zone with its art, `???` cards that show rarity and "1 in N" odds before you own the pet, a "Find all 8 → Reward $5,000" card per zone, and a global "CLAIM +3% LUCK" for completion.
> - **Daily Rewards:** 6 small day cards + a big rainbow **Day 7** card (Crystal Cage); states CLAIMED / LOCKED; countdown on the next card.
> - **Upgrades:** horizontal carousel of tools with the multiplier as the main stat (x1, x2, x5 … x1,250 Mining Power) and EQUIP buttons.
>
> Cost: TL;DR ~170 tok · whole note ~1.6k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. Archetype rules (one panel, server grants, button states) are in [[Menu Archetypes - Shop Settings Codes Rewards]]; this note adds concrete layouts seen in the clips.

## 1. Book shop (OBSERVED)

- HUD shop button (owl wizard on a book). Click → a closed **purple book with a gold eye emblem** slides in front of the character, then opens to the shop.
- An owl mascot sits on the book's top-left corner beside the gem counter (102,416). Bookmark tabs on top: PASSES, GEMS, EGGS; red round X.
- **Eggs:** left page "FEATURED · MYSTIC EGG · Hatch a rare pet! · LIMITED · 99"; right page 1 EGG 99, 3 EGGS 279, 10 EGGS 899, 50 EGGS 3,999 (with a small gift button each).
- **Gems:** left "BEST VALUE · 50,000 · The biggest gem hoard! · +145%" at 1,999; right 500 / 2,500 / 6,000 / 15,000 with +% bonus tags.
- **Passes:** left "FEATURED · VIP · 2x Gems, 2x Luck + a VIP tag!" 399; right 2X SPEED 149, 2X LUCK 199, 2X GEMS 249, MAGNET 99.
- Tab switch: the pages go blank parchment and a page turns (≈1 s); closing collapses the book to a smaller frame and fades.

## 2. Mining simulator set (OBSERVED)

- Top tabs Digsite / Pen / Sell; bottom hotbar 1-5 (pickaxe, pets) and an "AUTO MINER" pill with a lock; panels share a **stud-textured header** in a different colour each.
- **Shop:** STARTER PACK (red, "ENDS IN 7:36", $20K Cash + 2x Potions 30m + Shroom Golem (Epic), 49) and ULTIMATE PACK ("ONE-TIME PACK"); Gamepasses VIP 149, x2 Speed 149, Fast Hatch 199; Potions 2x Strength (30m) 19, 2x Cash (30m) 19; Products 1K / 100K / 1M / 10M Cash (19, 99 …).
- **Upgrades → Pickaxes:** cards Wooden, Stone, Iron, Gold, Diamond, Ruby, Emerald, Magma, Dark Matter… with x1, x2, x5, x12, x30, x75, x200, x500, x1,250 Mining Power and EQUIP; card colours alternate yellow/purple/blue with ray backgrounds.
- **Daily Rewards:** Day 1 $500 CLAIMED, Day 2 $2,500 (countdown 23:46:37), Day 3 Golden Cage, Day 4 2x Power, Day 5 $25,000, Day 6 2x Cash, Day 7 Crystal Cage on a rainbow tall card; all others LOCKED.
- **Pet Index:** "Found 5 / 52 pets" + "CLAIM +3% LUCK"; zones Dirt Burrows, Sakura Grove, Frost Caverns, Glowshroom Hollow, Magma…, Cosmic Void, each with zone art, `???` cards (rarity + "1 in 4.1", "1 in 49", "1 in 164" …), progress "1/8", and a cage card ("Dirt Cage · Tap a pet you found · Better cages = rarer pets", Reward $5,000 → $8.00M → $100.00M → $1.50B, "Find all 8/9/10").

## 3. Christmas shop (OBSERVED)

Gift icon zooms to the centre over a night sky with a purple horizon line, then the "Christmas Shop" panel appears with candy canes, ornaments and lights around it; sections Christmas Block (bundle with unit portraits, 300 each), GamePass (X2 UPGRADE OWNED, X2 MAGNET 300), 800 Christmas Garland currency packs. Close: the content area empties to a red gradient, then the header goes. Reveals in [[Reward Reveals - Silhouettes, Odds Callouts, Hatches and Pass Unlocks]].

## 4. Style reel (ssstik …560970, OBSERVED, low value)

An advert for a UI commission studio scrolling mockups: blue cartoon shop with a hero pack, quest board with "State Reroll" and Daily tab, stage HUD (XP bar, playtime tokens, damage boost timers), mobile joystick HUD, medieval team select cards, grey inventory with STAMINA/HEALTH bars, rarity cards Uncommon/Rare/Epic/Legendary. Useful only as a style mood board; no technique shown.

## 4b. Armory shop with smoke-puff open (ssstik 1796687206690, OBSERVED)

- HUD button "ARMORY" (gold pistol icon) → a white **cartoon smoke cloud** fills the panel area and clears to reveal the window (~1.5 s). Shops button on the right edge.
- Orange header with hazard stripes, coin balance 6,250 with green "+", red X; tabs FEATURED · WEAPONS · PASSES · CREDITS.
- Featured: SUPPLY CRATE with odds per weapon (30% · 30% · 1% … 0.5%) and OPEN 1 / OPEN 3 / OPEN 10 at 49 / 129 / 399.
- Gamepasses: 2X CREDITS (OWNED) and FAST RELOAD (149), each with a gift button. Credits: 500 / 1,500 / 5,000 (BEST VALUE).
- Buying FAST RELOAD: the stopwatch icon zooms to the centre of the panel, then a top toast "FAST RELOAD unlocked! · Pick a friend to gift (demo)" and the card flips to OWNED.
- Weapons tab: 3×2 rarity-coloured cards (Shotgun, Sickle, Sniper, Golden AK, Pharaoh Cutlass, Magma Katana) with price and an eye/preview button.

## 4c. Workflow: rip a reference UI into a clean kit, then let the assistant build (ssstik 1796687331799, OBSERVED)

1. Find one reference image of the style you want (a rainbow simulator store).
2. In an image model (Gemini in the clip), ask in small steps: "remove the background, and clear the items and text" → "remove the starburst stuff too and the coin, the + and the cart icon" → "add back the green boxes" → "now remove the green boxes and the coloured boxes". Each step is saved as its own PNG: *frame with boxes and green buttons*, *frame with boxes*, *frame with checkered background*, *frame with white background*.
3. Ask for **one sheet with only the icons** (fruits, coins, text styles, buttons) and save it too (*final icons*, *other icons*, *roblox buttons*, *settings buttons*).
4. Put **only those images** in one folder and give that folder to the assistant.
5. Result on screen: Shop and Index already built, then new Backpack (Gifts/Pets/Gear tabs, 20/30 capacity, 6-wide rarity cards with weight and income) and Settings (Music 55%, SFX 85% sliders, View Others' Pets ON, View Your Pets ON, Reduced Motion OFF) in the same style, plus a snowy HUD.

INFERRED: the assistant gets clean 9-slice-able frames instead of guessing a style from adjectives; this is the same "give references" rule as [[Working with AI Assistants in Studio]]. Do not reuse another game's art as-is; use it to learn layout and generate your own.

## 5. Takeaways

- **Featured-left / grid-right** gives every tab one hero offer without a carousel (OBSERVED in book shop; INFERRED benefit).
- Showing **odds on undiscovered index entries** turns the index into a goal list; per-zone "find all" rewards and a global luck bonus give two layers of completion reward (OBSERVED).
- Big Day 7 card makes the streak goal visible from day 1 (OBSERVED).
- Multiplier-first tool cards make progression readable at a glance (OBSERVED).
- Timed starter packs and one-time packs need honest timers; check current Roblox rules for paid random items before selling eggs for Robux ([[Paid Random Items and Odds Disclosure in Practice]]).

## Related
[[Menu Archetypes - Shop Settings Codes Rewards]] · [[Simulator HUD Kit Anatomy - Panels, Toasts and Teleport Wipe]] · [[Genre Playbook - RNG and Collection Games]] · [[Retention and Return Hooks]] · [[Video Lessons Start Here]]
