/** Pan and zoom for one content element inside a clipping container. Plain DOM, no framework. */

export interface Transform {
  x: number
  y: number
  /** Scale. */
  k: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export type WheelMode = "auto" | "zoom" | "pan"

export interface ViewportOptions {
  /** `auto` zooms on a mouse wheel or pinch and pans on a two-finger scroll. */
  wheel?: () => WheelMode
  /** Space at the top and bottom that overlays cover, kept clear when fitting. */
  inset?: { top: number; bottom: number }
  /** Called after every transform change, with whether a user gesture caused it. */
  onChange?: (transform: Transform, user: boolean) => void
}

export interface Viewport {
  get(): Transform
  set(transform: Transform, animate?: boolean): Promise<void>
  /** The transform that centers the whole content, never enlarging past 100%. */
  fitted(): Transform
  /** The transform that makes a box, in content coordinates, fill the container. */
  framed(box: Box, padding?: number): Transform
  /** Pans the least distance that brings a box, in content coordinates, into view. */
  reveal(box: Box, margin?: number): void
  zoomBy(factor: number, origin?: { x: number; y: number }, animate?: boolean): void
  panBy(dx: number, dy: number, animate?: boolean): void
  /** Sets the size of the content. */
  resize(width: number, height: number): void
  /** Catches up with a container that changed size: a fitted diagram is fitted again, any other keeps its center. */
  sync(animate?: boolean): void
  /** Whether the last pointer sequence moved far enough to count as a drag, not a click. */
  dragged(): boolean
  destroy(): void
}

const DURATION = 240
const DRAG_THRESHOLD = 4
const MAX_SCALE = 8

export function createViewport(container: HTMLElement, content: HTMLElement, options: ViewportOptions = {}): Viewport {
  let transform: Transform = { x: 0, y: 0, k: 1 }
  let size = { width: 1, height: 1 }
  let timer: ReturnType<typeof setTimeout> | undefined
  let finish: (() => void) | undefined
  let wasDrag = false
  const pointers = new Map<number, { x: number; y: number }>()
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")
  const abort = new AbortController()
  const listen = { signal: abort.signal }

  const minScale = () => Math.min(0.1, fitted().k / 2)
  const clampScale = (k: number) => Math.min(MAX_SCALE, Math.max(minScale(), k))

  const stop = () => {
    clearTimeout(timer)
    timer = undefined
    content.style.transition = ""
    finish?.()
    finish = undefined
  }

  const apply = (next: Transform, user: boolean) => {
    transform = next
    content.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.k})`
    options.onChange?.(next, user)
  }

  const set = (next: Transform, animate = false): Promise<void> => {
    stop()
    if (!animate || reducedMotion?.matches) {
      apply(next, false)
      return Promise.resolve()
    }
    content.style.transition = `transform ${DURATION}ms cubic-bezier(0.2, 0.7, 0.2, 1), opacity ${DURATION}ms ease`
    apply(next, false)
    return new Promise((resolve) => {
      finish = resolve
      timer = setTimeout(stop, DURATION + 20)
    })
  }

  const measure = () => ({ width: container.clientWidth, height: container.clientHeight })

  // The area overlays leave clear, when the container is tall enough to spare it.
  const clear = ({ width, height } = measure()) => {
    const inset = options.inset && height > (options.inset.top + options.inset.bottom) * 3 ? options.inset : { top: 0, bottom: 0 }
    return { width, height: height - inset.top - inset.bottom, top: inset.top }
  }

  const fitted = (within = measure()): Transform => {
    const { width, height, top } = clear(within)
    const pad = Math.min(32, width * 0.05, height * 0.05)
    const k = Math.min(1, (width - pad * 2) / size.width, (height - pad * 2) / size.height)
    const scale = k > 0 && Number.isFinite(k) ? k : 1
    return { k: scale, x: (width - size.width * scale) / 2, y: top + (height - size.height * scale) / 2 }
  }

  const framed = (box: Box, padding = 24): Transform => {
    const { width, height, top } = clear()
    const k = Math.min(MAX_SCALE, (width - padding * 2) / box.width, (height - padding * 2) / box.height)
    const scale = k > 0 && Number.isFinite(k) ? k : 1
    return {
      k: scale,
      x: width / 2 - (box.x + box.width / 2) * scale,
      y: top + height / 2 - (box.y + box.height / 2) * scale,
    }
  }

  const zoomAt = (factor: number, origin: { x: number; y: number }, user: boolean, animate = false) => {
    const k = clampScale(transform.k * factor)
    const ratio = k / transform.k
    const next = { k, x: origin.x - (origin.x - transform.x) * ratio, y: origin.y - (origin.y - transform.y) * ratio }
    if (animate) void set(next, true)
    else {
      stop()
      apply(next, user)
    }
  }

  const local = (event: { clientX: number; clientY: number }) => {
    const rect = container.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  // A mouse wheel reports whole notches; a trackpad reports small pixel deltas on both axes.
  const isMouseWheel = (event: WheelEvent) => {
    if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return true
    const legacy = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY
    return event.deltaX === 0 && legacy !== undefined && legacy !== 0 && Math.abs(legacy) % 120 === 0
  }

  container.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault()
      const mode = options.wheel?.() ?? "auto"
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 400 : 1
      const dx = event.deltaX * unit
      const dy = event.deltaY * unit
      // Browsers report a trackpad pinch as a wheel event with ctrlKey set.
      const pinch = event.ctrlKey || event.metaKey
      if (pinch || mode === "zoom" || (mode === "auto" && isMouseWheel(event))) {
        const speed = pinch && !isMouseWheel(event) ? 0.01 : 0.0018
        zoomAt(Math.exp(-dy * speed), local(event), true)
      } else {
        stop()
        apply({ ...transform, x: transform.x - dx, y: transform.y - dy }, true)
      }
    },
    { ...listen, passive: false },
  )

  // Safari reports a trackpad pinch through its own gesture events.
  let gestureScale = 1
  container.addEventListener(
    "gesturestart",
    (event) => {
      event.preventDefault()
      gestureScale = 1
    },
    listen,
  )
  container.addEventListener(
    "gesturechange",
    (event) => {
      event.preventDefault()
      const gesture = event as Event & { scale: number; clientX: number; clientY: number }
      zoomAt(gesture.scale / gestureScale, local(gesture), true)
      gestureScale = gesture.scale
    },
    listen,
  )

  let start: { x: number; y: number } | undefined
  let pinchDistance = 0

  const spread = () => {
    const [a, b] = [...pointers.values()]
    return a && b ? { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : undefined
  }

  container.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return
      if (!pointers.size) wasDrag = false
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      start = { x: event.clientX, y: event.clientY }
      pinchDistance = spread()?.distance ?? 0
      if (pointers.size > 1) wasDrag = true
    },
    listen,
  )
  container.addEventListener(
    "pointermove",
    (event) => {
      const previous = pointers.get(event.pointerId)
      if (!previous) return
      const before = spread()
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 1) {
        if (!wasDrag) {
          if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_THRESHOLD) return
          wasDrag = true
          // Capturing only once it is a drag keeps plain clicks landing on nodes.
          container.setPointerCapture(event.pointerId)
          container.dataset.dragging = ""
        }
        stop()
        apply({ ...transform, x: transform.x + event.clientX - previous.x, y: transform.y + event.clientY - previous.y }, true)
        return
      }
      const after = spread()
      if (!before || !after) return
      stop()
      apply({ ...transform, x: transform.x + after.x - before.x, y: transform.y + after.y - before.y }, true)
      if (pinchDistance > 0) zoomAt(after.distance / pinchDistance, local({ clientX: after.x, clientY: after.y }), true)
      pinchDistance = after.distance
    },
    listen,
  )
  const release = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
    pinchDistance = spread()?.distance ?? 0
    if (!pointers.size) delete container.dataset.dragging
  }
  container.addEventListener("pointerup", release, listen)
  container.addEventListener("pointercancel", release, listen)

  let last = measure()
  const sync = (animate = false) => {
    const now = measure()
    const then = last
    if (then.width === now.width && then.height === now.height) return
    last = now
    if (!then.width || !then.height || !now.width || !now.height) return
    const fit = fitted(then)
    const wasFitted = Math.abs(fit.k - transform.k) < 1e-3 && Math.abs(fit.x - transform.x) < 1 && Math.abs(fit.y - transform.y) < 1
    void set(
      wasFitted
        ? fitted(now)
        : { ...transform, x: transform.x + (now.width - then.width) / 2, y: transform.y + (now.height - then.height) / 2 },
      animate,
    )
  }
  const observer = new ResizeObserver(() => sync())
  observer.observe(container)

  return {
    get: () => transform,
    set,
    fitted: () => fitted(),
    framed,
    reveal(box, margin = 32) {
      const { clientWidth: width, clientHeight: height } = container
      const left = box.x * transform.k + transform.x
      const top = box.y * transform.k + transform.y
      const right = left + box.width * transform.k
      const bottom = top + box.height * transform.k
      const shift = (low: number, high: number, extent: number) =>
        high - low > extent - margin * 2 ? (extent - (low + high)) / 2 : low < margin ? margin - low : high > extent - margin ? extent - margin - high : 0
      const dx = shift(left, right, width)
      const dy = shift(top, bottom, height)
      if (dx || dy) void set({ ...transform, x: transform.x + dx, y: transform.y + dy }, true)
    },
    zoomBy(factor, origin, animate = true) {
      zoomAt(factor, origin ?? { x: container.clientWidth / 2, y: container.clientHeight / 2 }, false, animate)
    },
    panBy(dx, dy, animate = true) {
      void set({ ...transform, x: transform.x + dx, y: transform.y + dy }, animate)
    },
    resize(width, height) {
      size = { width: Math.max(1, width), height: Math.max(1, height) }
      last = measure()
    },
    sync,
    dragged: () => wasDrag,
    destroy() {
      stop()
      abort.abort()
      observer.disconnect()
    },
  }
}
