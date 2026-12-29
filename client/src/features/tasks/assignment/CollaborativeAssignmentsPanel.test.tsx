// @vitest-environment jsdom
import '@/test/setup'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import type { CollaborativeMember, CollaborativeView, CollaborativeFile } from './collaboration.api'
import { CollaborativeAssignmentsPanel } from './CollaborativeAssignmentsPanel'

const mocks = vi.hoisted(() => ({ view: null as CollaborativeView | null, mutate: vi.fn() }))
vi.mock('./use-collaboration', () => ({ useCollaborativeAssignments: () => {
  const mutation = { isPending: false, mutate: mocks.mutate }
  return { query: { data: mocks.view, isLoading: false, isError: false },
    team: mutation, childTeam: mutation, proxy: mutation, note: mutation,
    editNote: mutation, deleteNote: mutation, complete: mutation, upload: mutation, removeFile: mutation }
} }))
vi.mock('./TaskAssigneePicker', () => ({ TaskAssigneePicker: () => null }))
vi.mock('./TaskAssigneeMultiPicker', () => ({ TaskAssigneeMultiPicker: () => null }))

const date = '2026-12-06T07:00:00Z'
const member = (id: number, userId: number, subtaskId: number | null, proxyUserId: number | null = null): CollaborativeMember => ({
  id, taskId: 40, subtaskId, userId, proxyUserId, userName: `User ${userId}`, userCode: String(userId),
  email: null, state: 'TODO', isActive: true, assignedAtUtc: date, completedAtUtc: null,
})
const file = (id: string, name: string, assignmentId: number, workEntryId?: number): CollaborativeFile => ({
  id, originalFileName: name, assignmentId, ...(workEntryId === undefined ? {} : { workEntryId }),
  mimeType: 'text/plain', fileExtension: '.txt', sizeBytes: 20, uploadedAtUtc: date, uploadedByUserId: 459,
})
const child = { id: 7, title: 'Child scope', description: 'Child description', priority: 'MEDIUM' as const, dueDate: null, isCompleted: false }
const props = () => ({ taskId: 40, actorId: 459, ownerId: 274, meetingId: null, children: [child], enabled: true,
  canManageSubtasks: false, onAddSubtask: vi.fn(), onEditSubtask: vi.fn(), onDeleteSubtask: vi.fn(),
  onReorderSubtasks: vi.fn(), reorderPending: false, taskInformationContent: <p>Task information fixture</p>,
  activityContent: <p>Activity fixture</p>, discussionContent: <p>Discussion fixture</p>,
  historyForScope: (id: number | null) => ({ legacy: null, entries: id === null ? [{ id: 1, authorUserId: 459,
    authorName: 'Original author', content: 'Previous summary', createdAtUtc: '2026-10-28T07:00:00Z', editedAtUtc: null, editVersion: 0 }] : [] }),
})

beforeEach(async () => {
  await i18n.changeLanguage('en')
  mocks.mutate.mockClear()
  mocks.view = { enabled: true, canManage: false, members: [member(1, 459, null), member(2, 459, 7)],
    notes: [{ id: 1, assignmentId: 1, note: 'Current summary', createdAtUtc: date, editedAtUtc: null, editVersion: 0, authorUserId: 459, authorName: 'Current author' },
      { id: 2, assignmentId: 2, note: 'Child update', createdAtUtc: date, editedAtUtc: null, editVersion: 0, authorUserId: 459, authorName: 'Current author' }],
    files: [file('1', 'Linked.txt', 1, 1), file('2', 'General.txt', 1), file('3', 'Child-linked.txt', 2, 2)],
    modes: [], progress: [] }
})
afterEach(async () => { await i18n.changeLanguage('ar') })

describe('Unified collaborative task overview', () => {
  it('shows historical and current notes together, with inline subtasks and activity', async () => {
    render(<CollaborativeAssignmentsPanel {...props()} />)
    expect(screen.getByRole('heading', { name: i18n.t('tasks.assignment.completionSummary') })).toBeVisible()
    expect(screen.getByText('Previous summary')).toBeVisible()
    expect(screen.getByText('Current summary')).toBeVisible()
    expect(screen.queryByText('Activity fixture')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button',{name:i18n.t('tasks.details.activity')}))
    await waitFor(()=>expect(screen.getByText('Activity fixture')).toBeVisible())
    fireEvent.click(screen.getByRole('button',{name:i18n.t('tasks.workspace.overview')}))
    expect(screen.getByRole('heading', { name: i18n.t('tasks.details.subtasks') })).toBeVisible()
    expect(screen.queryByText('Child update')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('tasks.details.showSubtask') }))
    expect(screen.getByText('Child update')).toBeInTheDocument()
    expect(screen.getByText('Child-linked.txt')).toBeInTheDocument()
  })
  it('shows linked files only under their note and general files outside it', () => {
    render(<CollaborativeAssignmentsPanel {...props()} />)
    const article = screen.getByText('Current summary').closest('article')!
    expect(within(article).getByText('Linked.txt')).toBeInTheDocument()
    expect(within(article).queryByText('General.txt')).not.toBeInTheDocument()
    expect(screen.getAllByText('Linked.txt')).toHaveLength(1)
    expect(screen.getAllByText('General.txt')).toHaveLength(1)
  })
  it('retains unsaved main-task drafts across navigation to discussions and back', async () => {
    render(<CollaborativeAssignmentsPanel {...props()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Unsaved draft' } })
    fireEvent.click(screen.getByRole('button', { name: i18n.t('discussions.title') }))
    await waitFor(()=>expect(screen.getByText('Discussion fixture')).toBeVisible())
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('tasks.workspace.overview') }))
    expect(screen.getByRole('textbox')).toHaveValue('Unsaved draft')
  })
  it('retains a subtask draft when collapsed and prevents saved attachment deletion until confirmation',async()=>{
    render(<CollaborativeAssignmentsPanel {...props()}/>)
    fireEvent.click(screen.getByRole('button',{name:i18n.t('tasks.details.showSubtask')}))
    fireEvent.change(screen.getAllByRole('textbox')[1]!,{target:{value:'child draft'}})
    fireEvent.click(screen.getByRole('button',{name:i18n.t('tasks.details.hideSubtask')}))
    fireEvent.click(screen.getByRole('button',{name:i18n.t('tasks.details.showSubtask')}))
    expect(screen.getAllByRole('textbox')[1]).toHaveValue('child draft')
    fireEvent.click(screen.getByRole('button',{name:i18n.t('attachments.deleteFile',{name:'Linked.txt'})}))
    expect(mocks.mutate).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Linked.txt')
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:i18n.t('common.cancel')}))
    expect(mocks.mutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button',{name:i18n.t('attachments.deleteFile',{name:'Linked.txt'})}))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:i18n.t('common.delete')}))
    expect(mocks.mutate).toHaveBeenCalledWith('1',expect.any(Object))
  })
  it('does not show team management or an empty subtask card to an assignee', () => {
    render(<CollaborativeAssignmentsPanel {...props()} children={[]} />)
    expect(screen.queryByRole('button', { name: i18n.t('tasks.workspace.teamProgress') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: i18n.t('tasks.workspace.manageAssignees') })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: i18n.t('tasks.details.subtasks') })).not.toBeInTheDocument()
  })
  it('lets an owner review an exact team member without providing an unauthorized composer', async () => {
    mocks.view = { ...mocks.view!, canManage: true }
    render(<CollaborativeAssignmentsPanel {...props()} actorId={274} canManageSubtasks />)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('tasks.workspace.teamProgress') }))
    fireEvent.click(screen.getByRole('button', { name: /User 459/ }))
    await waitFor(()=>expect(screen.getByRole('heading', { name: i18n.t('tasks.workspace.teamProgress') })).toBeVisible())
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
  it('routes each composer to the actual own or proxied assignment, even within the same scope', () => {
    mocks.view = { ...mocks.view!, members: [...mocks.view!.members, member(4, 183, null, 459)] }
    render(<CollaborativeAssignmentsPanel {...props()} />)
    const inputs = screen.getAllByRole('textbox')
    expect(inputs).toHaveLength(2)
    fireEvent.change(inputs[1]!, { target: { value: 'Proxy update' } })
    fireEvent.click(screen.getAllByRole('button', { name: i18n.t('tasks.assignment.addSummary') })[1]!)
    expect(mocks.mutate).toHaveBeenCalledWith({ assignmentId: 4, note: 'Proxy update', files: [] }, expect.any(Object))
  })
})


describe('Oversight collaboration view',()=>{
  it('read-only reviewer can inspect the team but not manage or discuss',()=>{
    mocks.view={...mocks.view!,canManage:false,members:[member(1,300,null)]}
    render(<CollaborativeAssignmentsPanel {...props()} oversight="READ_ONLY" allowDiscussion={false}/>)
    expect(screen.getByText(i18n.t('tasks.workspace.teamProgress'))).toBeVisible()
    expect(screen.queryByText(i18n.t('tasks.workspace.manageAssignees'))).not.toBeInTheDocument()
    expect(screen.queryByText(i18n.t('discussions.title'))).not.toBeInTheDocument()
    expect(screen.queryByRole('button',{name:i18n.t('tasks.collaboration.completeMine')})).not.toBeInTheDocument()
  })
  it('group editor can manage a team without receiving another executor’s completion control',()=>{
    mocks.view={...mocks.view!,canManage:true,members:[member(1,300,null)]}
    render(<CollaborativeAssignmentsPanel {...props()} oversight="EDIT" allowDiscussion={false} canManageSubtasks/>)
    expect(screen.getByRole('button',{name:i18n.t('tasks.workspace.manageAssignees')})).toBeVisible()
    expect(screen.getByRole('button',{name:i18n.t('tasks.details.add')})).toBeVisible()
    expect(screen.queryByRole('button',{name:i18n.t('tasks.collaboration.completeMine')})).not.toBeInTheDocument()
  })
})
