/** Finds and marks the SVG elements Mermaid drew for a node id. */

const SVG = "http://www.w3.org/2000/svg"

/**
 * Mermaid 13 puts `data-id` on the group it draws for every node, subgraph
 * and sequence participant, in every diagram type.
 */
export function findNode(svg: SVGSVGElement, id: string): SVGGElement | undefined {
  for (const el of svg.querySelectorAll<SVGGElement>("g.node, g.cluster, g.participant")) {
    if (el.dataset.id === id) return el
  }
  return undefined
}

/** The lines of text Mermaid drew inside a node. */
export function nodeLines(el: SVGGElement, fallback: string): string[] {
  const parts = [...el.querySelectorAll("text, foreignObject")].flatMap((part) => {
    // Each line of a label is a tspan with an `x` of its own.
    const lines = part.querySelectorAll(":scope > tspan[x]")
    return [...(lines.length ? lines : [part])].map((line) => line.textContent?.replace(/\s+/g, " ").trim() ?? "")
  })
  // A sequence participant draws its name twice, at the top and the bottom.
  const lines = [...new Set(parts.filter(Boolean))]
  return lines.length ? lines : [fallback]
}

export type Marker = "dive" | "info"
export type Kind = Marker | "plain"

const SHAPES = "rect, path, polygon, circle, ellipse"
// The theme variables Mermaid fills and outlines an unstyled node with.
const FILLS = new Set(["var(--_mb)", "var(--_sbg)", "var(--_ab)"])
const STROKES = new Set(["var(--_nb)", "var(--_ar)"])

/**
 * Colors a node by what clicking it does. Only shapes drawn in Mermaid's
 * default node colors are recolored, so a node the author styled with
 * `style` or `classDef` keeps its look. A subgraph keeps its fill and takes
 * the outline only.
 */
export function tintNode(el: SVGGElement, kind: Kind): void {
  el.classList.add(`fathom-kind-${kind}`)
  const cluster = el.classList.contains("cluster")
  // Class, entity and sequence diagrams give each node a palette color of its own.
  const palette = el.dataset.colorId !== undefined
  for (const shape of el.querySelectorAll<SVGElement>(SHAPES)) {
    if (shape.closest(".fathom-badge")) continue
    const fill = shape.getAttribute("fill")
    const stroke = shape.getAttribute("stroke")
    if (!cluster && fill && (FILLS.has(fill) || (palette && fill.startsWith("#")))) shape.classList.add("fathom-fill")
    if (stroke && (STROKES.has(stroke) || ((palette || cluster) && stroke.startsWith("#")))) shape.classList.add("fathom-stroke")
  }
}

/**
 * The point on a node's outline nearest its upper right, in the node's own
 * coordinates. Weighing rightward over upward puts it on the corner of a
 * box, on the curve of a rounded end, and on the right-hand point of a
 * diamond, so a badge centered there always touches the shape.
 */
function anchor(frame: SVGGraphicsElement): { x: number; y: number } | undefined {
  const shapes = frame instanceof SVGGeometryElement ? [frame] : [...frame.querySelectorAll<SVGGeometryElement>(`:scope > :is(${SHAPES})`)]
  let best: { x: number; y: number } | undefined
  let bestScore = -Infinity
  for (const shape of shapes) {
    if (shape.classList.contains("fathom-focus")) continue
    const length = shape.getTotalLength()
    if (!(length > 0)) continue
    const matrix = shape.transform.baseVal.consolidate()?.matrix
    const steps = Math.min(600, Math.max(64, Math.ceil(length)))
    for (let i = 0; i < steps; i++) {
      const raw = shape.getPointAtLength((length * i) / steps)
      const point = matrix ? raw.matrixTransform(matrix) : raw
      const score = point.x - 0.6 * point.y
      if (score > bestScore) {
        bestScore = score
        best = { x: point.x, y: point.y }
      }
    }
  }
  return best
}

/**
 * The part of a node's group that draws its box. A sequence participant is
 * drawn at the top and bottom, and a subgraph's group holds its children, so
 * for those it is only the box that names the node.
 */
function frameOf(el: SVGGElement): SVGGraphicsElement {
  return (
    el.querySelector<SVGGraphicsElement>(":scope > g.actor-top") ??
    (el.classList.contains("cluster") ? el.querySelector<SVGGraphicsElement>(":scope > rect, :scope > path") : null) ??
    el
  )
}

export type Change = "added" | "removed" | "changed"

/**
 * Marks what a diff found. Mermaid tags every element it draws for a
 * statement with `data-ast`, which is the key the diff reports: a node,
 * subgraph or participant gets a colored halo, an edge or message is
 * recolored along with its label.
 */
export function paintChange(svg: SVGSVGElement, key: string, change: Change): void {
  for (const el of svg.querySelectorAll<SVGGElement>("g[data-ast]")) {
    if (el.dataset.ast !== key || el.classList.contains("fathom-diff")) continue
    el.classList.add("fathom-diff", `fathom-diff-${change}`)
    if (key.startsWith("e:") || key.startsWith("m:")) {
      el.classList.add("fathom-diff-edge")
      // A flowchart draws an edge's label apart from the edge, under the same data-id.
      for (const label of svg.querySelectorAll<SVGGElement>("g.edgeLabel")) {
        if (el.dataset.id !== undefined && label.dataset.id === el.dataset.id) {
          label.classList.add("fathom-diff", `fathom-diff-${change}`, "fathom-diff-edge")
        }
      }
      continue
    }
    const box = frameOf(el).getBBox()
    const halo = document.createElementNS(SVG, "rect")
    halo.setAttribute("class", "fathom-halo")
    halo.setAttribute("x", String(box.x - 5))
    halo.setAttribute("y", String(box.y - 5))
    halo.setAttribute("width", String(box.width + 10))
    halo.setAttribute("height", String(box.height + 10))
    halo.setAttribute("rx", "9")
    halo.setAttribute("aria-hidden", "true")
    // First, so a subgraph's halo sits behind the nodes inside it.
    el.prepend(halo)
  }
}

/** Adds the badge that tells a dive node from an info node, and a keyboard focus ring. */
export function markNode(el: SVGGElement, marker: Marker): void {
  const frame = frameOf(el)
  const box = frame.getBBox()

  const ring = document.createElementNS(SVG, "rect")
  ring.setAttribute("class", "fathom-focus")
  ring.setAttribute("x", String(box.x - 5))
  ring.setAttribute("y", String(box.y - 5))
  ring.setAttribute("width", String(box.width + 10))
  ring.setAttribute("height", String(box.height + 10))
  ring.setAttribute("rx", "8")
  el.append(ring)

  const badge = document.createElementNS(SVG, "g")
  badge.setAttribute("class", `fathom-badge fathom-badge-${marker}`)
  const at = anchor(frame) ?? { x: box.x + box.width, y: box.y }
  badge.setAttribute("transform", `translate(${at.x}, ${at.y})`)
  badge.setAttribute("aria-hidden", "true")

  const disc = document.createElementNS(SVG, "circle")
  disc.setAttribute("r", "8")
  badge.append(disc)

  const glyph = document.createElementNS(SVG, "path")
  glyph.setAttribute(
    "d",
    marker === "dive"
      ? // Down arrow: this node goes deeper.
        "M0 -4.2 V3.6 M-3.4 0.4 L0 3.8 L3.4 0.4"
      : // Lowercase i: this node has a note.
        "M0 -0.6 V4 M0 -3.9 V-3.7",
  )
  badge.append(glyph)
  el.append(badge)
}
