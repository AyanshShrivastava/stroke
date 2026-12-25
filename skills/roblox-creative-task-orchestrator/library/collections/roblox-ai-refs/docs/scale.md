# Scale

A reference is useless until it has a number on it. "About the height of a
player" is a number. "Looks big" is not.

## The anchors

These are the sizes the rest of a Roblox map is built from. They are conventions,
not engine limits, and they are the ones shipped games actually use.

| Thing | Studs | Notes |
| :--- | ---: | :--- |
| R15 character height | 5 | Head top to feet, default scaling |
| R6 character height | 5 | Same overall height, different proportions |
| Door opening | 5 wide, 8 tall | Wide enough for two players to pass |
| Corridor | 8-12 wide | Under 6 feels like a vent |
| Ceiling, interior | 12-16 | Under 10 feels like a basement |
| Floor thickness | 1 | Thinner reads as a decal, not a floor |
| Wall thickness | 1 | 0.4 is a partition, 2 is a fortification |
| Step height | 0.6-1 | Above 1.2, default characters hop |
| Step depth | 2-3 | Shallower than 1.5 is a ladder |
| Parking bay | 9-10 wide, 18 long | One and a half player-widths |
| Fence, head height | 6-7 | Above the head, below a jump-plus-head |
| Crate | 3-4 | About waist to chest |
| Street lamp | 16-20 | The glow has to clear the canopy |

## Reading a reference

1. Find one thing whose size you know: a door, a fence panel, a parking bay, a
   character.
2. Count how many of those fit across the subject.
3. Multiply. Write the number down before you place a part.
4. Check it from the default camera at player height, not from a free camera
   twenty studs up. Everything looks fine from above.

## The shrine parking lot, as an example

From [`map-refs/japanese-shrine-parking/`](../map-refs/japanese-shrine-parking/):

- A parking bay reads as one and a half player widths, so 9-10 studs.
- The fence is a little over head height, about 7 studs.
- The gate opening is about two and a half player heights, about 14 studs.
- The wall behind the gate is slightly taller than the gate posts.

Those four numbers are enough to block the layout. The textures come after.

## UI scale is different

Interface sizes are in pixels, not studs, and they are offsets from a 1920x1080
design that then has to survive 1280x720 and a phone.

| Role | Pixels at 1920x1080 |
| :--- | ---: |
| Touch target, minimum | 44 |
| Body text | 16-18 |
| Heading | 20-24 |
| Title | 28-36 |
| Panel padding | 16 |
| Grid gutter | 8 or 12 |
| Corner radius, panels | 8-12 |
| Stroke | 1.5-2 |

A 12 px label that looks fine in a screenshot is illegible on a phone. If the
reference type is smaller than the body size above, do not copy the size. Copy
the hierarchy.

## What not to do

- Do not scale a whole map to fit a screenshot. The screenshot has a camera; the
  game has a player.
- Do not use the default 4-stud part as a unit of architecture. It is a brick,
  not a module.
- Do not trust a reference with no scale cue. Guessing "about 20 studs" is how
  doors end up shorter than the character.
