/** Loads diagrams over HTTP from a base URL that mirrors the repo layout. */
export function fetchLoader(base: string | URL, init?: RequestInit): (path: string) => Promise<string> {
  const root = new URL(String(base).replace(/\/?$/, "/"), document.baseURI)
  return async (path) => {
    const response = await fetch(new URL(path.split("/").map(encodeURIComponent).join("/"), root), init)
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} loading ${path}`)
    return response.text()
  }
}

/** Serves diagrams from an in-memory map of path to source. */
export function recordLoader(sources: Record<string, string>): (path: string) => string {
  return (path) => {
    const source = sources[path]
    if (source === undefined) throw new Error(`No diagram at ${path}`)
    return source
  }
}
