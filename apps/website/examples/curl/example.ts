import type { Example } from "../../src/gallery.ts"

export default {
  name: "curl",
  summary:
    "Follow a transfer from the command line and the libcurl API to bytes on the wire. See how curl finds or builds a connection, races addresses and HTTP versions, checks certificates, and decides what to do after a response. FTP, SMTP, SSH and WebSocket are covered as well.",
  tagline: "How curl and libcurl 8.25.0-DEV move data, as nested diagrams.",
  href: "examples/curl/",
  root: "apps/website/examples/curl/fathom.mmd",
  source: { label: "curl source", href: "https://github.com/curl/curl/tree/460c958455" },
  reviewed: false,
  starts: [
    { label: "What happens in one transfer?", trail: "transfer" },
    { label: "How is a connection built from filters?", trail: "filters/connectdata" },
    { label: "Which states does a transfer go through?", trail: "transfer/multi" },
    { label: "How does curl race IPv4, IPv6 and HTTP/3?", trail: "filters/connectdata/versions" },
    { label: "When is a connection reused?", trail: "conn/match" },
  ],
} satisfies Example
