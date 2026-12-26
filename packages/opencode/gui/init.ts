import plugin from "@opencode/plugin"

type Viewer = { url: string; diagrams: number }

/**
 * Adds the `/fathom` command, which shows the project's diagrams in a tab of
 * the session's side region. The tab is one of the app's own browser tabs:
 * the host forwards mouse, trackpad and keyboard input to those natively,
 * which a plugin-drawn embed did not do.
 */
export default plugin.defineWindow((ctx) => {
  const { Server, Browser, Contracts, Sessions, Composer, Theme, Toast, System } = ctx.services
  const browser = Contracts.Use("browser")
  let opening = false
  let reported = false

  /** Asks the plugin's server part for the local viewer URL of one workspace folder. */
  const viewer = async (directory: string): Promise<{ result?: Viewer; via: string; failures: string[] }> => {
    const read = (response: ServerResponse): Viewer | undefined => {
      const body = response.json as { output?: Viewer } | Viewer | undefined
      const value = body && "output" in body ? body.output : (body as Viewer | undefined)
      return response.ok && typeof value?.url === "string" ? value : undefined
    }
    // A server plugin's RPC exists only in the folders that load the plugin, and `RpcAsync` names no
    // folder, so the server looks in its default one. Until the host sends the session's folder, name
    // it in the query. The attempts run from the least privileged to the most.
    const input = { client: "desktop" }
    const where = `location%5Bdirectory%5D=${Server.EncodeUri(directory)}`
    const attempts: [string, () => Promise<ServerResponse>][] = [
      ["rpc", () => Server.RpcAsync("fathom", "viewer", input)],
      ["rpc with folder", () => Server.RpcAsync("fathom", `viewer?${where}`, input)],
      ["request", () => Server.RequestAsync("POST", `/api/rpc/fathom/viewer?${where}`, { input })],
    ]
    const failures: string[] = []
    for (const [via, call] of attempts) {
      try {
        const response = await call()
        const result = read(response)
        if (result) return { result, via, failures }
        failures.push(`${via}: ${response.error ?? (response.text || `HTTP ${response.status}`)}`.slice(0, 160))
      } catch (error) {
        failures.push(`${via}: ${String(error)}`.slice(0, 160))
      }
    }
    return { via: "", failures }
  }

  const open = async () => {
    if (opening) return
    opening = true
    try {
      const session = Sessions.Routed()
      const directory = session?.directory || Composer.Directory()
      if (!directory) return void Toast.Error("Fathom", "Open a session in a project first.")
      if (!Server.IsLocal()) {
        // The viewer listens on the server's loopback address, which this machine cannot reach.
        return void Toast.Error("Fathom", "The diagram viewer needs an OpenCode server on this machine.")
      }
      const { result, via, failures } = await viewer(directory)
      if (!result) return void Toast.Error("Fathom could not start", failures.join(" | "))
      console.log(`fathom: viewer reached through "${via}"`, failures)
      if (!reported) {
        reported = true
        Toast.Info("Fathom", `${result.diagrams} diagram${result.diagrams === 1 ? "" : "s"} (${via})`)
      }
      if (result.diagrams === 0) {
        Toast.Info("No diagrams yet", "Ask the agent to diagram this project, or create fathom.mmd at its root.")
      }

      // The URL changes when the server part restarts, so match on it exactly: a tab left over from
      // an earlier run points at a port nobody listens on.
      const existing = Browser.Tabs(session?.id).find((tab) => tab.IsOpen() && tab.Url().startsWith(result.url))
      if (existing) return existing.Show()

      if (!Browser.Available()) {
        System.OpenExternal(result.url)
        return void Toast.Info("Fathom", "This build has no built-in browser, so the diagrams opened in your browser.")
      }
      // The page follows the app's color scheme, which a browser tab cannot see on its own.
      const url = `${result.url}?theme=${Theme.IsDark() ? "dark" : "light"}`
      const tried: string[] = []

      // First the host's own way for a plugin to put a page in a session's browser pane.
      const pane = browser.Get()
      if (!pane) tried.push(`browser contract ${browser.State()}`)
      else if (!session) tried.push("no session in view")
      else if (!pane.canOpen(session.id)) tried.push(`may not open here (attached: ${pane.attached(session.id)})`)
      else {
        try {
          pane.open(session.id, url)
          return
        } catch (error) {
          tried.push(`contract open: ${String(error)}`)
        }
      }

      // Then the browser service. Its engine starts on demand, so give it a few seconds.
      const spec = { url, ...(session && { sessionId: session.id }) }
      let tab = await Browser.OpenAsync(spec)
      for (let attempt = 0; !tab && attempt < 4; attempt++) {
        const { state } = Browser.Engine()
        if (state === "unsupported" || state === "missing" || state === "failed" || state === "paused") break
        Browser.Prepare(10)
        await task.wait(1)
        tab = await Browser.OpenAsync(spec)
      }
      if (tab) return
      const engine = Browser.Engine()
      tried.push(`browser service returned nothing, engine ${engine.state}${engine.message ? `: ${engine.message}` : ""}`)

      // Say what the host reported, and still get the reader to the diagrams.
      System.OpenExternal(result.url)
      Toast.Error("Fathom", `No side tab could be opened, so the diagrams opened in your browser. ${tried.join("; ")}`)
    } finally {
      opening = false
    }
  }

  ctx.AddCommand({
    id: "open",
    title: "Fathom: Show diagrams",
    description: "Dive through this project's diagrams in a side tab",
    keywords: "mermaid architecture diagram",
    slash: { name: "fathom" },
    run: () => {
      task.spawn(open)
    },
  })
})
