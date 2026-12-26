import {
  INDEX,
  describeDiff,
  diffDiagram,
  dirname,
  isEmptyDiff,
  nodeId,
  parseDiagram,
  resolveTarget,
  svgStructure,
  type ChangeStatus,
  type DiagramDiff,
  type ParsedDiagram,
} from "@fathom-fly/core"
import type { Mermaid, MermaidConfig, RenderResult } from "mermaid"
import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js"
import { renderMarkdown } from "./markdown.ts"
import { findNode, markNode, nodeLabel, paintChange, tintNode } from "./nodes.ts"
import { adoptStyles } from "./styles.ts"
import { createViewport, type Box, type Viewport, type WheelMode } from "./viewport.ts"

/** Two versions of the diagram tree to compare: the one `load` serves, and an earlier one. */
export interface FathomDiff {
  /** What the earlier version is called, such as `HEAD` or `main`. */
  base: string
  /** The comparison in words, to follow "changed": `since HEAD`, `in a1b2c3d`. Defaults to `since` and the base. */
  label?: string
  /** Root-relative paths of the diagrams that differ, and how. */
  changed: Record<string, ChangeStatus>
  /** Diagrams from which a changed one can be reached by diving, changed ones included. */
  dirty: string[]
  /** The earlier source of a diagram, or `undefined` when it did not exist then. */
  loadBase: (path: string) => string | undefined | Promise<string | undefined>
  /** Other comparisons the reader may pick, in groups: commits, branches. Shown as a menu. */
  choices?: { label: string; items: { id: string; label: string }[] }[]
  /** The id of the choice in effect. */
  selected?: string
  onChoose?: (id: string) => void
}

export interface FathomProps {
  /**
   * Returns the Mermaid source for a root-relative diagram path. Called lazily,
   * once per path. Pass a new function to drop the cache and reload in place.
   */
  load: (path: string) => string | Promise<string>
  /** Entry diagram. Defaults to `fathom.mmd`. */
  root?: string
  /** Node ids dived through from the root. Set it to navigate; read it back from `onNavigate`. */
  trail?: string[]
  onNavigate?: (state: { ids: string[]; paths: string[] }) => void
  /**
   * Shows what changed since an earlier version: added, changed and removed
   * nodes and edges are colored, and dive nodes that lead to a change are
   * flagged. Pass a new object when the comparison changes.
   */
  diff?: FathomDiff
  /** Defaults to `auto`, which follows the system color scheme. */
  theme?: "light" | "dark" | "auto"
  /** Defaults to `auto`: a mouse wheel or pinch zooms, a two-finger scroll pans. */
  wheel?: WheelMode
  /** Extra Mermaid config, merged under the viewer's theme. */
  mermaidConfig?: MermaidConfig
  /** Supplies Mermaid. Defaults to a dynamic `import("mermaid")`. */
  mermaid?: () => Promise<Mermaid>
  class?: string
}

interface Crumb {
  path: string
  /** The node dived through to get here. Absent on the root. */
  via?: string
  title: string
}

interface Target {
  dive?: string
  info?: string
}

interface Popover {
  node: string
  el: SVGGElement
  label: string
  body: string
  dive?: string
  left: number
  width: number
  top?: number
  bottom?: number
  maxHeight: number
}

/** What the changes panel says about the diagram on screen. */
interface Report {
  change?: ChangeStatus
  /** Which version is drawn. */
  view: "before" | "after"
  /** Whether there is an earlier version to flip to. */
  flips: boolean
  lines: { text: string; kind?: "added" | "removed" | "changed" }[]
}

type Status = { kind: "idle" | "loading" | "ready" } | { kind: "error"; path: string; message: string }
/** How a newly shown diagram arrives. `refresh` leaves an unchanged diagram exactly as it is. */
type Mode = "none" | "keep" | "refresh" | "in" | "out"

let instances = 0

function titleOf(path: string, parsed?: ParsedDiagram): string {
  if (parsed?.title) return parsed.title
  const file = path.slice(path.lastIndexOf("/") + 1)
  if (file !== INDEX) return file.replace(/\.fathom\.mmd$|\.mmd$/, "")
  const dir = dirname(path)
  return dir ? dir.slice(dir.lastIndexOf("/") + 1) : "Overview"
}

const KEYS: [string, string][] = [
  ["Tab", "Next clickable node"],
  ["Enter", "Dive in or open the note"],
  ["Esc", "Close the note, or go back up"],
  ["Arrows / h j k l", "Pan (Shift for bigger steps)"],
  ["+ / -", "Zoom in and out"],
  ["0", "Fit the diagram"],
  ["d", "Show or hide changes"],
  ["b", "Flip between before and after"],
  ["1", "Actual size"],
  ["?", "Show or hide this list"],
]

export function Fathom(props: FathomProps) {
  let rootEl!: HTMLDivElement
  let stageEl!: HTMLDivElement
  let contentEl!: HTMLDivElement
  let popoverEl: HTMLDivElement | undefined
  let viewport: Viewport | undefined
  let mermaid: Promise<Mermaid> | undefined

  // Signal reads lag their writes until the next flush, so the imperative
  // code below works from these plain copies and mirrors them into signals.
  let trail: Crumb[] = []
  let rootPath = INDEX
  let open: Popover | undefined
  let helpOpen = false
  let seq = 0
  let renders = 0
  let navigating = false
  let quietFocus = false
  let disposed = false
  let shown: { path: string; source: string; dark: boolean; diff: string } | undefined
  let diffOn = true
  let side: "before" | "after" = "after"
  let diffVersion = 0
  const befores = new Map<string, Promise<string | undefined>>()
  const instance = ++instances
  const sources = new Map<string, Promise<string>>()

  const [crumbs, setCrumbs] = createSignal<Crumb[]>([])
  const [status, setStatus] = createSignal<Status>({ kind: "idle" })
  const [popover, setPopover] = createSignal<Popover | undefined>(undefined)
  const [help, setHelp] = createSignal(false)
  const [scale, setScale] = createSignal(1)
  const [diffing, setDiffing] = createSignal(true)
  const [report, setReport] = createSignal<Report | undefined>(undefined)
  const [listed, setListed] = createSignal(false)
  const tally = createMemo(() => {
    const count = (kind: string) => report()?.lines.filter((line) => line.kind === kind).length ?? 0
    return { added: count("added"), removed: count("removed"), changed: count("changed") }
  })
  const changeCount = createMemo(() => Object.keys(props.diff?.changed ?? {}).length)
  const choiceCount = createMemo(() => (props.diff?.choices ?? []).reduce((sum, group) => sum + group.items.length, 0))
  const media = window.matchMedia("(prefers-color-scheme: dark)")
  const [systemDark, setSystemDark] = createSignal(media.matches)
  const dark = createMemo(() => props.theme === "dark" || (props.theme !== "light" && systemDark()))
  const failure = createMemo(() => {
    const current = status()
    return current.kind === "error" ? current : undefined
  })

  const loadSource = (path: string): Promise<string> => {
    let source = sources.get(path)
    if (!source) {
      source = Promise.resolve().then(() => props.load(path))
      sources.set(path, source)
      source.catch(() => sources.delete(path))
    }
    return source
  }

  const loadBefore = (diff: FathomDiff, path: string): Promise<string | undefined> => {
    let before = befores.get(path)
    if (!before) {
      before = Promise.resolve()
        .then(() => diff.loadBase(path))
        .catch(() => undefined)
      befores.set(path, before)
    }
    return before
  }

  const loadMermaid = () => (mermaid ??= props.mermaid ? props.mermaid() : import("mermaid").then((module) => module.default))

  const closePopover = (refocus: boolean) => {
    if (!open) return
    const { el } = open
    open = undefined
    setPopover(undefined)
    if (refocus && el.isConnected) el.focus({ preventScroll: true })
  }

  const setHelpOpen = (next: boolean) => {
    helpOpen = next
    setHelp(next)
  }

  const ensureViewport = () =>
    (viewport ??= createViewport(stageEl, contentEl, {
      wheel: () => props.wheel ?? "auto",
      // The breadcrumbs sit over the top edge and the zoom controls over the bottom.
      inset: { top: 48, bottom: 48 },
      onChange: (transform) => {
        setScale(transform.k)
        closePopover(false)
      },
    }))

  /** An element's box in content coordinates. */
  const boxOf = (el: Element): Box => {
    const rect = el.getBoundingClientRect()
    const base = contentEl.getBoundingClientRect()
    const k = viewport?.get().k ?? 1
    return { x: (rect.left - base.left) / k, y: (rect.top - base.top) / k, width: rect.width / k, height: rect.height / k }
  }

  const openPopover = (node: string, el: SVGGElement, target: Target) => {
    if (open?.node === node) return closePopover(false)
    const rect = el.getBoundingClientRect()
    const base = rootEl.getBoundingClientRect()
    const width = Math.min(340, base.width - 24)
    const center = rect.left + rect.width / 2 - base.left
    const left = Math.min(Math.max(center, 12 + width / 2), base.width - 12 - width / 2)
    const spaceBelow = base.bottom - rect.bottom
    const spaceAbove = rect.top - base.top
    const below = spaceBelow >= 180 || spaceBelow >= spaceAbove
    open = {
      node,
      el,
      label: nodeLabel(el, node),
      body: target.info ?? "",
      ...(target.dive !== undefined && { dive: target.dive }),
      left,
      width,
      ...(below ? { top: rect.bottom - base.top + 10 } : { bottom: base.bottom - rect.top + 10 }),
      maxHeight: Math.max(80, (below ? spaceBelow : spaceAbove) - 22),
    }
    setPopover(open)
    requestAnimationFrame(() => popoverEl?.focus({ preventScroll: true }))
  }

  const decorate = (svg: SVGSVGElement, parsed: ParsedDiagram, path: string) => {
    const targets = new Map<string, Target>()
    const entry = (node: string) => targets.get(node) ?? targets.set(node, {}).get(node)!
    for (const dive of parsed.dives) {
      const resolved = resolveTarget(path, dive.target)
      if (resolved !== undefined) entry(dive.node).dive = resolved
    }
    for (const info of parsed.infos) entry(info.node).info = info.body

    for (const [node, target] of targets) {
      const el = findNode(svg, node)
      if (!el) {
        console.warn(`[fathom] ${path}: no node "${node}" in the rendered diagram`)
        continue
      }
      const label = nodeLabel(el, node)
      el.classList.add("fathom-node")
      el.setAttribute("tabindex", "0")
      el.setAttribute("role", "button")
      el.setAttribute("aria-label", target.info !== undefined ? `${label}: show note` : `${label}: dive in`)
      const marker = target.dive !== undefined ? "dive" : "info"
      tintNode(el, marker)
      markNode(el, marker)

      const activate = () => {
        if (navigating) return
        if (target.info !== undefined) openPopover(node, el, target)
        else if (target.dive !== undefined) void dive(node, el, target.dive)
      }
      el.addEventListener("click", () => {
        if (!viewport?.dragged()) activate()
      })
      el.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        event.preventDefault()
        event.stopPropagation()
        activate()
      })
      el.addEventListener("focus", () => {
        if (!quietFocus && el.matches(":focus-visible")) viewport?.reveal(boxOf(el))
      })
      if (target.dive !== undefined) {
        const prefetch = () => void loadSource(target.dive!).catch(() => {})
        el.addEventListener("pointerenter", prefetch)
        el.addEventListener("focus", prefetch)
      }
    }
    // Everything left over is a plain node. Unmarked subgraphs keep Mermaid's look.
    for (const el of svg.querySelectorAll<SVGGElement>("g.node, g.participant")) {
      if (!el.classList.contains("fathom-node")) tintNode(el, "plain")
    }
  }

  /** Colors what the diff found in the drawn version, and flags the dive nodes that lead to changes. */
  const paint = (svg: SVGSVGElement, parsed: ParsedDiagram, path: string, diff: FathomDiff, delta: DiagramDiff | undefined, view: "before" | "after") => {
    if (delta && view === "after") {
      for (const key of [...delta.nodes.added, ...delta.edges.added]) paintChange(svg, key, "added")
    } else if (delta) {
      for (const key of [...delta.nodes.removed, ...delta.edges.removed]) paintChange(svg, key, "removed")
    }
    if (delta) {
      for (const key of [...delta.nodes.changed, ...delta.edges.changed]) paintChange(svg, key, "changed")
      // A reworded note or a retargeted dive changes nothing Mermaid draws, so mark its node.
      // A node that is already marked keeps its first mark.
      for (const id of delta.directives) for (const kind of "nsp") paintChange(svg, `${kind}:${id}`, "changed")
    }
    for (const dive of parsed.dives) {
      const target = resolveTarget(path, dive.target)
      if (target !== undefined && diff.dirty.includes(target)) findNode(svg, dive.node)?.classList.add("fathom-dirty")
    }
  }

  const reportOf = (change: ChangeStatus | undefined, delta: DiagramDiff | undefined, view: "before" | "after", flips: boolean): Report => {
    const lines: Report["lines"] = []
    if (change === "added") lines.push({ text: "New diagram", kind: "added" })
    else if (change === "modified" && !flips) lines.push({ text: "The earlier version could not be drawn" })
    else if (delta && isEmptyDiff(delta)) lines.push({ text: "Only comments, @covers or layout changed" })
    else if (delta) {
      for (const text of describeDiff(delta)) {
        lines.push({ text, kind: text.startsWith("+") ? "added" : text.startsWith("-") ? "removed" : "changed" })
      }
    }
    return { ...(change && { change }), view, flips, lines }
  }

  const mount = (result: RenderResult, parsed: ParsedDiagram, crumb: Crumb): SVGSVGElement | undefined => {
    contentEl.innerHTML = result.svg
    const svg = contentEl.querySelector("svg")
    if (!svg) return undefined
    svg.setAttribute("width", String(result.width))
    svg.setAttribute("height", String(result.height))
    // Mermaid marks the drawing as one image, which would hide the clickable nodes from assistive technology.
    svg.setAttribute("role", "group")
    svg.setAttribute("aria-label", crumb.title)
    decorate(svg, parsed, crumb.path)
    return svg
  }

  const commit = (next: Crumb[]) => {
    trail = next
    setCrumbs(next)
    props.onNavigate?.({ ids: next.slice(1).map((crumb) => crumb.via ?? ""), paths: next.map((crumb) => crumb.path) })
  }

  /** Loads and renders the last crumb of `next`, then makes `next` the trail. */
  const show = async (next: Crumb[], mode: Mode, from?: string) => {
    const token = ++seq
    const last = next.at(-1)
    if (!last) return
    // A refresh that changes nothing must not disturb an open note.
    if (mode !== "refresh") closePopover(false)
    const hadFocus = rootEl.matches(":focus-within")
    const slow = setTimeout(() => token === seq && setStatus({ kind: "loading" }), 250)
    try {
      const [source, api] = await Promise.all([loadSource(last.path), loadMermaid()])
      const parsed = parseDiagram(source)
      const isDark = dark()
      const diff = diffOn ? props.diff : undefined
      const change = diff?.changed[last.path]
      const before = diff && change === "modified" ? await loadBefore(diff, last.path) : undefined
      let view: "before" | "after" = before !== undefined && side === "before" ? "before" : "after"
      const diffKey = diff ? `${diffVersion}:${view}` : ""
      if (mode === "refresh" && shown?.path === last.path && shown.source === source && shown.dark === isDark && shown.diff === diffKey) {
        if (token === seq && !disposed) setStatus({ kind: "ready" })
        return
      }
      closePopover(false)
      const draw = (text: string) =>
        api.render(`fathom-${instance}-${++renders}`, text, {
          config: { ...props.mermaidConfig, theme: isDark ? "dark" : "default" },
        })
      const current = await draw(source)
      let result = current
      let drawn = parsed
      let delta: DiagramDiff | undefined
      let flips = false
      if (before !== undefined) {
        // An earlier version that no longer renders is no reason to hide the current one.
        const earlier = await draw(before).catch(() => undefined)
        if (earlier) {
          const old = parseDiagram(before)
          delta = diffDiagram({ structure: svgStructure(earlier.svg), parsed: old }, { structure: svgStructure(current.svg), parsed })
          flips = true
          if (view === "before") [result, drawn] = [earlier, old]
        } else view = "after"
      }
      if (token !== seq || disposed) return
      shown = { path: last.path, source, dark: isDark, diff: diffKey }

      const crumb = { ...last, title: titleOf(last.path, parsed) }
      const svg = mount(result, drawn, crumb)
      if (svg && diff) paint(svg, drawn, last.path, diff, delta, view)
      setReport(diff ? reportOf(change, delta, view, flips) : undefined)
      const vp = ensureViewport()
      vp.resize(result.width, result.height)
      const fit = vp.fitted()
      const origin = mode === "out" && from !== undefined && svg ? findNode(svg, from) : undefined

      if (mode === "keep") {
        contentEl.style.opacity = ""
      } else if (mode === "none" || mode === "refresh") {
        contentEl.style.opacity = ""
        void vp.set(fit)
      } else {
        // Diving in, the new diagram grows out of the node. Surfacing, the parent pulls back from it.
        const k = fit.k * 0.6
        const small = {
          k,
          x: fit.x + (result.width * (fit.k - k)) / 2,
          y: fit.y + (result.height * (fit.k - k)) / 2,
        }
        void vp.set(origin ? vp.framed(boxOf(origin), 0) : mode === "in" ? small : fit)
        contentEl.style.opacity = "0"
        contentEl.getBoundingClientRect()
        void vp.set(fit, true)
        contentEl.style.opacity = ""
      }

      commit([...next.slice(0, -1), crumb])
      setStatus({ kind: "ready" })
      if (hadFocus) {
        quietFocus = true
        ;(origin ?? stageEl).focus({ preventScroll: true })
        quietFocus = false
      }
    } catch (error) {
      if (token !== seq || disposed) return
      contentEl.replaceChildren()
      shown = undefined
      contentEl.style.opacity = ""
      commit(next)
      setStatus({ kind: "error", path: last.path, message: error instanceof Error ? error.message : String(error) })
    } finally {
      clearTimeout(slow)
    }
  }

  const dive = async (node: string, el: SVGGElement, target: string) => {
    if (navigating || !viewport) return
    navigating = true
    try {
      closePopover(false)
      void loadSource(target).catch(() => {})
      const zoomed = viewport.set(viewport.framed(boxOf(el), 0), true)
      contentEl.style.opacity = "0"
      await zoomed
      await show([...trail, { path: target, via: node, title: titleOf(target) }], "in")
    } finally {
      navigating = false
    }
  }

  /** Surfaces to the crumb at `index`, by default one level up. */
  const surface = async (index = trail.length - 2) => {
    if (navigating || index < 0 || index >= trail.length - 1) return
    navigating = true
    try {
      const from = trail[index + 1]?.via
      if (viewport && status().kind === "ready") {
        const { k, x, y } = viewport.get()
        const center = { x: stageEl.clientWidth / 2, y: stageEl.clientHeight / 2 }
        const shrunk = viewport.set({ k: k * 0.6, x: center.x - (center.x - x) * 0.6, y: center.y - (center.y - y) * 0.6 }, true)
        contentEl.style.opacity = "0"
        await shrunk
      }
      await show(trail.slice(0, index + 1), "out", from)
    } finally {
      navigating = false
    }
  }

  /** Walks `ids` down from the root, stopping at the first id that is not a dive. */
  const navigate = async (root: string, ids: string[], mode: Mode = "none") => {
    const token = ++seq
    rootPath = root
    const next: Crumb[] = [{ path: root, title: titleOf(root) }]
    for (const id of ids) {
      const current = next.at(-1)!
      const parsed = await loadSource(current.path).then(parseDiagram, () => undefined)
      if (token !== seq || disposed) return
      if (!parsed) break
      current.title = titleOf(current.path, parsed)
      const target = parsed.dives.find((candidate) => candidate.node === id)
      const path = target && resolveTarget(current.path, target.target)
      if (path === undefined) break
      next.push({ path, via: id, title: titleOf(path) })
    }
    await show(next, mode)
  }

  createEffect(
    () => ({ root: props.root ?? INDEX, load: props.load, ids: props.trail, key: props.trail?.join("\n") }),
    (next, previous) => {
      if (!previous || next.root !== previous.root) {
        sources.clear()
        void navigate(next.root, next.ids ?? [])
      } else if (next.load !== previous.load) {
        // A new loader means the sources may have changed: reload, staying where the reader is.
        // The trail prop is only where the host last sent us, so it counts only if it changed too.
        sources.clear()
        const here = trail.slice(1).map((crumb) => crumb.via ?? "")
        void navigate(next.root, next.ids && next.key !== previous.key ? next.ids : here, "refresh")
      } else if (next.ids && next.key !== trail.slice(1).map((crumb) => crumb.via).join("\n")) {
        void navigate(next.root, next.ids)
      }
    },
  )

  // A new comparison: forget the earlier sources and redraw, staying put.
  createEffect(
    () => props.diff,
    () => {
      diffVersion++
      befores.clear()
      if (trail.length) void show(trail, "refresh")
    },
    { defer: true },
  )

  const setDiffOn = (next: boolean) => {
    diffOn = next
    setDiffing(next)
    if (trail.length) void show(trail, "keep")
  }
  const setSide = (next: "before" | "after") => {
    if (side === next) return
    side = next
    // The two versions are laid out differently, so fit the one that arrives.
    if (diffOn && trail.length) void show(trail, "none")
  }

  createEffect(
    () => dark(),
    () => {
      if (trail.length) void show(trail, "keep")
    },
    { defer: true },
  )

  onSettled(() => {
    adoptStyles(rootEl)
    const onScheme = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    media.addEventListener("change", onScheme)
    return () => {
      disposed = true
      media.removeEventListener("change", onScheme)
      viewport?.destroy()
    }
  })

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    const handled = () => {
      event.preventDefault()
      event.stopPropagation()
    }
    if (event.key === "Escape" || event.key === "Backspace") {
      if (open) closePopover(true)
      else if (helpOpen) setHelpOpen(false)
      else if (trail.length > 1) void surface()
      // At the root with nothing open, leave Escape for the host page.
      else return
      return handled()
    }
    if (!viewport || (event.target as Element).closest(".fathom-popover")) return
    const step = event.shiftKey ? 240 : 80
    switch (event.key) {
      case "ArrowLeft":
      case "h":
        viewport.panBy(step, 0)
        break
      case "ArrowRight":
      case "l":
        viewport.panBy(-step, 0)
        break
      case "ArrowUp":
      case "k":
        viewport.panBy(0, step)
        break
      case "ArrowDown":
      case "j":
        viewport.panBy(0, -step)
        break
      case "+":
      case "=":
        viewport.zoomBy(1.3)
        break
      case "-":
      case "_":
        viewport.zoomBy(1 / 1.3)
        break
      case "0":
        void viewport.set(viewport.fitted(), true)
        break
      case "1":
        viewport.zoomBy(1 / viewport.get().k)
        break
      case "?":
        setHelpOpen(!helpOpen)
        break
      case "d":
        if (!props.diff) return
        setDiffOn(!diffOn)
        break
      case "b":
        if (!diffOn || !report()?.flips) return
        setSide(side === "before" ? "after" : "before")
        break
      default:
        return
    }
    handled()
  }

  return (
    <div
      ref={(el) => (rootEl = el)}
      class={["fathom", props.class]}
      data-theme={dark() ? "dark" : "light"}
      data-status={status().kind}
      onKeyDown={onKeyDown}
    >
      <div
        ref={(el) => (stageEl = el)}
        class="fathom-stage"
        tabindex="0"
        role="group"
        aria-label="Diagram. Press ? for keyboard controls."
        onPointerDown={(event) => {
          if (!(event.target as Element).closest(".fathom-node")) closePopover(false)
        }}
      >
        <div ref={(el) => (contentEl = el)} class="fathom-content" />
      </div>

      <Show when={status().kind === "loading"}>
        <div class="fathom-status" role="status">
          Loading…
        </div>
      </Show>
      <Show when={failure()}>
        {(error) => (
          <div class="fathom-status">
            <div class="fathom-error" role="alert">
              <h2>Could not show this diagram</h2>
              <p>{error().path}</p>
              <pre>{error().message}</pre>
            </div>
          </div>
        )}
      </Show>

      <nav aria-label="Diagram path">
        <ol class="fathom-crumbs">
          <For each={crumbs()} keyed={(crumb) => `${crumb.via ?? ""}\n${crumb.path}`}>
            {(crumb, index) => (
              <li>
                <button
                  type="button"
                  aria-current={index() === crumbs().length - 1 ? "location" : undefined}
                  onClick={() => void surface(index())}
                >
                  {crumb().title}
                  <Show when={diffing() && props.diff?.dirty.includes(crumb().path)}>
                    <span class="fathom-dot" title="Changes here or below" />
                  </Show>
                </button>
              </li>
            )}
          </For>
        </ol>
      </nav>

      <Show when={popover()}>
        {(current) => (
          <div
            ref={(el) => (popoverEl = el)}
            class="fathom-popover"
            role="dialog"
            aria-label={current().label}
            tabindex="-1"
            style={{
              left: `${current().left}px`,
              width: `${current().width}px`,
              top: current().top === undefined ? "auto" : `${current().top}px`,
              bottom: current().bottom === undefined ? "auto" : `${current().bottom}px`,
              "max-height": `${current().maxHeight}px`,
            }}
          >
            <h2>{current().label}</h2>
            <div>{renderMarkdown(current().body)}</div>
            <Show when={current().dive}>
              <div class="fathom-popover-actions">
                <button
                  type="button"
                  class="fathom-primary"
                  onClick={() => {
                    const target = open
                    if (target?.dive !== undefined) void dive(target.node, target.el, target.dive)
                  }}
                >
                  Dive in
                </button>
              </div>
            </Show>
          </div>
        )}
      </Show>

      <Show when={help()}>
        <div class="fathom-help" role="dialog" aria-label="Keyboard controls">
          <h2>Keyboard</h2>
          <dl>
            <For each={KEYS}>
              {([keys, action]) => (
                <>
                  <dt>
                    <kbd>{keys}</kbd>
                  </dt>
                  <dd>{action}</dd>
                </>
              )}
            </For>
          </dl>
        </div>
      </Show>

      <Show when={(changeCount() > 0 || choiceCount() > 1) && props.diff}>
        {(diff) => (
          <div class="fathom-changes" role="region" aria-label="Changes">
            <Show when={diffing() && listed() && report()?.lines.length}>
              <ul class="fathom-changes-list">
                <For each={report()?.lines ?? []} keyed={(line) => line.text}>
                  {(line) => <li class={line().kind ? `fathom-line-${line().kind}` : undefined}>{line().text}</li>}
                </For>
              </ul>
            </Show>
            <div class="fathom-changes-bar">
              <button
                type="button"
                aria-pressed={diffing() ? "true" : "false"}
                title={`${changeCount()} diagram${changeCount() === 1 ? "" : "s"} changed ${diff().label ?? `since ${diff().base}`} (d)`}
                onClick={() => setDiffOn(!diffOn)}
              >
                Changes · {changeCount()}
              </button>
              <Show when={diffing() && report()?.lines.length}>
                <button
                  type="button"
                  class="fathom-tally"
                  aria-expanded={listed() ? "true" : "false"}
                  title="List the changes in this diagram"
                  onClick={() => setListed(!listed())}
                >
                  <Show when={tally().added}>
                    <span class="fathom-line-added">+{tally().added}</span>
                  </Show>
                  <Show when={tally().removed}>
                    <span class="fathom-line-removed">−{tally().removed}</span>
                  </Show>
                  <Show when={tally().changed}>
                    <span class="fathom-line-changed">~{tally().changed}</span>
                  </Show>
                  <Show when={!tally().added && !tally().removed && !tally().changed}>
                    <span>{report()?.lines[0]?.text}</span>
                  </Show>
                </button>
              </Show>
              <Show when={diffing() && report()?.flips}>
                <span class="fathom-changes-sep" />
                <button type="button" aria-pressed={report()?.view === "before" ? "true" : "false"} title="The earlier version (b)" onClick={() => setSide("before")}>
                  Before
                </button>
                <button type="button" aria-pressed={report()?.view === "after" ? "true" : "false"} title="The current version (b)" onClick={() => setSide("after")}>
                  After
                </button>
              </Show>
              <Show when={choiceCount() > 1}>
                <span class="fathom-changes-sep" />
                <select aria-label="What to compare" title={`Changed ${diff().label ?? `since ${diff().base}`}`} onChange={(event) => diff().onChoose?.(event.currentTarget.value)}>
                  <For each={diff().choices ?? []} keyed={(group) => group.label}>
                    {(group) => (
                      <optgroup label={group().label}>
                        <For each={group().items} keyed={(item) => item.id}>
                          {(item) => (
                            <option value={item().id} selected={item().id === (diff().selected ?? "")}>
                              {item().label}
                            </option>
                          )}
                        </For>
                      </optgroup>
                    )}
                  </For>
                </select>
              </Show>
            </div>
          </div>
        )}
      </Show>

      <div class="fathom-controls" role="toolbar" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" onClick={() => viewport?.zoomBy(1 / 1.3)}>
          −
        </button>
        <button type="button" aria-label="Fit diagram" title="Fit diagram" onClick={() => viewport && void viewport.set(viewport.fitted(), true)}>
          {Math.round(scale() * 100)}%
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => viewport?.zoomBy(1.3)}>
          +
        </button>
        <button type="button" aria-label="Keyboard controls" aria-expanded={help() ? "true" : "false"} onClick={() => setHelpOpen(!helpOpen)}>
          ?
        </button>
      </div>
    </div>
  )
}
