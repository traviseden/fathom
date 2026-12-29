import type { Example } from "../../src/gallery.ts"

export default {
  name: "Git",
  summary:
    "How Git stores history and what its commands do to it. Follow a commit from the index to the object database and the branch, then see how merge, rebase, fetch and maintenance work on the same objects. Notes link to the source they describe.",
  tagline: "Git 2.98, from the index to packfiles, merges and fetches.",
  href: "examples/git/",
  root: "apps/website/examples/git/fathom.mmd",
  source: { label: "Git source", href: "https://github.com/git/git/tree/b8df996a24" },
  reviewed: false,
  starts: [
    { label: "What a commit is made of", trail: "objects" },
    { label: "What happens when you commit", trail: "commit" },
    { label: "How merge works", trail: "merge/ort" },
    { label: "How fetch decides what to send", trail: "transport/fetch/up" },
    { label: "How git status avoids reading every file", trail: "index/stat_data" },
    { label: "How packs store objects as deltas", trail: "odb/packed/delta" },
  ],
} satisfies Example
