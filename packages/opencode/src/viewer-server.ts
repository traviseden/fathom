import { randomBytes } from "node:crypto"
import { readFile, realpath } from "node:fs/promises"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { extname, join, sep } from "node:path"
import { isDiagramFile, normalize } from "@fathom-fly/core"
import { diagramHistory, readDiagramAt, resolveComparison, treeChanges, type CompareRequest } from "@fathom-fly/core/node"

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
}

export interface ViewerServer {
  /** The viewer page. The path carries a random token, so only someone given the URL can read diagrams. */
  url: string
  close(): Promise<void>
}

/** Resolves `path` under `root`, refusing anything that leaves it, symlinks included. */
async function inside(root: string, path: string | undefined): Promise<string | undefined> {
  if (path === undefined) return undefined
  const [base, file] = await Promise.all([realpath(root), realpath(join(root, path)).catch(() => undefined)])
  return file !== undefined && (file === base || file.startsWith(base + sep)) ? file : undefined
}

/**
 * Serves the built viewer and one project's diagrams on a loopback port.
 * Read-only: `/<token>/` is the page and `/<token>/diagrams/<path>` a diagram
 * source. `/<token>/changes` lists the diagrams that differ between two
 * versions (`base`, `head`, `commit` and `fork` choose them),
 * `/<token>/before?base=<ref>&path=<path>` is a diagram as it was at a ref,
 * and `/<token>/history` lists the commits that changed diagrams. Only
 * `fathom.mmd` and `*.fathom.mmd` files are ever read, from the project or
 * from git.
 */
export async function startViewerServer(options: { directory: string; assets: string }): Promise<ViewerServer> {
  const token = randomBytes(16).toString("hex")
  const prefix = `/${token}/`

  const server: Server = createServer((req, res) => {
    const send = (status: number, type: string, body: string | Buffer) => {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      })
      res.end(body)
    }
    void (async () => {
      const { port } = server.address() as AddressInfo
      // A page on another origin can reach a loopback port by rebinding DNS, but it cannot forge this header.
      if (req.headers.host !== `127.0.0.1:${port}` && req.headers.host !== `localhost:${port}`) {
        return send(403, "text/plain", "Forbidden")
      }
      const [pathname, search] = (req.url ?? "").split("?", 2)
      const url = decodeURIComponent(pathname!)
      const query = new URLSearchParams(search ?? "")
      if ((req.method !== "GET" && req.method !== "HEAD") || !url.startsWith(prefix)) {
        return send(404, "text/plain", "Not found")
      }
      const rest = url.slice(prefix.length)
      if (rest.startsWith("diagrams/")) {
        const path = normalize(rest.slice("diagrams/".length))
        const file = path !== undefined && isDiagramFile(path) ? await inside(options.directory, path) : undefined
        if (!file) return send(404, "text/plain", "Not a diagram")
        return send(200, "text/plain; charset=utf-8", await readFile(file))
      }
      if (rest === "changes") {
        const request: CompareRequest = { fork: query.get("fork") === "1" }
        for (const key of ["base", "head", "commit"] as const) {
          const value = query.get(key)
          if (value) request[key] = value
        }
        // Outside a git repository, or with a ref that names nothing, there is nothing to compare.
        const comparison = await resolveComparison(options.directory, request).catch(() => undefined)
        const changes = comparison && (await treeChanges(options.directory, comparison.base, comparison.head).catch(() => undefined))
        if (!comparison || !changes) return send(404, "text/plain", "Nothing to compare with")
        return send(200, TYPES[".json"]!, JSON.stringify({ ...changes, label: comparison.label }))
      }
      if (rest === "history") {
        const history = await diagramHistory(options.directory).catch(() => undefined)
        if (!history) return send(404, "text/plain", "No history")
        return send(200, TYPES[".json"]!, JSON.stringify(history))
      }
      if (rest === "before") {
        const source = await readDiagramAt(options.directory, query.get("base") || "HEAD", query.get("path") ?? "")
        if (source === undefined) return send(404, "text/plain", "Not a diagram")
        return send(200, "text/plain; charset=utf-8", source)
      }
      const file = await inside(options.assets, normalize(rest || "index.html"))
      const type = file && TYPES[extname(file)]
      if (!file || !type) return send(404, "text/plain", "Not found")
      send(200, type, await readFile(file))
    })().catch(() => {
      if (!res.headersSent) send(500, "text/plain", "Error")
      else res.end()
    })
  })

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, "127.0.0.1", resolve)
  })
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}${prefix}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}
