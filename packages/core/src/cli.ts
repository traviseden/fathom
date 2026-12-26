#!/usr/bin/env node
import { resolve } from "node:path"
import { parseArgs } from "node:util"
import { buildManifest, checkManifest } from "./manifest.ts"
import { changedFiles, inspectDiagrams, readDiagrams, staleDiagrams } from "./node.ts"

const HELP = `fathom - nested Mermaid diagrams

Usage:
  fathom check [dir] [--changed] [--json]   Validate every diagram under dir
  fathom manifest [dir]                     Print the diagram manifest as JSON

check reports Mermaid syntax errors, broken @dive targets, node ids that are
not in their diagram, malformed directives and diagrams nothing dives into. With --changed it also
lists diagrams whose @covers globs match files changed since HEAD while the
diagram itself is unchanged.

Exit code is 1 when there are errors, or stale diagrams with --changed.`

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      changed: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  })
  const [command, dir = "."] = positionals
  if (values.help || !command) {
    console.log(HELP)
    return command || values.help ? 0 : 1
  }
  const root = resolve(dir)
  const sources = await readDiagrams(root)

  if (command === "manifest") {
    console.log(JSON.stringify(buildManifest(sources), null, 2))
    return 0
  }
  if (command !== "check") {
    console.error(`unknown command "${command}"\n\n${HELP}`)
    return 1
  }

  const inspections = await inspectDiagrams(sources)
  const findings = checkManifest(sources, inspections ? { inspections } : {})
  const stale = values.changed ? staleDiagrams(sources, await changedFiles(root)) : []
  const errors = findings.filter((finding) => finding.severity === "error").length
  const count = Object.keys(sources).length

  if (values.json) {
    console.log(JSON.stringify({ diagrams: count, findings, stale }, null, 2))
  } else {
    if (!count) console.log(`no diagrams found under ${root} (expected fathom.mmd or *.fathom.mmd)`)
    for (const finding of findings) {
      const where = finding.line === undefined ? finding.path : `${finding.path}:${finding.line}`
      console.log(`${where}: ${finding.severity}: ${finding.message}`)
    }
    for (const item of stale) {
      console.log(`${item.path}: stale: covers changed files but was not updated: ${item.files.join(", ")}`)
    }
    const warnings = findings.length - errors
    console.log(
      `${count} diagram${count === 1 ? "" : "s"}, ${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}` +
        (values.changed ? `, ${stale.length} stale` : ""),
    )
  }
  return errors || stale.length ? 1 : 0
}

process.exitCode = await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  return 1
})
