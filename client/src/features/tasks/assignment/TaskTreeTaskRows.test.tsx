// @vitest-environment jsdom
import '@/test/setup'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PersonalTask, TaskListFilters } from '../types/task.types'
import { GroupTasks } from './TaskGroupsWorkspace'

const mocks = vi.hoisted(() => ({
  query: vi.fn(), fetchNextPage: vi.fn(), refetch: vi.fn(), mutate: vi.fn(),
}))
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...await importOriginal<typeof import('@tanstack/react-query')>(),
  useInfiniteQuery: () => mocks.query(),
  useQuery: () => ({ data: {} }),
}))
vi.mock('react-i18next', async importOriginal => ({
  ...await importOriginal<typeof import('react-i18next')>(),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))
vi.mock('@/features/auth/hooks/use-current-user', () => ({ useCurrentUser: () => ({ data: { user: { userId: 1 } } }) }))
vi.mock('../hooks/use-tasks', () => ({ useChangeTaskStatus: () => ({ mutate: mocks.mutate }) }))
vi.mock('../components/TaskTeamIndicator', () => ({ TaskTeamIndicator: () => <span>Team</span> }))

const filters: TaskListFilters = { search: '', due: 'ALL', sortBy: 'createdAt', sortDirection: 'desc', page: 1, pageSize: 20 }
const task = (id: number): PersonalTask => ({
  id, listId: 5, groupId: 1, kpiInstanceId: null, kpiId: null, cycleId: null, cycleTitle: null, kpiName: null,
  kpiIconKey: null, kpiColor: null, isReadOnly: false, title: `Task ${id}`, description: null, status: 'TODO',
  priority: 'MEDIUM', startDate: null, dueDate: null, referenceDate: null, displayOrder: id,
  createdAtUtc: '2026-12-03T00:00:00Z', updatedAtUtc: null, completedAtUtc: null, cancelledAtUtc: null,
  cancellationReason: null, isOverdue: false, subtaskTotal: 0, subtaskCompleted: 0, meetingActionItem: null,
  teamMemberCount: 1, teamRoster: [{ userId: 2, userName: 'Test User', userCode: '2', email: null, mainAssignee: true }],
})
function setupPages(count: number, hasNextPage: boolean, pageError = false) {
  mocks.query.mockReturnValue({
    data: { pages: [{ items: Array.from({ length: count }, (_, i) => task(i + 1)), total: 25 }] },
    isPending: false, isError: pageError, isFetchNextPageError: pageError, hasNextPage, isFetchingNextPage: false,
    fetchNextPage: mocks.fetchNextPage, refetch: mocks.refetch,
  })
}
function props(groupId: number | null = 1) {
  return { listId: 5, groupId, filters, onOpenTask: vi.fn(), onOpenDiscussion: vi.fn(), onEditTask: vi.fn(),
    onMoveTask: vi.fn(), onNewTask: vi.fn(), selectedIds: [], onToggle: vi.fn(), emptyIsGroup: groupId !== null, knownCount: 25 }
}
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('Tree View scrollable direct tasks', () => {
  it('shows every loaded task with fixed action and metadata lanes, without a manual preview cap', () => {
    setupPages(20, false)
    const p = props()
    render(<GroupTasks {...p} compact />)
    const region = screen.getByRole('region', { name: 'taskGroups.treeDirectTasks' })
    expect(region.querySelectorAll('.task-tree-task-row')).toHaveLength(20)
    const row = within(region).getByText('Task 1').closest('.task-tree-task-row')!
    expect(row.querySelector('.task-tree-task-actions')).toContainElement(within(row as HTMLElement).getByRole('button', { name: 'taskGroups.taskActions' }))
    expect(row.querySelector('.task-tree-task-details')).toContainElement(within(row as HTMLElement).getByText('Team'))
    fireEvent.click(within(region).getByRole('button', { name: 'Task 20' }))
    expect(p.onOpenTask).toHaveBeenCalledWith(20)
    expect(screen.queryByText('taskGroups.treeMore')).not.toBeInTheDocument()
  })
  it('keeps identical slots when discussion, date and assignees are missing', () => {
    const first = { ...task(1), title: 'A long task title that should not move any action controls', dueDate: '2026-12-03' }
    const second = { ...task(2), teamMemberCount: 0, teamRoster: [], dueDate: null }
    setupPages(2, false)
    mocks.query.mockReturnValue({ ...mocks.query(), data: { pages: [{ items: [first, second], total: 2 }] } })
    const p = props()
    render(<GroupTasks {...p} compact />)
    const rows = Array.from(screen.getByRole('region').querySelectorAll<HTMLElement>('.task-tree-task-row'))
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(Array.from(row.children).map(child => child.className.split(' ')[0])).toEqual([
        'task-tree-task-select', 'task-tree-task-open', 'task-tree-task-actions', 'task-tree-task-details',
      ])
      expect(row.querySelector('.task-tree-task-details')?.children).toHaveLength(4)
      expect(row.querySelector('.task-tree-task-menu button')).toBeInTheDocument()
      expect(row.querySelector('.task-tree-task-discussion')).toBeInTheDocument()
    }
    expect(rows[0]!.querySelector('.task-tree-task-discussion button')).toBeInTheDocument()
    expect(rows[1]!.querySelector('.task-tree-task-discussion button')).toBeNull()
    expect(rows[0]!.querySelector('.task-tree-task-date')).toHaveTextContent('03/12/26')
    expect(rows[1]!.querySelector('.task-tree-task-date')).toHaveTextContent('—')
    expect(within(rows[1]!).queryByText('Team')).not.toBeInTheDocument()
    fireEvent.click(within(rows[0]!).getByRole('button', { name: first.title }))
    expect(p.onOpenTask).toHaveBeenCalledWith(1)
    fireEvent.click(within(rows[0]!).getByRole('checkbox'))
    expect(p.onToggle).toHaveBeenCalledWith(1)
  })
  it('automatically loads another page using the internal scroll panel as observer root', () => {
    let callback: IntersectionObserverCallback | undefined
    let options: IntersectionObserverInit | undefined
    class Observer {
      constructor(cb: IntersectionObserverCallback, opts?: IntersectionObserverInit) { callback = cb; options = opts }
      observe() {} disconnect() {} unobserve() {}
    }
    vi.stubGlobal('IntersectionObserver', Observer)
    setupPages(20, true)
    const p = props(null)
    const { rerender } = render(<GroupTasks {...p} compact />)
    const region = screen.getByRole('region', { name: 'taskGroups.treeUngroupedTasks' })
    expect(options?.root).toBe(region)
    act(() => { callback?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver) })
    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1)
    setupPages(25, false)
    rerender(<GroupTasks {...p} compact />)
    expect(region.querySelectorAll('.task-tree-task-row')).toHaveLength(25)
  })
  it('preserves loaded tasks and gives a retry for a failed additional page', () => {
    setupPages(20, true, true)
    render(<GroupTasks {...props()} compact />)
    expect(screen.getByText('Task 20')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }))
    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1)
    expect(mocks.refetch).not.toHaveBeenCalled()
  })
  it('keeps the original folder list unbounded and retains its load-more control', () => {
    setupPages(20, true)
    const { container } = render(<GroupTasks {...props()} />)
    expect(container.querySelector('.task-tree-task-scroll')).toBeNull()
    expect(screen.getByRole('button', { name: 'taskGroups.loadMore' })).toBeInTheDocument()
  })
})
