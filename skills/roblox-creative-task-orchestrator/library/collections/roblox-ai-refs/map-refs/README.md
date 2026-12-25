# Map references

Environment, layout and lighting references for Roblox maps, lobbies, hub
worlds, town centres and exterior set dressing.

Maps are the part of a Roblox project that most often looks unfinished, and it
is rarely a modelling problem. The usual causes are a flat colour script, no
foreground layer, no vertical interest, and props scattered without a
composition. The references in this collection are chosen to show those four
things done well.

## What belongs here

- Exteriors with a readable composition: a subject, a foreground layer, and a
  background that frames it.
- Street, parking lot, plaza, shrine, alley and courtyard layouts that show
  scale next to a player character.
- Lighting and atmosphere passes: time of day, fog, bloom, colour grading.
- Modular kit pieces and set dressing that read at gameplay distance.
- Map overview shots that show flow between zones.

## What does not belong here

- Single props or furniture with no environment around them. Use `visual-refs/`
  or `game-refs/` instead.
- Unlit Studio viewport screenshots with the default grey baseplate visible.
- Blurry or heavily compressed thumbnails where you cannot read the geometry.
- Images with no player-scale cue at all, unless the composition is the point.

## How to read a map reference

Work through these in order. The first two decide whether the reference is
useful at all.

1. **Colour script.** Name the four or five dominant colours and their
   proportions. Note which one is the accent and where it sits in frame.
2. **Layers.** Split the image into foreground, midground and background. A
   reference with only a midground will feel flat when you rebuild it.
3. **Scale cue.** Find a door, a fence panel, a parking bay or a player. Convert
   the scene into studs from that cue before you build anything.
4. **Vertical rhythm.** Where does the eye travel up? Walls, poles, trees,
   signage and roof lines should break the horizon at uneven intervals.
5. **Lighting.** Sun direction, shadow softness, ambient tint, and whether the
   scene uses bloom, fog or a colour grade.
6. **Set dressing density.** Count the distinct prop types per screen. Three to
   seven is usually enough; more than ten starts to read as clutter.
7. **Gameplay read.** Can a player find the exit, the objective and the shop
   from this shot in under a second? If not, the reference is pretty but not
   functional.

## Turning a reference into a Roblox map

- Block the layout in grey Studs first, at real scale. Do not texture yet.
- Match the colour script with `Lighting` (`Ambient`, `OutdoorAmbient`,
  `ColorShift_Top`), not with extra parts.
- Build the foreground layer deliberately. Most Roblox maps skip it, which is
  why they feel empty.
- Keep one accent colour for interactables. If the gate is red, do not also
  make the crates red.
- Add the horizon last: distant silhouettes, fog, and a skybox that matches the
  reference's saturation.

## Attribution

Each subfolder has a `README.md` naming where the images came from and what to
learn from them. Reference does not mean free to reuse; see the
[rights section](../README.md#rights) in the root README.
