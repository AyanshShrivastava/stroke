# Glossary

Words this library uses, and what they mean here. Several of them mean something
else in a design tool or in the Roblox engine.

## Reference

A file you look at in order to decide something. It is not an asset. You do not
import it, trace it, or ship it.

## Colour script

The four or five colours that carry a scene, named by role: dominant, secondary,
accent, support, detail. "Blue and pink" is not a colour script. "Cyan-blue at
70%, pink at 15%, oxide red as the only warm accent" is.

## Colour role

What a colour is for, independent of its hue. The roles used here are
background, surface, stroke, text, muted text, accent and danger. A palette
without roles cannot be reused on a second screen.

## Shape language

The repeated geometry of a style: corner radius, stroke weight, whether panels
are solid, glass or outline-only, and whether icons are filled or stroked. A
style with three radii and four stroke weights does not have one.

## Type scale

The set of text sizes in a screen, in order. Three or four is normal. The size
that carries numbers (prices, counts, timers) is called out separately because
it is usually bolder than the body size next to it.

## State

A designed variant of the same control: normal, hover, pressed, disabled,
locked, cooldown, owned. A reference with no states is half a reference.

## Layer

Foreground, midground, background. A map reference with only a midground will
feel flat when rebuilt, because Roblox's default camera sits inside the
foreground that the reference forgot to include.

## Scale cue

An object whose size you already know, used to convert the rest of a reference
into studs. A door, a fence panel, a parking bay, a character. See
[scale](./scale.md).

## Peak frame

The single frame of an effect where it reads. Rebuild this before the fade. An
effect whose peak is weak cannot be saved by a longer lifetime.

## Anticipation, action, recovery

The three parts of a motion. Most weak animation has no recovery. Count the
frames of each before copying a timing.

## Silhouette

The shape of a model or an effect with the detail removed. If the silhouette
does not say what the thing is, the detail will not either.

## Collection

A top-level folder the catalog knows about: `ui-styles`, `vfx`, `map-refs` and
the rest. Search only walks these. A new top-level folder of images is invisible
until it is added to `COLLECTIONS`.

## Subject folder

A folder inside a collection, named for one subject or one technique.
`japanese-shrine-parking` is a subject folder. `references-from-x` is a dump.

## Sparse checkout

A clone that downloaded some folders and not others. `stats` and `library_stats`
report what is on disk, not what exists upstream. An empty collection in a
sparse checkout is not an empty collection.

## Inspiration only

The licence status of almost everything here. You may learn from it. You may not
reuse the artwork, the mesh, the layout or the logo. `sfx/cc0-audio/` is the
exception, and it says so.

## House style

A visual system the user has already decided on. It wins over the library. The
library is then only for layout and composition ideas.
