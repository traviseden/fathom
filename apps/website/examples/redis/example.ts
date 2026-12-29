import type { Example } from "../../src/gallery.ts"

export default {
  name: "Redis",
  summary:
    "How an in-memory data store works. Follow one command from the socket to its reply, then see how keys and values are stored, what reaches the disk, and how replicas, Cluster and Sentinel keep the data available. Notes link to the source they describe.",
  tagline: "Redis, from the unstable branch: one command, the data in memory, and the copies of it.",
  href: "examples/redis/",
  root: "apps/website/examples/redis/fathom.mmd",
  source: { label: "Redis source", href: "https://github.com/redis/redis/tree/3e14ddad96" },
  reviewed: false,
  starts: [
    { label: "What happens to one command", trail: "command" },
    { label: "Why Redis is mostly single threaded", trail: "command/events/threads" },
    { label: "How a sorted set is stored", trail: "types/zset" },
    { label: "What survives a crash", trail: "persist" },
    { label: "How a replica catches up", trail: "repl" },
  ],
} satisfies Example
