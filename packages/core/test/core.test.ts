import assert from "node:assert/strict"
import { test } from "node:test"
import { buildManifest, checkManifest, mentionsNode, parseDiagram, resolveTarget } from "../src/index.ts"
import { inspectDiagrams, staleDiagrams } from "../src/node.ts"

const infra = `---
title: ignored frontmatter
---
%%{init: {"theme": "dark"}}%%
flowchart LR
  web[Website] --> api[API] --> db[(Database)]

  %% @title Infrastructure
  %% @dive db ./db
  %% @dive web ../site/pages.fathom.mmd
  %% @info api Hono on **Workers**.
  %%   Sessions via cookie.
  %%   .
  %%   Second paragraph.
  %% an ordinary comment
  %% @covers src/** infra/*.tf
`

test("parses directives", () => {
  const parsed = parseDiagram(infra)
  assert.equal(parsed.type, "flowchart")
  assert.equal(parsed.title, "Infrastructure")
  assert.deepEqual(
    parsed.dives.map(({ node, target }) => [node, target]),
    [
      ["db", "./db"],
      ["web", "../site/pages.fathom.mmd"],
    ],
  )
  assert.equal(parsed.infos[0]?.body, "Hono on **Workers**.\nSessions via cookie.\n\nSecond paragraph.")
  assert.deepEqual(parsed.covers, ["src/**", "infra/*.tf"])
  assert.deepEqual(parsed.problems, [])
})

test("an unindented comment ends an @info", () => {
  const parsed = parseDiagram("flowchart LR\n  a --> b\n  %% @info a First.\n  %% not part of it\n")
  assert.equal(parsed.infos[0]?.body, "First.")
})

test("reports malformed directives", () => {
  const parsed = parseDiagram("flowchart LR\n a-->b\n%% @dive a\n%% @info\n%% @drill a ./x\n%% @dive b ./x\n%% @dive b ./y\n")
  assert.deepEqual(
    parsed.problems.map((problem) => [problem.severity, problem.line]),
    [
      ["error", 3],
      ["error", 4],
      ["warning", 5],
      ["error", 7],
    ],
  )
  assert.equal(parseDiagram("%% only a comment").problems[0]?.message, "no Mermaid diagram found")
})

test("resolves targets", () => {
  assert.equal(resolveTarget("fathom.mmd", "./db"), "db/fathom.mmd")
  assert.equal(resolveTarget("a/b/fathom.mmd", "../c/x.fathom.mmd"), "a/c/x.fathom.mmd")
  assert.equal(resolveTarget("a/b/fathom.mmd", "/"), "fathom.mmd")
  assert.equal(resolveTarget("a/fathom.mmd", "/packages/core"), "packages/core/fathom.mmd")
  assert.equal(resolveTarget("a/fathom.mmd", "../../x"), undefined)
})

test("matches node ids as whole identifiers", () => {
  assert.equal(mentionsNode(infra, "db"), true)
  assert.equal(mentionsNode(infra, "d"), false)
  assert.equal(mentionsNode("flowchart LR\n  my-node --> b\n", "node"), false)
  assert.equal(mentionsNode("flowchart LR\n  a --> b\n  %% c is only in a comment\n", "c"), false)
})

const tree = {
  "fathom.mmd": "flowchart LR\n  a --> b\n  %% @dive a ./pkg\n  %% @dive b ./missing\n  %% @info zed Nope.\n",
  "pkg/fathom.mmd": "stateDiagram-v2\n  idle --> busy\n  %% @title Package\n  %% @covers src/**\n",
  "pkg/orphan.fathom.mmd": "flowchart LR\n  x --> y\n",
}

test("builds a manifest", () => {
  const manifest = buildManifest(tree)
  assert.deepEqual(manifest.diagrams["fathom.mmd"]?.dives, { a: "pkg/fathom.mmd", b: "missing/fathom.mmd" })
  assert.equal(manifest.diagrams["pkg/fathom.mmd"]?.title, "Package")
  assert.equal(manifest.diagrams["pkg/fathom.mmd"]?.type, "stateDiagram-v2")
})

test("checks targets, node ids and reachability", () => {
  assert.deepEqual(
    checkManifest(tree).map((finding) => [finding.path, finding.severity, finding.line]),
    [
      ["fathom.mmd", "error", 4],
      ["fathom.mmd", "error", 5],
      ["pkg/orphan.fathom.mmd", "warning", undefined],
    ],
  )
})

test("finds diagrams that cover changed files", () => {
  assert.deepEqual(staleDiagrams(tree, ["pkg/src/deep/a.ts", "other/b.ts"]), [
    { path: "pkg/fathom.mmd", files: ["pkg/src/deep/a.ts"] },
  ])
  assert.deepEqual(staleDiagrams(tree, ["pkg/src/a.ts", "pkg/fathom.mmd"]), [])
})

test("inspects diagrams with Mermaid", async () => {
  const inspections = await inspectDiagrams({
    "fathom.mmd": "flowchart LR\n  web --> api\n  subgraph grp[Group]\n    api\n  end\n  %% @info web Hi.\n  %% @info grp Hi.\n  %% @info LR Not a node.\n",
    "bad/fathom.mmd": "flowchart LR\n  a --> --> b\n",
    "seq.fathom.mmd": "sequenceDiagram\n  participant web as Website\n  web->>api: GET\n",
  })
  assert.deepEqual(inspections?.["fathom.mmd"]?.nodes?.sort(), ["api", "grp", "web"])
  assert.deepEqual(inspections?.["seq.fathom.mmd"]?.nodes?.sort(), ["api", "web"])
  assert.equal(inspections?.["bad/fathom.mmd"]?.error?.line, 2)
  const findings = checkManifest(
    { "fathom.mmd": "flowchart LR\n  web --> api\n  %% @info LR Not a node.\n" },
    { inspections: { "fathom.mmd": { nodes: ["web", "api"] } } },
  )
  assert.equal(findings.length, 1)
  assert.match(findings[0]!.message, /"LR"/)
})

test("rejects a bare %% line, which Mermaid draws as a node", () => {
  const parsed = parseDiagram("flowchart LR\n  a --> b\n  %% @info a One.\n  %%\n  %%   Two.\n")
  assert.deepEqual(parsed.problems.map((problem) => [problem.severity, problem.line]), [["error", 4]])
})
