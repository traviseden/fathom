import { render } from "@solidjs/web"
import { For, Show } from "solid-js"
import { GALLERY, type Example } from "./gallery.ts"
import { REPO } from "./names.ts"
import "./site.css"

const base = import.meta.env.BASE_URL
const examples: Example[] = Object.values(GALLERY)

function Examples() {
  return (
    <>
      <header class="bar">
        <a class="wordmark" href={base}>
          fathom
        </a>
        <nav aria-label="Site">
          <a href={base}>Home</a>
          <a href={`${base}examples/`} aria-current="page">
            Examples
          </a>
          <a href={REPO}>GitHub</a>
        </nav>
      </header>
      <main>
        <section class="page-head">
          <h1>Examples</h1>
          <p class="lede">Real projects, mapped as nested diagrams. Start at the top, or jump to a part.</p>
        </section>
        <For each={examples}>
          {(example) => (
            <section class="example" aria-labelledby={`${example.name}-title`}>
              <div>
                <h2 id={`${example.name}-title`}>
                  <a href={base + example.href}>{example.name}</a>
                </h2>
                <p>{example.summary}</p>
                <Show when={!example.reviewed}>
                  <p>
                    <strong>Status:</strong> These diagrams have not been reviewed by the maintainers of the code they model.
                  </p>
                </Show>
                <p>
                  <a class="cta" href={base + example.href}>
                    Open the diagrams
                  </a>
                </p>
              </div>
              <div>
                <h3>Jump to</h3>
                <ul>
                  <For each={example.starts}>
                    {(start) => (
                      <li>
                        <a href={`${base}${example.href}#${start.trail}`}>{start.label}</a>
                      </li>
                    )}
                  </For>
                </ul>
              </div>
            </section>
          )}
        </For>
      </main>
      <footer>
        <p>
          The diagrams are plain Mermaid files. Read them on{" "}
          <a href={`${REPO}/tree/main/apps/website/examples`}>GitHub</a>.
        </p>
      </footer>
    </>
  )
}

render(() => <Examples />, document.getElementById("app")!)
