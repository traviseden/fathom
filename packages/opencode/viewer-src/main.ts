import "@fathom-fly/element"
import { fetchLoader } from "@fathom-fly/solid"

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

// The agent edits diagrams while this page is open. Ask again every few seconds: a diagram whose
// source did not change is left exactly as it is, zoom and open note included.
setInterval(() => {
  if (document.visibilityState === "visible") reload()
}, 3000)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") reload()
})

// The OpenCode command opens this page with ?theme=dark or ?theme=light, to match the app.
const theme = new URLSearchParams(location.search).get("theme")
if (theme === "light" || theme === "dark") viewer.setAttribute("theme", theme)
