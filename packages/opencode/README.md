# @fathom-fly/opencode

[Fathom](https://fathom.fly) for OpenCode. Fathom diagrams are Mermaid files,
kept beside the code, where a node can open another diagram or a note. This
plugin has the agent keep them current and lets you look through them.

Add it to a project's `opencode.json`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@fathom-fly/opencode"]
}
```

What it adds:

- **Fathom skill**: how to read, write and update the diagrams as code changes.
- **Fathom review skill**: how to fetch a branch or pull request and review what it changed in the structure.
- **`fathom_check` tool**: validates every diagram, and flags ones whose code changed without them.
- **`fathom_diff` tool**: what a commit, a range or a branch changed in the diagrams.
- **`/fathom` command** (OpenCode Desktop 2.6 or newer): opens the diagrams beside the session, live as the agent edits, with what changed colored, for uncommitted work or any past commit or branch.

The viewer is served from a loopback port with a random token in its path. It
reads only `fathom.mmd` and `*.fathom.mmd` files and writes nothing.

Full documentation and a live demo: <https://fathom.fly>. Source: <https://github.com/traviseden/fathom>. MIT licensed.
