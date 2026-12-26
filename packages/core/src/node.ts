import { execFile } from "node:child_process"
import { readdir, readFile } from "node:fs/promises"
import { join, matchesGlob, relative, sep } from "node:path"
import { promisify } from "node:util"
import { describeDiff, diffDiagram, isEmptyDiff, svgStructure, type ChangeStatus } from "./diff.ts"
import { buildManifest, type Inspection } from "./manifest.ts"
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

const git = async (root: string, ...args: string[]): Promise<string> => {
  const { stdout } = await promisify(execFile)("git", args, { cwd: root, maxBuffer: 64 * 1024 * 1024 })
  return stdout
}

/** The commit a ref names, or `undefined` when it names none. Safe to call with untrusted text. */
export async function resolveRef(root: string, ref: string): Promise<string | undefined> {
  // A ref that starts with a dash would be read as an option, and these characters never belong in one.
  if (!ref || ref.startsWith("-") || /[\s\0:?*[\\^~]|\.\.|@\{/.test(ref)) return undefined
  return git(root, "rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`).then(
    (out) => out.trim() || undefined,
    () => undefined,
  )
}

/** Refs worth comparing the working tree against: `HEAD`, and the main branch when HEAD is somewhere else. */
export async function diffBases(root: string): Promise<string[]> {
  const head = await resolveRef(root, "HEAD")
  if (!head) return []
  const bases = ["HEAD"]
  for (const branch of ["main", "master"]) {
    const commit = await resolveRef(root, branch)
    if (commit && commit !== head) bases.push(branch)
  }
  return bases
}

/** A diagram's source at a git ref, or `undefined` when it did not exist there. */
export async function readDiagramAt(root: string, ref: string, path: string): Promise<string | undefined> {
  const clean = normalize(path)
  if (clean === undefined || !isDiagramFile(clean) || !(await resolveRef(root, ref))) return undefined
  // The leading ./ makes the path relative to `root`, not to the top of the repository.
  return git(root, "show", "--end-of-options", `${ref}:./${clean}`).catch(() => undefined)
}

export interface TreeChanges {
  base: string
  /** Diagrams that differ between `base` and the working tree. */
  changed: Record<string, ChangeStatus>
  /** Diagrams from which a changed diagram can be reached by diving, changed ones included. */
  dirty: string[]
}

/** Which diagrams differ between a git ref and the working tree. */
export async function treeChanges(root: string, base = "HEAD"): Promise<TreeChanges | undefined> {
  if (!(await resolveRef(root, base))) return undefined
  const changed: Record<string, ChangeStatus> = {}
  const status = (await git(root, "diff", "--name-status", "--no-renames", "-z", "--relative", "--end-of-options", base, "--")).split("\0")
  for (let i = 0; i + 1 < status.length; i += 2) {
    const path = status[i + 1]!
    if (isDiagramFile(path)) changed[path] = status[i] === "A" ? "added" : status[i] === "D" ? "removed" : "modified"
  }
  for (const path of (await git(root, "ls-files", "--others", "--exclude-standard", "-z")).split("\0")) {
    if (path && isDiagramFile(path)) changed[path] = "added"
  }

  const { diagrams } = buildManifest(await readDiagrams(root))
  const dirty = new Set(Object.keys(changed).filter((path) => path in diagrams))
  // Walk up from each changed diagram to everything that dives into it.
  for (let grew = true; grew; ) {
    grew = false
    for (const [path, diagram] of Object.entries(diagrams)) {
      if (!dirty.has(path) && Object.values(diagram.dives).some((target) => dirty.has(target))) {
        dirty.add(path)
        grew = true
      }
    }
  }
  return { base, changed, dirty: [...dirty].sort() }
}

/** A readable account of every diagram change between a git ref and the working tree. */
export async function describeChanges(root: string, base = "HEAD"): Promise<string | undefined> {
  const changes = await treeChanges(root, base)
  if (!changes) return undefined
  const paths = Object.keys(changes.changed).sort()
  if (!paths.length) return `No diagram changes since ${base}.`
  const mermaid = await import("mermaid").then(
    (module) => module.default,
    () => undefined,
  )
  const lines: string[] = []
  for (const path of paths) {
    const status = changes.changed[path]!
    lines.push(`${path}: ${status}`)
    if (status !== "modified" || !mermaid) continue
    const [before, after] = await Promise.all([readDiagramAt(root, base, path), readFile(join(root, path), "utf8")])
    if (before === undefined) continue
    try {
      const [a, b] = await Promise.all([mermaid.render("fathom-diff-a", before), mermaid.render("fathom-diff-b", after)])
      const diff = diffDiagram(
        { structure: svgStructure(a.svg), parsed: parseDiagram(before) },
        { structure: svgStructure(b.svg), parsed: parseDiagram(after) },
      )
      const detail = isEmptyDiff(diff) ? ["(comments, @covers or layout only)"] : describeDiff(diff)
      lines.push(...detail.map((line) => `  ${line}`))
    } catch {
      lines.push("  (one version does not render, so the change cannot be listed)")
    }
  }
  const count = paths.length
  lines.push(`${count} diagram${count === 1 ? "" : "s"} changed since ${base}`)
  return lines.join("\n")
}
