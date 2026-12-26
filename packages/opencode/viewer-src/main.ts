import "@fathom-fly/element"
import { fetchLoader, type FathomDiff } from "@fathom-fly/solid"

const viewer = document.querySelector("fathom-viewer")!
const readHash = () => location.hash.slice(1).split("/").filter(Boolean).map(decodeURIComponent)

// A new loader drops the viewer's cache, so diagrams the agent just edited show up.
const reload = () => (viewer.load = fetchLoader(new URL("./diagrams/", location.href)))
reload()
viewer.trail = readHash()

// Keep the position in the hash, so a reload of the page comes back to the same depth.
viewer.addEventListener("fathom-navigate", (event) => {
  const { ids } = (event as CustomEvent<{ ids: string[] }>).detail
  const hash = ids.map(encodeURIComponent).join("/")
  if (hash !== location.hash.slice(1)) history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search)
})

// What changed since a git ref, by default the last commit. The viewer redraws for a new `diff`
// object, so it gets one only when the server's answer differs from the last.
let base = "HEAD"
let answer = ""
const compare = async () => {
  const response = await fetch(`./changes?base=${encodeURIComponent(base)}`).catch(() => undefined)
  const text = response?.ok ? await response.text() : ""
  if (text === answer) return
  answer = text
  if (!text) return void (viewer.diff = undefined)
  const changes = JSON.parse(text) as { base: string; changed: FathomDiff["changed"]; dirty: string[]; bases: string[] }
  viewer.diff = {
    ...changes,
    loadBase: async (path) => {
      const before = await fetch(`./before?base=${encodeURIComponent(changes.base)}&path=${encodeURIComponent(path)}`)
      return before.ok ? before.text() : undefined
    },
    onBase: (next) => {
      base = next
      void compare()
    },
  }
}

// The agent edits diagrams while this page is open. Ask again every few seconds: a diagram whose
// source did not change is left exactly as it is, zoom and open note included.
const refresh = () => {
  if (document.visibilityState !== "visible") return
  reload()
  void compare()
}
void compare()
setInterval(refresh, 3000)
document.addEventListener("visibilitychange", refresh)

// The OpenCode command opens this page with ?theme=dark or ?theme=light, to match the app.
const theme = new URLSearchParams(location.search).get("theme")
if (theme === "light" || theme === "dark") viewer.setAttribute("theme", theme)
