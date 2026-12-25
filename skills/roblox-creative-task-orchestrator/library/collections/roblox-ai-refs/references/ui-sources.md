# UI sources

See also [`ui-styles/`](../ui-styles/) for finished GUI references and
[`visual-refs/studs-ui/`](../visual-refs/studs-ui/) for the studs-style menu
language.

## Primary sources

### [@Andxrson4](https://x.com/Andxrson4)

Roblox UI design. Useful for hierarchy, spacing and the small details that make a
HUD look intentional: consistent corner radii, one stroke weight, one shadow
direction, and a type scale that does not wander.

**Study for**

- Type scale: how many sizes actually appear, and which one carries numbers.
- Spacing rhythm. Whether gaps are on a 4, 6 or 8 pixel grid, and whether they
  stay on it.
- Container treatment: solid fill, glass, gradient, or outline only.
- Icon style: filled, outlined, duotone, and whether they share a stroke width.
- State design: hover, pressed, disabled, locked and cooldown for the same
  button.

**Capture checklist**

- [ ] The full screen at 16:9, not a crop.
- [ ] The same screen at a phone aspect ratio if available.
- [ ] A close-up of one button with its border, shadow and label.
- [ ] A list or grid, to read the row height and gutter.
- [ ] Any state variants the post shows.

### [@lovelymoon767](https://x.com/lovelymoon767)

Roblox UI. Useful for the softer, more decorative end of the style spectrum:
rounded panels, pastel palettes, badge and reward treatments, and shop layouts
that stay readable.

**Study for**

- How decoration is kept away from text. Ornament frames the content instead of
  sitting behind it.
- Pastel palettes that still pass contrast, usually by keeping the text a dark
  desaturated colour rather than pure black.
- Reward and badge composition: icon, amount, label, and the relative sizes.
- Panel stacking: which layer is the modal, which is the HUD, which is a toast.

**Capture checklist**

- [ ] A reward or badge panel.
- [ ] A shop or inventory grid.
- [ ] A modal over a HUD, to see the layering.
- [ ] A close-up of a decorative corner or frame.

## What to record when you capture

| Field | Why it matters |
| :--- | :--- |
| Screen type | HUD, shop, inventory, settings, reward, modal, loading |
| Resolution | 1920x1080 is the common baseline, but check for mobile |
| Grid | the spacing unit the layout is built on |
| Type scale | the actual sizes, in order |
| Colour roles | background, surface, stroke, text, accent, danger |
| Corner radius | one value, or a small set |
| Stroke weight | one value per hierarchy level |
| Motion | what animates, how long, and with what easing |

## Turning a UI reference into Roblox

1. Build the layout with `UIListLayout`, `UIGridLayout` and `UIPadding` before
   styling anything. Absolute positioning does not survive a phone.
2. Set a type scale of three or four sizes and never add a fifth.
3. Use one `UICorner` radius and one `UIStroke` weight per hierarchy level.
4. Define colour roles in a table, not as literals scattered across frames.
5. Test at 1920x1080, 1280x720, a phone aspect ratio and with the gamepad
   selection visible.

## Attribution

Inspiration only. Do not copy a creator's icons, fonts, logos or exact layouts.
Build an original system that follows the same principles.
