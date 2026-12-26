import { Fathom, fetchLoader, type FathomDiff, type FathomProps } from "@fathom-fly/solid"
import { render } from "@solidjs/web"
import { createSignal, Show } from "solid-js"

type Loader = FathomProps["load"]
const THEMES = ["light", "dark", "auto"] as const
const WHEELS = ["auto", "zoom", "pan"] as const
const oneOf = <T extends string>(values: readonly T[], value: string | null): T | undefined =>
  values.find((candidate) => candidate === value)

/**
 * `<fathom-viewer src="/diagrams/" root="fathom.mmd" theme="auto" wheel="auto">`
 *
 * `src` is the base URL the diagrams are fetched from. For anything else, set
 * the `load` property to a function from path to Mermaid source. The `trail`
 * property holds the node ids dived through, and a `fathom-navigate` event
 * reports every change. Set the `diff` property to show what changed since an
 * earlier version.
 */
export class FathomViewer extends HTMLElement {
  static observedAttributes = ["src", "root", "theme", "wheel"]

  #dispose: (() => void) | undefined
  #attributes = createSignal<Record<string, string | null>>({})
  #load = createSignal<{ fn: Loader } | undefined>(undefined)
  #trail = createSignal<string[] | undefined>(undefined)
  #diff = createSignal<FathomDiff | undefined>(undefined)
  #current: string[] = []

  get diff(): FathomDiff | undefined {
    return this.#diff[0]()
  }
  set diff(diff: FathomDiff | undefined) {
    // As a function, because a plain value could itself be taken for an updater.
    this.#diff[1](() => diff)
  }

  get load(): Loader | undefined {
    return this.#load[0]()?.fn
  }
  set load(fn: Loader | undefined) {
    // Wrapped, because a bare function would be taken for a signal updater.
    this.#load[1](fn ? { fn } : undefined)
  }

  get trail(): string[] {
    return [...this.#current]
  }
  set trail(ids: string[]) {
    this.#trail[1]([...ids])
  }

  attributeChangedCallback(name: string, _old: string | null, value: string | null) {
    this.#attributes[1]((current) => ({ ...current, [name]: value }))
  }

  connectedCallback() {
    const shadow = this.shadowRoot ?? this.attachShadow({ mode: "open" })
    if (!shadow.adoptedStyleSheets.length) {
      const host = new CSSStyleSheet()
      host.replaceSync(":host { display: block; height: 480px; } :host([hidden]) { display: none; }")
      shadow.adoptedStyleSheets = [host]
    }
    const [attributes] = this.#attributes
    const [custom] = this.#load
    const [trail] = this.#trail
    const [diff] = this.#diff
    const loader = () => {
      const src = attributes().src
      return custom()?.fn ?? (src != null ? fetchLoader(src) : undefined)
    }
    this.#dispose = render(
      () => (
        // Not keyed: a new loader must reach the same viewer, which then refreshes in place.
        <Show when={loader()}>
          {(load) => (
            <Fathom
              load={load()}
              root={attributes().root ?? undefined}
              trail={trail()}
              diff={diff()}
              theme={oneOf(THEMES, attributes().theme ?? null)}
              wheel={oneOf(WHEELS, attributes().wheel ?? null)}
              onNavigate={(detail) => {
                this.#current = detail.ids
                this.dispatchEvent(new CustomEvent("fathom-navigate", { detail, bubbles: true, composed: true }))
              }}
            />
          )}
        </Show>
      ),
      shadow,
    )
  }

  disconnectedCallback() {
    this.#dispose?.()
    this.#dispose = undefined
  }
}

if (!customElements.get("fathom-viewer")) customElements.define("fathom-viewer", FathomViewer)

declare global {
  interface HTMLElementTagNameMap {
    "fathom-viewer": FathomViewer
  }
}
