import { mentionsNode, parseDiagram, type Problem } from "./parse.ts"
import { INDEX, resolveTarget } from "./path.ts"

export interface ManifestDiagram {
  title?: string
  type?: string
  /** Node id to resolved diagram path. */
  dives: Record<string, string>
  /** Node ids that carry a note. */
  infos: string[]
  covers: string[]
}

/** A small index of every diagram, so tools can walk the tree without loading sources. */
export interface Manifest {
  root: string
  diagrams: Record<string, ManifestDiagram>
}

export interface Finding extends Problem {
  path: string
}

/** What a real Mermaid parse found, when one is available (see `inspectDiagrams` in `@fathom-fly/core/node`). */
export interface Inspection {
  /** Every node, subgraph and participant id Mermaid drew. */
  nodes?: string[]
  /** The Mermaid syntax error, when the diagram does not parse. */
  error?: { message: string; line?: number }
}

export interface CheckOptions {
  root?: string
  /** Per-path Mermaid inspections. Without one, node ids are matched textually. */
  inspections?: Record<string, Inspection>
}

/** Builds the manifest from diagram sources keyed by root-relative path. */
export function buildManifest(sources: Record<string, string>, root = INDEX): Manifest {
  const diagrams: Record<string, ManifestDiagram> = {}
  for (const path of Object.keys(sources).sort()) {
    const parsed = parseDiagram(sources[path]!)
    const dives: Record<string, string> = {}
    for (const dive of parsed.dives) {
      const target = resolveTarget(path, dive.target)
      if (target !== undefined) dives[dive.node] = target
    }
    diagrams[path] = {
      ...(parsed.title !== undefined && { title: parsed.title }),
      ...(parsed.type !== undefined && { type: parsed.type }),
      dives,
      infos: parsed.infos.map((info) => info.node),
      covers: parsed.covers,
    }
  }
  return { root, diagrams }
}

/** Validates directives, node ids, dive targets and reachability across all diagrams. */
export function checkManifest(sources: Record<string, string>, options: CheckOptions = {}): Finding[] {
  const root = options.root ?? INDEX
  const findings: Finding[] = []
  const paths = Object.keys(sources).sort()
  const reachable = new Set<string>()
  const edges = new Map<string, string[]>()

  for (const path of paths) {
    const source = sources[path]!
    const parsed = parseDiagram(source)
    for (const problem of parsed.problems) findings.push({ path, ...problem })
    const targets: string[] = []
    const inspection = options.inspections?.[path]
    if (inspection?.error) {
      const { message, line } = inspection.error
      findings.push({ path, severity: "error", ...(line !== undefined && { line }), message: `Mermaid: ${message}` })
    }
    const hasNode = (node: string) => (inspection?.nodes ? inspection.nodes.includes(node) : mentionsNode(source, node))

    for (const dive of parsed.dives) {
      if (!hasNode(dive.node)) {
        findings.push({ path, severity: "error", line: dive.line, message: `@dive names node "${dive.node}", which is not in the diagram` })
      }
      const target = resolveTarget(path, dive.target)
      if (target === undefined) {
        findings.push({ path, severity: "error", line: dive.line, message: `@dive target "${dive.target}" is outside the root` })
      } else if (!(target in sources)) {
        findings.push({ path, severity: "error", line: dive.line, message: `@dive target "${dive.target}" not found (looked for ${target})` })
      } else if (target === path) {
        findings.push({ path, severity: "error", line: dive.line, message: `@dive target "${dive.target}" is this diagram` })
      } else targets.push(target)
    }
    for (const info of parsed.infos) {
      if (!hasNode(info.node)) {
        findings.push({ path, severity: "error", line: info.line, message: `@info names node "${info.node}", which is not in the diagram` })
      }
      const dive = parsed.dives.find((candidate) => candidate.node === info.node)
      if (dive) {
        findings.push({
          path,
          severity: "error",
          line: info.line,
          message: `node "${info.node}" has both @dive and @info, so clicking it dives and the note never shows; move the text to a @note in ${resolveTarget(path, dive.target) ?? dive.target}`,
        })
      }
    }
    edges.set(path, targets)
  }

  if (!(root in sources)) {
    if (paths.length) findings.push({ path: root, severity: "error", message: `root diagram ${root} not found` })
    return findings
  }
  const queue = [root]
  while (queue.length) {
    const path = queue.pop()!
    if (reachable.has(path)) continue
    reachable.add(path)
    queue.push(...(edges.get(path) ?? []))
  }
  for (const path of paths) {
    if (!reachable.has(path)) {
      findings.push({ path, severity: "warning", message: `not reachable from ${root}: no @dive leads here` })
    }
  }
  return findings
}
