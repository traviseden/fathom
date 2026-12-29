# Fathom

Diagrams you can dive into. Site and live demo: <https://fathom.fly>

One diagram cannot hold a whole system. Fathom lets a node open the diagram
behind it, so you start with the big picture and go as deep as you need: from
a company to a team to one person's day, from a building to a room to a
machine, from an architecture to a service to a single state machine.

Anything you can draw as boxes and arrows, you can nest. Diagrams are plain
Mermaid with a few comment directives, so every file still renders anywhere
Mermaid does. The example below is software; the idea is not tied to it.

```mermaid
flowchart LR
  web[Website] --> api[API] --> db[(Database)]

  %% @title Infrastructure
  %% @note Everything runs in one region. Visitors only reach the website.
  %% @dive web ./apps/web
  %% @dive db ./packages/db/schema.fathom.mmd
  %% @info api Stateless HTTP service. Sessions live in a signed cookie.
  %%   Indented comment lines continue the note.
  %% @covers apps/** packages/db/**
```

| Directive | Meaning |
| --- | --- |
| `%% @dive <node> <path>` | Clicking the node opens another diagram. A directory path means its `fathom.mmd`. |
| `%% @info <node> <markdown>` | Clicking the node opens a note. A node has either a dive or a note. |
| `%% @note <markdown>` | Introduces the diagram, in a panel beside it. |
| `%% @title <text>` | The diagram's name in the breadcrumb trail. |
| `%% @covers <glob> ...` | The source files the diagram describes, used to flag it when they change. |

Diagrams are files in folders. A folder's diagram is its `fathom.mmd`, the one
at the top is the entry point, and extra diagrams are named
`<name>.fathom.mmd`. In a codebase that puts each diagram beside the code it
describes, so the two change in the same commit. The same layout works for a
handbook, a set of procedures or the plans for a building.

## Install

```sh
npm install -D @fathom-fly/core        # the fathom command: check, diff, log
npm install @fathom-fly/solid          # the SolidJS viewer
npm install @fathom-fly/element        # the viewer as a <fathom-viewer> custom element
```

For OpenCode, add the plugin to a project's `opencode.json`:

```jsonc
{ "plugins": ["@fathom-fly/opencode"] }
```

## Packages

The packages are published under the `@fathom-fly` npm scope. The command
line tool they install is called `fathom`.

| Package | What it is |
| --- | --- |
| [`@fathom-fly/core`](packages/core) | Directive parser, path resolver, manifest, the `fathom check` CLI and a Vite plugin. No framework. |
| [`@fathom-fly/solid`](packages/solid) | `<Fathom>`, the SolidJS viewer: pan and zoom, dive and surface, notes, breadcrumbs. |
| [`@fathom-fly/element`](packages/element) | `<fathom-viewer>`, the same viewer as a custom element. |
| [`@fathom-fly/opencode`](packages/opencode) | OpenCode plugin: a skill for keeping diagrams current, a `fathom_check` tool and a `/fathom` command that shows the diagrams. |
| [`apps/website`](apps/website) | <https://fathom.fly>: the home page, `/examples/`, which maps other projects, and `/fathom/`, which shows this repo through its own diagrams. |

## Develop

Needs Node 24 or newer and pnpm.

```sh
pnpm install
pnpm dev          # website at http://localhost:5173, repo diagrams at /fathom/
pnpm check        # validate every diagram in this repo
pnpm test         # unit tests
pnpm typecheck
pnpm build        # website, the custom element bundle and the plugin's viewer page
```

The browser tests need servers running on fixed ports:

```sh
pnpm exec playwright install chromium   # once, from apps/website
pnpm --filter @fathom-fly/website exec vite --port 5199 &
pnpm --filter @fathom-fly/element exec vite --port 5198 &
pnpm e2e
```

## Add an example

An example is a directory in [`apps/website/examples`](apps/website/examples)
holding its diagrams, from `fathom.mmd` down. `pnpm check` covers them like any
other diagram. To put a new one on the site:

1. Copy `examples/sqlite/index.html` into it, and change the title, the
   description, the canonical URL and `data-example`.
2. Copy `examples/sqlite/example.ts` too, and describe the example in it.
3. Import that into `src/gallery.ts`, under the same name as `data-example`.
4. Add a node that dives into it to `examples/fathom.mmd`.

Avoid the directory names the scanner skips: `build`, `dist`, `out`,
`coverage`, `target`, `vendor` and `node_modules`.

## Release

```sh
pnpm run deploy   # build the website and deploy it to fathom.fly (needs the cf CLI)
pnpm release      # build and publish every package to npm (needs npm login)
```

## Viewer controls

| Input | Action |
| --- | --- |
| Click a blue node with a down-arrow badge | Dive in |
| Click a green node with an `i` badge | Open its note |
| Grey nodes | Plain nodes, nothing to open |
| `Esc` or `Backspace` | Close a node's note, or surface one level |
| `n` | Show or hide the diagram's own notes |
| Mouse wheel, pinch | Zoom |
| Drag, two-finger scroll | Pan |
| `Tab`, `Enter` | Move between marked nodes, activate one |
| Arrows or `h` `j` `k` `l` | Pan (`Shift` for bigger steps) |
| `+` `-` `0` `1` | Zoom in, zoom out, fit, actual size |
| `d` | Show or hide what changed (when the host supplies a diff) |
| `b` | Flip between the earlier and the current version |
| `?` | Show the key list |

## See what changed

Diagrams are text in git, so Fathom can show what an edit did to them.

```sh
fathom diff                                   # uncommitted changes
fathom diff --commit a1b2c3d                  # one commit, against its parent
fathom diff --base v1.0                       # everything since a commit or tag
fathom diff --base v1.0 --head v1.1           # between two refs
fathom diff --base main --head feature --fork # what a branch changed since it left main
fathom log                                    # the commits that changed a diagram
```

Nothing is checked out: both sides are read from git, so a branch only needs
fetching.

```
packages/core/fathom.mmd: modified
  + node diff
  + edge parse → diff
  ~ note or dive on node
1 diagram changed since HEAD
```

The viewer shows the same thing on the drawing when its host passes a `diff`.
The OpenCode tab does: it starts on uncommitted changes, and its menu at the
bottom left switches to any commit that changed a diagram, to everything
since one, or to a branch since it left `main`. Added nodes and edges are green and changed ones amber. Removed ones
exist only in the earlier drawing: **Before** shows it, with them in red. A
dive node with an amber badge leads to a diagram that changed, so you can
follow a change down from the root.

Two versions are compared by what Mermaid draws, not by their text, so
reordering lines or editing comments is not a change, and it works for every
diagram type Mermaid tags (flowcharts, sequence, state, class and ER diagrams).

## Use the OpenCode plugin from this checkout

Build the viewer page once, then point a project's `opencode.json` at the
package directory:

```sh
pnpm --filter @fathom-fly/opencode build
```

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/fathom/packages/opencode"]
}
```

The agent gets the `fathom` skill and the `fathom_check` tool. OpenCode Desktop
(2.6 or newer) also gets a `/fathom` command, which opens the diagrams in a
browser tab beside the session, keeps them current as the agent edits and
shows what changed, in uncommitted work or in any past commit or branch. A
second skill, Fathom review, and the `fathom_diff` tool let the agent fetch a
branch or pull request and walk through what it changed. The
web UI does not load third-party plugin UI, so there open the viewer URL in an
ordinary browser tab.

## Not built yet

- Diffs on the public website: it has no git at run time, so the diff view
  is in the OpenCode tab and the command line only.

## License

MIT
