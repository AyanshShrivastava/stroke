# X references

328 posts by 242 Roblox creators, found through tags such as
`#RobloxDev`, `#RobloxDevs` and `#robloxgfx`.

| Category | Covers | Posts |
| :--- | :--- | ---: |
| [VFX](./vfx.md) | Particles, impacts, auras, slashes and effect tools | 52 |
| [Animation](./animation.md) | Character motion, rigs and animation workflow | 28 |
| [Maps and lighting](./maps.md) | Environments, builds, showcases and lighting studies | 40 |
| [Interface](./ui.md) | Menus, HUDs, transitions and UI tooling | 34 |
| [Models](./models.md) | Characters, props, vehicles and modelling workflow | 19 |
| [Systems](./systems.md) | Physics, vehicles, tools and engine experiments | 44 |
| [Combat and movement](./combat.md) | Movesets, parkour, controllers and cameras in play | 31 |
| [Cinematics](./cinematics.md) | Cutscenes, trailers and camera work | 34 |
| [Sound design](./audio.md) | Ability, weapon and interface sound | 14 |
| [Thumbnails and renders](./thumbnails.md) | GFX, game covers and icon art | 24 |
| [Game showcases](./showcase.md) | Whole-game reveals and gameplay previews | 8 |

## Videos and images

Each category page shows a preview picture for every post, loaded from X. To keep
the videos and images on your machine:

```bash
uv run --project tools roblox-refs fetch                  # about 1.7 GB at 720p
uv run --project tools roblox-refs fetch --category ui    # one category
uv run --project tools roblox-refs fetch --quality 360    # smaller
```

They land in `x-refs/media/`, which Git ignores. The repository itself holds links
only: the work belongs to its creators, so do not republish it.

## How these were checked

Each link was resolved through the public data X serves for embedded posts, with
no account, cookie or token. The notes were checked against still frames from
each post on 2026-12-05. A still cannot show timing or sound, so watch the post
before relying on a note about either.

Search from the command line:

```bash
uv run --project tools roblox-refs posts rain
uv run --project tools roblox-refs posts --category ui --limit 10
```

If a link is yours and you want it removed, open an issue.
