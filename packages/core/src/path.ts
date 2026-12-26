/** Posix-style path helpers that work in the browser and in Node. */

export const INDEX = "fathom.mmd"

/** Whether a file name follows the convention: `fathom.mmd` or `<name>.fathom.mmd`. */
export function isDiagramFile(name: string): boolean {
  const base = name.slice(name.lastIndexOf("/") + 1)
  return base === INDEX || base.endsWith(`.${INDEX}`)
}

export function dirname(path: string): string {
  const index = path.lastIndexOf("/")
  return index === -1 ? "" : path.slice(0, index)
}

/** Joins and normalizes. Returns `undefined` when the path escapes the root. */
export function normalize(path: string): string | undefined {
  const out: string[] = []
  for (const part of path.replaceAll("\\", "/").split("/")) {
    if (part === "" || part === ".") continue
    if (part === "..") {
      if (!out.length) return undefined
      out.pop()
    } else out.push(part)
  }
  return out.join("/")
}

/**
 * Resolves a `@dive` target against the diagram that declares it. Targets are
 * relative to that diagram's directory, or to the root when they start with
 * `/`. A target that is not an `.mmd` file is a directory and resolves to its
 * `fathom.mmd`. Returns `undefined` when the target escapes the root.
 */
export function resolveTarget(from: string, target: string): string | undefined {
  const joined = target.startsWith("/") ? target : `${dirname(from)}/${target}`
  const path = normalize(joined)
  if (path === undefined) return undefined
  if (path.endsWith(".mmd")) return path
  return path ? `${path}/${INDEX}` : INDEX
}
