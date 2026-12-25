# UI, camera and presentation

## Game UI

The reference shop uses a thick dark frame, a bright header, large high-contrast cards, heavy type and buttons colored by function. Keep that readability:

- Make the title, close button, cards, price and main action stand out in that order.
- Use a dark outer frame to separate the UI from the 3D world, and inner surfaces with subtle relief.
- Give each card a clear silhouette and click area. Avoid putting price text over the illustration.
- Assign a consistent function color to purchase, premium currency, selection, rarity and close.
- Keep space between cards and align titles, stats, illustration and buttons.
- The block pattern can appear as a secondary texture, but must be low-contrast under text.
- For rarities, combine color with a name, symbol or frame; never rely on color alone.
- On small screens, reflow the grid to one column, keep controls large and leave the close button visible.

## Camera and presentation sheets

- **Creature/prop:** three-quarter view at torso height, lens without extreme distortion, contact shadow and room around appendages.
- **Comparing several variants:** align models, keep apparent size, show the main difference and avoid cropping wings or tails.
- **Turnaround:** front, side, back and three-quarter; flat background and fixed light. Don't change scale between views.
- **Environment:** panoramic framing, clear horizon line, main focus and layers with depth.
- **Effect or portal:** low or frontal camera, dominant glowing center, particles and architecture as a frame.

## Render hierarchy

The asset must read first, then its material, and micro-detail last. Use empty space in favor of the subject. For a glowing piece, expose for the shape and let the glow spread without erasing the edges.

Before delivering a render or scene, check:

- The subject doesn't blend with the background, ground or neighboring props.
- The shadow shows where it rests or floats.
- The framing leaves room for the whole shape and its effects.
- The UI, if any, doesn't cover the silhouette or focal point.
- The view serves its purpose: review, compare, play or sell the fantasy.
