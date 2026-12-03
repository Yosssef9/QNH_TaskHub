import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Check, ChevronDown, Folder, FolderOpen, FolderPlus, Inbox, ListTree,
  Maximize2, Minimize2, Minus, Plus, Scan, Loader2, UnfoldVertical, FoldVertical, X, Map as MapIcon, ArrowLeft, ChevronRight,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { GroupTreeRow } from './task-groups.tree'
import { TaskTreeMinimap } from './TaskTreeMinimap'
import { groupColorStyle } from './task-group-colors'
import './task-tree.css'

type Props = {
  listName: string
  refreshing: boolean
  noMatches: boolean
  groups: GroupTreeRow[]
  matchingIds: ReadonlySet<number>
  opened: (id: number) => boolean
  onToggleGroup: (id: number) => void
  showUngrouped: boolean
  ungroupedCount: number
  ungroupedDoneCount: number
  onAddTask: (id: number | null) => void
  onAddGroup: (id: number | null) => void
  onExpandAll: (ids?: number[]) => void
  onCollapseAll: (ids?: number[]) => void
  selectedCount: number
  onBulkMove: () => void
  onClearSelection: () => void
  renderTasks: (id: number | null, count: number) => ReactNode
  renderMenu: (group: GroupTreeRow, onFocus: () => void) => ReactNode
}

type BranchProps = {
  group: GroupTreeRow
  childrenByParent: ReadonlyMap<number | null, GroupTreeRow[]>
  opened: Props['opened']
  toggleBranch: (id: number, element: HTMLElement) => void
  taskPanels: ReadonlySet<number | null>
  toggleTasks: (id: number | null, element: HTMLElement) => void
  addTask: Props['onAddTask']
  addGroup: Props['onAddGroup']
  renderTasks: Props['renderTasks']
  renderMenu: Props['renderMenu']
  focusGroup: (id: number) => void
}

const MIN_ZOOM = 0.2
const MAX_ZOOM = 1.6
const clampZoom = (value: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value))

function TreeProgress({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation()
  return <div className="flex items-center gap-2" title={t('taskGroups.completedOfTotal', { done, total })}>
    <div role="progressbar" aria-label={t('taskGroups.completedOfTotal', { done, total })}
      aria-valuemin={0} aria-valuemax={total || 1} aria-valuenow={Math.min(done, total)}
      className="task-tree-progress-track h-1.5 min-w-10 flex-1 overflow-hidden rounded-full">
      <div className="bg-success h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: `${total ? Math.min(100, done / total * 100) : 0}%` }} />
    </div>
    <span className="text-muted-foreground shrink-0 text-xs font-medium tabular-nums" dir="ltr">{done}/{total}</span>
  </div>
}

function DirectTasks({ id, count, open, onToggle, onAdd, children }: {
  id: number | null; count: number; open: boolean; onToggle: (element: HTMLElement) => void
  onAdd: Props['onAddTask']; children: () => ReactNode
}) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  return <div className="task-tree-section border-border/70 border-t">
    <div className="flex items-center gap-1 px-2 py-1">
      <button type="button" aria-expanded={open} aria-label={t(id === null ? 'taskGroups.treeUngroupedTasks' : 'taskGroups.treeDirectTasks')} onClick={event => onToggle(event.currentTarget)}
        className="hover:bg-muted/60 focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-start text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none">
        <Check className="text-primary size-4 shrink-0" />
        <span className="flex-1">{t(id === null ? 'taskGroups.treeUngroupedTasks' : 'taskGroups.treeDirectTasksShort')}</span>
        <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 tabular-nums">{count}</span>
        <ChevronDown aria-hidden="true" className={cn('text-muted-foreground size-3.5 transition-transform motion-reduce:transition-none', !open && '-rotate-90 rtl:rotate-90')} />
      </button>
      <Button size="icon" variant="ghost" className="text-primary size-8 shrink-0" title={t('taskGroups.addTask')}
        aria-label={t('taskGroups.addTask')} onClick={() => onAdd(id)}><Plus className="size-4" /></Button>
    </div>
    <AnimatePresence initial={false}>
      {open && <motion.div key="direct" initial={reduced ? false : { opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
        transition={{ duration: reduced ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
        <div className="px-2 pb-2">{children()}</div>
      </motion.div>}
    </AnimatePresence>
  </div>
}

/** The diagram is an ordinary accessible DOM tree, not a second task model. */
function Branch({ group, childrenByParent, opened, toggleBranch, taskPanels, toggleTasks, addTask, addGroup, renderTasks, renderMenu, focusGroup }: BranchProps) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const childGroups = childrenByParent.get(group.id) ?? []
  const open = opened(group.id)
  return <li className="task-tree-branch" style={groupColorStyle(group.effectiveColor)}>
    <article data-tree-color={group.effectiveColor} data-tree-node={group.id} data-tree-parent={group.parentGroupId ?? 'root'} className={cn('task-tree-card', group.depth === 0 && 'task-tree-top-card')}>
      <div className={cn('task-tree-group-header relative space-y-2 p-3', childGroups.length > 0 && 'task-tree-group-header-toggle')}>
        {childGroups.length > 0 && <button type="button" className="task-tree-header-hitbox"
          aria-expanded={open} aria-label={t(open ? 'taskGroups.treeCollapseGroup' : 'taskGroups.treeExpandGroup', { name: group.name })}
          title={t(open ? 'taskGroups.treeCollapseGroup' : 'taskGroups.treeExpandGroup', { name: group.name })}
          onClick={event => toggleBranch(group.id, event.currentTarget)} />}
        <div className="flex items-center gap-2">
          <span className="group-color-icon grid size-9 shrink-0 place-items-center rounded-xl">
            {open && childGroups.length > 0 ? <FolderOpen className="size-5" /> : <Folder className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] leading-snug font-bold break-words" title={group.path}>{group.name}</h3>
          </div>
          {childGroups.length > 0 && <ChevronDown aria-hidden="true" className={cn('text-muted-foreground size-4 shrink-0 transition-transform motion-reduce:transition-none', !open && '-rotate-90 rtl:rotate-90')} />}
          <div className="relative z-10 flex shrink-0 items-center gap-0.5">
            <Button size="icon" variant="ghost" className="task-tree-focus-button size-8" title={t('taskGroups.treeFocusGroup')} aria-label={t('taskGroups.treeFocusGroup')} onClick={() => focusGroup(group.id)}><Scan className="size-4" /></Button>
            {renderMenu(group, () => focusGroup(group.id))}
          </div>
        </div>
        <TreeProgress done={group.totalDoneCount} total={group.totalTaskCount} />
      </div>
      <DirectTasks id={group.id} count={group.directTaskCount} open={taskPanels.has(group.id)}
        onToggle={element => toggleTasks(group.id, element)} onAdd={addTask}>
        {() => renderTasks(group.id, group.directTaskCount)}
      </DirectTasks>
      <div className="task-tree-subgroups border-border/70 flex items-center gap-1 border-t px-2 py-1">
        <button type="button" disabled={!childGroups.length} aria-expanded={open && childGroups.length > 0}
          onClick={event => toggleBranch(group.id, event.currentTarget)}
          className="hover:bg-muted/60 focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-start text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60">
          <ListTree className="text-primary size-4 shrink-0" />
          <span className="flex-1">{t('taskGroups.treeSubgroups')}</span>
          <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 tabular-nums">{childGroups.length}</span>
          {childGroups.length > 0 && <ChevronDown aria-hidden="true" className={cn('text-muted-foreground size-3.5 transition-transform motion-reduce:transition-none', !open && '-rotate-90 rtl:rotate-90')} />}
        </button>
        <Button size="icon" variant="ghost" className="text-primary size-8 shrink-0" title={t('taskGroups.addSubgroup')}
          aria-label={t('taskGroups.addSubgroup')} onClick={() => addGroup(group.id)}><FolderPlus className="size-4" /></Button>
      </div>
    </article>
    <AnimatePresence initial={false}>
      {open && childGroups.length > 0 && <motion.div key="branches" className="task-tree-branch-content"
        initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
        exit={{ height: 0, opacity: 0 }} transition={{ duration: reduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}>
        <ul className="task-tree-children" style={{ '--rail-color': group.effectiveColor } as CSSProperties} aria-label={t('taskGroups.treeSubgroups')}>
          {childGroups.map(child => <Branch key={child.id} group={child} childrenByParent={childrenByParent} opened={opened}
            toggleBranch={toggleBranch} taskPanels={taskPanels} toggleTasks={toggleTasks} addTask={addTask} addGroup={addGroup}
            renderTasks={renderTasks} renderMenu={renderMenu} focusGroup={focusGroup} />)}
        </ul>
      </motion.div>}
    </AnimatePresence>
  </li>
}

export function TaskTreeWorkspace(props: Props) {
  const { t, i18n } = useTranslation()
  const [taskPanels, setTaskPanels] = useState<Set<number | null>>(() => new Set())
  const [zoom, setZoom] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [focusId, setFocusId] = useState<number | null>(null)
  const [minimapOpen, setMinimapOpen] = useState(true)
  const fullTreeView = useRef<{ zoom: number; left: number; top: number } | null>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const fullscreenButton = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  const anchor = useRef<{ id: string; x: number; y: number; until: number } | null>(null)
  const zoomAnchor = useRef<{ x: number; y: number; relativeX: number; relativeY: number } | null>(null)
  const savedScroll = useRef<{ left: number; top: number } | null>(null)
  const needsInitialCenter = useRef(true)
  const needsFit = useRef(false)
  const childrenByParent = useMemo(() => {
    const map = new Map<number | null, GroupTreeRow[]>()
    for (const group of props.groups) {
      if (!props.matchingIds.has(group.id)) continue
      const siblings = map.get(group.parentGroupId) ?? []
      siblings.push(group)
      map.set(group.parentGroupId, siblings)
    }
    return map
  }, [props.groups, props.matchingIds])
  const focusedGroup = focusId === null ? undefined : props.groups.find(group => group.id === focusId)
  const roots = childrenByParent.get(null) ?? []
  const displayedRoots = focusedGroup ? [focusedGroup] : roots
  const displayUngrouped = !focusedGroup && props.showUngrouped && props.ungroupedCount > 0
  const focusAncestors = focusedGroup?.ancestorIds.map(id => props.groups.find(group => group.id === id)?.name ?? '').filter(Boolean) ?? []
  const total = roots.reduce((sum, group) => sum + group.totalTaskCount, props.showUngrouped ? props.ungroupedCount : 0)
  const done = roots.reduce((sum, group) => sum + group.totalDoneCount, props.showUngrouped ? props.ungroupedDoneCount : 0)
  const rtl = i18n.language.startsWith('ar')
  const focusedIds = focusedGroup ? props.groups.filter(group => group.id === focusedGroup.id || group.ancestorIds.includes(focusedGroup.id)).map(group => group.id) : undefined

  function focusGroup(id: number) {
    if (id === focusId) return
    const v = viewport.current
    if (!v) return
    if (focusId === null) fullTreeView.current = { zoom, left: v.scrollLeft, top: v.scrollTop }
    anchor.current = null
    zoomAnchor.current = null
    savedScroll.current = null
    needsInitialCenter.current = true
    needsFit.current = false
    if ((childrenByParent.get(id)?.length ?? 0) > 0 && !props.opened(id)) props.onToggleGroup(id)
    setFocusId(id)
  }
  const returnToFullTree = useCallback(() => {
    const previous = fullTreeView.current
    fullTreeView.current = null
    anchor.current = null
    zoomAnchor.current = null
    needsFit.current = false
    needsInitialCenter.current = !previous
    if (previous) {
      savedScroll.current = { left: previous.left, top: previous.top }
      setZoom(previous.zoom)
    }
    setFocusId(null)
  }, [])
  // A deleted group must not leave the user trapped in an empty focused canvas.
  useEffect(() => {
    if (focusId !== null && !focusedGroup && !props.refreshing) returnToFullTree()
  }, [focusId, focusedGroup, props.refreshing, returnToFullTree])

  function rememberNode(element: HTMLElement) {
    const node = element.closest<HTMLElement>('[data-tree-node]')
    if (!node?.dataset.treeNode) return
    const rect = node.getBoundingClientRect()
    anchor.current = { id: node.dataset.treeNode, x: rect.left, y: rect.top, until: performance.now() + 500 }
  }
  function toggleBranch(id: number, element: HTMLElement) {
    rememberNode(element)
    props.onToggleGroup(id)
  }
  function toggleTasks(id: number | null, element: HTMLElement) {
    rememberNode(element)
    setTaskPanels(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function addTask(id: number | null) {
    setTaskPanels(previous => new Set(previous).add(id))
    props.onAddTask(id)
  }
  const changeZoom = useCallback((next: number, point?: { x: number; y: number }) => {
    const v = viewport.current, c = content.current
    const value = clampZoom(next)
    if (!v || !c || value === zoom) return
    const view = v.getBoundingClientRect(), rect = c.getBoundingClientRect()
    const x = point?.x ?? view.left + view.width / 2, y = point?.y ?? view.top + view.height / 2
    anchor.current = null
    zoomAnchor.current = { x, y, relativeX: (x - rect.left) / zoom, relativeY: (y - rect.top) / zoom }
    setZoom(value)
  }, [zoom])
  function centerRoot() {
    const v = viewport.current, c = content.current
    if (!v || !c) return
    const root = c.querySelector<HTMLElement>(`[data-tree-node="${focusedGroup?.id ?? 'root'}"]`)
    if (!root) return
    const vr = v.getBoundingClientRect(), rr = root.getBoundingClientRect()
    v.scrollLeft += rr.left + rr.width / 2 - (vr.left + vr.width / 2)
    v.scrollTop = 0
  }
  function fit() {
    const v = viewport.current, c = content.current
    if (!v || !c) return
    const rect = c.getBoundingClientRect()
    const next = clampZoom(Math.min(1, (v.clientWidth - 36) / (rect.width / zoom), (v.clientHeight - 36) / (rect.height / zoom)))
    anchor.current = null; zoomAnchor.current = null
    if (next === zoom) centerRoot()
    else { needsFit.current = true; setZoom(next) }
  }
  const restoreNodeAnchor = useCallback(() => {
    const v = viewport.current, c = content.current, previous = anchor.current
    if (!v || !c || !previous) return
    if (performance.now() > previous.until) { anchor.current = null; return }
    const node = c.querySelector<HTMLElement>(`[data-tree-node="${previous.id}"]`)
    if (node) {
      const rect = node.getBoundingClientRect()
      v.scrollLeft += rect.left - previous.x
      v.scrollTop += rect.top - previous.y
    }
  }, [])
  // Animation-driven size changes can arrive after React's commit. Preserve the
  // clicked node until its transition finishes, without rebuilding the layout.
  useEffect(() => {
    const element = content.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(restoreNodeAnchor)
    observer.observe(element)
    return () => observer.disconnect()
  }, [fullscreen, restoreNodeAnchor])
  useLayoutEffect(() => {
    const v = viewport.current, c = content.current
    if (!v || !c) return
    if (savedScroll.current) {
      v.scrollLeft = savedScroll.current.left; v.scrollTop = savedScroll.current.top; savedScroll.current = null
      needsInitialCenter.current = false
    } else if (needsInitialCenter.current || needsFit.current) {
      centerRoot(); needsInitialCenter.current = false; needsFit.current = false
    } else if (zoomAnchor.current) {
      const point = zoomAnchor.current, rect = c.getBoundingClientRect()
      v.scrollLeft += rect.left + point.relativeX * zoom - point.x
      v.scrollTop += rect.top + point.relativeY * zoom - point.y
      zoomAnchor.current = null
    } else restoreNodeAnchor()
  })
  // Native scrolling handles touch; mouse users can also drag empty canvas space.
  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !(event.target instanceof Element) ||
      event.target.closest('[data-tree-node], button, input, a, [role="menu"]')) return
    const v = event.currentTarget
    anchor.current = null
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: v.scrollLeft, top: v.scrollTop }
    v.setPointerCapture(event.pointerId); setDragging(true)
  }
  function movePan(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    if (!state || state.id !== event.pointerId) return
    event.currentTarget.scrollLeft = state.left - (event.clientX - state.x)
    event.currentTarget.scrollTop = state.top - (event.clientY - state.y)
  }
  function stopPan(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null; setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function toggleFullscreen() {
    const v = viewport.current
    if (v) savedScroll.current = { left: v.scrollLeft, top: v.scrollTop }
    anchor.current = null
    restoreFocus.current = true
    setFullscreen(value => !value)
  }
  useEffect(() => {
    if (!fullscreen) {
      if (restoreFocus.current) { fullscreenButton.current?.focus(); restoreFocus.current = false }
      return
    }
    const previous = document.body.style.overflow
    const app = document.getElementById('root')
    const wasInert = app?.inert ?? false
    document.body.style.overflow = 'hidden'
    if (app) app.inert = true
    fullscreenButton.current?.focus()
    return () => {
      document.body.style.overflow = previous
      if (app) app.inert = wasInert
    }
  }, [fullscreen])
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const wheel = (event: WheelEvent) => {
      if (event.target instanceof Element && event.target.closest('.task-tree-task-scroll')) {
        // Keep the internal list scroll independent of canvas zoom/pan.
        anchor.current = null
        if (event.ctrlKey || event.metaKey) event.preventDefault()
        return
      }
      if (!event.ctrlKey && !event.metaKey) { anchor.current = null; return }
      event.preventDefault()
      changeZoom(zoom * Math.exp(-event.deltaY * 0.002), { x: event.clientX, y: event.clientY })
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [zoom, fullscreen, changeZoom])

  const panel = <section dir={rtl ? 'rtl' : 'ltr'} aria-label={t('taskGroups.treeView')}
    className={cn('task-tree-panel bg-background flex min-w-0 flex-col overflow-hidden rounded-xl border', fullscreen && 'fixed inset-0 z-40 h-dvh w-screen rounded-none border-0 p-2 sm:p-4')}
    onKeyDown={event => { if (fullscreen && event.key === 'Escape' && !event.defaultPrevented && event.target instanceof Node && event.currentTarget.contains(event.target)) { event.stopPropagation(); toggleFullscreen() } }}>
    <header className="bg-card flex flex-wrap items-center justify-between gap-2 border-b p-2 sm:p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {fullscreen && <span className="text-sm font-semibold">{props.listName}</span>}
        <Button size="sm" onClick={() => props.onAddGroup(focusedGroup?.id ?? null)}><FolderPlus className="size-4" />{t(focusedGroup ? 'taskGroups.addSubgroup' : 'taskGroups.addGroup')}</Button>
        <Button size="sm" variant="outline" onClick={() => props.onExpandAll(focusedIds)} disabled={!displayedRoots.length}><UnfoldVertical className="size-4" />{t('taskGroups.treeExpandBranches')}</Button>
        <Button size="sm" variant="outline" onClick={() => { props.onCollapseAll(focusedIds); setTaskPanels(previous => focusedIds ? new Set([...previous].filter(id => id === null || !focusedIds.includes(id))) : new Set()) }} disabled={!displayedRoots.length && !displayUngrouped}><FoldVertical className="size-4" />{t('taskGroups.collapseAll')}</Button>
        {props.selectedCount > 0 && <div className="flex items-center gap-1 rounded-md border p-0.5">
          <Button size="sm" variant="ghost" onClick={props.onBulkMove}>{t('taskGroups.bulkMove', { count: props.selectedCount })}</Button>
          <Button size="icon" variant="ghost" className="size-8" title={t('taskGroups.treeClearSelection')} aria-label={t('taskGroups.treeClearSelection')} onClick={props.onClearSelection}><X className="size-4" /></Button>
        </div>}
        {props.refreshing && <span className="text-muted-foreground flex items-center gap-1 text-xs" role="status"><Loader2 className="size-3.5 animate-spin" />{t('common.loading')}</span>}
      </div>
      <div className="flex items-center gap-1" dir="ltr">
        <Button size="icon" variant="ghost" className="size-8" disabled={zoom <= MIN_ZOOM} onClick={() => changeZoom(zoom - 0.1)} title={t('taskGroups.treeZoomOut')} aria-label={t('taskGroups.treeZoomOut')}><Minus className="size-4" /></Button>
        <button type="button" className="hover:bg-muted text-muted-foreground min-w-12 rounded-md px-1.5 py-2 text-center text-xs tabular-nums" onClick={() => changeZoom(1)} title={t('taskGroups.treeResetZoom')} aria-label={t('taskGroups.treeResetZoom')}>{Math.round(zoom * 100)}%</button>
        <Button size="icon" variant="ghost" className="size-8" disabled={zoom >= MAX_ZOOM} onClick={() => changeZoom(zoom + 0.1)} title={t('taskGroups.treeZoomIn')} aria-label={t('taskGroups.treeZoomIn')}><Plus className="size-4" /></Button>
        <Button size="icon" variant="ghost" className="size-8" onClick={fit} title={t('taskGroups.treeFit')} aria-label={t('taskGroups.treeFit')}><Scan className="size-4" /></Button>
        <Button size="icon" variant="ghost" className={cn('size-8', minimapOpen && 'bg-primary/10 text-primary')}
          aria-pressed={minimapOpen} onClick={() => setMinimapOpen(value => !value)}
          title={t('taskGroups.treeMinimap')} aria-label={t('taskGroups.treeMinimap')}><MapIcon className="size-4" /></Button>
        <Button ref={fullscreenButton} size="icon" variant="ghost" className="size-8" onClick={toggleFullscreen}
          title={t(fullscreen ? 'taskGroups.treeExitFullscreen' : 'taskGroups.treeFullscreen')} aria-label={t(fullscreen ? 'taskGroups.treeExitFullscreen' : 'taskGroups.treeFullscreen')}>
          {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </Button>
      </div>
    </header>
    {focusedGroup && <div className="task-tree-focus-bar bg-card flex min-w-0 flex-wrap items-center gap-2 border-b px-3 py-2">
      <Button size="sm" variant="outline" onClick={returnToFullTree}><ArrowLeft className="size-4 rtl:rotate-180" />{t('taskGroups.treeBackToFull')}</Button>
      <nav aria-label={t('taskGroups.treeFocusPath')} className="text-muted-foreground flex min-w-0 flex-1 flex-wrap items-center gap-1 text-xs">
        <span>{props.listName}</span>
        {focusAncestors.map((name, index) => <span key={focusedGroup.ancestorIds[index]} className="inline-flex items-center gap-1"><ChevronRight className="size-3 rtl:rotate-180" />{name}</span>)}
        <ChevronRight className="size-3 rtl:rotate-180" /><span className="text-foreground font-medium" aria-current="location">{focusedGroup.name}</span>
      </nav>
    </div>}
    <div className={cn('task-tree-canvas-shell relative min-h-0 min-w-0', fullscreen && 'flex flex-1 flex-col')}>
    <div ref={viewport} dir="ltr" tabIndex={0} role="region" aria-busy={props.refreshing} aria-label={t('taskGroups.treeCanvas')}
      className={cn('task-tree-viewport focus-visible:ring-ring min-h-0 overflow-auto focus-visible:ring-2 focus-visible:outline-none', fullscreen ? 'flex-1' : 'h-[min(70dvh,720px)] min-h-[360px]', dragging && 'task-tree-dragging')}
      onPointerDown={startPan} onPointerMove={movePan} onPointerUp={stopPan} onPointerCancel={stopPan} onLostPointerCapture={stopPan}>
      <div className="task-tree-stage">
        <div ref={content} dir={rtl ? 'rtl' : 'ltr'} className="task-tree-content" style={{ zoom }}>
          {!focusedGroup && <div className="task-tree-root" data-tree-node="root">
            <div className="flex items-center gap-3"><div className="bg-primary-foreground/15 grid size-10 shrink-0 place-items-center rounded-lg"><ListTree className="size-5" /></div>
              <div className="min-w-0 flex-1"><h2 className="text-base font-semibold break-words">{props.listName}</h2><p className="text-primary-foreground/75 mt-0.5 text-xs">{t('taskGroups.treeTotalTasks', { count: total })}</p></div>
              <span className="shrink-0 text-sm font-medium tabular-nums" dir="ltr">{done}/{total}</span>
            </div>
          </div>}
          {(props.noMatches || (focusedGroup && !props.matchingIds.has(focusedGroup.id))) && <p className="bg-card text-muted-foreground mt-6 max-w-80 rounded-lg border p-4 text-center text-sm" role="status">{t('taskGroups.noMatchingTasks')}</p>}
          {(displayedRoots.length > 0 || displayUngrouped) && <ul className={cn('task-tree-children', focusedGroup && 'task-tree-focused-root')} aria-label={t('taskGroups.title')}>
            {displayedRoots.map(group => <Branch key={group.id} group={group} childrenByParent={childrenByParent} opened={props.opened}
              toggleBranch={toggleBranch} taskPanels={taskPanels} toggleTasks={toggleTasks} addTask={addTask} addGroup={props.onAddGroup}
              renderTasks={props.renderTasks} renderMenu={props.renderMenu} focusGroup={focusGroup} />)}
            {displayUngrouped && <li className="task-tree-branch" style={groupColorStyle('#64748B')}>
              <article data-tree-node="ungrouped" data-tree-parent="root" data-tree-color="#64748B" className="task-tree-card task-tree-ungrouped">
                <div className="space-y-2.5 p-3"><div className="flex items-center gap-2"><Inbox className="text-muted-foreground size-5 shrink-0" /><h3 className="text-sm font-semibold">{t('taskGroups.ungrouped')}</h3></div>
                  <TreeProgress done={props.ungroupedDoneCount} total={props.ungroupedCount} /></div>
                <DirectTasks id={null} count={props.ungroupedCount} open={taskPanels.has(null)} onToggle={element => toggleTasks(null, element)} onAdd={addTask}>
                  {() => props.renderTasks(null, props.ungroupedCount)}
                </DirectTasks>
              </article>
            </li>}
          </ul>}
        </div>
      </div>
    </div>
    {minimapOpen && <TaskTreeMinimap viewportRef={viewport} contentRef={content} onNavigate={() => { anchor.current = null; zoomAnchor.current = null }} />}
    </div>
    <footer className="text-muted-foreground bg-card flex flex-wrap items-center justify-between gap-1 border-t px-3 py-2 text-[11px]">
      <span>{t('taskGroups.treeCanvasHint')}</span><span>{t('taskGroups.treeSharedData')}</span>
    </footer>
  </section>
  return fullscreen ? createPortal(panel, document.body) : panel
}
