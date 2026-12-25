# Agent integrations

The library is only useful if the assistant you are actually using can find it.
This folder holds a drop-in integration for each agent, all generated from the
same core prompt so they do not drift apart.

## What is here

| Agent | File to copy | Where it goes |
| :--- | :--- | :--- |
| Claude Code | [`claude-code/SKILL.md`](./claude-code/SKILL.md) | `~/.claude/skills/roblox-visual-refs/SKILL.md` |
| OpenAI Codex | [`codex/AGENTS.md`](./codex/AGENTS.md) | `AGENTS.md` at the root of the project you are building |
| Google Antigravity | [`antigravity/rules.md`](./antigravity/rules.md) | the workspace rules file your build reads |
| OpenCode | [`opencode/`](./opencode/) | `.opencode/skills/` and `.opencode/plugins/` in the project |
| Grok CLI | [`grok-cli/GROK.md`](./grok-cli/GROK.md) | `GROK.md` at the project root |
| Grok Build / Cursor | [`grok-build/roblox-refs.mdc`](./grok-build/roblox-refs.mdc) | `.cursor/rules/roblox-refs.mdc` |
| Local LLMs | [`local-llm/`](./local-llm/) | paste the prompt, or load the context file |

## The shared core

[`core-prompt.md`](./core-prompt.md) is the single source of truth: what the
library is, how to search it, and the rules for using a reference without
copying it. Every per-agent file below is that core plus a short preamble about
where the agent should put it and how it should call the search tools.

If you are adding a new agent, add the core prompt plus a preamble. Do not fork
the content.

## Why bother

Without an integration, a model asked to "build a shop UI" invents a shop UI
from its training distribution, which is why so much generated Roblox UI looks
the same. With one, it opens six shipped shop screens first and copies the
*structure* rather than the look.

The integration is deliberately small. A large rule file gets truncated or
ignored; a 60-line file that tells the agent where to look and what to do with
what it finds gets followed.

## The command line, if the agent can run one

`roblox-refs search`, `show`, `palette`, `pack` and `random` do the same job as the MCP tools, and they work in any agent that can run a shell. `doctor` is the check to run before trusting a checkout. See the [tools guide](../tools/README.md).

## Requirements

- The library cloned somewhere the agent can read. Set `ROBLOX_REFS_ROOT` to that
  path if it is not the current project.
- Optionally the `roblox-refs` MCP server, which gives the agent
  `search_references` and `view_references` directly. See
  [`tools/README.md`](../tools/README.md).
- No network access is required once the library is cloned. Nothing in these
  integrations fetches from the internet, reads cookies, or sends data
  anywhere.
