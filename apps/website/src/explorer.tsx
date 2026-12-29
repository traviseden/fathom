import { Fathom, fetchLoader } from "@fathom-fly/solid"
import { render } from "@solidjs/web"
import { createSignal, onSettled } from "solid-js"
import type { Example } from "./gallery.ts"
import "./site.css"

const readHash = () => location.hash.slice(1).split("/").filter(Boolean).map(decodeURIComponent)
const base = import.meta.env.BASE_URL
const load = fetchLoader(`${base}_fathom/`)

function Explorer(props: { example: Example }) {
  // The trail of node ids lives in the URL hash, so any depth can be linked to.
  const [trail, setTrail] = createSignal(readHash())

  onSettled(() => {
    const onHash = () => setTrail(readHash())
    // Back and forward between entries written with pushState fire popstate.
    window.addEventListener("hashchange", onHash)
    window.addEventListener("popstate", onHash)
    return () => {
      window.removeEventListener("hashchange", onHash)
      window.removeEventListener("popstate", onHash)
    }
  })

  return (
    <>
      <header class="bar">
        <a class="wordmark" href={base}>
          fathom
        </a>
        <p>{props.example.tagline}</p>
        <nav aria-label="Site">
          <a href={`${base}examples/`}>Examples</a>
          <a href={props.example.source.href}>{props.example.source.label}</a>
        </nav>
      </header>
      <main class="explore-stage">
        <Fathom
          load={load}
          root={props.example.root}
          trail={trail()}
          onNavigate={({ ids }) => {
            const hash = ids.map(encodeURIComponent).join("/")
            if (hash !== location.hash.slice(1)) history.pushState(null, "", hash ? `#${hash}` : location.pathname + location.search)
          }}
        />
      </main>
    </>
  )
}

/** Fills the page with one set of diagrams. */
export function mountExplorer(example: Example): void {
  render(() => <Explorer example={example} />, document.getElementById("app")!)
}
