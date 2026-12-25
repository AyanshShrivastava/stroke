# OpenCode integration

Two pieces, both optional and independent:

- a **skill** that teaches the agent to search this library before designing
  anything visual;
- a **plugin** that registers the library as a local tool surface, so the agent
  can search and open references without shelling out.

## Install

Copy the two folders into the project's `.opencode` directory:

```
cp -r skills plugin <your-project>/.opencode/
```

That gives you `.opencode/skills/roblox-visual-refs/SKILL.md` and
`.opencode/plugins/index.ts`. Both are loaded automatically; there is no config
entry to add.

## Skill

OpenCode loads every `.opencode/skills/<id>/SKILL.md` at startup. The
frontmatter `name` must match the folder id, and `description` is what the model
sees when deciding whether to load it, so keep the trigger words in it.

## Plugin

The plugin adds two tools under the `roblox_refs` namespace:

| Tool | Arguments | Returns |
| :--- | :--- | :--- |
| `roblox_refs_search` | `query`, optional `kind`, optional `limit` | matching library paths with their collection and kind |
| `roblox_refs_open` | `path` | the absolute path, size and kind, plus a reminder to read it |

`open` returns a description rather than an attachment on purpose: it keeps the
tool cheap and leaves the actual image load to the agent's `read` tool, which
already handles resizing and the attachment path.

The library root is resolved from the plugin's `root` option, then
`$ROBLOX_REFS_ROOT`, then a `roblox-ai` folder next to the project. If none of
those exist the plugin logs a warning and registers nothing, rather than failing
at load.

Both tools refuse a path outside the library and a collection that is not in the
catalog, so a typo cannot make the agent read an arbitrary file.

## MCP alternative

If you would rather not run a plugin, the same two operations exist as MCP tools
(`search_references`, `view_references`). See
[`../../tools/README.md`](../../tools/README.md) for the server config. Use one
or the other, not both, or the model sees duplicate tools with similar names.
