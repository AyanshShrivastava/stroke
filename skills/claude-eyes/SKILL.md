---
name: claude-eyes
description: Lets Claude "watch" a video. It turns a video file (mp4, mov, webm, mkv, gif) into timestamped frame sheets, reads them, writes down what happens second by second, then rebuilds it in Roblox Studio, finds the bug it shows, or reviews it, and checks its own playtest against the clip side by side (method by fwjelaa, FWJ STUDIOS). Use when the user sends or names a video or screen recording, says "watch this", "look at this clip", "rebuild this from the video", "here's a video of the bug", or types /claude-eyes, or when a Studio MCP playtest recording needs checking.
argument-hint: "[path to the video] [what to do: rebuild / bug / review]"
---

# Claude Eyes: let Claude watch a video

Claude can't play a video file. This skill turns the video into **frame sheets**: 9 frames per image, each with its
timestamp, like a comic strip. Claude reads the sheets in order and works from them. Everything stays on this computer;
never upload the user's video anywhere.

The script is in this skill's folder (the "Base directory for this skill" shown when it loads): `scripts/eyes.ps1`
(Windows PowerShell) or `scripts/eyes.sh` (macOS/Linux, bash). It needs `ffmpeg` and `ffprobe`. If they're missing, the
script says so: on Windows run `winget install Gyan.FFmpeg` and open a new terminal; on macOS run `brew install ffmpeg`.

## 1. Look (overview)
Run the overview on the whole clip, then **Read every sheet, in order**:
```
powershell -ExecutionPolicy Bypass -File "<skill>/scripts/eyes.ps1" -Video "<video>"
bash "<skill>/scripts/eyes.sh" "<video>"                      # macOS / Linux
```
- Default: 18 frames over the whole clip. Long clip (> 60 s)? Use `-Frames 27`, or ask which part matters.
- Sheets go to `<video folder>/<name>_eyes/` unless `-Out <folder>` is given.

## 2. Zoom where it matters
Fast things (a hit, a flicker, a camera cut, a UI pop) fall between overview frames. Zoom into that window:
`-Start 4.5 -End 6.5 -Frames 18` gives 9 frames per second. Zoom before guessing timings. Don't invent what
happened between two frames.

## 3. Write it down
Make `<name>_eyes/notes.md`:
- **Timeline:** one line per beat, `0.0-1.5 s wide shot from behind the player, walking up stairs`.
- **What's on screen:** objects, UI, text, camera (wide, close-up, angle, moving or still), lighting, effects.
- **Numbers, estimated:** durations, cut times, speeds. For distances, a Roblox character is about 5 studs tall.
- **Not sure:** what the frames can't show (sound, input, what's off screen). Ask if it matters.

Tell the user what you saw in 3-5 short bullets before building, unless they said "just build it".

## 4. Do the job
- **Rebuild** (a mechanic, effect, cutscene, UI animation, camera move): build it in the open Studio place through the
  Studio MCP, one piece at a time. Save first (`save_place` with a note, if the tool exists). Rebuild the *idea* with
  original parts and models: never copy another game's assets, names or branding. Use placeholder blocks when a model
  isn't the point.
- **Bug:** match the frames to the code. Find the scripts involved, reproduce it in a playtest, fix the cause, and
  check that it's gone.
- **Review** (game feel, the first 10 seconds, UI readability): give timestamped, specific feedback, best fix first.

## 5. Check it with video (the loop)
1. Playtest your version. If the Studio MCP has video capture: start recording, perform the action, stop. The
   tool returns the video's file path. Without it, take screenshots at the same moments.
2. Compare side by side: `-Video <reference> -Compare <your recording>`. Each row shows the same moment (the same % of
   each clip): reference on the left, yours on the right.
3. List the differences (order, timing, framing, missing pieces), fix the biggest one, and repeat. Stop after 3 rounds
   or when it matches, and say what still differs.

More on the Studio side: `studio-loop.md`.

## Gotchas
- **Frames are samples, not the video.** A 0.2 s event can sit between two frames. Zoom (step 2) before you claim a
  timing.
- **Recordings start and stop at different moments.** The compare lines up % of each clip, so trim both to just the
  action: `-Start/-End` for the reference, `-CompareStart/-CompareEnd` for yours (bash: `--cstart/--cend`). Find the
  start with a zoom on your recording first.
- **Cancel a running camera tween before every cut.** A tween that's still running overwrites the next cut. In the
  first test the last cut never showed, and the side-by-side made it obvious.
- **Read the timestamps, not the tile order.** A short window can repeat similar frames. Use the yellow time label.
- **Studio captures can come back as an empty dark viewport** (only plugin buttons) while the user sees the world
  fine. Then Studio's capture is broken, not the build. Don't "fix" the scene. Ask the user to record the playtest
  with any screen recorder (OBS, Win+Alt+R) and give you the file: this skill reads any video. Restarting Studio
  (after saving) also fixes it.
- **Don't wait inside the Client with `execute_luau` during a cutscene.** When the call ends, Studio puts the camera
  type back to what it was when the call started, which breaks your camera. Wait with a Server-side call instead.
- **Version-history notes must pass text moderation.** Use plain words ("Checkpoint before cutscene rebuild"). Skip
  tool names and hyphenated names; the save still happens, but the note is dropped.
- **Don't run it on a live game without a save.** Rebuilding means building: work in a copy or a test place, and save
  with a note first.
- **No sound.** The sheets are pictures only. If audio matters (a beat, a voice line), ask the user what it sounds
  like, or read the subtitles on screen.
- **Big clips cost tokens.** 18-27 frames is enough for an overview. Zoom instead of sampling everything densely.
