import { checkManifest } from "@fathom-fly/core"
import { changedFiles, describeChanges, inspectDiagrams, readDiagrams, staleDiagrams } from "@fathom-fly/core/node"

export interface CheckResult {
  ok: boolean
  /** Human-readable findings, one per line, ending with a summary. */
  report: string
}

/** What `fathom_diff` takes: the same choices as `fathom diff` on the command line. */
export interface DiffInput {
  base?: string
  head?: string
  commit?: string
  fork?: boolean
}

/** The viewer page's query for a comparison, so a link opens the viewer on it. */
export function diffQuery(input: DiffInput): string {
  const query = new URLSearchParams()
  if (input.commit) query.set("commit", input.commit)
  else {
    if (input.base) query.set("base", input.base)
    if (input.head) query.set("head", input.head)
    if (input.fork) query.set("fork", "1")
  }
  return query.toString()
}

/** Lists what changed in the diagrams between two versions, as text an agent can read and quote. */
export async function runDiff(directory: string, input: DiffInput = {}): Promise<CheckResult> {
  const request = {
    ...(input.base && { base: input.base }),
    ...(input.head && { head: input.head }),
    ...(input.commit && { commit: input.commit }),
    fork: input.fork === true,
  }
  const report = await describeChanges(directory, request).catch(() => undefined)
  if (report === undefined) {
    return {
      ok: false,
      report:
        "Cannot compare: this is not a git repository, a ref names no commit, or the two sides share no history. " +
        "A branch or pull request must be fetched before it can be named: git fetch origin <branch>.",
    }
  }
  return { ok: true, report }
}

/** Runs the same checks as `fathom check`, as text an agent can act on. */
export async function runCheck(directory: string, options: { changed?: boolean } = {}): Promise<CheckResult> {
  const sources = await readDiagrams(directory)
  const count = Object.keys(sources).length
  if (!count) {
    return { ok: true, report: "No diagrams found. Create fathom.mmd at the project root to start." }
  }
  const inspections = await inspectDiagrams(sources)
  const findings = checkManifest(sources, inspections ? { inspections } : {})
  // Outside a git repository there is nothing to compare against.
  const stale = options.changed ? staleDiagrams(sources, await changedFiles(directory).catch(() => [])) : []
  const errors = findings.filter((finding) => finding.severity === "error").length

  const lines = findings.map((finding) => {
    const where = finding.line === undefined ? finding.path : `${finding.path}:${finding.line}`
    return `${where}: ${finding.severity}: ${finding.message}`
  })
  for (const item of stale) {
    lines.push(`${item.path}: stale: covers changed files but was not updated: ${item.files.join(", ")}`)
  }
  if (options.changed) {
    // What the diagrams now say that they did not at the last commit, so the agent can report it.
    const changes = await describeChanges(directory).catch(() => undefined)
    if (changes) lines.push("", "Diagram changes since the last commit:", ...changes.split("\n").map((line) => `  ${line}`), "")
  }
  lines.push(
    `${count} diagram${count === 1 ? "" : "s"}, ${errors} error${errors === 1 ? "" : "s"}, ${findings.length - errors} warning${findings.length - errors === 1 ? "" : "s"}` +
      (options.changed ? `, ${stale.length} stale` : ""),
  )
  return { ok: errors === 0 && stale.length === 0, report: lines.join("\n") }
}
