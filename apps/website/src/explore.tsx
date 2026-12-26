import { Fathom, fetchLoader } from "@fathom-fly/solid"
import { render } from "@solidjs/web"
import { createSignal, onSettled } from "solid-js"
import "./site.css"

const readHash = () => location.hash.slice(1).split("/").filter(Boolean).map(decodeURIComponent)
const load = fetchLoader(`${import.meta.env.BASE_URL}_fathom/`)

function Explore() {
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
        <a class="wordmark" href={import.meta.env.BASE_URL}>
          fathom
        </a>
        <p>This repository, described by its own diagrams. Click a marked node to dive in.</p>
      </header>
      <main class="explore-stage">
        <Fathom
          load={load}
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

render(() => <Explore />, document.getElementById("app")!)
