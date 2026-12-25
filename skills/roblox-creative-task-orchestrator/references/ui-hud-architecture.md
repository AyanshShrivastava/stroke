# UI and HUD architecture (Roblox)

Responsive, readable, juicy interfaces that work on phone, tablet, PC and console. Pairs with `library/skills/roblox-ui/` (building workflow and mockups) and `roblox-simulator-ui` (one specific style kit).

## 1. Structure

- One `ScreenGui` per layer, created in `StarterGui` or by a client controller: `HUD` (always on), `Menus` (shop, inventory, settings; one open at a time), `Popups` (rewards, confirmations), `Overlay` (fades, transitions, toasts).
- ScreenGui defaults: `ResetOnSpawn = false`, `ZIndexBehavior = Sibling`, `ScreenInsets = CoreUISafeInsets` for interactive UI (clears notches and the top bar); `DeviceSafeInsets`/`None` only for full-bleed backgrounds. `DisplayOrder` orders the layers.
- UI code is client-only. The server sends state (attributes, remotes); the UI never decides prices, rewards or ownership.
- A small **UI controller** module: opens/closes menus, keeps a stack (back button / ButtonB closes the top), plays open/close tweens, blocks input behind modals.
- Build with properties first, **parent last** (one layout pass, no flicker).
- Frameworks (React-lua, Fusion, Vide) are fine for big UIs; match what the project uses.

## 2. Responsive layout rules

| Need | Use |
|---|---|
| Size/position that adapts | `UDim2.fromScale` (Scale) for containers; Offset only for fixed details (padding, strokes, icon sizes inside a constrained box) |
| Keep a shape (square slots, round buttons, cards) | `UIAspectRatioConstraint` (AspectType FitWithinMaxSize; DominantAxis per layout) |
| Not too big on 4K / not too small on phones | `UISizeConstraint` (MinSize, MaxSize in px) |
| Text that fits | Fixed `TextSize` + `AutomaticSize`, or `TextScaled` + `UITextSizeConstraint` (MinTextSize ≥ 14 on phones, MaxTextSize to cap) |
| Centre an element | `AnchorPoint = (0.5, 0.5)` + `Position = fromScale(0.5, 0.5)` |
| Rows/columns | `UIListLayout` (`FillDirection`, `Padding`, `HorizontalAlignment`, `HorizontalFlex/VerticalFlex = Fill/SpaceEvenly`, `Wraps`) |
| One item fills the rest | `UIFlexItem` (`FlexMode = Fill/Grow/Shrink`) |
| Grids (inventory, shop) | `UIGridLayout` (`CellSize` in Scale, `CellPadding`) inside a `ScrollingFrame` with `AutomaticCanvasSize = Y` and `ScrollingDirection = Y` |
| Pages/carousels | `UIPageLayout` |
| Inner spacing | `UIPadding` (Scale or a few px) |
| Rounded corners / outlines | `UICorner` (CornerRadius scale 0.15-0.5 for pills), `UIStroke` (Thickness 2-4, `ApplyStrokeMode = Border` for frames, `Contextual` for text outlines) |
| Gradients | `UIGradient` (Color, Transparency, Rotation; Offset tween for shine sweeps) |
| Scale a whole panel | `UIScale` (also the right thing to tween for pops) |
| Fade a whole subtree | `CanvasGroup.GroupTransparency` (renders to a texture: use for transitions, not giant always-on UI) |

Placement guide (landscape phone): currency top-left/top-centre, main actions bottom-right (thumb zone), menu buttons left-centre column, notifications top-right below the Roblox top bar. Minimum touch target **44×44 px**; keep critical buttons out of the joystick (bottom-left) and jump (bottom-right) areas.

Test every screen in the **Device Simulator**: phone portrait/landscape, small phone, tablet, 1080p, 4K, console (10-foot, gamepad selection). `scripts/luau/qa_audit.luau` lists GuiObjects sized only by Offset and missing aspect constraints.

## 3. Styling and themes

- Tokens: colours, radii, stroke widths, fonts in one module or, better, engine **StyleSheets** (`StyleRule` selectors by class, tag `.Primary`, name `#Close`, state `:Hover`; token attributes `$Primary`; themes via `StyleDerive`; `StyleLink` under a ScreenGui; style queries by screen size/input).
- Fonts: `FontFace = Font.new("rbxasset://fonts/families/…json", Enum.FontWeight.Bold)`. Cartoony games: rounded bold families (Fredoka One, Luckiest Guy, Gotham Black-like), white text + dark `UIStroke` 2-3 px for legibility over any background.
- **Cartoony/LEGO look:** saturated fills, top-to-bottom `UIGradient` (lighter top), thick dark stroke, a darker "base" frame offset 4-6 px down under each button for a 3D press look, stud pattern images on panels, chunky rounded corners.
- **Clean/glass look:** dark translucent panels (BackgroundTransparency 0.2-0.35), 1-2 px light stroke, subtle gradient, generous padding.
- Contrast: `bg:GetContrastingColor()`; aim for WCAG ≥ 4.5 for body text. Never bake text into images (localization).

## 4. Micro-interactions (TweenService on the client)

| Interaction | Recipe |
|---|---|
| Hover (mouse) | `UIScale` 1 → 1.05, 0.12 s Quad Out; stroke brightens |
| Press | `UIScale` → 0.92 in 0.06 s, back to 1 with Back Out 0.15 s; offset the face down onto its base |
| Panel open | `UIScale` 0.85 → 1 Back Out 0.25 s + `GroupTransparency` 1 → 0 (CanvasGroup) 0.15 s; or slide from off-screen with Quint Out 0.3 s |
| Panel close | Faster than open: 0.12-0.18 s In |
| Reward pop | Scale 0 → 1.15 → 1 (Back Out), rotate ±8°, sparkle (`ParticleEmitter2D` where available, else image flipbook), rising chime |
| Currency change | Number counts up over 0.3-0.6 s; icon punch-scale 1.2; "+50" floats up and fades |
| Notification | Slide in, hold 2-3 s, slide out; queue, never stack more than 3 |
| Shine | `UIGradient.Offset` tween −1 → 1 on a white transparent band every 3-5 s on "buy" buttons |

Rules: animate `UIScale`, `Position`, `Rotation`, transparency; not `Size` of layout children (it reflows). Cancel running tweens before starting new ones on the same object. `GuiObject:TweenPosition/TweenSize` are deprecated: use `TweenService`. Use `GuiButton.Activated` (mouse, touch and gamepad) instead of `MouseButton1Click`.

## 5. Input and console

- Read `UserInputService.PreferredInput` (KeyboardAndMouse/Touch/Gamepad) and update button prompts on change; don't infer platform from `TouchEnabled` alone.
- Gamepad: every interactive element `Selectable`; set `GuiService.SelectedObject` when a menu opens; `NextSelection*` for predictable D-pad paths; ButtonB closes.
- Input Action System: bind actions once, show on-screen buttons on touch.
- Drag-and-drop: `UIDragDetector` (`GuiObject.Draggable` no longer works for new work).

## 6. Text, safety and localization

- `RichText` for emphasis; escape user text.
- **Any text from one player shown to others must be filtered** (`TextService:FilterStringAsync` on the server).
- `LocalizationTable`s + auto-translation; leave 30% extra width for longer languages.

## 7. Performance

- Update UI on change (signals/attributes), not every frame.
- Avoid hundreds of live frames: virtualise long lists (only create visible rows).
- `CanvasGroup` and large images cost memory; reuse image ids; keep UI textures ≤ 1024².
- Disable invisible ScreenGuis (`Enabled = false`) rather than only hiding children.

## 7b. Design in HTML first (optional, for big UI packs)

For a shop/inventory/HUD set, approving pixels is cheaper in a browser than in Studio. The RoClicks *roblox-ui-maker* flow (archived guide in `library/archive-guides/roclicks-skills-main/`): design every screen in HTML/CSS from a style reference, **with all states** (empty, full, locked, hover/pressed, error) and a **phone layout**; get approval; then export each screen to JSON and build the ScreenGui from it (frames, UICorner, UIStroke, UIGradient natively; complex art rasterised at 2× and uploaded as images); finally compare a mock render of the Roblox result against the approved HTML. Keep the HTML as the source of truth and regenerate instead of hand-editing the Studio copy. For quick work, the headless JSON mockups in `library/skills/roblox-ui/` do the same job with less setup.

Engine traps that break approved designs (insets, top bar, text caps under UIScale, CanvasGroup blur, 3-slot mobile hotbar, portrait phones): `traps-and-limits.md` §5.

## 8. Checklist

- [ ] Layers as separate ScreenGuis; `ResetOnSpawn = false`; safe insets set.
- [ ] Scale-based layout with aspect/size constraints; no Offset-only containers.
- [ ] Text readable on a small phone (≥ 14 px) and not huge on 4K.
- [ ] Touch targets ≥ 44 px, outside joystick/jump zones; gamepad navigation works; ButtonB closes.
- [ ] Tweens on `UIScale`/position; open > close duration; no stacking tweens.
- [ ] Server authoritative for every purchase/claim button; client only requests.
- [ ] Player text filtered; strings localizable.
- [ ] Tested in Device Simulator presets (phone, tablet, PC, console).

## Sources

Creator Hub UI pages (layouts, constraints, `UIFlexItem`, StyleSheets, `ScreenInsets`, `UIDragDetector`, deprecations) checked 2026-12; summarised with EL4CTEO/roblox-skills `roblox-ui` (MIT). Micro-interaction timings: craft knowledge.
