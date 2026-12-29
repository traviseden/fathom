import type { Example } from "../../src/gallery.ts"

export default {
  name: "Node.js",
  summary:
    "What happens when you run a script, from startup and module loading through the C++ bindings to the event loop in libuv. Follow a file read, a socket and an HTTP request all the way down and back, then look at streams, worker threads, child processes and errors. Notes link to the source they describe.",
  tagline: "Node.js 28.0.0-pre, from running a script to the event loop and back.",
  href: "examples/node/",
  root: "apps/website/examples/node/fathom.mmd",
  source: { label: "Node.js source", href: "https://github.com/nodejs/node/tree/56d3b8863d" },
  reviewed: false,
  starts: [
    { label: "What runs before your first line", trail: "startup" },
    { label: "The order of nextTick, promises, timers and I/O", trail: "loop/ticks" },
    { label: "What require() does", trail: "modules/cjs" },
    { label: "How a file read leaves JavaScript and comes back", trail: "files/callback" },
    { label: "How backpressure slows down a fast source", trail: "streams/flowing" },
  ],
} satisfies Example
