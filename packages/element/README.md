# @fathom-fly/element

`<fathom-viewer>`, the [Fathom](https://fathom.fly) diagram viewer as a custom
element, for any page or framework. Fathom diagrams are Mermaid files where a
node can open another diagram or a note.

```html
<script type="module" src="https://unpkg.com/@fathom-fly/element"></script>

<fathom-viewer src="/diagrams/" style="height: 480px"></fathom-viewer>
```

```sh
npm install @fathom-fly/element
```

```js
import "@fathom-fly/element"
```

| Attribute | Meaning |
| --- | --- |
| `src` | Base URL the diagrams are fetched from. |
| `root` | Entry diagram. Defaults to `fathom.mmd`. |
| `theme` | `light`, `dark` or `auto`. |
| `wheel` | `auto`, `zoom` or `pan`. |

Properties: `load` (a function from path to Mermaid source, instead of `src`),
`trail` (the node ids dived through) and `diff`. A `fathom-navigate` event
reports every move.

Full documentation and a live demo: <https://fathom.fly>. Source: <https://github.com/traviseden/fathom>. MIT licensed.
