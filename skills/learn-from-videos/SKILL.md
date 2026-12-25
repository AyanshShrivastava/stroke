---
name: learn-from-videos
description: Learn Roblox/Blender techniques from videos (YouTube, TikTok, local screen recordings) and store only new, reusable knowledge in the bundled knowledge vault with certainty labels (OBSERVED / INFERRED / VERIFIED / PENDING). Uses claude-eyes frame sheets, optional yt-dlp and Whisper, groups videos by technique, improves existing notes instead of duplicating, and reports what was learned, what was discarded and what still needs a Studio test. Also explains to the user how to send videos so the agent learns the most.
---

# Learn from videos

The agent does not learn by changing its weights. It learns by leaving notes that another session can use tomorrow **without watching the video again**. That is the bar for everything written here.

Default destination: `library/knowledge-vault/63 Video Lessons/` (hub: `Video Lessons Start Here.md`). If the user has their own Obsidian vault and asks for it, adopt that vault's conventions instead.

## Tools

| Need | Tool | If missing |
|---|---|---|
| See the video | `library/skills/claude-eyes/` (ffmpeg frame sheets with timestamps; zoom on key moments) | Ask for screenshots of the key moments; never describe a video you did not process |
| Download a URL | `yt-dlp` (YouTube, TikTok) | Ask the user for the file |
| Hear narration | Captions from the platform, or local Whisper/WhisperX | Mark audio as PENDING and say so |
| Verify | Roblox Studio MCP in a **test place** | Leave the technique as INFERRED |

Inspect bundled scripts before running them. Do not upload user videos to external services without permission.

## Protocol

1. **Prepare.** Read the hub and the vault index for the destination. Check which tools actually work (ffmpeg, yt-dlp, Whisper, Studio MCP).
2. **Watch.** Make frame sheets for every video. Short clips: whole clip. Long ones: transcript or a coarse sheet first, then denser frames on the useful segments. Read what is on screen: Properties, Explorer, code, curves, values, captions.
3. **Group by technique**, not by video. Ten clips of "AI-built creatures" become one note with variants.
4. **Understand before writing.** What problem it solves; the steps and *why*; the values that matter; what breaks it; the general principle.
5. **Filter.** Keep it only if it adds a new capability, concrete values/steps/code, a correction, or a reusable principle with evidence. Hype edits ("one prompt", "5 minutes") give mood references, not technique; log them as low value.
6. **Label every claim.** OBSERVED (seen/heard in the video), INFERRED (technical judgement), VERIFIED (tested in a test place or in official docs, with link), PENDING (could not be determined). Never present an inference as an observation. Date anything that may go stale.
7. **Experiment** when it is reproducible and Studio is available: only in a test place, compare with the frames, record failed attempts. Otherwise leave a reproducible plan marked PENDING.
8. **Integrate without duplicates.** Search the vault (English and Spanish keywords, tags) before creating a note. Prefer adding a section to an existing note. Add backlinks inside `<!-- related:end -->` blocks, update the hub log (one row per video), `INDEX.md` and `references/fwjelaa-vault-index.md`. Never delete user content. Check that every `[[link]]` resolves.
9. **Respect rights.** Learn technique, not assets. Flag fan art of existing characters and copies of other games' UI; do not store their art.
10. **Audit and report** in the user's language: what was learned per note, notes created/improved, what was discarded and why, what is pending (audio, Studio tests), and up to 3 ideas for the user's game.

## How to send videos so the agent learns the most

Tell the user this when they ask, or when a batch was low value.

**What teaches the most**
- **Process over results.** A video that shows the steps (Studio Properties panel, Explorer tree, code, curve editor, the prompt itself) teaches far more than a finished showcase. Showcases only become mood references.
- **One topic per clip, 10-90 s.** For long tutorials, send the link plus timestamps of the part you care about.
- **Say what to learn.** One line per video: "the reveal timing", "the shop layout", "how the trail fades". The agent then zooms on the right seconds.
- **Clean sources.** Original screen recordings or YouTube links beat TikTok re-uploads: no burned-in captions covering the UI, no music over the narration, higher resolution (720p+).
- **Narrated videos need audio.** Captions on YouTube work out of the box; for local files, install Whisper so the narration can be transcribed. Without it, everything said is PENDING.
- **Project files beat videos.** If the creator shares an `.rbxl`, `.rbxm`, prompt or script, send that too; the agent can read exact values instead of estimating them from frames.

**What teaches the least**
- Hype edits ("made in one prompt", "insane"), seller brags, reaction videos.
- Clips where the prompt or code is hidden ("full prompt in my Discord").
- Fan art of existing franchises (technique only, nothing reusable for a real game).

**After a batch**
- Pick 2-3 techniques and let the agent rebuild them in a test place. That is the only way they move from INFERRED to VERIFIED.
- Batches grouped by theme (all UI, all VFX) produce better notes than mixed batches.

## Rating sources (rough guide)

| Source | Value |
|---|---|
| Narrated step-by-step tutorial with Studio visible | High |
| Silent screen recording of a UI kit or system, original file | High |
| Short clip showing one effect slowly, several angles | Medium |
| TikTok showcase with music and captions | Low-medium (layout, timing, mood) |
| Hype/brag edit, prompt hidden | Low |
