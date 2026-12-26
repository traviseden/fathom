# @fathom-fly/core

The framework-free part of [Fathom](https://fathom.fly): the directive parser,
path resolver, checker, differ, the `fathom` command and a Vite plugin.

Fathom is diagrams you can dive into: a node opens the diagram behind it, so
you start with the big picture and go as deep as you need. It suits software,
and anything else you can draw as boxes and arrows. The diagrams are plain
Mermaid files with a few comments.

```sh
npm install -D @fathom-fly/core
npx fathom check            # validate every fathom.mmd and *.fathom.mmd under the current directory
npx fathom check --changed  # also flag diagrams whose code changed without them
npx fathom diff             # what uncommitted work changed in the diagrams
npx fathom diff --commit HEAD~1
npx fathom diff --base main --head feature --fork
npx fathom log              # commits that changed a diagram
```

```ts
import { parseDiagram, resolveTarget, buildManifest, checkManifest } from "@fathom-fly/core"

const { title, dives, infos } = parseDiagram(source)
```

- `@fathom-fly/core`: parsing, path resolution, manifest, checks and `diffDiagram`. Runs in a browser.
- `@fathom-fly/core/node`: finding diagrams on disk, reading them from git, `treeChanges`, `describeChanges`.
- `@fathom-fly/core/vite`: `fathomDiagrams({ root })` serves each diagram as its own file under `/_fathom/`.

Needs Node 22 or newer.

Full documentation and a live demo: <https://fathom.fly>. Source: <https://github.com/traviseden/fathom>. MIT licensed.
