# Curation standard

The repository's stated rule is that contributions should improve quality and
discoverability, not the file count. This page is the concrete version of that
rule. If a file does not pass it, it does not belong in the library.

## The four questions

Every reference must answer all four. If it fails one, it is not ready.

1. **What is it?** A specific subject, not a mood. "Shrine gate behind a
   chain-link fence" passes. "Cool map" does not.
2. **What does it teach?** One named technique, composition rule, material
   treatment or timing decision that you could apply tomorrow.
3. **Where does it come from?** A creator handle, a link, and a licence status
   (or an explicit "inspiration only").
4. **Why this one?** What makes it better than the other five candidates for the
   same idea.

## Quality bar

| Criterion | Pass | Fail |
| :--- | :--- | :--- |
| Resolution | Long edge at least 1200 px, or a small asset shown at native size | Blurry, upscaled, or visibly compressed |
| Framing | Subject readable without explanation | Cropped through the subject, or dominated by UI chrome |
| Lighting | Shows the intended look | Default Studio grey, unlit viewport, or a flash photo of a screen |
| Content | Teaches a technique | Purely decorative, duplicate, or a meme |
| Provenance | Source and licence recorded | Unknown origin, or "found on Pinterest" |
| Safety | Plain image or audio, no executable content | Anything with a script, macro, or embedded link |

## Duplicates

Two files are duplicates when their content hash matches, or when they are the
same shot at the same crop and one is simply larger. Keep the larger original
and drop the rest.

Near-duplicates are worth keeping only when they show a different state: day
versus night, closed versus open, idle versus pressed.

## Naming

- Lowercase, hyphen-separated, ASCII only.
- Describe the subject, not the source. `shrine-gate-close-up.jpg`, not
  `image-4.jpg` or `kumoko-tweet-12.jpg`.
- Keep a stable numeric prefix only when the folder is an ordered sequence.
- Never put a creator's handle in the filename. Attribution belongs in the
  folder `README.md`, where it can include the link and the licence.

## Folders

One folder per subject or per technique, not per source. A folder called
`shrine-parking-lot/` can hold references from three creators. A folder called
`references-from-x/` is a dump and will be rejected.

Each media folder gets a `README.md` with:

```text
# <Subject>

One paragraph on what this folder is for.

## Source
Creator, link, licence status.

## What to learn
Two to six concrete, named observations.

## What to change
What not to copy.
```

## Size budget

- Individual images: prefer under 2 MB. Re-encode at quality 85-90 rather than
  committing a 12 MB PNG screenshot.
- Video: under 25 MB, or cut it down to the relevant seconds.
- Audio: under 5 MB per clip.

The importer in [`docs/adding-references.md`](../docs/adding-references.md)
enforces the image limit and strips metadata automatically.

## Rejection reasons that come up most

- A screenshot of a screenshot.
- A thumbnail with the Roblox UI still in frame, covering the subject.
- Ten frames of the same effect that are visually identical.
- An image whose only value is the creator's name.
- Anything that would need a login, a token or a cookie to fetch again.
