import type { Example } from "../../src/gallery.ts"

export default {
  name: "nginx",
  summary:
    "How a web server handles many connections with a few processes. Follow a request from the event loop through the phases, out to an upstream server and back through the filters and the cache. Notes link to the source they describe.",
  tagline: "nginx 1.31.12, from one config file to many connections at once.",
  href: "examples/nginx/",
  root: "apps/website/examples/nginx/fathom.mmd",
  source: { label: "nginx source", href: "https://github.com/nginx/nginx/tree/410864a114" },
  reviewed: false,
  starts: [
    { label: "Which location handles a request", trail: "http/location" },
    { label: "The phases a request goes through", trail: "http/phases" },
    { label: "What a reload does", trail: "master/reload" },
    { label: "One proxied request, step by step", trail: "upstream/exchange" },
    { label: "How the cache decides", trail: "cache" },
  ],
} satisfies Example
