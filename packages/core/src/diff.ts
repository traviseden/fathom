/**
 * What changed between two versions of one diagram. Works on Mermaid's
 * rendered SVG as text, so it runs the same in a browser and in Node.
 */
import type { ParsedDiagram } from "./parse.ts"

export interface Structure {
  /** Node, subgraph and participant labels by key, such as `n:api` or `s:group`. */
  nodes: Record<string, string>
  /** Edge and message labels by key, such as `e:web>api` or `m:web>api#2`. */
  edges: Record<string, string>
}

export interface DiagramDiff {
  nodes: { added: string[]; removed: string[]; changed: string[] }
  edges: { added: string[]; removed: string[]; changed: string[] }
  /** Node ids whose `@dive` or `@info` was added, removed or reworded. */
  directives: string[]
  title?: { before?: string; after?: string }
  /** Whether the page's `@note` was added, removed or reworded. */
  note?: true
}

export type ChangeStatus = "added" | "removed" | "modified"

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " }
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, name: string) => ENTITIES[name]!)
const textOf = (markup: string) => decode(markup.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim()

/** The markup between the tag that ends at `from` and its matching close tag. */
function inner(svg: string, tag: string, from: number): string {
  const pattern = new RegExp(`<${tag}\\b[^>]*?(/?)>|</${tag}>`, "g")
  pattern.lastIndex = from
  let depth = 1
  for (let match = pattern.exec(svg); match; match = pattern.exec(svg)) {
    if (match[0].startsWith("</")) depth--
    else if (match[1] !== "/") depth++
    if (depth === 0) return svg.slice(from, match.index)
  }
  return svg.slice(from)
}

/**
 * Reads nodes and edges out of an SVG that Mermaid 13 rendered. Mermaid tags
 * every element it draws for a statement with `data-ast`: `n:` nodes, `s:`
 * subgraphs, `p:` participants, `e:` edges and `m:` messages.
 */
export function svgStructure(svg: string): Structure {
  const structure: Structure = { nodes: {}, edges: {} }
  // Edge labels are drawn apart from their edge, and share its data-id.
  const labels = new Map<string, string>()
  for (const match of svg.matchAll(/<g\b[^>]*\bclass="edgeLabel\b[^"]*"[^>]*>/g)) {
    const id = /\bdata-id="([^"]*)"/.exec(match[0])?.[1]
    if (id !== undefined) labels.set(id, textOf(inner(svg, "g", match.index + match[0].length)))
  }
  for (const match of svg.matchAll(/<g\b[^>]*\bdata-ast="([nspem]):([^"]*)"[^>]*>/g)) {
    const kind = match[1]!
    const key = `${kind}:${decode(match[2]!)}`
    const own = textOf(inner(svg, "g", match.index + match[0].length))
    if (kind === "e" || kind === "m") {
      const id = /\bdata-id="([^"]*)"/.exec(match[0])?.[1]
      structure.edges[key] = [own, id === undefined ? "" : (labels.get(id) ?? "")].filter(Boolean).join(" ")
    } else structure.nodes[key] = own
  }
  return structure
}

/** The id a `@dive` or `@info` would use for a node key: `n:api` is `api`. */
export const nodeId = (key: string) => key.slice(2)

function compare(before: Record<string, string>, after: Record<string, string>) {
  return {
    added: Object.keys(after).filter((key) => !(key in before)),
    removed: Object.keys(before).filter((key) => !(key in after)),
    changed: Object.keys(after).filter((key) => key in before && before[key] !== after[key]),
  }
}

/** Compares two versions of a diagram by what Mermaid drew and by their directives. */
export function diffDiagram(
  before: { structure: Structure; parsed: ParsedDiagram },
  after: { structure: Structure; parsed: ParsedDiagram },
): DiagramDiff {
  const directive = (parsed: ParsedDiagram) => {
    const map: Record<string, string> = {}
    for (const dive of parsed.dives) map[dive.node] = `dive ${dive.target}`
    for (const info of parsed.infos) map[info.node] = `${map[info.node] ?? ""}\ninfo ${info.body}`
    return map
  }
  const directives = compare(directive(before.parsed), directive(after.parsed))
  const diff: DiagramDiff = {
    nodes: compare(before.structure.nodes, after.structure.nodes),
    edges: compare(before.structure.edges, after.structure.edges),
    directives: [...directives.added, ...directives.removed, ...directives.changed],
  }
  if (before.parsed.title !== after.parsed.title) {
    diff.title = {
      ...(before.parsed.title !== undefined && { before: before.parsed.title }),
      ...(after.parsed.title !== undefined && { after: after.parsed.title }),
    }
  }
  if (before.parsed.note !== after.parsed.note) diff.note = true
  return diff
}

export function isEmptyDiff(diff: DiagramDiff): boolean {
  const none = (group: { added: string[]; removed: string[]; changed: string[] }) =>
    !group.added.length && !group.removed.length && !group.changed.length
  return none(diff.nodes) && none(diff.edges) && !diff.directives.length && !diff.title && !diff.note
}

const edgeName = (key: string) => key.slice(2).replace(/#\d+$/, "").replace(">", " → ")

/** One line per change, for people and agents to read. */
export function describeDiff(diff: DiagramDiff): string[] {
  const lines: string[] = []
  if (diff.title) lines.push(`title: ${diff.title.before ?? "(none)"} → ${diff.title.after ?? "(none)"}`)
  if (diff.note) lines.push("~ page note")
  for (const key of diff.nodes.added) lines.push(`+ node ${nodeId(key)}`)
  for (const key of diff.nodes.removed) lines.push(`- node ${nodeId(key)}`)
  for (const key of diff.nodes.changed) lines.push(`~ node ${nodeId(key)} (label)`)
  for (const key of diff.edges.added) lines.push(`+ edge ${edgeName(key)}`)
  for (const key of diff.edges.removed) lines.push(`- edge ${edgeName(key)}`)
  for (const key of diff.edges.changed) lines.push(`~ edge ${edgeName(key)} (label)`)
  for (const id of diff.directives) lines.push(`~ note or dive on ${id}`)
  return lines
}
