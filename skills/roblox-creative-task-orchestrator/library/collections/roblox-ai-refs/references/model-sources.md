# 3D model sources

Model references are only useful if they show the model the way the game will
show it: at gameplay distance, under the game's lighting, from the angle the
player actually sees.

## Primary source

### [@Porasion3](https://x.com/Porasion3)

Roblox 3D modelling. Useful as a reference for how much detail survives at
Roblox's polycount and texture budget, and for how stylised props are built so
they still read as the thing they represent.

**Study for**

- Silhouette first. Cover the detail and check whether the shape still says
  "shrine gate", "crate", "lantern".
- Edge treatment: bevels, hard creases and where the model chooses to stay flat.
- Texture strategy: single atlas, tiling, or flat vertex colour.
- Prop grouping: how two or three objects are composed to read as a set.
- Truss and support geometry. Many Roblox models float because the supports are
  decorative rather than structural.

**Capture checklist**

- [ ] Three-quarter view at gameplay distance.
- [ ] Silhouette view (dark model on light background, or the reverse).
- [ ] A close-up that shows the edge and texture treatment.
- [ ] A scale cue next to a character or a known prop.
- [ ] Wireframe or untextured view if the post includes one.

## Reference sheet template

When a model is worth keeping, record it like this next to the images:

```text
Model:        shrine stone lantern
Source:       @Porasion3, <post link>
Discipline:   hard-surface prop, low-poly stylised
Silhouette:   wide cap, narrow stem, square base
Poly budget:  roughly 300-800 triangles at this detail level
Materials:    one flat stone colour, one warm emissive panel
Scale:        cap at player chest height, base one stud wider than the stem
Reusable in:  shrine, temple, garden, graveyard, town square
What to keep: the cap overhang and the emissive panel placement
What to change: the exact proportions; make the base heavier for a snow biome
```

That block is more useful than the image alone, because it is what an assistant
can act on.

## Turning a model reference into Roblox geometry

1. Block the silhouette with three or four parts before adding detail.
2. Decide the material family early: `SmoothPlastic` for stylised flat work,
   `Slate`/`Concrete` for stone, `Metal` sparingly and never on a large surface.
3. Keep the triangle budget honest. A prop the player runs past does not need
   more geometry than the character.
4. Put the detail in the normal map or the texture, not in extra parts.
5. Check the model from the four angles the player will actually see, not just
   the hero angle in the reference.

## Attribution

Inspiration only. Do not download, reupload or trace another creator's mesh.
Credit the creator when you publish a breakdown, and link the original post.
