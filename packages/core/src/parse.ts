/**
 * Fathom directives live in Mermaid comments, so every diagram stays valid
 * Mermaid:
 *
 *   %% @title Infrastructure
 *   %% @note What this page shows, in markdown.
 *   %% @dive db ./db/schema.fathom.mmd
 *   %% @info api Hono on Workers.
 *   %%   Indented comment lines continue the markdown.
 *   %%   .
 *   %%   A lone dot starts a new paragraph.
 *   %% @covers src/routes/**
 */

export interface Problem {
  severity: "error" | "warning"
  /** 1-based line in the diagram source, when the problem has one. */
  line?: number
  message: string
}

export interface Dive {
  node: string
  /** Target exactly as written in the directive. */
  target: string
  line: number
}

export interface Info {
  node: string
  /** Markdown body. */
  body: string
  line: number
}

export interface ParsedDiagram {
  /** Mermaid diagram keyword, such as `flowchart` or `erDiagram`. */
  type?: string
  title?: string
  /** The page's introduction, as markdown. */
  note?: string
  dives: Dive[]
  infos: Info[]
  covers: string[]
  problems: Problem[]
}

const COMMENT = /^\s*%%(?!\{)(.*)$/
const DIRECTIVE = /^\s*@([A-Za-z]+)(?:\s+(.*))?$/
const KNOWN = ["title", "note", "dive", "info", "covers"]

/** Parses the Fathom directives out of a Mermaid source. Never throws. */
export function parseDiagram(source: string): ParsedDiagram {
  const result: ParsedDiagram = { dives: [], infos: [], covers: [], problems: [] }
  const lines = source.split(/\r?\n/)
  // The note that indented comment lines continue: the page's own, or a node's.
  let open: { body: string } | undefined
  let page: { body: string; line: number } | undefined
  let frontmatter = false

  lines.forEach((raw, index) => {
    const line = index + 1
    if (raw.trim() === "---" && (frontmatter || result.type === undefined)) {
      frontmatter = !frontmatter
      return
    }
    if (frontmatter) return

    const comment = COMMENT.exec(raw)
    if (!comment) {
      open = undefined
      const word = /^\s*([A-Za-z][\w-]*)/.exec(raw)?.[1]
      if (word && result.type === undefined && !raw.trim().startsWith("%%")) result.type = word
      return
    }

    const text = comment[1] ?? ""
    if (text.trim() === "") {
      // Mermaid 13 does not read a bare `%%` as a comment: a flowchart draws it as a node.
      result.problems.push({
        severity: "error",
        line,
        message: "a bare %% line is not a comment to Mermaid; remove it, or write `%%   .` for a paragraph break in a note",
      })
      return
    }
    const directive = DIRECTIVE.exec(text)
    if (!directive) {
      // A comment line indented past the `@` continues an open @note or @info, and a lone dot breaks the paragraph.
      if (open && /^\s{2,}\.\s*$/.test(text)) open.body += "\n"
      else if (open && /^\s{2,}\S/.test(text)) open.body += `\n${text.trim()}`
      else open = undefined
      return
    }

    open = undefined
    const name = directive[1]!.toLowerCase()
    const rest = (directive[2] ?? "").trim()
    const error = (message: string) => result.problems.push({ severity: "error", line, message })

    if (name === "title") {
      if (!rest) return error("@title needs text")
      if (result.title !== undefined) return error("duplicate @title")
      result.title = rest
    } else if (name === "note") {
      if (page) return error("duplicate @note")
      page = { body: rest, line }
      open = page
    } else if (name === "covers") {
      if (!rest) return error("@covers needs a glob")
      result.covers.push(...rest.split(/\s+/))
    } else if (name === "dive") {
      const [node, target, ...extra] = rest.split(/\s+/)
      if (!node || !target) return error("@dive needs a node id and a path: @dive <node> <path>")
      if (extra.length) return error("@dive takes exactly a node id and a path (paths cannot contain spaces)")
      if (result.dives.some((dive) => dive.node === node)) return error(`duplicate @dive for node "${node}"`)
      result.dives.push({ node, target, line })
    } else if (name === "info") {
      const match = /^(\S+)(?:\s+(.*))?$/.exec(rest)
      if (!match) return error("@info needs a node id and text: @info <node> <markdown>")
      const node = match[1]!
      if (result.infos.some((info) => info.node === node)) return error(`duplicate @info for node "${node}"`)
      const info = { node, body: match[2] ?? "", line }
      open = info
      result.infos.push(info)
    } else {
      result.problems.push({
        severity: "warning",
        line,
        message: `unknown directive @${directive[1]} (expected ${KNOWN.map((k) => `@${k}`).join(", ")})`,
      })
    }
  })

  const tidy = (body: string) => body.replace(/\n{3,}/g, "\n\n").trim()
  const intro = page as { body: string; line: number } | undefined
  if (intro) {
    const body = tidy(intro.body)
    if (body) result.note = body
    else result.problems.push({ severity: "error", line: intro.line, message: "@note has no text" })
  }
  for (const info of result.infos) {
    info.body = tidy(info.body)
    if (!info.body) result.problems.push({ severity: "error", line: info.line, message: `@info for "${info.node}" has no text` })
  }
  if (result.type === undefined) result.problems.push({ severity: "error", message: "no Mermaid diagram found" })
  return result
}

/** The diagram body with comments and frontmatter removed. */
function body(source: string): string {
  let frontmatter = false
  let started = false
  return source
    .split(/\r?\n/)
    .filter((line) => {
      if (line.trim() === "---" && (frontmatter || !started)) {
        frontmatter = !frontmatter
        return false
      }
      if (frontmatter || /^\s*%%/.test(line)) return false
      if (line.trim()) started = true
      return true
    })
    .join("\n")
}

/**
 * Whether `node` appears as an identifier in the diagram body. This is a
 * textual check, not a Mermaid parse: it catches typos and renamed nodes
 * without needing a DOM.
 */
export function mentionsNode(source: string, node: string): boolean {
  const escaped = node.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(`(^|[^\\w-])${escaped}($|[^\\w-])`, "m").test(body(source))
}
