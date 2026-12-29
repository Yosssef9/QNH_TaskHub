import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { sampleScope } from '@/features/oversight/management-dashboard.fixture'
import { getOversightScope } from '@/features/oversight/oversight.api'
import { HomePage } from './HomePage'

vi.mock('@/features/auth/hooks/use-current-user', () => ({
  useCurrentUser: () => ({ data: { user: { userId: 1, userName: 'Manager A' }, access: { roleCode: 'USER', permissions: [] } } }),
}))
vi.mock('@/features/oversight/oversight.api', () => ({ getOversightScope: vi.fn() }))
vi.mock('@/features/oversight/OversightTasksPanel', () => ({
  OversightTasksPanel: () => <div>Management dashboard content</div>,
}))
vi.mock('@/features/lists/hooks/use-lists', () => ({
  useLists: () => ({ data: [{ id: 1, isDefault: true, name: 'My Tasks', displayOrder: 0 }], refetch: vi.fn() }),
}))
vi.mock('@/features/announcements/DiscussionsWhatsNew', () => ({
  useDiscussionsWhatsNew: () => ({ isNew: false, open: vi.fn() }),
}))
vi.mock('@/features/dashboard/api/dashboard-activity.api', () => ({ getDashboardActivity: async () => [] }))
vi.mock('@/features/dashboard/api/dashboard-lists.api', () => ({ getDashboardListSummaries: async () => [] }))
vi.mock('@/features/dashboard/api/dashboard-work.api', () => ({
  getDashboardWork: async () => ({ summary: { assigned: 0, shared: 0, dueToday: 0, overdue: 0 }, items: [] }),
}))
vi.mock('@/features/tasks/discussions/discussions.api', () => ({ discussionApi: { unreadTotal: async () => 0 } }))
vi.mock('@/features/meetings/hooks/use-meetings', () => ({
  useMyMeetings: () => ({ data: [], refetch: vi.fn() }),
  useMyMeetingRequests: () => ({ data: [] }),
  useCoordinatorMeetingQueue: () => ({ data: [] }),
  useCoordinatorReschedules: () => ({ data: [] }),
}))
vi.mock('@/features/preferences/hooks/use-time-format', () => ({ useTimeFormatPreference: () => '24H' }))
vi.mock('@/features/tasks/components/TaskEditorDialog', () => ({
  TaskEditorDialog: ({ lists, allowListSelectionOnCreate, onSaved, onOpenChange }: {
    lists: { id: number }[]; allowListSelectionOnCreate: boolean; onSaved: () => void; onOpenChange: (open: boolean) => void
  }) => <div role="dialog" aria-label="Existing task editor">
    <span>{lists[0]?.id === 1 && allowListSelectionOnCreate ? 'Own list selection' : 'Invalid list selection'}</span>
    <button onClick={() => { onSaved(); onOpenChange(false) }}>Save existing task</button>
  </div>,
}))
vi.mock('@/features/meetings/components/MeetingEditorDialog', () => ({ MeetingEditorDialog: () => null }))
vi.mock('@/features/lists/components/ListsManagerDialog', () => ({ ListsManagerDialog: () => null }))

function show() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(cache, 'invalidateQueries')
  render(<QueryClientProvider client={cache}><MemoryRouter><HomePage /></MemoryRouter></QueryClientProvider>)
  return invalidate
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.mocked(getOversightScope).mockResolvedValue(sampleScope)
})

describe('management home entry', () => {
  it('opens management after scope resolution and reuses the task editor and refresh', async () => {
    const invalidate = show()
    expect(screen.queryByText('Management dashboard content')).not.toBeInTheDocument()
    await screen.findByText('Management dashboard content')
    const button = screen.getByRole('button', { name: i18n.t('workDashboard.newTask') })
    fireEvent.click(button)
    expect(screen.getByRole('dialog', { name: 'Existing task editor' })).toBeInTheDocument()
    expect(screen.getByText('Own list selection')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save existing task' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['oversight', 'tasks'] })
  })

  it('opens management for read-only members without granting assignment rights', async () => {
    vi.mocked(getOversightScope).mockResolvedValue({
      ...sampleScope, ownAllowed: false,
      groups: sampleScope.groups.map(group => ({ ...group, permission: 'READ_ONLY' })),
    })
    show()
    await screen.findByText('Management dashboard content')
    expect(screen.queryByRole('button', { name: i18n.t('workDashboard.newTask') })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: i18n.t('oversight.personalWorkspace') })).toBeInTheDocument()
  })
})
