import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { request } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { runCheck } from "../src/check.ts"
import { startViewerServer, type ViewerServer } from "../src/viewer-server.ts"

let root: string
let project: string
let assets: string
let server: ViewerServer

before(async () => {
  root = await mkdtemp(join(tmpdir(), "fathom-"))
  project = join(root, "project")
  assets = join(root, "assets")
  await mkdir(join(project, "pkg/src"), { recursive: true })
  await mkdir(assets)
  await writeFile(join(root, "secret.fathom.mmd"), "outside the project")
  await writeFile(join(project, "fathom.mmd"), "flowchart LR\n  a --> b\n  %% @dive b ./pkg\n")
  await writeFile(join(project, "pkg/fathom.mmd"), "flowchart LR\n  x --> y\n  %% @covers src/**\n")
  await writeFile(join(project, "pkg/src/code.ts"), "export {}\n")
  await writeFile(join(project, ".env"), "SECRET=1")
  await symlink(join(root, "secret.fathom.mmd"), join(project, "link.fathom.mmd"))
  await writeFile(join(assets, "index.html"), "<!doctype html><title>viewer</title>")
  server = await startViewerServer({ directory: project, assets })
})

after(async () => {
  await server.close()
  await rm(root, { recursive: true, force: true })
})

const get = (path: string) => fetch(new URL(path, server.url))

test("serves the viewer page and diagrams under the token path", async () => {
  const page = await get("./")
  assert.equal(page.status, 200)
  assert.match(page.headers.get("content-type") ?? "", /text\/html/)
  const diagram = await get("./diagrams/pkg/fathom.mmd")
  assert.equal(diagram.status, 200)
  assert.match(await diagram.text(), /x --> y/)
})

test("refuses everything that is not a diagram inside the project", async () => {
  for (const path of [
    "./diagrams/.env",
    "./diagrams/pkg/src/code.ts",
    "./diagrams/missing/fathom.mmd",
    "./diagrams/link.fathom.mmd",
    "./diagrams/%2e%2e/secret.fathom.mmd",
    "./diagrams/..%2fsecret.fathom.mmd",
    "./%2e%2e/secret.fathom.mmd",
  ]) {
    assert.equal((await get(path)).status, 404, path)
  }
  const origin = new URL(server.url).origin
  assert.equal((await fetch(`${origin}/`)).status, 404, "no token")
  assert.equal((await fetch(`${origin}/wrong-token/diagrams/fathom.mmd`)).status, 404, "wrong token")
  assert.equal((await fetch(new URL("./diagrams/fathom.mmd", server.url), { method: "POST" })).status, 404, "POST")
})

test("refuses a request whose Host is not the loopback address", async () => {
  const url = new URL(server.url)
  const status = await new Promise<number>((resolve, reject) => {
    request(
      { host: "127.0.0.1", port: url.port, path: url.pathname, headers: { Host: "evil.example" } },
      (res) => resolve(res.statusCode ?? 0),
    )
      .on("error", reject)
      .end()
  })
  assert.equal(status, 403)
})

test("reports findings as text", async () => {
  const clean = await runCheck(project)
  assert.equal(clean.ok, true)
  // The symlink is not followed, so it is not counted.
  assert.match(clean.report, /2 diagrams, 0 errors/)

  await writeFile(join(project, "fathom.mmd"), "flowchart LR\n  a --> b\n  %% @dive b ./nowhere\n  %% @info zed Hi.\n")
  const broken = await runCheck(project)
  assert.equal(broken.ok, false)
  assert.match(broken.report, /fathom\.mmd:3: error: @dive target ".\/nowhere" not found/)
  assert.match(broken.report, /fathom\.mmd:4: error: @info names node "zed"/)
  await writeFile(join(project, "fathom.mmd"), "flowchart LR\n  a --> b\n  %% @dive b ./pkg\n")
})

test("reports diagrams that fell behind changed code", async () => {
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: project, stdio: "pipe" })
  git("init", "-q")
  git("add", "-A")
  git("commit", "-q", "-m", "init")
  assert.equal((await runCheck(project, { changed: true })).ok, true)

  await writeFile(join(project, "pkg/src/code.ts"), "export const changed = true\n")
  const stale = await runCheck(project, { changed: true })
  assert.equal(stale.ok, false)
  assert.match(stale.report, /pkg\/fathom\.mmd: stale: .*pkg\/src\/code\.ts/)

  await writeFile(join(project, "pkg/fathom.mmd"), "flowchart LR\n  x --> y --> z\n  %% @covers src/**\n")
  const updated = await runCheck(project, { changed: true })
  assert.equal(updated.ok, true)
  // The report also says what the diagrams now show that they did not at the last commit.
  assert.match(updated.report, /pkg\/fathom\.mmd: modified\n\s+\+ node z\n\s+\+ edge y → z/)
})

test("serves what changed since a git ref, and diagrams as they were there", async () => {
  const changes = (await (await get("./changes")).json()) as { base: string; changed: Record<string, string>; dirty: string[]; bases: string[] }
  assert.equal(changes.base, "HEAD")
  assert.deepEqual(changes.changed, { "pkg/fathom.mmd": "modified" })
  assert.deepEqual(changes.dirty, ["fathom.mmd", "pkg/fathom.mmd"])
  assert.deepEqual(changes.bases, ["HEAD"])

  const earlier = await get("./before?base=HEAD&path=pkg/fathom.mmd")
  assert.equal(earlier.status, 200)
  assert.match(await earlier.text(), /x --> y\n/)

  // Only diagrams, only real refs, and nothing git would read as an option or another path.
  for (const path of [
    "./before?base=HEAD&path=.env",
    "./before?base=HEAD&path=pkg/src/code.ts",
    "./before?base=HEAD&path=../secret.fathom.mmd",
    "./before?base=HEAD&path=missing.fathom.mmd",
    "./before?base=nope&path=pkg/fathom.mmd",
    "./before?base=--output%3Dx&path=pkg/fathom.mmd",
    "./before?base=HEAD%3Apkg/src/code.ts&path=pkg/fathom.mmd",
    "./changes?base=nope",
    "./changes?base=--help",
  ]) {
    assert.equal((await get(path)).status, 404, path)
  }
})

test("says so when there are no diagrams", async () => {
  const result = await runCheck(assets)
  assert.equal(result.ok, true)
  assert.match(result.report, /No diagrams found/)
})
