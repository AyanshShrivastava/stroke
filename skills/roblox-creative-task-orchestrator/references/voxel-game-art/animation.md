# Animation and motion

## Motion rules

- Animate the big masses first. For each main movement, add a small delay on head, tail, wings, ears, feathers or accessories.
- Set pivots at wing shoulders, tail base, hip, ankle and jaw, depending on the model.
- Work in three stages: anticipation, action and recovery. The action must be the clearest; the recovery must return the model to a stable pose.
- Design cycles that loop without a visible jump. Offset alternating limbs and avoid having every element swing at the same time.
- Keep motion small when the character rests and broad when it flies, attacks or celebrates.
- If the user specifies an engine, format or fps, follow it. If they ask for Roblox, adapt the rig and controller to the project's existing hierarchy.

## Suggested cycles

These timings are starting points and should be adjusted to mass, speed and personality:

| Motion | Suggested duration | Traits |
|---|---:|---|
| Creature idle | 2.5–4 s | breathing, slight weight shift, blink and delayed tail |
| Hover | 1.4–2.4 s | short float, soft rotation, sparse particles |
| Heavy flight | 1.3–2 s per cycle | powerful wing downstroke, lighter upstroke, body compensating |
| Agile flight | 0.7–1.2 s per cycle | fast flapping, stable tail and small banks |
| Walk | 0.8–1.4 s per cycle | clear contacts, torso sway and alternating legs |
| Attack | 0.5–1.1 s | short wind-up, readable impact, hold and recovery |
| Menu open | 0.25–0.45 s | panel entrance with easing and staggered content |

Don't force every number: a giant needs pauses and weight; an insect or small bird can move faster.

## Wings, tail and legs

- In flight, sync the flapping with a slight rise/fall of the torso. Avoid a completely rigid beat.
- For large wings, separate root, middle section and tip. The tip arrives a little after the root.
- The tail follows the hip with a delay and settles when the body changes direction.
- Alternate contacts in the walk and support each step with weight shifts. Avoid feet sliding during contact.
- For a heroic pose, allow a short hold at full extension before returning.

## Effects

- Match emissives to the charge or impact moment.
- Use square or cubic particles with varied sizes, speeds and lifetimes.
- In fire, particles rise and fade; in violet/cyan magic they can orbit or peel off the core; in snow they fall slowly.
- Reduce particle density near the face and the HUD. Avoid a permanent halo that makes the silhouette unreadable.
- Animate trees with a slow sway offset between groups. Move clouds or lights at different speeds to create depth.

## UI and camera

- Use one dominant easing per transition and avoid bounces on heavy panels.
- Starting values: 120–180 ms for hover, 180–280 ms for selection, 300–500 ms to open/close a panel.
- Make sure active, focus, selected and close states exist; animation must not hide controls or delay an action.
- Respect the reduced-motion preference if the system offers one.
- For model showcases, use a slow orbit or pan only if it shows volume; avoid a camera that distracts from small details.
