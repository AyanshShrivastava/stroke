# VFX sources

Roblox effect work is mostly a timing problem, not a texture problem. The
references worth keeping show the effect at several points in its life: the
anticipation frame, the peak frame, and the fade.

## Primary sources

### [@Kumokoiscool](https://x.com/Kumokoiscool) — Mauwiscool

Roblox VFX, scripting, sound design and animation. Useful because the account
shows effects in motion and in engine, not as isolated texture sheets.

**Study for**

- How an effect is built from two or three layered emitters rather than one.
- Impact timing: how few frames the peak actually lasts.
- Colour ramp choices that keep an effect readable against bright maps.
- The relationship between a hit effect and the camera shake that sells it.

**Capture checklist**

- [ ] One frame before the peak (anticipation).
- [ ] The peak frame, at full brightness.
- [ ] One frame during the fade, to see the alpha curve.
- [ ] A wide shot showing the effect at gameplay distance, not zoomed in.
- [ ] The particle texture, if the post includes it.

### [@Elevelen](https://x.com/Elevelen)

Roblox VFX. Useful for the cleaner, more graphic end of the style spectrum:
slashes, rings, sparks and energy effects that read as shapes rather than
noise.

**Study for**

- Shape language: whether the effect is built from crescents, spikes, rings or
  soft blobs, and how consistent that language stays.
- Negative space inside an effect. Strong effects are not uniformly dense.
- Additive blending and how it behaves over a light background.
- How a slash is oriented relative to the camera and the character's swing.

**Capture checklist**

- [ ] The full effect at a readable size.
- [ ] A single frame where the silhouette is clearest.
- [ ] The same effect over a dark and a light background if available.

## What to record when you capture

| Field | Why it matters |
| :--- | :--- |
| Effect family | impact, slash, cast, aura, trail, explosion, weather |
| Frame count and timing | Roblox emitters are tuned in seconds; a reference without timing is only half useful |
| Colour ramp | start colour, peak colour, fade colour |
| Blend mode | additive vs alpha, and how it reacts to bright maps |
| Layer count | how many emitters are stacked |
| Camera behaviour | shake, zoom, hit-stop, or none |

## Turning a VFX reference into Roblox

1. Rebuild the shape first with a single `ParticleEmitter` and a flat colour.
2. Match the peak frame before you touch the fade.
3. Add the second and third layers only after the first reads correctly.
4. Tune `Lifetime`, `Speed`, `Size` and `Transparency` as number sequences, and
   note the numbers next to the reference so the tuning is repeatable.
5. Test at gameplay distance and on a phone-sized viewport. Most effects that
   look wrong in game are too small, not too weak.

## Attribution

Both accounts are independent creators. Their posts are inspiration only. Do not
reuse their textures, meshes or exact effect designs; build an original effect
that follows the same principles, and credit the creator when you publish a
breakdown.
