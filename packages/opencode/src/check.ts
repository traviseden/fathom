import { checkManifest } from "@fathom-fly/core"
import { changedFiles, describeChanges, inspectDiagrams, readDiagrams, staleDiagrams } from "@fathom-fly/core/node"

export interface CheckResult {
  ok: boolean
  /** Human-readable findings, one per line, ending with a summary. */
  report: string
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
