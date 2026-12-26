# Fathom

Mermaid diagrams you can dive into. Site and live demo: <https://fathom.fly>

One diagram cannot hold a whole system. Fathom lets a node open the diagram
behind it: start at the infrastructure, dive into the database for its schema,
surface, then dive into a page for its state machine. Diagrams are plain
Mermaid with a few comment directives, so every file still renders anywhere
Mermaid does.

```mermaid
flowchart LR
  web[Website] --> api[API] --> db[(Database)]

  %% @title Infrastructure
  %% @dive web ./apps/web
  %% @dive db ./packages/db/schema.fathom.mmd
  %% @info api Stateless HTTP service. Sessions live in a signed cookie.
  %%   Indented comment lines continue the note.
  %% @covers apps/** packages/db/**
```

| Directive | Meaning |
| --- | --- |
| `%% @dive <node> <path>` | Clicking the node opens another diagram. A directory path means its `fathom.mmd`. |
| `%% @info <node> <markdown>` | Clicking the node opens a note. |
| `%% @title <text>` | The diagram's name in the breadcrumb trail. |
| `%% @covers <glob> ...` | The source files the diagram describes, used to flag it when they change. |

Diagrams sit beside the code they describe. A directory's diagram is its
`fathom.mmd`, the one at the repo root is the entry point, and extra diagrams
are named `<name>.fathom.mmd`.

## Packages

The packages are published under the `@fathom-fly` npm scope. The command
line tool they install is called `fathom`.

| Package | What it is |
| --- | --- |
| [`@fathom-fly/core`](packages/core) | Directive parser, path resolver, manifest, the `fathom check` CLI and a Vite plugin. No framework. |
| [`@fathom-fly/solid`](packages/solid) | `<Fathom>`, the SolidJS viewer: pan and zoom, dive and surface, notes, breadcrumbs. |
| [`@fathom-fly/element`](packages/element) | `<fathom-viewer>`, the same viewer as a custom element. |
| [`@fathom-fly/opencode`](packages/opencode) | OpenCode plugin: a skill for keeping diagrams current, a `fathom_check` tool and a `/fathom` command that shows the diagrams. |
| [`apps/website`](apps/website) | <https://fathom.fly>: the home page, and `/fathom/`, which shows this repo through its own diagrams. |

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

## Viewer controls

| Input | Action |
| --- | --- |
| Click a blue node with a down-arrow badge | Dive in |
| Click a green node with an `i` badge | Open its note |
| Grey nodes | Plain nodes, nothing to open |
| `Esc` or `Backspace` | Close the note, or surface one level |
| Mouse wheel, pinch | Zoom |
| Drag, two-finger scroll | Pan |
| `Tab`, `Enter` | Move between marked nodes, activate one |
| Arrows or `h` `j` `k` `l` | Pan (`Shift` for bigger steps) |
| `+` `-` `0` `1` | Zoom in, zoom out, fit, actual size |
| `?` | Show the key list |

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
browser tab beside the session and keeps them current as the agent edits. The
web UI does not load third-party plugin UI, so there open the viewer URL in an
ordinary browser tab.

## Not built yet

- Diagram diffs: showing what an update changed, between two git refs.
