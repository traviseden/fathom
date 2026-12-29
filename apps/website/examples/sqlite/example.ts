import type { Example } from "../../src/gallery.ts"

export default {
  name: "SQLite",
  summary:
    "How the database engine works, from the C API to the bytes in the file. Follow an SQL statement down through the compiler, the virtual machine, the b-tree and the pager. Notes link to the source they describe.",
  tagline: "SQLite 3.56.0, from the C API to the bytes in the file.",
  href: "examples/sqlite/",
  root: "apps/website/examples/sqlite/fathom.mmd",
  source: { label: "SQLite source", href: "https://github.com/sqlite/sqlite/tree/932afe8238" },
  reviewed: false,
  starts: [
    { label: "How the query planner picks a plan", trail: "compiler/planner" },
    { label: "The bytecode of a simple SELECT", trail: "vdbe/program" },
    { label: "What happens at COMMIT", trail: "pager/journal" },
    { label: "How WAL lets readers and a writer overlap", trail: "pager/wal" },
    { label: "What is inside a database page", trail: "file/table" },
  ],
} satisfies Example
