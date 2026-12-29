import assert from "node:assert/strict"
import { test } from "node:test"
import { buildManifest, checkManifest, describeDiff, diffDiagram, isEmptyDiff, mentionsNode, parseDiagram, resolveTarget, svgStructure } from "../src/index.ts"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import mermaid from "mermaid"
import { describeChanges, diagramHistory, diffBases, inspectDiagrams, readDiagramAt, readDiagramsAt, resolveComparison, resolveRef, staleDiagrams, treeChanges } from "../src/node.ts"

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

test("parses a page note", () => {
  const parsed = parseDiagram("flowchart LR\n  a --> b\n  %% @note How `a` works.\n  %%   More.\n  %%   .\n  %%   A second paragraph.\n  %% @info a First.\n")
  assert.equal(parsed.note, "How `a` works.\nMore.\n\nA second paragraph.")
  assert.equal(parsed.infos[0]?.body, "First.")
  assert.deepEqual(parsed.problems, [])
  const broken = parseDiagram("flowchart LR\n  a --> b\n  %% @note\n  %% @note Again.\n")
  assert.equal(broken.note, undefined)
  assert.deepEqual(
    broken.problems.map((problem) => problem.message),
    ["duplicate @note", "@note has no text"],
  )
})

test("rejects a node with both @dive and @info", () => {
  const findings = checkManifest({
    "fathom.mmd": "flowchart LR\n  a --> b\n  %% @dive a ./pkg\n  %% @info a Never seen.\n",
    "pkg/fathom.mmd": "flowchart LR\n  c --> d\n",
  })
  assert.equal(findings.length, 1)
  assert.equal(findings[0]?.line, 4)
  assert.match(findings[0]?.message ?? "", /both @dive and @info.*pkg\/fathom\.mmd/)
})

test("diffs a page note", () => {
  const structure = { nodes: {}, edges: {} }
  const version = (note: string) => ({ structure, parsed: parseDiagram(`flowchart LR\n  a --> b\n  %% @note ${note}\n`) })
  assert.equal(isEmptyDiff(diffDiagram(version("Same."), version("Same."))), true)
  const diff = diffDiagram(version("Old."), version("New."))
  assert.equal(isEmptyDiff(diff), false)
  assert.deepEqual(describeDiff(diff), ["~ page note"])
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

const side = async (source: string) => ({ structure: svgStructure((await mermaid.render("t", source)).svg), parsed: parseDiagram(source) })

test("diffs two versions of a diagram", async () => {
  const before = "flowchart LR\n  web[Website] --> api[API]\n  api -- reads --> db[(Database)]\n  %% @info api Old note.\n  %% @title Infra\n"
  const after = "flowchart LR\n  web[Web app] --> api[API]\n  api -- writes --> db[(Database)]\n  api --> queue[[Queue]]\n  %% @info api New note.\n  %% @dive db ./db\n  %% @title Infra\n"
  const diff = diffDiagram(await side(before), await side(after))
  assert.deepEqual(diff.nodes, { added: ["n:queue"], removed: [], changed: ["n:web"] })
  assert.deepEqual(diff.edges, { added: ["e:api>queue"], removed: [], changed: ["e:api>db"] })
  assert.deepEqual(diff.directives.sort(), ["api", "db"])
  assert.equal(diff.title, undefined)
  assert.deepEqual(describeDiff(diff).slice(0, 2), ["+ node queue", "~ node web (label)"])

  const back = diffDiagram(await side(after), await side(before))
  assert.deepEqual(back.nodes.removed, ["n:queue"])
  assert.equal(isEmptyDiff(diffDiagram(await side(before), await side(`${before}  %% just a comment\n`))), true)
})

test("diffs sequence messages and state transitions", async () => {
  const seq = diffDiagram(
    await side("sequenceDiagram\n  a->>b: hi\n  b-->>a: yo\n"),
    await side("sequenceDiagram\n  a->>b: hello\n  b-->>a: yo\n  a->>c: new\n"),
  )
  assert.deepEqual(seq.nodes.added, ["p:c"])
  assert.deepEqual(seq.edges, { added: ["m:a>c"], removed: [], changed: ["m:a>b"] })
  const state = diffDiagram(await side("stateDiagram-v2\n  idle --> busy: go\n"), await side("stateDiagram-v2\n  idle --> busy: start\n  busy --> idle\n"))
  assert.deepEqual(state.edges, { added: ["e:busy>idle"], removed: [], changed: ["e:idle>busy"] })
})

test("finds diagram changes against a git ref", async () => {
  const root = await mkdtemp(join(tmpdir(), "fathom-diff-"))
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: root, stdio: "pipe" })
  try {
    await mkdir(join(root, "a/b"), { recursive: true })
    await mkdir(join(root, "gone"))
    await writeFile(join(root, "fathom.mmd"), "flowchart LR\n  a --> g\n  %% @dive a ./a\n  %% @dive g ./gone\n")
    await writeFile(join(root, "a/fathom.mmd"), "flowchart LR\n  b --> c\n  %% @dive b ./b\n")
    await writeFile(join(root, "a/b/fathom.mmd"), "flowchart LR\n  x --> y\n")
    await writeFile(join(root, "gone/fathom.mmd"), "flowchart LR\n  p --> q\n")
    git("init", "-q", "-b", "main")
    git("add", "-A")
    git("commit", "-q", "-m", "init")
    assert.deepEqual((await treeChanges(root))?.changed, {})
    assert.deepEqual(await diffBases(root), ["HEAD"])

    await writeFile(join(root, "a/b/fathom.mmd"), "flowchart LR\n  x --> y --> z\n")
    await rm(join(root, "gone/fathom.mmd"))
    await writeFile(join(root, "a/new.fathom.mmd"), "flowchart LR\n  n --> m\n")
    const changes = await treeChanges(root)
    assert.deepEqual(changes?.changed, { "a/b/fathom.mmd": "modified", "gone/fathom.mmd": "removed", "a/new.fathom.mmd": "added" })
    // Every ancestor of a changed diagram is dirty, so the reader can follow the change down.
    assert.deepEqual(changes?.dirty, ["a/b/fathom.mmd", "a/fathom.mmd", "a/new.fathom.mmd", "fathom.mmd"])

    assert.match((await readDiagramAt(root, "HEAD", "a/b/fathom.mmd")) ?? "", /x --> y\n/)
    assert.equal(await readDiagramAt(root, "HEAD", "a/new.fathom.mmd"), undefined)
    assert.equal(await readDiagramAt(root, "HEAD", "../outside.fathom.mmd"), undefined)
    assert.equal(await readDiagramAt(root, "HEAD", ".git/config"), undefined)
    for (const bad of ["--help", "-x", "^HEAD", "HEAD:fathom.mmd", "a b", "nope", "HEAD..main", "HEAD^{/init}", "HEAD@{1}", ""]) assert.equal(await resolveRef(root, bad), undefined, bad)

    const report = await describeChanges(root)
    assert.match(report ?? "", /a\/b\/fathom\.mmd: modified\n  \+ node z\n  \+ edge y → z/)
    assert.match(report ?? "", /gone\/fathom\.mmd: removed/)
    assert.match(report ?? "", /3 diagrams changed since HEAD/)
    assert.equal(await treeChanges(join(tmpdir())), undefined)

    // History: commit the change, branch off, and compare commits without touching the working tree.
    git("add", "-A")
    git("commit", "-q", "-m", "second")
    git("checkout", "-q", "-b", "feature")
    await writeFile(join(root, "a/fathom.mmd"), "flowchart LR\n  b --> c --> d\n  %% @dive b ./b\n")
    git("commit", "-q", "-am", "on feature")
    git("checkout", "-q", "main")
    await writeFile(join(root, "fathom.mmd"), "flowchart LR\n  a --> g --> h\n  %% @dive a ./a\n")
    git("commit", "-q", "-am", "third, on main")

    const history = await diagramHistory(root)
    assert.deepEqual(history?.commits.map((entry) => entry.subject), ["third, on main", "second", "init"])
    assert.equal(history?.current, "main")
    assert.equal(history?.main, "main")
    assert.deepEqual(history?.branches, ["feature"])

    // One commit against its parent, and the first commit against nothing.
    const second = history!.commits[1]!
    const one = await describeChanges(root, { commit: second.commit })
    assert.match(one ?? "", /a\/b\/fathom\.mmd: modified\n  \+ node z/)
    assert.match(one ?? "", new RegExp(`3 diagrams changed in ${second.short}`))
    assert.match((await describeChanges(root, { commit: history!.commits[2]!.commit })) ?? "", /4 diagrams changed in /)
    assert.match((await describeChanges(root, { commit: "HEAD~1" })) ?? "", /3 diagrams changed/)

    // Everything since a commit, and a branch since it forked: main's own later commit is left out.
    assert.match((await describeChanges(root, { base: second.commit })) ?? "", /^fathom\.mmd: modified\n  \+ node h\n[^]*1 diagram changed since /)
    const plain = await describeChanges(root, { base: "main", head: "feature" })
    assert.match(plain ?? "", /2 diagrams changed from main to feature/)
    const forked = await describeChanges(root, { base: "main", head: "feature", fork: true })
    assert.match(forked ?? "", /^a\/fathom\.mmd: modified\n  \+ node d\n  \+ edge c → d\n1 diagram changed on feature since it left main$/)
    const comparison = await resolveComparison(root, { base: "main", head: "feature", fork: true })
    assert.deepEqual((await treeChanges(root, comparison!.base, comparison!.head))?.dirty, ["a/fathom.mmd", "fathom.mmd"])
    assert.deepEqual(Object.keys(await readDiagramsAt(root, "feature")).sort(), ["a/b/fathom.mmd", "a/fathom.mmd", "a/new.fathom.mmd", "fathom.mmd"])
    assert.equal(await describeChanges(root, { base: "nope" }), undefined)
    assert.equal(await describeChanges(root, { commit: "--help" }), undefined)
    assert.equal(await describeChanges(root, { base: "main", head: "feature:fathom.mmd" }), undefined)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
