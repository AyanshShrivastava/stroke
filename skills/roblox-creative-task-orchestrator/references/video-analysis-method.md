# Analyzing reference videos

Use this guide when the user asks to watch a clip, rebuild its content, diagnose a visible bug or compare a reproduction with a reference.

- Check library/skills/claude-eyes/SKILL.md first. Check ffmpeg/ffprobe and the operating system. Inspect the script before running it; save the frames in a suitable working folder and don't upload the video to external services without authorization.
- Go through the frame sheets in order and extract extra frames around fast actions, camera changes or errors. If audio matters, use a tool that can listen to it; never fill in what isn't visible/audible with a guess.
- Separate what was observed, inferred, verified and pending. Record timestamps when useful.
- To compare a bug, first describe the reproducible sequence and the visible result. Don't change the project if the request is a diagnosis.
- If the user asks to learn a technique, follow library/skills/learn-from-videos/SKILL.md: it decides what is worth keeping and stores it in library/knowledge-vault/63 Video Lessons/ (or in the user's own vault only if they ask).
- If the video can't be read in this environment, say so and continue with the available still images without claiming you saw the clip.
