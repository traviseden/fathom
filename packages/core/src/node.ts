import { execFile } from "node:child_process"
import { lstat, readdir, readFile } from "node:fs/promises"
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
  // A leading dash would be read as an option and a leading ^ as an exclusion. A colon names a
  // file, two dots a range, a brace a search. `main~2` and `v1^` are fine.
  if (!ref || /^[-^]/.test(ref) || /[\s\0:?*[\\{]|\.\./.test(ref)) return undefined
  return git(root, "rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`).then(
    (out) => out.trim() || undefined,
    () => undefined,
  )
}

/** Git's name for a tree with nothing in it: what the first commit of a repository is compared with. */
export const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"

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

/** What to compare, as a person or an agent would say it. */
export interface CompareRequest {
  /** The earlier side. Defaults to `HEAD`. */
  base?: string
  /** The later side. Defaults to the working tree, uncommitted changes included. */
  head?: string
  /** One commit on its own: what it changed relative to its parent. Overrides `base` and `head`. */
  commit?: string
  /**
   * Compare from where `head` forked off `base`, not from `base` itself. This is what a branch
   * changed, leaving out what happened on `base` since.
   */
  fork?: boolean
}

/** Two resolved sides. */
export interface Comparison {
  /** The earlier side: a commit, or `EMPTY_TREE`. */
  base: string
  /** The later side: a commit, or absent for the working tree. */
  head?: string
  /** The comparison in words, such as `since HEAD` or `in a1b2c3d` or `from main to feature`. */
  label: string
}

const short = (root: string, commit: string) => git(root, "rev-parse", "--short", commit).then((out) => out.trim())

/** Resolves a request to commits, or `undefined` when a ref in it names nothing. */
export async function resolveComparison(root: string, request: CompareRequest = {}): Promise<Comparison | undefined> {
  if (request.commit !== undefined) {
    const head = await resolveRef(root, request.commit)
    if (!head) return undefined
    // The first parent, so a merge shows what it brought into the branch it was merged into.
    const parent = await resolveRef(root, `${head}^`)
    return { base: parent ?? EMPTY_TREE, head, label: `in ${await short(root, head)}` }
  }
  const baseName = request.base || "HEAD"
  let base = await resolveRef(root, baseName)
  const head = request.head ? await resolveRef(root, request.head) : undefined
  if (!base || (request.head && !head)) return undefined
  if (request.fork) {
    const fork = await git(root, "merge-base", base, head ?? "HEAD").then(
      (out) => out.trim(),
      () => "",
    )
    // Unrelated histories share no commit, so there is no fork point to compare from.
    if (!fork) return undefined
    base = fork
  }
  if (!head) return { base, label: request.fork ? `since it left ${baseName}` : `since ${baseName}` }
  return { base, head, label: request.fork ? `on ${request.head} since it left ${baseName}` : `from ${baseName} to ${request.head}` }
}

/**
 * The diagram files under `root` at a commit, by path relative to `root`. Symlinks are left out,
 * as they are on disk: git stores one as the path it points to, which is not a diagram.
 */
async function diagramsAt(root: string, commit: string): Promise<Map<string, string>> {
  const [listing, prefix] = await Promise.all([
    git(root, "ls-tree", "-r", "-z", "--full-name", commit, "--", ".").catch(() => ""),
    git(root, "rev-parse", "--show-prefix").then((out) => out.trim()),
  ])
  const found = new Map<string, string>()
  for (const entry of listing.split("\0")) {
    // "<mode> <type> <object>\t<path>", with the path from the top of the repository.
    const tab = entry.indexOf("\t")
    const full = entry.slice(tab + 1)
    if (tab < 0 || entry.startsWith("120000 ") || !full.startsWith(prefix)) continue
    const path = full.slice(prefix.length)
    if (isDiagramFile(path)) found.set(path, full)
  }
  return found
}

const isSide = (ref: string) => ref === EMPTY_TREE || /^[0-9a-f]{40,64}$/.test(ref)

/** A diagram's source at a git ref, or `undefined` when it did not exist there. */
export async function readDiagramAt(root: string, ref: string, path: string): Promise<string | undefined> {
  const clean = normalize(path)
  if (clean === undefined || !isDiagramFile(clean)) return undefined
  const commit = ref === EMPTY_TREE ? undefined : await resolveRef(root, ref)
  if (!commit) return undefined
  // The leading ./ makes the path relative to `root`, not to the top of the repository.
  const [mode, source] = await Promise.all([
    git(root, "ls-tree", commit, "--", `./${clean}`).catch(() => ""),
    git(root, "show", "--end-of-options", `${commit}:./${clean}`).catch(() => undefined),
  ])
  return mode.startsWith("120000 ") ? undefined : source
}

/** Every diagram under `root` as it was at a commit. */
export async function readDiagramsAt(root: string, ref: string): Promise<Record<string, string>> {
  const commit = ref === EMPTY_TREE ? undefined : await resolveRef(root, ref)
  if (!commit) return {}
  const sources: Record<string, string> = {}
  await Promise.all(
    [...(await diagramsAt(root, commit))].map(async ([path, full]) => {
      const source = await git(root, "show", "--end-of-options", `${commit}:${full}`).catch(() => undefined)
      if (source !== undefined) sources[path] = source
    }),
  )
  return sources
}

export interface TreeChanges {
  base: string
  /** The later side, or absent for the working tree. */
  head?: string
  /** Diagrams that differ between the two sides. */
  changed: Record<string, ChangeStatus>
  /** Diagrams from which a changed diagram can be reached by diving, changed ones included. */
  dirty: string[]
}

/**
 * Which diagrams differ between two sides. `base` is a ref, `head` a ref or absent for the working
 * tree. Both may also be sides a `Comparison` holds.
 */
export async function treeChanges(root: string, base = "HEAD", head?: string): Promise<TreeChanges | undefined> {
  const from = isSide(base) ? base : await resolveRef(root, base)
  const to = head === undefined ? undefined : isSide(head) ? head : await resolveRef(root, head)
  if (!from || (head !== undefined && !to)) return undefined
  const changed: Record<string, ChangeStatus> = {}
  const sides = to ? [from, to] : [from]
  const status = (await git(root, "diff", "--name-status", "--no-renames", "-z", "--relative", "--end-of-options", ...sides, "--")).split("\0")
  for (let i = 0; i + 1 < status.length; i += 2) {
    const path = status[i + 1]!
    if (isDiagramFile(path)) changed[path] = status[i] === "A" ? "added" : status[i] === "D" ? "removed" : "modified"
  }
  if (!to) {
    for (const path of (await git(root, "ls-files", "--others", "--exclude-standard", "-z")).split("\0")) {
      if (path && isDiagramFile(path)) changed[path] = "added"
    }
  }
  // A symlink named like a diagram is not one, on either side.
  const [before, after] = await Promise.all([from === EMPTY_TREE ? undefined : diagramsAt(root, from), to ? diagramsAt(root, to) : undefined])
  for (const [path, status] of Object.entries(changed)) {
    const real =
      status === "removed"
        ? (before?.has(path) ?? false)
        : after
          ? after.has(path)
          : await lstat(join(root, path)).then(
              (stats) => stats.isFile(),
              () => false,
            )
    if (!real) delete changed[path]
  }

  const { diagrams } = buildManifest(to ? await readDiagramsAt(root, to) : await readDiagrams(root))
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
  return { base: from, ...(to && { head: to }), changed, dirty: [...dirty].sort() }
}

/** A readable account of every diagram change in a comparison: by default, the working tree against `HEAD`. */
export async function describeChanges(root: string, request: CompareRequest | string = {}): Promise<string | undefined> {
  const comparison = await resolveComparison(root, typeof request === "string" ? { base: request } : request).catch(() => undefined)
  const changes = comparison && (await treeChanges(root, comparison.base, comparison.head))
  if (!comparison || !changes) return undefined
  const paths = Object.keys(changes.changed).sort()
  if (!paths.length) return `No diagram changes ${comparison.label}.`
  const mermaid = await import("mermaid").then(
    (module) => module.default,
    () => undefined,
  )
  const lines: string[] = []
  for (const path of paths) {
    const status = changes.changed[path]!
    lines.push(`${path}: ${status}`)
    if (status !== "modified" || !mermaid) continue
    const [before, after] = await Promise.all([
      readDiagramAt(root, comparison.base, path),
      comparison.head ? readDiagramAt(root, comparison.head, path) : readFile(join(root, path), "utf8"),
    ])
    if (before === undefined || after === undefined) continue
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
  lines.push(`${count} diagram${count === 1 ? "" : "s"} changed ${comparison.label}`)
  return lines.join("\n")
}

export interface HistoryEntry {
  commit: string
  short: string
  subject: string
  author: string
  /** ISO 8601. */
  date: string
}

export interface History {
  /** Commits reachable from `HEAD` that changed a diagram, newest first. */
  commits: HistoryEntry[]
  /** The branch checked out, when there is one. */
  current?: string
  /** `main` or `master`, when the repository has one. */
  main?: string
  /** Other local and remote branches, most recently committed first. */
  branches: string[]
}

/** The commits that changed diagrams, and the branches there are to compare. */
export async function diagramHistory(root: string, limit = 40): Promise<History | undefined> {
  if (!(await resolveRef(root, "HEAD"))) return undefined
  const count = String(Math.max(1, Math.min(200, Math.floor(limit) || 40)))
  const log = await git(root, "log", "-n", count, "-z", "--format=%H%x1f%h%x1f%s%x1f%an%x1f%aI", "--", ":(glob)**/fathom.mmd", ":(glob)**/*.fathom.mmd")
  const commits = log
    .split("\0")
    .map((entry) => entry.trim().split("\x1f"))
    .filter((fields) => fields.length === 5)
    .map(([commit, brief, subject, author, date]) => ({ commit: commit!, short: brief!, subject: subject!, author: author!, date: date! }))
  const current = await git(root, "symbolic-ref", "--quiet", "--short", "HEAD").then(
    (out) => out.trim() || undefined,
    () => undefined,
  )
  let main: string | undefined
  for (const name of ["main", "master"]) if (!main && (await resolveRef(root, name))) main = name
  const refs = (await git(root, "for-each-ref", "--count=40", "--sort=-committerdate", "--format=%(refname:short)", "refs/heads", "refs/remotes")).split("\n")
  const branches = refs.filter((name) => name && name !== current && name !== main && !name.endsWith("/HEAD") && name !== `origin/${main}`)
  return { commits, ...(current && { current }), ...(main && { main }), branches }
}
