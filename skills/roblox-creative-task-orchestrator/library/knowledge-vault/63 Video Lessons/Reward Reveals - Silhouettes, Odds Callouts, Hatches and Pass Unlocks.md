---
tags: [rng, reveal, hatch, eggs, gamepass, rarity, luck, juice, ui, video-lesson, type/guide, area/ui, area/design, level/intermediate]
source: "ssstik 1796685796145 (burger throw game), 1796685472745 (Christmas shop), 1796685452159 (book egg shop); TikTok clips, analysed 2026-12-07"
---
# Reward Reveals - Silhouettes, Odds Callouts, Hatches and Pass Unlocks

<!-- tldr:start -->
> [!tldr] TL;DR
> - Rare rolls are revealed as a **black silhouette over light rays** with the odds on top ("1 in 1.6K · MEGA LUCKY!", "1 in 3.2B · GODLY LUCK!!!"); rarer tiers add bigger shapes (wings) and a darker frame.
> - Bundles and multi-hatches lay the results out as a row/grid of silhouettes that fill in one by one, each with its rarity label, then "TAP TO COLLECT / Tap to continue".
> - Game pass purchases get their own mini reveal: gift box → icon over rotating rays → name → red "UNLOCKED!" tag → card flips to OWNED.
> - The general theory (pity, server-side rolls, odds display) is already in [[RNG Drops and Luck Systems]] §6; this note records concrete variants seen in three games.
>
> Cost: TL;DR ~160 tok · whole note ~1.5k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. TikTok clips with music; audio not transcribed (PENDING).

## 1. Odds callout reveal (burger throw game, 40-52 s, OBSERVED)

- Roll context: the thrown burger flies down a lane; top HUD shows **"1.51X LUCK · Meadow"**, then **"2.54KX LUCK · Bamboo Grove"** — luck multiplier and current zone are always visible during the roll.
- Mid-roll callout: a full-screen colour wash with big text **"RAINBOW!!!!!!!!"** (variant hit).
- Result screens: dark stage, white light rays behind a **pure black silhouette** of the item, odds on top in two colours ("1 in **1.6K**"), a tier word under it ("MEGA LUCKY!" blue; "GODLY LUCK!!!" gold), and for the top tier **black wings** behind the silhouette plus a thick dark vignette.
- "REBORN!" banner over a pink checkered stage marks a rebirth.

**Takeaway:** the odds number *is* the hype; show it before the item is revealed so the player's reaction happens on the number (INFERRED).

## 2. Bundle open with silhouettes (Christmas shop, 17-30 s, OBSERVED)

1. Click the bundle card → shop dims, a **candy cane icon** floats above the panel and glows (pink → green as it "charges").
2. White flash, three **silhouettes** appear in a row with a ring around the first.
3. They fill in left to right: "Festive Noob · COMMON", "Festive Noob · COMMON", "Gingerbread · UNCOMMON", each with a coloured glow by rarity; "TAP TO COLLECT".
4. Collected units **fly toward the HUD** (small sprites travelling down-right) and the shop returns.

## 3. Ten-egg hatch (book egg shop, 6-10 s, OBSERVED)

- Buying "10 EGGS": world dims purple, a **magic circle with runes** spins on screen, 10 eggs sit in two rows of five on it.
- Eggs crack to white glowing blobs, then to pets with rarity labels (Common, Rare, Epic, Legendary…), coloured backing per rarity; "Tap to continue".
- Shop offers 1 / 3 / 10 / 50 egg buttons and a "MYSTIC EGG · Hatch a rare pet! · LIMITED" featured card (see [[Shop and Collection Menus - Book Shop, Pet Index, Daily Rewards and Mining Upgrades]]).

## 4. Game pass unlock (Christmas shop 31-37 s; book shop 19-23 s, OBSERVED)

- Christmas: a wrapped **gift box** drops in the centre → it bursts into the pass icon (magnet) over **gold rotating rays** → "X2 MAGNET" → red ribbon "UNLOCKED!" → back to the shop with the card's button now **OWNED**.
- Book shop: a round **medallion with rune ring** behind the VIP crown, "UNLOCKED!" above, "VIP!" below → card shows OWNED.
- Currency purchase: the currency counter in the header animates up with a green "+800" under it (OBSERVED, Christmas shop 40 s).

## 4b. Crate room reveal (ssstik 1796687250414, OBSERVED)

- Dark lava arena with crate stands; CRATES panel (Common / Rare / Epic / … crate cards with price and OPEN) plus a **drop-rate bar list** for the selected crate.
- Opening: a thin horizontal blue line with "RARE CRATE" splits the black screen (letterbox wipe), then a separate reveal room: the crate on a hexagonal pedestal under two curved arches and torches.
- The crate bursts; every possible unit stands on small hex pedestals in a ring, and a highlight runs around them before stopping on the winner, which moves to the centre pad with a green glow.
- Result card: "UNCOMMON · FROST", "duplicate +1 fragment 1/2", buttons CONTINUE and OPEN AGAIN (1 LEFT).
- INFERRED: showing the whole pool before the stop makes the odds feel fair and teases the rare ones; duplicates convert to fragments so a repeat still pays.
- See also the fishing catch reveal in [[Ultimates, Finishers and Catch Cinematics - Beat Sheets from AI VFX Clips]] §5.

## 5. Build notes (INFERRED, not tested)

- Silhouette: same ImageLabel as the final icon with `ImageColor3 = Color3.new(0,0,0)`; tween to white (`1,1,1`) to "fill in". No second asset needed.
- Rays: one ray texture ImageLabel rotating slowly (`Rotation` += 20°/s) behind the item, scaled in with Back Out.
- Odds text: format server-side odds as "1 in 1.6K / 3.2B"; colour the number by tier.
- Roll results must come from the server; the client only plays the reveal for the result it was sent. Paid random items need odds disclosed ([[Paid Random Items and Odds Disclosure in Practice]]).
- Keep a skip/fast path for repeated hatches (auto-hatch) — the 10-egg reveal is ~4 s; at 50 eggs it must be shorter or summarised (INFERRED).

## Related
[[RNG Drops and Luck Systems]] · [[Rarity Ladders and Drop Pacing Math]] · [[Limited-Stock Store with Card Reveal and Serial Numbers]] · [[Game Feel and Juice]] · [[Video Lessons Start Here]]
