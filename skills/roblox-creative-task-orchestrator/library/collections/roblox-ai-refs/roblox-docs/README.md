# Roblox documentation visuals

Screenshots and diagrams lifted from Roblox's own creator documentation. These
are the references for "what does this Studio feature actually look like",
not for art direction.

## Folders

The folder names mirror the documentation sections:

| Folder | Covers |
| :--- | :--- |
| `accessories/`, `avatar/`, `avatar-anatomy/`, `makeup/` | Avatar items, rigs and character setup |
| `animation/` | Animation editor, tracks, easing and playback |
| `art/`, `modeling/` | Modelling, materials, textures and lighting workflows |
| `engine-api/` | API reference pages |
| `game-design/`, `developer-jumpstart/`, `getting-started/` | Onboarding and design guidance |
| `lighting-and-effects/` | Lighting, atmosphere and post-processing |
| `monetization/`, `analytics/`, `promotion/`, `publishing/` | Live-ops and business surfaces |
| `optimization/`, `physics/`, `localization/` | Engine behaviour and limits |
| `ui/` | Interface editor, layouts, constraints and scaling |
| `studio/`, `creator-dashboard/`, `players/`, `feeds/`, `landing/` | Studio and web surfaces |
| `education/`, `resources/`, `tutorials/` | Long-form guides |

## Why keep documentation screenshots at all

Because a model that has never seen the Studio UI will invent one. When an
assistant is told "add a `UIAspectRatioConstraint`", a screenshot of the actual
Properties panel is worth more than a paragraph of description. These images
keep generated instructions anchored to the real editor.

## How to use them

1. When a step is ambiguous, look at the matching screenshot before writing the
   instruction.
2. Prefer the `ui/` and `studio/` folders for panel layouts, and
   `lighting-and-effects/` for what each lighting property does.
3. Do not treat a documentation screenshot as a design reference. It shows the
   editor, not a good-looking game.

## Licence

Source: [Roblox creator documentation](https://create.roblox.com/docs), licensed
CC BY 4.0. Attribution is rendered on each image and the licence is included with
the import. If you reuse these outside this repository, keep the attribution.
