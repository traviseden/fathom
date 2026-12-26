import "@fathom-fly/element"
import { fetchLoader, type FathomDiff } from "@fathom-fly/solid"

interface Changes {
  base: string
  head?: string
  label: string
  changed: FathomDiff["changed"]
  dirty: string[]
}
interface History {
  commits: { commit: string; short: string; subject: string; date: string }[]
  current?: string
  main?: string
  branches: string[]
}

const viewer = document.querySelector("fathom-viewer")!
const readHash = () => location.hash.slice(1).split("/").filter(Boolean).map(decodeURIComponent)

// What is compared lives in the page's query, so a link opens a particular comparison:
// nothing for uncommitted changes, ?base=ref for everything since a ref, ?commit=ref for one
// commit, ?base=a&head=b&fork=1 for what branch b changed since it left a.
const KEYS = ["base", "head", "commit", "fork"]
const choiceOf = (search: string) => {
  const all = new URLSearchParams(search)
  const kept = new URLSearchParams()
  for (const key of KEYS) if (all.get(key)) kept.set(key, all.get(key)!)
  return kept.toString()
}
let choice = choiceOf(location.search)
let history: History | undefined
let answer: string | undefined
let shownHead: string | null | undefined

const at = (ref: string) => async (path: string) => {
  const response = await fetch(`./before?base=${encodeURIComponent(ref)}&path=${encodeURIComponent(path)}`)
  if (!response.ok) throw new Error(`${path} did not exist at ${ref.slice(0, 7)}`)
  return response.text()
}

const choices = (): NonNullable<FathomDiff["choices"]> => {
  if (!history) return []
  const groups: NonNullable<FathomDiff["choices"]> = [{ label: "Working tree", items: [{ id: "", label: "Uncommitted changes" }] }]
  const { main, current, branches, commits } = history
  if (main && current !== main) {
    groups[0]!.items.push({ id: `base=${encodeURIComponent(main)}&fork=1`, label: `This branch since it left ${main}` })
  }
  const name = (entry: History["commits"][number]) => `${entry.short} ${entry.subject}`.slice(0, 64)
  if (commits.length) {
    groups.push({ label: "One commit", items: commits.map((entry) => ({ id: `commit=${entry.commit}`, label: name(entry) })) })
    groups.push({ label: "Everything since", items: commits.map((entry) => ({ id: `base=${entry.commit}`, label: name(entry) })) })
  }
  if (main && branches.length) {
    groups.push({
      label: `Branch, since it left ${main}`,
      items: branches.map((branch) => ({ id: `base=${encodeURIComponent(main)}&head=${encodeURIComponent(branch)}&fork=1`, label: branch })),
    })
  }
  // A comparison that came in through a link may be none of the above.
  if (choice && !groups.some((group) => group.items.some((item) => item.id === choice))) {
    groups.push({ label: "From the link", items: [{ id: choice, label: new URLSearchParams(choice).toString().replaceAll("&", ", ") }] })
  }
  return groups
}

const choose = (next: string) => {
  choice = next
  const search = new URLSearchParams(location.search)
  for (const key of KEYS) search.delete(key)
  for (const [key, value] of new URLSearchParams(next)) search.set(key, value)
  const query = search.toString()
  window.history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`)
  void compare()
}

// Asks what changed in the chosen comparison. The viewer redraws for a new `diff` object, so it
// gets one only when the answer, or the list of things to choose from, differs from the last.
const compare = async () => {
  const [changesText, historyText] = await Promise.all(
    [`./changes?${choice}`, "./history"].map((url) =>
      fetch(url).then(
        (response) => (response.ok ? response.text() : ""),
        () => "",
      ),
    ),
  )
  const key = `${choice}\n${changesText}\n${historyText}`
  if (key === answer) return
  answer = key
  history = historyText ? (JSON.parse(historyText) as History) : undefined
  const changes = changesText ? (JSON.parse(changesText) as Changes) : undefined

  // The diagrams on screen are the later side: files on disk, or a commit read from git.
  const head = changes?.head ?? null
  if (head !== shownHead) {
    shownHead = head
    reload()
  }
  if (!changes) return void (viewer.diff = undefined)
  viewer.diff = {
    base: changes.base,
    label: changes.label,
    changed: changes.changed,
    dirty: changes.dirty,
    loadBase: (path) => at(changes.base)(path).catch(() => undefined),
    choices: choices(),
    selected: choice,
    onChoose: choose,
  }
}

// A new loader drops the viewer's cache, so diagrams the agent just edited show up.
const reload = () => (viewer.load = shownHead ? at(shownHead) : fetchLoader(new URL("./diagrams/", location.href)))
reload()
viewer.trail = readHash()

// Keep the position in the hash, so a reload of the page comes back to the same depth.
viewer.addEventListener("fathom-navigate", (event) => {
  const { ids } = (event as CustomEvent<{ ids: string[] }>).detail
  const hash = ids.map(encodeURIComponent).join("/")
  if (hash !== location.hash.slice(1)) window.history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search)
})

// The agent edits diagrams while this page is open. Ask again every few seconds: a diagram whose
// source did not change is left exactly as it is, zoom and open note included.
const refresh = () => {
  if (document.visibilityState !== "visible") return
  // A commit never changes, so only files on disk need asking for again.
  if (!shownHead) reload()
  void compare()
}
void compare()
setInterval(refresh, 3000)
document.addEventListener("visibilitychange", refresh)

// The OpenCode command opens this page with ?theme=dark or ?theme=light, to match the app.
const theme = new URLSearchParams(location.search).get("theme")
if (theme === "light" || theme === "dark") viewer.setAttribute("theme", theme)
