import type { Example } from "../../src/gallery.ts"

export default {
  name: "React",
  summary:
    "How a state change becomes a change on the page: hooks, scheduling, rendering and committing. Then Suspense, transitions, events and forms, server rendering, Server Components and the compiler. Notes link to the source they describe.",
  tagline: "React 19.3.0, from setState to the DOM, and from the server to the browser.",
  href: "examples/react/",
  root: "apps/website/examples/react/fathom.mmd",
  source: { label: "React source", href: "https://github.com/react/react/tree/599f5cd016" },
  reviewed: false,
  starts: [
    { label: "What setState does", trail: "app" },
    { label: "How keys match children", trail: "render/match" },
    { label: "When effects run", trail: "commit/passive" },
    { label: "How Suspense waits for data", trail: "suspense" },
    { label: "How a server component reaches the browser", trail: "flight/rows" },
  ],
} satisfies Example
