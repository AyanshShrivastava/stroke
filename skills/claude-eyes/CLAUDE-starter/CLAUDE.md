# CLAUDE.md: Roblox game (starter by fwjelaa)

Keep this file short. It's the table of contents for Claude, not a novel. Change "About this game" first.

## About this game
- Game: <name, one sentence: what the player does, to get what, to unlock what>
- Style: <art style in 5 words + 1 reference picture path, e.g. refs/style.png>
- Studio place: <place name>. Only work in this place. Never touch other open places.

## How we work (always)
1. **Brief before building.** For every request, make sure you know: what it is, where it goes, how big, what not to
   touch, and how we know it's done. If any of that is missing, ask me up to 5 short questions first.
2. **Plan big things in phases.** Phases → parts → a short plan per part. I say yes, you build, you test. Then plan the
   next part based on what was actually built.
3. **One feature at a time.** Build one thing, test it, then the next. Never 10 at once.
4. **Done means tested.** Press Play through the Studio MCP, walk the character to the feature, take a screenshot,
   read the console. Only say "done" with that proof. For anything that moves, record a playtest video.
5. **Errors: read them yourself.** After every playtest read the console output and fix every red error before
   moving on. Don't guess.
6. **Save before big changes.** Save the place with a plain-words note in version history before any big change.
7. **Pictures beat words.** If I send a picture, match its style (never copy another game's assets or names).
8. **Videos:** if I send a video, use the claude-eyes skill to watch it.
9. **Skills first.** If a skill fits the job (maps, models, UI, animation, VFX...), load and follow it.
10. **Turn wins into skills.** When something worked and we'll need it again, offer to save it as a skill.

## Chats and limits
- One chat per feature. When a chat gets long, write `HANDOFF.md` (what we did, what's next, open problems) so I can
  start a fresh chat and paste it in.
- Use low effort for tiny fixes (a color, a number), high effort for planning systems.

## Safety
- Never paste or print API keys. Open Cloud keys live in a file or an environment variable, with only the permissions
  needed.
- Before running long or overnight: the plan is written, permissions are set, and the place is saved.
- Server decides everything important (money, items, damage). Never trust the client.

## Memory
- Add new rules and decisions to this file as we go (one line each). Keep it under 100 lines.
