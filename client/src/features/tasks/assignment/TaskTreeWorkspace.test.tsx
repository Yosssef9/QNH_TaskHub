// @vitest-environment jsdom
import '@/test/setup'
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import { TaskTreeWorkspace } from './TaskTreeWorkspace'
import { buildGroupTree } from './task-groups.tree'
import type { TaskGroup } from './task-groups.api'
import { useTaskListLayout } from './use-task-list-layout'
import { minimapScrollTarget, minimapTransform } from './TaskTreeMinimap'

vi.mock('react-i18next', async importOriginal => ({
  ...await importOriginal<typeof import('react-i18next')>(),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))

const group = (id: number, parentGroupId: number | null, name: string, direct: number, total: number): TaskGroup => ({
  id, listId: 5, parentGroupId, name, displayOrder: id, directTaskCount: direct,
  totalTaskCount: total, directDoneCount: 0, totalDoneCount: 0,
})
const rows = buildGroupTree([group(1, null, 'Finance', 2, 5), group(2, 1, 'Planning', 3, 3), group(3, null, 'IT', 0, 0)])
function makeProps(): ComponentProps<typeof TaskTreeWorkspace> {
  return {
    listName: 'Work', groups: rows, matchingIds: new Set(rows.map(row => row.id)),
    refreshing: false, noMatches: false, opened: id => id === 1, onToggleGroup: vi.fn(),
    showUngrouped: true, ungroupedCount: 2, ungroupedDoneCount: 0,
    onAddTask: vi.fn(), onAddGroup: vi.fn(), onExpandAll: vi.fn(), onCollapseAll: vi.fn(),
    selectedCount: 0, onBulkMove: vi.fn(), onClearSelection: vi.fn(),
    renderTasks: vi.fn((id: number | null, count: number) => <span>{`Direct ${id}: ${count}`}</span>),
    renderMenu: () => null,
  }
}
function node(name: string) {
  const element = screen.getByRole('heading', { name }).closest('article')
  if (!element) throw new Error(`Missing node ${name}`)
  return within(element)
}

describe('graphical task tree', () => {
  it('hides empty ungrouped tasks and restores the branch when a task is added', () => {
    const props = makeProps()
    const { rerender } = render(<TaskTreeWorkspace {...props} ungroupedCount={0} />)
    const canvas = screen.getByRole('region', { name: 'taskGroups.treeCanvas' })
    expect(screen.queryByRole('heading', { name: 'taskGroups.ungrouped' })).not.toBeInTheDocument()
    expect(canvas.querySelector('[data-tree-node="ungrouped"]')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Finance' })).toBeInTheDocument()
    rerender(<TaskTreeWorkspace {...props} ungroupedCount={1} />)
    expect(screen.getByRole('heading', { name: 'taskGroups.ungrouped' })).toBeInTheDocument()
    expect(canvas.querySelector('[data-tree-node="ungrouped"]')).not.toBeNull()
    rerender(<TaskTreeWorkspace {...props} ungroupedCount={0} />)
    expect(canvas.querySelector('[data-tree-node="ungrouped"]')).toBeNull()
  })
  it('keeps the list root without an empty branch when there are no groups or tasks', () => {
    render(<TaskTreeWorkspace {...makeProps()} groups={[]} matchingIds={new Set<number>()} ungroupedCount={0} />)
    const canvas = screen.getByRole('region', { name: 'taskGroups.treeCanvas' })
    expect(screen.getByRole('heading', { name: 'Work' })).toBeInTheDocument()
    expect(canvas.querySelector('.task-tree-children')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'taskGroups.ungrouped' })).not.toBeInTheDocument()
  })
  it('keeps direct tasks of each group separate and lazily mounts only the requested group', () => {
    const props = makeProps()
    render(<TaskTreeWorkspace {...props} />)
    expect(props.renderTasks).not.toHaveBeenCalled()
    fireEvent.click(node('Finance').getByRole('button', { name: /treeDirectTasks/ }))
    expect(node('Finance').getByText('Direct 1: 2')).toBeInTheDocument()
    expect(screen.queryByText('Direct 2: 3')).not.toBeInTheDocument()
    fireEvent.click(node('Planning').getByRole('button', { name: /treeDirectTasks/ }))
    expect(node('Planning').getByText('Direct 2: 3')).toBeInTheDocument()
    expect(node('Finance').getByText('Direct 1: 2')).toBeInTheDocument()
    expect(props.renderTasks).toHaveBeenCalledWith(1, 2)
    expect(props.renderTasks).toHaveBeenCalledWith(2, 3)
  })
  it('passes the real existing group ID for task and subgroup creation and null for ungrouped tasks', () => {
    const props = makeProps()
    render(<TaskTreeWorkspace {...props} />)
    fireEvent.click(node('Finance').getByRole('button', { name: 'taskGroups.addTask' }))
    fireEvent.click(node('Planning').getByRole('button', { name: 'taskGroups.addSubgroup' }))
    fireEvent.click(node('taskGroups.ungrouped').getByRole('button', { name: 'taskGroups.addTask' }))
    expect(props.onAddTask).toHaveBeenNthCalledWith(1, 1)
    expect(props.onAddTask).toHaveBeenNthCalledWith(2, null)
    expect(props.onAddGroup).toHaveBeenCalledWith(2)
  })
  it('reflects hierarchy updates and matching IDs from the shared group collection', async () => {
    const props = makeProps()
    const { rerender } = render(<TaskTreeWorkspace {...props} />)
    fireEvent.click(node('Finance').getByRole('button', { name: /treeSubgroups/ }))
    expect(props.onToggleGroup).toHaveBeenCalledWith(1)
    rerender(<TaskTreeWorkspace {...props} groups={buildGroupTree([
      group(1, null, 'Renamed finance', 2, 2), group(2, null, 'Planning', 3, 3), group(3, null, 'IT', 0, 0),
    ])} matchingIds={new Set([1, 2])} showUngrouped={false} />)
    expect(screen.queryByRole('heading', { name: 'Finance' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Renamed finance' })).toBeInTheDocument()
    await waitFor(() => {
      const planning = screen.getByRole('heading', { name: 'Planning' })
      expect(planning.closest('article')).toHaveAttribute('data-tree-parent', 'root')
      expect(planning).toHaveAttribute('title', 'Planning')
      expect(screen.queryByRole('heading', { name: 'IT' })).not.toBeInTheDocument()
    }, { timeout: 2000 })
  })
})

describe('task list layout preference', () => {
  it('stores the last view per list without leaking it into another list', () => {
    const { result, rerender, unmount } = renderHook(({ listId }: { listId: number | null }) => useTaskListLayout(listId), { initialProps: { listId: 5 } })
    expect(result.current[0]).toBe('ALL')
    act(() => result.current[1]('TREE'))
    expect(result.current[0]).toBe('TREE')
    rerender({ listId: 6 })
    expect(result.current[0]).toBe('ALL')
    act(() => result.current[1]('GROUPED'))
    rerender({ listId: 5 })
    expect(result.current[0]).toBe('TREE')
    unmount()
    const restored = renderHook(() => useTaskListLayout(6))
    expect(restored.result.current[0]).toBe('GROUPED')
  })
})


describe('tree navigation improvements', () => {
  it('toggles children using the header but not the direct tasks, leaf headers or action menu', () => {
    const props = makeProps()
    const menuAction = vi.fn()
    render(<TaskTreeWorkspace {...props} renderMenu={() => <button onClick={menuAction}>Group menu</button>} />)
    const header = node('Finance').getByRole('button', { name: 'taskGroups.treeCollapseGroup' })
    expect(header).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(header)
    expect(props.onToggleGroup).toHaveBeenCalledWith(1)
    fireEvent.click(node('Finance').getByRole('button', { name: 'Group menu' }))
    fireEvent.click(node('Finance').getByRole('button', { name: /treeDirectTasks/ }))
    expect(menuAction).toHaveBeenCalledTimes(1)
    expect(props.onToggleGroup).toHaveBeenCalledTimes(1)
    expect(node('Planning').queryByRole('button', { name: /treeExpandGroup|treeCollapseGroup/ })).not.toBeInTheDocument()
  })
  it('focuses a subtree, exposes its path, scopes branch actions and restores the full viewport', () => {
    const props = makeProps()
    render(<TaskTreeWorkspace {...props} renderMenu={(_row, focus) => <button onClick={focus}>Focus</button>} />)
    const canvas = screen.getByRole('region', { name: 'taskGroups.treeCanvas' })
    fireEvent.click(screen.getByRole('button', { name: 'taskGroups.treeZoomIn' }))
    canvas.scrollLeft = 120; canvas.scrollTop = 80
    fireEvent.click(node('Planning').getByRole('button', { name: 'Focus' }))
    expect(screen.queryByRole('heading', { name: 'Finance' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'IT' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'taskGroups.ungrouped' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'taskGroups.treeFocusPath' })).toHaveTextContent('Finance')
    expect(screen.getByRole('heading', { name: 'Planning' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'taskGroups.treeExpandBranches' }))
    expect(props.onExpandAll).toHaveBeenCalledWith([2])
    fireEvent.click(screen.getByRole('button', { name: 'taskGroups.treeZoomOut' }))
    fireEvent.click(screen.getByRole('button', { name: 'taskGroups.treeBackToFull' }))
    expect(screen.getByRole('heading', { name: 'Finance' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'IT' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'taskGroups.treeResetZoom' })).toHaveTextContent('110%')
    expect(canvas.scrollLeft).toBe(120)
    expect(canvas.scrollTop).toBe(80)
  })
  it('offers a toggleable minimap without changing the actual tree', () => {
    render(<TaskTreeWorkspace {...makeProps()} />)
    const toggle = screen.getByRole('button', { name: 'taskGroups.treeMinimap' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('complementary', { name: 'taskGroups.treeMinimap' })).toBeInTheDocument()
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('complementary', { name: 'taskGroups.treeMinimap' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Finance' })).toBeInTheDocument()
    fireEvent.click(toggle)
    expect(screen.getByRole('complementary', { name: 'taskGroups.treeMinimap' })).toBeInTheDocument()
  })
  it('maps pointer coordinates to clamped physical scroll offsets', () => {
    const geometry = { width: 1000, height: 600 }
    const visible = { width: 400, height: 200 }
    const map = minimapTransform(geometry.width, geometry.height)
    const target = minimapScrollTarget({ x: map.x + 500 * map.scale, y: map.y + 300 * map.scale }, { x: 200, y: 100 }, geometry, visible)
    expect(target.left).toBeCloseTo(300)
    expect(target.top).toBeCloseTo(200)
    expect(minimapScrollTarget({ x: -100, y: -100 }, { x: 0, y: 0 }, geometry, visible)).toEqual({ left: 0, top: 0 })
    expect(minimapScrollTarget({ x: 1000, y: 1000 }, { x: 0, y: 0 }, geometry, visible)).toEqual({ left: 600, top: 400 })
  })
})


it('shows effective branch colors and provides direct focus without toggling children', () => {
  const props = makeProps()
  const colored = buildGroupTree([{ ...group(1, null, 'Finance', 2, 5), color: '#098B70' }, group(2, 1, 'Planning', 3, 3), group(3, null, 'IT', 0, 0)])
  render(<TaskTreeWorkspace {...props} groups={colored} />)
  expect(screen.getByRole('heading', { name: 'Planning' }).closest('article')).toHaveAttribute('data-tree-color', '#098B70')
  fireEvent.click(node('Planning').getByRole('button', { name: 'taskGroups.treeFocusGroup' }))
  expect(screen.queryByRole('heading', { name: 'Finance' })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Planning' }).closest('article')).toHaveAttribute('data-tree-color', '#098B70')
  expect(props.onToggleGroup).not.toHaveBeenCalled()
})

