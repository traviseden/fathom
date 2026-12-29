import curl from "../examples/curl/example.ts"
import git from "../examples/git/example.ts"
import godot from "../examples/godot/example.ts"
import kubernetes from "../examples/kubernetes/example.ts"
import nginx from "../examples/nginx/example.ts"
import node from "../examples/node/example.ts"
import react from "../examples/react/example.ts"
import redis from "../examples/redis/example.ts"
import sqlite from "../examples/sqlite/example.ts"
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
  sqlite,
  git,
  redis,
  nginx,
  curl,
  node,
  react,
  kubernetes,
  godot,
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
