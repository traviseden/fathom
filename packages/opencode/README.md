# @fathom-fly/opencode

[Fathom](https://fathom.fly) for OpenCode. This plugin has the agent keep a
project's diagrams current as it works, and lets you look through them and
through what each change did to them.

Fathom is diagrams you can dive into: a node opens the diagram behind it, so
you start with the big picture and go as deep as you need. It suits software,
and anything else you can draw as boxes and arrows. The diagrams are plain
Mermaid files with a few comments.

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
