# Game references

Real Roblox experiences, one folder each, grouped by Roblox's own genre. The
list comes from Roblox's charts plus a few long-running favourites. Images are
the games' official icons and thumbnails.

| Genre | Games |
| :--- | ---: |
| [Action](./action/) | 28 |
| [Adventure](./adventure/) | 15 |
| [Entertainment](./entertainment/) | 8 |
| [Obby & Platformer](./obby-and-platformer/) | 14 |
| [Party & Casual](./party-and-casual/) | 14 |
| [Puzzle](./puzzle/) | 8 |
| [Roleplay & Avatar Sim](./roleplay-and-avatar-sim/) | 19 |
| [RPG](./rpg/) | 19 |
| [Shooter](./shooter/) | 15 |
| [Shopping](./shopping/) | 4 |
| [Simulation](./simulation/) | 55 |
| [Social](./social/) | 1 |
| [Sports & Racing](./sports-and-racing/) | 20 |
| [Strategy](./strategy/) | 16 |
| [Survival](./survival/) | 21 |

## What is in a game folder

| File | Contents |
| :--- | :--- |
| `icon.jpg` | Official game icon |
| `thumb-1.jpg`, `thumb-2.jpg` | Up to two official thumbnails |
| `game.json` | Creator, genre, IDs, play link, player numbers and the date they were read |
| `README.md` | The same in readable form, with what to study |

## How to use it

- Open three to five games in your genre and note what their art has in common.
  That is what players there already expect.
- Shrink the icons to thumb size. The ones that still read have one subject and
  strong contrast.
- `uv run --project tools roblox-refs games <words>` searches names, creators,
  genres and notes.

These are thumbnails and icons, not gameplay captures. For how something moves or
feels, use [x-refs](../x-refs/). For interfaces, use [ui-styles](../ui-styles/).

## Rights

© the creators of each experience. Reference only: do not reuse the art, names or
logos. Takedown requests are honoured through a repository issue.
