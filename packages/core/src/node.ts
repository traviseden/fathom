import { execFile } from "node:child_process"
import { readdir, readFile } from "node:fs/promises"
import { join, matchesGlob, relative, sep } from "node:path"
import { promisify } from "node:util"
import type { Inspection } from "./manifest.ts"
import { parseDiagram } from "./parse.ts"
import { dirname, isDiagramFile, normalize } from "./path.ts"

const SKIP = new Set(["node_modules", "dist", "build", "out", "coverage", "target", "vendor"])

/** Finds every `fathom.mmd` and `*.fathom.mmd` under `root`, as sorted root-relative posix paths. */
export async function findDiagrams(root: string): Promise<string[]> {
  const found: string[] = []
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
    await Promise.all(
      entries.map(async (entry) => {
        if (entry.isDirectory()) {
          if (!entry.name.startsWith(".") && !SKIP.has(entry.name)) await walk(join(dir, entry.name))
        } else if (entry.isFile() && isDiagramFile(entry.name)) {
          found.push(relative(root, join(dir, entry.name)).split(sep).join("/"))
        }
      }),
    )
  }
  await walk(root)
  return found.sort()
}

/** Reads every diagram under `root`, keyed by root-relative path. */
export async function readDiagrams(root: string): Promise<Record<string, string>> {
  const paths = await findDiagrams(root)
  const sources = await Promise.all(paths.map((path) => readFile(join(root, path), "utf8")))
  return Object.fromEntries(paths.map((path, index) => [path, sources[index]!]))
}

/** Files changed in the working tree relative to `HEAD`, including untracked ones. */
export async function changedFiles(root: string): Promise<string[]> {
  const git = async (...args: string[]) => {
    const { stdout } = await promisify(execFile)("git", args, { cwd: root, maxBuffer: 64 * 1024 * 1024 })
    return stdout.split("\0").filter(Boolean)
  }
  const hasHead = await git("rev-parse", "--verify", "HEAD").then(
    () => true,
    () => false,
  )
  const tracked = hasHead ? await git("diff", "--name-only", "-z", "--relative", "HEAD") : []
  const untracked = await git("ls-files", "--others", "--exclude-standard", "-z")
  return [...new Set([...tracked, ...untracked])].sort()
}

export interface Stale {
  /** Diagram that covers changed files but was not itself changed. */
  path: string
  /** The changed files it covers. */
  files: string[]
}

/**
 * Diagrams whose `@covers` globs match a changed file while the diagram is
 * unchanged. Globs are relative to the diagram's directory.
 */
export function staleDiagrams(sources: Record<string, string>, changed: string[]): Stale[] {
  const changedSet = new Set(changed)
  const stale: Stale[] = []
  for (const path of Object.keys(sources).sort()) {
    if (changedSet.has(path)) continue
    const globs = parseDiagram(sources[path]!)
      .covers.map((glob) => normalize(`${dirname(path)}/${glob}`))
      .filter((glob) => glob !== undefined)
    const files = changed.filter((file) => !isDiagramFile(file) && globs.some((glob) => matchesGlob(file, glob)))
    if (files.length) stale.push({ path, files })
  }
  return stale
}

const decode = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" })[name]!)

/** Node, subgraph and participant ids in a Mermaid-rendered SVG. */
export function svgNodeIds(svg: string): string[] {
  const ids = new Set<string>()
  for (const match of svg.matchAll(/<g\b[^>]*\bclass="(?:node|cluster|participant)\b[^"]*"[^>]*>/g)) {
    const id = /\bdata-id="([^"]*)"/.exec(match[0])?.[1]
    if (id !== undefined) ids.add(decode(id))
  }
  return [...ids]
}

/**
 * Parses each diagram with Mermaid itself: syntax errors, and the exact node
 * ids it drew. Returns `undefined` when `mermaid` is not installed.
 */
export async function inspectDiagrams(sources: Record<string, string>): Promise<Record<string, Inspection> | undefined> {
  const mermaid = await import("mermaid").then(
    (module) => module.default,
    () => undefined,
  )
  if (!mermaid) return undefined
  const entries = await Promise.all(
    Object.entries(sources).map(async ([path, source]): Promise<[string, Inspection]> => {
      try {
        const { svg } = await mermaid.render("fathom-check", source)
        return [path, { nodes: svgNodeIds(svg) }]
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error)
        const line = /\bline (\d+)/.exec(text)?.[1]
        const message = text.split("\n")[0]!.replace(/^Error at line \d+, column \d+: /, "")
        return [path, { error: { message, ...(line !== undefined && { line: Number(line) }) } }]
      }
    }),
  )
  return Object.fromEntries(entries)
}
