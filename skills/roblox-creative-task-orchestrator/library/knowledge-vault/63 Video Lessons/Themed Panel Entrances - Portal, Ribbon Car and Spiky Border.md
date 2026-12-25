---
tags: [ui, motion, panel-open, transitions, theming, shop, juice, video-lesson, type/guide, area/ui, level/intermediate]
source: "2026-12-05 UIverse.mp4 (34.2 s, racing shop kit demo) and Limited_Store_Recording.mp4, local files, analysed 2026-12-07"
---
# Themed Panel Entrances - Portal, Ribbon Car and Spiky Border

<!-- tldr:start -->
> [!tldr] TL;DR
> - Premium kits **build the panel in stages** instead of popping it: empty shell → themed object draws the header → title → decorative border → content.
> - Racing shop: an orange frame appears, a **red race car drives along the header leaving a fire trail**, the title "SHOP" appears, then a **spiky flame border** grows around the frame.
> - Ambient life while open: silhouette cars fly past behind the panel, coin bursts, the hero car on each card drives out and back.
> - Keep the whole entrance under ~1.5 s and accept input as soon as content is visible.
>
> Cost: TL;DR ~150 tok · whole note ~1.2k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]]. Generic motion rules are in [[UI Motion Language and Timing]]; this note records two concrete themed entrances.

## 1. Racing shop entrance (OBSERVED, zoom 0.8-3.8 s)

| Time | Beat |
|---|---|
| 1.8 s | HUD button "SHOP" (cart with a car) clicked |
| 2.1 s | Empty frame pops in: orange header bar, dark maroon body, thin highlight lines; no title yet |
| 2.5 s | The header shrinks back to a short ribbon on the left; a small red race car drives **right along the top edge**, fire/coin trail behind it, painting the header full length |
| 2.8 s | Car exits right; header now full with car silhouettes printed on it |
| 3.1 s | Title icon + "SHOP" and the red X appear |
| 3.5 s | Spiky orange flame border grows along the top then around the frame |
| 3.8 s | Content: "EXCLUSIVES" heading, cards Inferno GT (orange) and Midas GT (purple) with "LIMITED TIME ONLY!", struck-through old price, green price and a blue gift button |

**While open (OBSERVED):** dark car silhouettes cross the sky behind the panel; the Inferno GT on its card periodically drives off to the right leaving fire puffs and returns; the Midas GT leaps out of the frame scattering gold coins; scrolling reveals Server Luck (1x → 2x, 149), Gold packs (+100 / +500 / +2.5K) and Speed packs (+5 / +25 / +100). A demo purchase shows "+100 GOLD BOUGHT! (demo, no Robux spent)" with a red car flying across.

## 2. Limited store entrance (OBSERVED)

Portal vortex on the character → world fades to a night sky → translucent empty window → content and themed decorations (dead tree, bat, ghost, lightning) appear at ~6.0 s. Total ≈ 1.6 s. Details in [[Limited-Stock Store with Card Reveal and Serial Numbers]].

## 3. The pattern

1. **Shell first, then a themed "actor" finishes it** (car paints the header, portal opens the store). The actor matches the store's product (cars sell cars; spooky portal sells spooky items) (OBSERVED).
2. **Decoration arrives last** (border, props) so the readable part is there first (OBSERVED order).
3. **Ambient motion is slow and behind or at the edges**, never over prices (OBSERVED).
4. Budget: both entrances finish in ≈1.5-1.7 s; the first open can be showy, later opens should be shorter (INFERRED; matches [[UI Motion Language and Timing]] guidance on repeated motion).

## 4. Build notes (INFERRED, not tested)

- Header paint: a clipping Frame whose width tweens 0 → 1 (Linear, ~0.4 s) with the car ImageLabel parented at its right edge; trail = a few small ImageLabels spawned behind and faded.
- Spiky border: a 9-slice `ImageLabel` (ScaleType Slice) behind the panel; tween its `Size` from the panel size to +8 % with Back Out, or reveal with a rotating `UIGradient` transparency.
- Ambient cars: ImageLabels on a ZIndex behind the panel, tweened across the screen on a random 3-6 s timer; pause when the panel closes.
- Respect reduced motion: skip the actor and show the finished panel with a fade.

## Related
[[UI Motion Language and Timing]] · [[Game Feel and Juice]] · [[Simulator HUD Kit Anatomy - Panels, Toasts and Teleport Wipe]] · [[Video Lessons Start Here]]
