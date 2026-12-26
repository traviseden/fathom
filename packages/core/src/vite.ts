import { readFile } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { join, resolve } from "node:path"
import { buildManifest } from "./manifest.ts"
import { findDiagrams, readDiagrams } from "./node.ts"
import { isDiagramFile, normalize } from "./path.ts"

export interface FathomDiagramsOptions {
  /** Directory to scan for diagrams, relative to the Vite root. Defaults to the Vite root. */
  root?: string
  /** URL prefix the diagrams are served under. Defaults to `/_fathom/`. */
  base?: string
}

// The slice of Vite's plugin API this file uses, so `@fathom-fly/core` does not depend on Vite's types.
interface DevServer {
  middlewares: { use(handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void): void }
  watcher: { add(path: string): void; on(event: string, listener: (path: string) => void): void }
  hot: { send(payload: { type: "full-reload" }): void }
}
interface PluginContext {
  emitFile(file: { type: "asset"; fileName: string; source: string }): void
}

/**
 * Serves every diagram under `root` at `<base><path>`, mirroring the repo
 * layout, plus `<base>manifest.json`. Diagrams stay separate files, so a
 * viewer using `fetchLoader(base)` loads each one only when it is dived into.
 */
export function fathomDiagrams(options: FathomDiagramsOptions = {}) {
  const base = `/${(options.base ?? "/_fathom/").replace(/^\/+|\/+$/g, "")}/`
  let root = resolve(options.root ?? ".")

  return {
    name: "fathom-diagrams",
    configResolved(config: { root: string }) {
      root = resolve(config.root, options.root ?? ".")
    },
    configureServer(server: DevServer) {
      server.watcher.add(root)
      for (const event of ["add", "change", "unlink"]) {
        server.watcher.on(event, (path) => {
          if (isDiagramFile(path.replaceAll("\\", "/"))) server.hot.send({ type: "full-reload" })
        })
      }
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? "").split("?")[0]!)
        if (!url.startsWith(base)) return next()
        const path = normalize(url.slice(base.length))
        const send = (status: number, type: string, body: string) => {
          res.statusCode = status
          res.setHeader("Content-Type", `${type}; charset=utf-8`)
          res.setHeader("Cache-Control", "no-store")
          res.end(body)
        }
        void (async () => {
          if (path === "manifest.json") {
            return send(200, "application/json", JSON.stringify(buildManifest(await readDiagrams(root))))
          }
          // Only files that follow the diagram naming convention are ever read.
          if (path === undefined || !isDiagramFile(path) || !(await findDiagrams(root)).includes(path)) {
            return send(404, "text/plain", "Not a diagram")
          }
          send(200, "text/plain", await readFile(join(root, path), "utf8"))
        })().catch(next)
      })
    },
    async generateBundle(this: PluginContext) {
      const sources = await readDiagrams(root)
      const prefix = base.slice(1)
      for (const [path, source] of Object.entries(sources)) {
        this.emitFile({ type: "asset", fileName: prefix + path, source })
      }
      this.emitFile({ type: "asset", fileName: `${prefix}manifest.json`, source: JSON.stringify(buildManifest(sources)) })
    },
  }
}
