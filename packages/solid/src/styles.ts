/** The viewer's stylesheet, adopted into whichever document or shadow root hosts it. */
export const styles = /* css */ `
.fathom {
  --fathom-bg: #ffffff;
  --fathom-fg: #1a1d2e;
  --fathom-muted: #62677f;
  --fathom-surface: #ffffff;
  --fathom-border: #d9dbe7;
  --fathom-accent: #0b7285;
  --fathom-accent-fg: #ffffff;
  --fathom-info: #1f7a45;
  --fathom-dive-fill: #f0f1fe;
  --fathom-dive-stroke: #6a6fdc;
  --fathom-info-fill: #e6f6ec;
  --fathom-info-stroke: #2f9e5b;
  --fathom-plain-fill: #f1f2f4;
  --fathom-plain-stroke: #a3a8b4;
  --fathom-added: #1a9c4b;
  --fathom-removed: #d6336c;
  --fathom-changed: #d9780a;
  --fathom-shadow: 0 8px 28px rgb(20 24 50 / 0.16);
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  min-height: 240px;
  overflow: hidden;
  background: var(--fathom-bg);
  color: var(--fathom-fg);
  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
}
.fathom[data-theme="dark"] {
  --fathom-bg: #0f1420;
  --fathom-fg: #e6e9f5;
  --fathom-muted: #99a0ba;
  --fathom-surface: #1a2030;
  --fathom-border: #2f3750;
  --fathom-accent: #4fd1e0;
  --fathom-accent-fg: #06222a;
  --fathom-info: #5fd08d;
  --fathom-dive-fill: #23254a;
  --fathom-dive-stroke: #8a8ff5;
  --fathom-info-fill: #16352a;
  --fathom-info-stroke: #4fbf7f;
  --fathom-plain-fill: #262a33;
  --fathom-plain-stroke: #6b7280;
  --fathom-added: #40c66f;
  --fathom-removed: #ff6b9a;
  --fathom-changed: #ffa94d;
  --fathom-shadow: 0 8px 28px rgb(0 0 0 / 0.5);
}
.fathom *, .fathom *::before, .fathom *::after { box-sizing: border-box; }

/* The diagram with its notes beside it, or below it. */
.fathom { container: fathom / inline-size; }
.fathom-layout { position: absolute; inset: 0; display: flex; }
.fathom-main { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; }

.fathom-stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  outline: none;
}
.fathom-stage[data-dragging] { cursor: grabbing; }
.fathom-stage:focus-visible { box-shadow: inset 0 0 0 2px var(--fathom-accent); }
.fathom-content {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  will-change: transform;
}
/* Visible overflow, so a halo around a node at the edge of the drawing is not cut off. */
.fathom-content > svg { display: block; max-width: none !important; overflow: visible; }

.fathom-kind-dive .fathom-fill { fill: var(--fathom-dive-fill); }
.fathom-kind-dive .fathom-stroke { stroke: var(--fathom-dive-stroke); }
.fathom-kind-info .fathom-fill { fill: var(--fathom-info-fill); }
.fathom-kind-info .fathom-stroke { stroke: var(--fathom-info-stroke); }
.fathom-kind-plain .fathom-fill { fill: var(--fathom-plain-fill); }
.fathom-kind-plain .fathom-stroke { stroke: var(--fathom-plain-stroke); }
.fathom-node { cursor: pointer; outline: none; }
.fathom-stage[data-dragging] .fathom-node { cursor: grabbing; }
.fathom-badge { pointer-events: none; }
.fathom-badge circle { fill: var(--fathom-accent); stroke: var(--fathom-bg); stroke-width: 1.5; }
.fathom-badge path { fill: none; stroke: var(--fathom-accent-fg); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.fathom-badge-info circle { fill: var(--fathom-info); }
.fathom-node:hover > .fathom-badge circle { stroke: var(--fathom-fg); }
.fathom-focus {
  fill: none;
  stroke: var(--fathom-accent);
  stroke-width: 2.5;
  stroke-dasharray: 5 3;
  pointer-events: none;
  display: none;
}
.fathom-node:focus-visible > .fathom-focus, .fathom-selected > .fathom-focus { display: inline; }
.fathom-selected:not(:focus-visible) > .fathom-focus { stroke: var(--fathom-info); stroke-dasharray: none; }

.fathom-diff-added, .fathom-line-added { --fathom-mark: var(--fathom-added); }
.fathom-diff-removed, .fathom-line-removed { --fathom-mark: var(--fathom-removed); }
.fathom-diff-changed, .fathom-line-changed { --fathom-mark: var(--fathom-changed); }
.fathom-halo {
  fill: color-mix(in srgb, var(--fathom-mark) 14%, transparent);
  stroke: var(--fathom-mark);
  stroke-width: 2.5;
  pointer-events: none;
}
.fathom-diff-removed > .fathom-halo { stroke-dasharray: 6 4; }
.fathom-diff-edge :is(path, line, polyline):not(.marker) { stroke: var(--fathom-mark) !important; stroke-width: 2.5px !important; }
.fathom-diff-edge .marker { fill: var(--fathom-mark) !important; }
.fathom-diff-edge text { fill: var(--fathom-mark) !important; font-weight: 600; }
.fathom-diff-edge :is(span, p, div) { color: var(--fathom-mark) !important; font-weight: 600; }
.fathom-diff-removed.fathom-diff-edge :is(path, line, polyline):not(.marker) { stroke-dasharray: 6 4 !important; }
/* A dive node that leads to a change. */
.fathom-dirty > .fathom-badge circle { fill: var(--fathom-changed); }
.fathom-dirty > .fathom-badge path { stroke: #fff; }

.fathom-changes {
  position: absolute;
  left: 10px;
  bottom: 10px;
  max-width: min(580px, calc(100% - 190px));
  max-height: calc(100% - 70px);
  display: flex;
  flex-direction: column;
  background: var(--fathom-surface);
  border: 1px solid var(--fathom-border);
  border-radius: 8px;
  box-shadow: var(--fathom-shadow);
}
.fathom-changes-list {
  margin: 0;
  padding: 8px 11px;
  list-style: none;
  overflow: auto;
  border-bottom: 1px solid var(--fathom-border);
  font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
}
.fathom-changes-list li { color: var(--fathom-mark, var(--fathom-muted)); overflow-wrap: anywhere; }
.fathom-changes-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 3px; }
.fathom-changes-bar button[aria-pressed="true"] {
  background: color-mix(in srgb, var(--fathom-accent) 20%, transparent);
  font-weight: 600;
}
.fathom-changes-bar select {
  font: inherit;
  color: inherit;
  background: var(--fathom-surface);
  border: 1px solid var(--fathom-border);
  border-radius: 5px;
  padding: 3px 4px;
  max-width: 190px;
  text-overflow: ellipsis;
}
.fathom-tally { display: flex; gap: 7px; font-variant-numeric: tabular-nums; font-weight: 600; }
.fathom-tally span { color: var(--fathom-mark, var(--fathom-muted)); }
.fathom-changes-sep { width: 1px; align-self: stretch; margin: 3px 2px; background: var(--fathom-border); }
.fathom-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-left: 6px;
  border-radius: 50%;
  background: var(--fathom-changed);
  vertical-align: 1px;
}

.fathom-crumbs {
  position: absolute;
  top: 10px;
  left: 10px;
  max-width: calc(100% - 90px);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  margin: 0;
  padding: 3px;
  list-style: none;
  background: var(--fathom-surface);
  border: 1px solid var(--fathom-border);
  border-radius: 8px;
  box-shadow: var(--fathom-shadow);
}
.fathom-crumbs li { display: flex; align-items: center; gap: 2px; }
.fathom-crumbs li + li::before { content: "/"; color: var(--fathom-muted); padding: 0 2px; }
.fathom button {
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 5px;
  padding: 4px 8px;
  cursor: pointer;
}
.fathom button:hover:not(:disabled) { background: color-mix(in srgb, var(--fathom-fg) 9%, transparent); }
.fathom button:focus-visible, .fathom a:focus-visible, .fathom-notes:focus-visible {
  outline: 2px solid var(--fathom-accent);
  outline-offset: 1px;
}
.fathom-crumbs button[aria-current] { font-weight: 600; cursor: default; }
.fathom-crumbs button[aria-current]:hover { background: none; }

.fathom-controls {
  position: absolute;
  right: 10px;
  bottom: 10px;
  display: flex;
  align-items: center;
  padding: 3px;
  background: var(--fathom-surface);
  border: 1px solid var(--fathom-border);
  border-radius: 8px;
  box-shadow: var(--fathom-shadow);
}
.fathom-controls button { min-width: 28px; font-variant-numeric: tabular-nums; }

.fathom .fathom-notes-open {
  position: absolute;
  top: 10px;
  right: 10px;
  padding: 7px 12px;
  background: var(--fathom-surface);
  border: 1px solid var(--fathom-border);
  border-radius: 8px;
  box-shadow: var(--fathom-shadow);
}
.fathom .fathom-notes-open:hover { background: color-mix(in srgb, var(--fathom-fg) 9%, var(--fathom-surface)); }
.fathom-notes {
  flex: none;
  width: clamp(250px, 26%, 340px);
  padding: 14px 18px 18px;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--fathom-surface);
  border-left: 1px solid var(--fathom-border);
  font-size: 14px;
  line-height: 1.55;
  overflow-wrap: break-word;
}
.fathom .fathom-notes:focus-visible { outline-offset: -2px; }
.fathom .fathom-notes-close { float: right; margin: -3px -10px 0 6px; padding: 0 9px; font-size: 20px; line-height: 28px; color: var(--fathom-muted); }
.fathom .fathom-notes-back {
  display: block;
  max-width: calc(100% - 36px);
  margin: 0 0 8px -8px;
  font-size: 13px;
  color: var(--fathom-accent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fathom-notes h2 { margin: 0 0 8px; font-size: 16px; line-height: 1.35; font-weight: 650; white-space: pre-line; }
.fathom-notes p { margin: 0 0 10px; }
.fathom-notes ul { margin: 0 0 10px; padding-left: 18px; }
.fathom-notes-body > :last-child { margin-bottom: 0; }
.fathom-notes code, .fathom-help kbd, .fathom-error pre {
  font: 12px ui-monospace, SFMono-Regular, Menlo, monospace;
}
.fathom-notes code {
  padding: 1px 4px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--fathom-fg) 9%, transparent);
}
.fathom-notes a { color: var(--fathom-accent); }
.fathom-notes-below { flex-direction: column; }
.fathom-notes-below > .fathom-notes { width: auto; max-height: 32%; border-left: 0; border-top: 1px solid var(--fathom-border); }
.fathom-notes-below .fathom-notes-body { max-width: 110ch; }
@container fathom (width < 720px) {
  .fathom-layout { flex-direction: column; }
  .fathom-layout > .fathom-notes { width: auto; max-height: 45%; border-left: 0; border-top: 1px solid var(--fathom-border); }
}

.fathom-help {
  position: absolute;
  z-index: 2;
  background: var(--fathom-surface);
  border: 1px solid var(--fathom-border);
  border-radius: 10px;
  box-shadow: var(--fathom-shadow);
  padding: 12px 14px;
  overflow: auto;
}
.fathom-help h2 { margin: 0 0 6px; font-size: 13px; font-weight: 650; }
.fathom-help { right: 10px; bottom: 52px; width: min(300px, calc(100% - 20px)); max-height: calc(100% - 64px); }
.fathom-help dl { display: grid; grid-template-columns: auto 1fr; gap: 5px 12px; margin: 0; }
.fathom-help dt { white-space: nowrap; }
.fathom-help dd { margin: 0; color: var(--fathom-muted); }
.fathom-help kbd {
  padding: 1px 5px;
  border: 1px solid var(--fathom-border);
  border-radius: 4px;
  background: color-mix(in srgb, var(--fathom-fg) 5%, transparent);
}

.fathom-status {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 56px 24px;
  color: var(--fathom-muted);
  pointer-events: none;
}
.fathom-error { pointer-events: auto; max-width: 640px; max-height: 100%; overflow: auto; color: var(--fathom-fg); }
.fathom-error h2 { margin: 0 0 6px; font-size: 14px; }
.fathom-error p { margin: 0 0 8px; color: var(--fathom-muted); }
.fathom-error pre {
  margin: 0;
  padding: 10px 12px;
  white-space: pre-wrap;
  user-select: text;
  -webkit-user-select: text;
  border: 1px solid var(--fathom-border);
  border-radius: 8px;
  background: var(--fathom-surface);
}
@media (prefers-reduced-motion: reduce) {
  .fathom-content { transition: none !important; }
}
`

let sheet: CSSStyleSheet | undefined

/** Adopts the stylesheet into the document or shadow root that contains `el`. */
export function adoptStyles(el: Element): void {
  const root = el.getRootNode()
  if (!(root instanceof Document || root instanceof ShadowRoot)) return
  if (!sheet) {
    sheet = new CSSStyleSheet()
    sheet.replaceSync(styles)
  }
  if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
}
