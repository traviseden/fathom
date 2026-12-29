import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { Plugin, Skill } from "@opencode/plugin"
import { findDiagrams } from "@fathom-fly/core/node"
import { diffQuery, runCheck, runDiff, type DiffInput } from "./check.ts"
import { Fathom } from "./rpc.ts"
import { startViewerServer, type ViewerServer } from "./viewer-server.ts"

const SKILL_PATH = fileURLToPath(new URL("../skills/fathom/SKILL.md", import.meta.url))
const REVIEW_SKILL_PATH = fileURLToPath(new URL("../skills/fathom-review/SKILL.md", import.meta.url))
const VIEWER_ASSETS = fileURLToPath(new URL("../viewer", import.meta.url))

export default Plugin.define({
  id: "fathom",
  async setup(ctx) {
    const directory = ctx.location.directory
    let viewer: Promise<ViewerServer> | undefined
    // The port opens on first use, not at startup.
    const startViewer = () => {
      viewer ??= startViewerServer({ directory, assets: VIEWER_ASSETS })
      viewer.catch(() => (viewer = undefined))
      return viewer
    }

    // The skill ships inside the plugin, so installing the plugin is the only step.
    const body = async (path: string) => (await readFile(path, "utf8")).replace(/^---\n[\s\S]*?\n---\n/, "")
    const [skill, review] = await Promise.all([body(SKILL_PATH), body(REVIEW_SKILL_PATH)])
    await ctx.skill.transform((editor) => {
      editor.add({
        id: Skill.ID.make("fathom"),
        name: Skill.Name.make("Fathom"),
        description:
          "Read and update the project's Fathom diagrams: nested Mermaid files (fathom.mmd, *.fathom.mmd) that sit beside the code they describe. Use when a change adds, removes, renames or rewires a component, route, table, state or dependency, when asked how the system fits together, or when asked to diagram part of the codebase.",
        path: Skill.Info.fields.path.make(SKILL_PATH),
        content: skill,
      })
      editor.add({
        id: Skill.ID.make("fathom-review"),
        name: Skill.Name.make("Fathom review"),
        description:
          "Review what a commit, a range of commits, a branch or a pull request changed in the project's structure, using its Fathom diagrams. Use when asked what changed in a commit or since one, to review or summarize a branch or pull request, to fetch a branch and look through its changes, or to show a diagram diff from the project's history.",
        path: Skill.Info.fields.path.make(REVIEW_SKILL_PATH),
        content: review,
      })
    })

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "fathom_check",
        description:
          "Validate the project's Fathom diagrams. Reports Mermaid syntax errors, @dive targets that do not exist, @dive and @info node ids that are not in their diagram, nodes with both, and diagrams nothing dives into. With changed: true, also lists diagrams whose @covers globs match files changed since the last commit while the diagram itself was not updated, and lists what changed in the diagrams since then: nodes, edges, notes and dives added, removed or changed. Run it after editing any fathom.mmd file, and with changed: true before finishing a task that changed code.",
        input: {
          type: "object",
          properties: {
            changed: { type: "boolean", description: "Also report diagrams that cover changed files but were not updated." },
          },
          additionalProperties: false,
        },
        execute: async (input) => {
          const { report } = await runCheck(directory, { changed: (input as { changed?: boolean }).changed === true })
          return { content: report }
        },
      })
    })

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "fathom_diff",
        description:
          "List what changed in the project's Fathom diagrams between two versions in git: nodes, edges, notes and dives added, removed or changed, per diagram. Reads from git and never touches the working tree, so a branch only needs fetching, not checking out. With no input: uncommitted changes. commit: one commit against its parent. base: everything since that ref, uncommitted changes included. base and head: from one ref to another. fork: true with base and head: what branch head changed since it left base, which is the comparison for reviewing a branch or pull request. Also returns a link that opens the diagram viewer on the same comparison, with the changes colored.",
        input: {
          type: "object",
          properties: {
            commit: { type: "string", description: "A single commit to look at, such as a hash or HEAD~1. Overrides base and head." },
            base: { type: "string", description: "The earlier side: a branch, tag or commit. Defaults to HEAD." },
            head: { type: "string", description: "The later side: a branch, tag or commit. Defaults to the working tree." },
            fork: { type: "boolean", description: "Compare from the commit where head left base, not from base as it is now." },
          },
          additionalProperties: false,
        },
        execute: async (input) => {
          const request = input as DiffInput
          const { ok, report } = await runDiff(directory, request)
          if (!ok) return { content: report }
          // The link is a convenience: the report stands without it.
          const url = await startViewer().then(
            (server) => server.url,
            () => undefined,
          )
          const query = diffQuery(request)
          return { content: url ? `${report}\n\nViewer: ${url}${query ? `?${query}` : ""}` : report }
        },
      })
    })

    await ctx.rpc.register(Fathom, {
      viewer: async () => {
        const [{ url }, diagrams] = await Promise.all([startViewer(), findDiagrams(directory)])
        return { url, diagrams: diagrams.length }
      },
      check: async (input) => runCheck(directory, { changed: (input as { changed?: boolean }).changed === true }),
    })

    return () => {
      void viewer?.then((server) => server.close()).catch(() => {})
    }
  },
})
