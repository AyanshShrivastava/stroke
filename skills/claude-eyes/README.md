# Claude Eyes (free skill by fwjelaa, FWJ STUDIOS)

Send Claude a video, and it sees what happens in it. Claude can't play video files, so this skill turns your video
into frame sheets: 9 frames per picture, each with its timestamp, like a comic strip. Then Claude can:

- **rebuild** what's in the clip in Roblox Studio (a cutscene, a mechanic, an effect, a UI animation);
- **find a bug** from a recording of the bug;
- **review** a gameplay clip (game feel, the first 10 seconds);
- **check its own work:** it records its own playtest and puts it side by side with your clip.

Everything stays on your PC. Nothing gets uploaded.

## Install (about 3 minutes)

1. **ffmpeg** (the tool that cuts the frames):
   - Windows: open PowerShell and run `winget install Gyan.FFmpeg`, then close and reopen your terminal or the
     Claude app.
   - macOS: `brew install ffmpeg`.
2. **The skill:** copy the `claude-eyes` folder (the one with `SKILL.md` inside) into your Claude skills folder:
   - Windows: `C:\Users\<you>\.claude\skills\claude-eyes\`
   - macOS / Linux: `~/.claude/skills/claude-eyes/`
3. **Roblox Studio** (only for rebuilding and testing): turn on the Studio MCP. In Studio open the Assistant, then
   ⋯ > Manage MCP Servers, and turn on Studio as an MCP server. Then connect it in Claude.
4. Start a **new** Claude Code chat (in the desktop app's Code tab or the terminal). The skill loads by itself.

## Try it

- `Watch C:\Users\me\Videos\clip.mp4 and rebuild this cutscene in my open Studio place.`
- `Here's a video of the bug: C:\...\bug.mp4. Find out what goes wrong and fix it.`
- `Watch my gameplay clip and tell me what a new player would be confused by.`
- Or just type `/claude-eyes` and the path.

Test it in a new empty place or a copy first, not in your live game. Claude saves a checkpoint before it builds.

## Good to know

- Short clips work best (5-30 s of just the thing you mean). Trim long videos first, or tell Claude which seconds
  matter.
- It can't hear sound. If a sound matters, describe it.
- Rebuild ideas, not other people's games: Claude makes original parts and never copies someone else's assets.

## Also in this download

`CLAUDE-starter/CLAUDE.md`: a starter memory file for a Roblox project with the 20 tips from the video built in.
Put it in your project folder (where you start Claude), then change the "About this game" part.

Made by fwjelaa (FWJ STUDIOS). Discord: https://discord.gg/GgV7TWpwd9
