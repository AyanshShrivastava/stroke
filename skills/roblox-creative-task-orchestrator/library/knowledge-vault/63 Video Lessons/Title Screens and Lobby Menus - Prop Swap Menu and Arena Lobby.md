---
tags: [ui, main-menu, title-screen, lobby, settings-menu, matchmaking, prop-hunt, video-lesson, type/guide, area/ui, level/intermediate]
source: "2026-10-29 14-00-28.mp4 (22.7 s) and Untitled design (1).mp4 (12.8 s), local files, analysed 2026-12-07"
---
# Title Screens and Lobby Menus - Prop Swap Menu and Arena Lobby

<!-- tldr:start -->
> [!tldr] TL;DR
> - **Prop-hunt title screen:** logo top-left, PLAY / SETTINGS / CREDITS stacked left, and the player's avatar on the right that keeps **turning into random props** (plant, cone, chair, barrel) with a smoke puff. The menu demonstrates the game's core mechanic before you press Play.
> - **Arena lobby:** full-screen key art backdrop, three avatars on a stage with names, map carousel, mode tabs (1v1 / 2v2 / Ranked), rank card, progress bars, and a big PLAY that becomes a **matchmaking timer**.
> - Both settings panels say changes apply immediately (no Save button).
>
> Cost: TL;DR ~140 tok · whole note ~1.4k tok.
<!-- tldr:end -->

Labels as in [[Video Lessons Start Here]].

## 1. Prop-swap title screen (OBSERVED)

- Logo "PROP HUNT" with a prop crate and a bush built into the letters, top-left.
- Buttons stacked left, each a different colour: PLAY green, SETTINGS blue, CREDITS purple; thick dark outline, white bold text.
- Right side: the avatar idles; every ~2.5 s a white smoke cloud with sparkles covers it (≈0.2 s), the prop pops in **slightly above the ground and drops**, landing with a small dust puff (≈0.6 s total). Sequence seen: avatar → plant → avatar → cone → chair → avatar → barrel.
- Settings: small panel next to the buttons with blue striped header and red X. Two full-width toggle buttons: "MENU SOUNDS: ON/OFF", "CAMERA SWAY: ON/OFF" — **green when ON, red when OFF**, label states the value. Footer "Changes apply right away".
- PLAY: the menu disappears and the game HUD appears (coins 250, LV 1 0/100, left grid Shop/Items/Spin/Daily/Codes/Gifts, right gift timer / VIP / 2X COINS).

**Takeaway (INFERRED):** a title screen can teach the core verb in 3 seconds without text. For a different genre, loop the signature action (a pet hatching, a building growing) behind the menu.

## 2. Arena lobby (OBSERVED)

- Backdrop: painted night sakura scene (torii, lanterns, pagoda), falling petals overlay.
- Stage: three R15 avatars on a purple circular platform with names floating above (CHIKU, SUNG, KAAL). Left block: title, season blurb, "ENDS 12D 04H" and LIVE tags.
- Right column: SELECT MAP card with thumbnail, name, mode/player count, carousel arrows and page dots; MODE segmented tabs 1v1 Duel / 2v2 / Ranked (selection updates the map card subtitle); RANKED card with shield icon, "GOLD III" and an XP bar.
- Bottom-left progress bars: Season Pass tier, Daily Quests 2/3, Win Streak; bottom tab row Loadout, Inventory, Emotes, Friends, Mail.
- Top bar: Units, Summon, Pass, Shop, Quests (badge) · gems 8,620 (+) · coins 124.5K (+) · gear.
- Settings modal (gear): big gear icon breaking out of the header, pink X; sections **Audio** (Music and Sound Effects sliders with %), **Effects** (Sakura Petals, Screen Shake toggles), **Graphics** (Quality Low/Med/High segmented, Glow Effects toggle), **Interface** (Name Tags, Notifications). Each row: icon tile, title, one-line description, control on the right. Footer: RESET, "Changes apply instantly", DONE.
- PLAY pressed: the button turns into "0:00 · SEARCHING… CLICK TO CANCEL" and counts up.

**Takeaways (INFERRED):**
- Turning PLAY into the queue timer keeps the player in the lobby with one obvious way to cancel.
- Settings rows with a description line answer "what does this do" without a tooltip; include a per-effect toggle for anything decorative (petals) and for screen shake (accessibility, see [[Accessibility]]).

## 2b. Parkour title menu (ssstik 1796685606239, TikTok "Best upcoming parkour game UI?", OBSERVED)

- Load-in: the avatar performs parkour moves (vault, flips) on a dark purple **neon grid** void with floating cubes; a "VAULT!" callout; right side "UNTITLED" title with a loading bar (55% → 100%) and a tip line ("Vote for the next map in the lobby").
- Menu: hand-lettered labels with mixed-case jitter, stacked left: PLAY, CONTROLS, SETTINGS, UPDATES, CREDITS. Hover = a white tilted plate behind the word + an orange arrow on the left + a small orange sub-tag ("HIT THE TRACKS", "HOW TO MOVE"). The avatar stands on the right, lit with an orange rim light.
- Pages open as **tilted white-bordered cards with an orange left edge** and a hand-lettered BACK: Controls (KEYBOARD rows WASD / SPACE / SHIFT / RUN IN / WALL / 1 2 3 / CLICK F G with one-line explanations; MOBILE rows STICK / SLIDE), Settings (CAMERA SHAKE, SPEED FOV, VHS FILTER as orange ON pills with one-line descriptions), Updates (NEW / MAP tags per line).
- In game the same style is used for a "SUPPLY SHOP" (Glow Stick, Flashlight, Lantern, OWNED).

**Takeaway (INFERRED):** a strong typographic identity (one hand-drawn font, one accent colour, tilted cards) carries a menu with almost no art; the loading screen doubles as a demo of the movement system.

## 2c. Stylish slanted menu with stats history (ssstik 1796687193280, OBSERVED)

- Grey-white comic palette with red accents; a big black **character silhouette** with a red-white jagged outline over a moon and gothic fence.
- Menu words PLAY · PARTY · UPGRADE · HISTORY · OPTIONS in mixed-size, rotated, ransom-note letters (one letter red per word); hover turns the word into a white slanted plate with a red arrow and a small red sub-label (e.g. "SETTINGS").
- Transitions are fast skews and slides with red slashes; a white "LOADING…" bar on black between screens.
- HISTORY screen: stat tiles LONGEST RUN 28:20 · RUNS 20 · GOLD EARNED 271,565 · KILLS PER RUN bar chart; then a list of runs with kills, "+2 SOLO", date and the items used.
- Also visible: a TOP 100 leaderboard card slid in on the right.
- Note: this is a homage to a well-known console RPG menu style; borrow the grammar (slant, contrast, silhouette), not its assets or logo.

## 3. Build notes (INFERRED, not tested)

- Prop swap: keep the avatar and props as models in a ViewportFrame or in the world under a menu camera; on swap emit a smoke `ParticleEmitter` burst, hide the old model, tween the new model's pivot from +1 stud to 0 with Back Out (~0.3 s).
- Immediate-apply settings need debounced saving (see [[Settings Menu Design for Roblox - Layout, Controls and Motion]] §5).

## Related
[[Settings Menu Design for Roblox - Layout, Controls and Motion]] · [[Menu Archetypes - Shop Settings Codes Rewards]] · [[Onboarding and FTUE - Tutorials That Keep Players]] · [[Video Lessons Start Here]]
