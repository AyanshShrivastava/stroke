# Map sources

See also [`map-refs/`](../map-refs/), which holds the actual environment
references and the breakdown format used for each one.

## Primary sources

### [@wuusai](https://x.com/wuusai)

Roblox environment and map work. Useful for composition and for the kind of set
dressing that makes a small map feel like a place rather than a level.

**Study for**

- Layering: what sits in front of the camera, what sits behind the subject, and
  how much empty space is left on purpose.
- Repeated modules with variation: fences, walls, poles, planters.
- Colour scripts that stay inside two hue families and use one warm accent.
- How signage and lighting guide the player without arrows.

**Capture checklist**

- [ ] One wide shot that shows the whole zone.
- [ ] One shot at player height, from a position the player would stand in.
- [ ] One detail shot of the repeated module, so the kit is readable.
- [ ] One night or alternate-lighting shot of the same area, if available.

### [@ParrierDev](https://x.com/ParrierDev)

Roblox map and environment development. Useful for layout and for how zones
connect: spawn to hub, hub to activity, activity back to hub.

**Study for**

- Flow. Where does the player enter, what do they see first, where do they go.
- Verticality: stairs, roofs, ledges, and how height changes pacing.
- Boundary treatment. How the map stops the player without an invisible wall.
- Prop density along a path versus in a focal area.

**Capture checklist**

- [ ] A map overview or minimap-style shot.
- [ ] The first thing the player sees on spawn.
- [ ] A transition between two zones.
- [ ] A boundary or edge, to see how it is disguised.

## What to record when you capture

| Field | Why it matters |
| :--- | :--- |
| Zone type | spawn, hub, shop, activity, transition, boundary |
| Time of day | drives the entire colour script |
| Colour script | dominant, secondary, accent, support |
| Layer split | foreground, midground, background |
| Scale cue | door, fence panel, parking bay, player |
| Prop count per screen | above roughly ten starts to read as clutter |
| Lighting | sun direction, shadow softness, ambient tint, bloom, fog |

## Turning a map reference into a Roblox map

1. Grey-block the layout at real scale before any decoration.
2. Match the colour script in `Lighting` first. It is cheaper than more parts and
   it does most of the perceived quality work.
3. Build the foreground layer on purpose. Most Roblox maps only have a
   midground, which is why they feel flat.
4. Add the horizon last: distant silhouettes, fog and a skybox that matches the
   reference's saturation.
5. Walk the map at player speed with the default camera before adding detail.

## Attribution

Inspiration only. Do not copy a creator's layout, custom meshes or branded
signage. Credit the creator when you publish a breakdown.
