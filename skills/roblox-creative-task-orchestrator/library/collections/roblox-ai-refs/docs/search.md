# How search works

`roblox-refs search` matches words in file and folder names. It does not look
at the picture. A file called `thumb-1.jpg` in `game-refs/survival/doors/` is findable; a
file called `image-4.png` is not, no matter what it shows.

## What a word is

Names are split on case changes, hyphens and underscores. `Stud-GUI-4` becomes
`stud` and `gui`. Ordering numbers shorter than six digits are dropped, so
`103-settings-menu` is `setting` and `menu`, not `103`. Longer numbers are kept,
because those are Roblox asset IDs.

Plurals lose a trailing `s`. `settings` and `setting` are the same word.
`glass` is not, because it ends in `ss`.

## Where a match counts

| Field | Weight | Why |
| :--- | ---: | :--- |
| Folder name | 4 | The folder is the subject. `horror/` should beat a file that merely mentions horror. |
| Filename | 3 | The file is the specific shot. |
| Collection | 1 | `map-refs` matching a query for "environment" is a hint, not a hit. |

A word that is a prefix of a longer word counts for half. `explo` finds
`explosion`. Prefixes shorter than three characters do not, so `a` does not
match everything.

## Synonyms

A few words are treated as the same:

| You can type | It also matches |
| :--- | :--- |
| `ui`, `gui`, `interface`, `hud` | each other |
| `sfx`, `sound`, `audio` | each other |
| `vfx`, `effect`, `particle` | each other |
| `shop`, `store` | each other |
| `cutscene`, `cinematic` | each other |
| `thumbnail`, `cover` | each other |
| `inventory`, `backpack` | each other |
| `button`, `control` | each other |
| `icon`, `glyph` | each other |
| `map`, `environment` | each other |
| `lighting`, `atmosphere` | each other |
| `shrine`, `temple` | each other |
| `animation`, `motion` | each other |

## Ranking

Results are ordered by how many of your words matched, then by the weights
above. Ties are spread across folders, so one chatty folder does not fill the
first page. A file that is stored twice under different folders appears once.

`--offset` skips ranked results. Use it to page, rather than raising `--limit`
until the output is useless.

`--explain` prints, under each path, which word matched and whether it was an
exact match or a prefix. If a result looks wrong, this is how you tell a lucky
filename from a real hit.

## What search cannot do

- It cannot search inside game or post records. Use `roblox-refs games` and
  `roblox-refs posts`, which read names, genres, creators and notes.
- It cannot tell a good reference from a bad one. That is the curation standard.
- It cannot read text inside an image. If the subject is not in the path, rename
  the file or put it in a folder whose name is the subject.
