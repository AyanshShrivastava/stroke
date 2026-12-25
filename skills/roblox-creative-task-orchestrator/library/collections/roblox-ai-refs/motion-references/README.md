# Motion references

Frame sequences from Roblox's creator docs, sorted by what the camera or the
character is doing rather than by game genre.

## Folders

| Folder | What it shows | Use it for |
| :--- | :--- | :--- |
| `animation/` | Character motion sequences | Run, idle, attack, traversal |
| `camera/` | Camera moves and framing changes | Cutscenes, intros, reveals |
| `cutscene/` | Staged scenes with dialogue or action | Story beats, trailers |
| `motion-sequences/` | Multi-shot sequences | Trailers, launch videos |

## Community examples

These frames come from Roblox's documentation. For motion made by creators,
see [animation](../x-refs/animation.md) and [cinematics](../x-refs/cinematics.md).

## What to note

- **Shot length.** Count frames between cuts. Roblox trailers cut faster than
  gameplay cutscenes, and mixing the two rates is what makes a fan trailer feel
  off.
- **Camera distance changes.** A cut from wide to close is a statement. A cut
  from close to close is usually a mistake.
- **Motion continuity.** Does the character exit frame in the direction the next
  shot implies they entered from.
- **Beat alignment.** If there is audio, note where the cuts land relative to the
  beat.

## Using these in Roblox

- Storyboard the sequence as a list of shots with durations before building any
  camera work.
- Keep one camera rig per shot and drive it with tweens; do not animate the
  camera and the character in the same script.
- Always keep a `Camera.CameraType` restore path, so a failed cutscene does not
  leave the player unable to move.

## Rights

Mixed sources, inspiration only. See the
[rights section](../README.md#rights) in the root README.
