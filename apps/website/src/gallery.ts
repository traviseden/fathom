import { REPO } from "./names.ts"

export interface Example {
  name: string
  /** What the example is, in a sentence or two, for the list. */
  summary: string
  /** One line for the bar above the diagram. */
  tagline: string
  /** The page, relative to the site's base URL. */
  href: string
  /** Its entry diagram, relative to the repo root that the site serves diagrams from. */
  root: string
  /** Where the subject itself lives. */
  source: { label: string; href: string }
  /** Whether the maintainers of the code have checked the diagrams. If not, the list says so. */
  reviewed: boolean
  /** Places worth jumping to: a label, and the node ids dived through to get there. */
  starts: { label: string; trail: string }[]
}

/** The diagrams on /examples/. To add one, see "Add an example" in the README. */
export const GALLERY = {
  sqlite: {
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
  },
  fathom: {
    name: "Fathom",
    summary: "This project, described by the diagrams that sit beside its code.",
    tagline: "This repository, described by its own diagrams. Click a marked node to dive in.",
    href: "fathom/",
    root: "fathom.mmd",
    source: { label: "GitHub", href: REPO },
    reviewed: true,
    starts: [
      { label: "The viewer", trail: "solid" },
      { label: "How deep links work", trail: "website/explore" },
    ],
  },
} as const satisfies Record<string, Example>
