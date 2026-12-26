import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { Plugin, Skill } from "@opencode/plugin"
import { findDiagrams } from "@fathom-fly/core/node"
import { runCheck } from "./check.ts"
import { Fathom } from "./rpc.ts"
import { startViewerServer, type ViewerServer } from "./viewer-server.ts"

const SKILL_PATH = fileURLToPath(new URL("../skills/fathom/SKILL.md", import.meta.url))
const VIEWER_ASSETS = fileURLToPath(new URL("../viewer", import.meta.url))

export default Plugin.define({
  id: "fathom",
  async setup(ctx) {
    const directory = ctx.location.directory
    let viewer: Promise<ViewerServer> | undefined

    // The skill ships inside the plugin, so installing the plugin is the only step.
    const skill = (await readFile(SKILL_PATH, "utf8")).replace(/^---\n[\s\S]*?\n---\n/, "")
    await ctx.skill.transform((editor) => {
      editor.add({
        id: Skill.ID.make("fathom"),
        name: Skill.Name.make("Fathom"),
        description:
          "Read and update the project's Fathom diagrams: nested Mermaid files (fathom.mmd, *.fathom.mmd) that sit beside the code they describe. Use when a change adds, removes, renames or rewires a component, route, table, state or dependency, when asked how the system fits together, or when asked to diagram part of the codebase.",
        path: Skill.Info.fields.path.make(SKILL_PATH),
        content: skill,
      })
    })

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "fathom_check",
        description:
          "Validate the project's Fathom diagrams. Reports Mermaid syntax errors, @dive targets that do not exist, @dive and @info node ids that are not in their diagram, and diagrams nothing dives into. With changed: true, also lists diagrams whose @covers globs match files changed since the last commit while the diagram itself was not updated, and lists what changed in the diagrams since then: nodes, edges, notes and dives added, removed or changed. Run it after editing any fathom.mmd file, and with changed: true before finishing a task that changed code.",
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

    await ctx.rpc.register(Fathom, {
      viewer: async () => {
        // The port opens on first use, not at startup.
        viewer ??= startViewerServer({ directory, assets: VIEWER_ASSETS })
        viewer.catch(() => (viewer = undefined))
        const [{ url }, diagrams] = await Promise.all([viewer, findDiagrams(directory)])
        return { url, diagrams: diagrams.length }
      },
      check: async (input) => runCheck(directory, { changed: (input as { changed?: boolean }).changed === true }),
    })

    return () => {
      void viewer?.then((server) => server.close()).catch(() => {})
    }
  },
})
