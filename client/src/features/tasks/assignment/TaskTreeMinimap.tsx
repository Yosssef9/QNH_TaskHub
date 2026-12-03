import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { useTranslation } from 'react-i18next'

const WIDTH = 180
const HEIGHT = 112
const PADDING = 6

type Rect = { x: number; y: number; width: number; height: number }
type MapNode = Rect & { id: string; parent: string | undefined; color: string | undefined }
type Geometry = { width: number; height: number; nodes: MapNode[] }
type Snapshot = { geometry: Geometry; visible: Rect }

export function minimapTransform(width: number, height: number) {
  const scale = Math.min((WIDTH - PADDING * 2) / Math.max(1, width), (HEIGHT - PADDING * 2) / Math.max(1, height))
  return { scale, x: (WIDTH - width * scale) / 2, y: (HEIGHT - height * scale) / 2 }
}

export function minimapScrollTarget(point: { x: number; y: number }, offset: { x: number; y: number }, geometry: Pick<Geometry, 'width' | 'height'>, visible: Pick<Rect, 'width' | 'height'>) {
  const map = minimapTransform(geometry.width, geometry.height)
  return {
    left: Math.max(0, Math.min(geometry.width - visible.width, (point.x - map.x) / map.scale - offset.x)),
    top: Math.max(0, Math.min(geometry.height - visible.height, (point.y - map.y) / map.scale - offset.y)),
  }
}

/** Measure the existing scroll surface, not an independent hierarchy or layout.
 * Coordinates are physical CSS pixels after the canvas's current CSS zoom. */
export function TaskTreeMinimap({ viewportRef, contentRef, onNavigate }: {
  viewportRef: RefObject<HTMLDivElement | null>
  contentRef: RefObject<HTMLDivElement | null>
  onNavigate: () => void
}) {
  const { t } = useTranslation()
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  useEffect(() => {
    const viewport = viewportRef.current, content = contentRef.current
    if (!viewport || !content) return
    let frame = 0
    let dirty = true
    let geometry: Geometry | null = null
    let observed = new Set<HTMLElement>()
    const read = () => {
      frame = 0
      if (!viewport.clientWidth || !viewport.clientHeight) return
      if (dirty || !geometry || geometry.width !== viewport.scrollWidth || geometry.height !== viewport.scrollHeight) {
        const bounds = viewport.getBoundingClientRect()
        const x = viewport.scrollLeft - bounds.left - viewport.clientLeft
        const y = viewport.scrollTop - bounds.top - viewport.clientTop
        const nodes: MapNode[] = []
        const elements = new Set(content.querySelectorAll<HTMLElement>('[data-tree-node]'))
        for (const el of observed) if (!elements.has(el)) resize?.unobserve(el)
        for (const el of elements) {
          if (!observed.has(el)) resize?.observe(el)
          const rect = el.getBoundingClientRect()
          if (rect.width && rect.height && el.dataset.treeNode) nodes.push({ id: el.dataset.treeNode, parent: el.dataset.treeParent, color: el.dataset.treeColor, x: rect.left + x, y: rect.top + y, width: rect.width, height: rect.height })
        }
        observed = elements
        geometry = { width: viewport.scrollWidth, height: viewport.scrollHeight, nodes }
        dirty = false
      }
      const visible = { x: viewport.scrollLeft, y: viewport.scrollTop, width: viewport.clientWidth, height: viewport.clientHeight }
      const current = geometry
      setSnapshot(previous => previous?.geometry === current && previous.visible.x === visible.x && previous.visible.y === visible.y && previous.visible.width === visible.width && previous.visible.height === visible.height ? previous : { geometry: current, visible })
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(read) }
    const invalidate = () => { dirty = true; schedule() }
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(invalidate)
    resize?.observe(viewport); resize?.observe(content)
    // Observe child changes and the zoom style only. Do not watch per-frame
    // animation style mutations or trigger a render for every task-scroll event.
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(invalidate)
    mutations?.observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-tree-color'] })
    const zoomMutation = typeof MutationObserver === 'undefined' ? null : new MutationObserver(invalidate)
    zoomMutation?.observe(content, { attributes: true, attributeFilter: ['style'] })
    // CSS zoom may not change the observed logical box sizes. The parent passes
    // the zoom as an inline style, so the mutation observer covers that case.
    viewport.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', invalidate)
    schedule()
    return () => {
      cancelAnimationFrame(frame); resize?.disconnect(); mutations?.disconnect(); zoomMutation?.disconnect()
      viewport.removeEventListener('scroll', schedule); window.removeEventListener('resize', invalidate)
    }
  }, [viewportRef, contentRef])

  const geometry = snapshot?.geometry
  const visible = snapshot?.visible
  const transform = geometry ? minimapTransform(geometry.width, geometry.height) : { scale: 1, x: 0, y: 0 }
  const px = (x: number) => transform.x + x * transform.scale
  const py = (y: number) => transform.y + y * transform.scale
  const byId = new Map(geometry?.nodes.map(node => [node.id, node]))
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - rect.left) * WIDTH / Math.max(1, rect.width), y: (event.clientY - rect.top) * HEIGHT / Math.max(1, rect.height) }
  }
  const navigate = (p: { x: number; y: number }, offset: { x: number; y: number }) => {
    const viewport = viewportRef.current
    if (!geometry || !viewport || !visible) return
    onNavigate()
    const next = minimapScrollTarget(p, offset, geometry, visible)
    viewport.scrollLeft = next.left; viewport.scrollTop = next.top
  }
  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !geometry || !visible) return
    event.preventDefault()
    event.currentTarget.focus()
    const p = point(event)
    const x = (p.x - transform.x) / transform.scale, y = (p.y - transform.y) / transform.scale
    const inside = x >= visible.x && x <= visible.x + visible.width && y >= visible.y && y <= visible.y + visible.height
    const offset = inside ? { x: x - visible.x, y: y - visible.y } : { x: visible.width / 2, y: visible.height / 2 }
    drag.current = { id: event.pointerId, ...offset }
    event.currentTarget.setPointerCapture(event.pointerId)
    navigate(p, offset)
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id === event.pointerId) navigate(point(event), drag.current)
  }
  function stop(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function keyboard(event: KeyboardEvent<SVGSVGElement>) {
    const viewport = viewportRef.current
    if (!viewport) return
    const stepX = viewport.clientWidth / 3, stepY = viewport.clientHeight / 3
    const steps: Record<string, [number, number]> = { ArrowLeft: [-stepX, 0], ArrowRight: [stepX, 0], ArrowUp: [0, -stepY], ArrowDown: [0, stepY] }
    const delta = steps[event.key]
    if (!delta) return
    event.preventDefault(); onNavigate()
    viewport.scrollLeft += delta[0]; viewport.scrollTop += delta[1]
  }
  return <aside className="task-tree-minimap" aria-label={t('taskGroups.treeMinimap')}>
    <div className="text-muted-foreground px-2 pt-1.5 text-[10px] font-medium">{t('taskGroups.treeMinimap')}</div>
    <svg style={{ direction: 'ltr' }} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="task-tree-minimap-svg" tabIndex={0}
      role="group" aria-label={t('taskGroups.treeMinimapNavigate')} onKeyDown={keyboard}
      onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
      {geometry?.nodes.map(node => {
        const parent = node.parent ? byId.get(node.parent) : undefined
        if (!parent) return null
        const x1 = px(parent.x + parent.width / 2), y1 = py(parent.y + parent.height), x2 = px(node.x + node.width / 2), y2 = py(node.y)
        const middle = (y1 + y2) / 2
        return <path key={`edge-${node.id}`} d={`M${x1} ${y1} V${middle} H${x2} V${y2}`} className="task-tree-minimap-edge" style={node.color ? { stroke: node.color } : undefined} />
      })}
      {geometry?.nodes.map(node => <rect key={node.id} x={px(node.x)} y={py(node.y)} width={Math.max(1, node.width * transform.scale)} height={Math.max(1, node.height * transform.scale)} rx={1.5} className={node.id === 'root' ? 'task-tree-minimap-root' : 'task-tree-minimap-node'} style={node.color ? { fill: node.color, stroke: node.color } : undefined} />)}
      {visible && <rect x={px(visible.x)} y={py(visible.y)} width={visible.width * transform.scale} height={visible.height * transform.scale} rx={2} className="task-tree-minimap-window" />}
    </svg>
  </aside>
}
