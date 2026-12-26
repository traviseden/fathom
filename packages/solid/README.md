# @fathom-fly/solid

`<Fathom>`, the SolidJS viewer for [Fathom](https://fathom.fly) diagrams: pan
and zoom, dive and surface, breadcrumbs, keyboard controls, and a diff view.

Fathom is diagrams you can dive into: a node opens the diagram behind it, so
you start with the big picture and go as deep as you need. It suits software,
and anything else you can draw as boxes and arrows. The diagrams are plain
Mermaid files with a few comments.

```sh
npm install @fathom-fly/solid solid-js @solidjs/web
```

```tsx
import { Fathom, fetchLoader } from "@fathom-fly/solid"

// Fetches /diagrams/fathom.mmd first, then each diagram as the reader dives into it.
<Fathom load={fetchLoader("/diagrams/")} />
```

| Prop | Meaning |
| --- | --- |
| `load` | `(path) => source`. Called once per diagram. Pass a new function to reload in place. |
| `root` | Entry diagram. Defaults to `fathom.mmd`. |
| `trail`, `onNavigate` | The node ids dived through, to set and to follow. |
| `theme` | `light`, `dark` or `auto`. |
| `wheel` | `auto`, `zoom` or `pan`. |
| `diff` | Which diagrams changed since an earlier version and how to load it, to color what changed. |

Needs Solid 2. Mermaid is loaded with a dynamic import on first render.

Full documentation and a live demo: <https://fathom.fly>. Source: <https://github.com/traviseden/fathom>. MIT licensed.
