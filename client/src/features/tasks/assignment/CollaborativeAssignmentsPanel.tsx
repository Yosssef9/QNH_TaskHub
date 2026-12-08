import { ArrowDown, ArrowUp, CheckCircle2, ChevronDown, Download, Eye, FileUp, LockKeyhole, Pencil, Plus, RotateCcw, Trash2, UsersRound } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/cn'
import { toApiClientError } from '@/lib/api-error'
import { AttachmentPreviewDialog } from '@/components/shared/AttachmentPreviewDialog'
import { ConfirmModal } from '@/components/shared/ConfirmModal'
import { attachmentPreviewKind } from '@/components/shared/attachment-preview'

import type { EligibleTaskUser } from './general-assignment.api'
import type { TaskPriority } from '../types/task.types'
import { TaskPriorityIndicator } from '../components/TaskSelectIndicators'
import { WorkNoteEntryActions } from '../components/WorkNoteEntryActions'
import { WorkHistoryList } from '../components/WorkHistoryList'
import { WorkUpdateComposer } from '../components/WorkUpdateComposer'
import { TaskDetailsNavigation } from '../components/TaskDetailsNavigation'
import { TaskDetailsOverview } from '../components/TaskDetailsOverview'
import { unlinkedWorkFiles } from './work-update-files'
import { buildWorkHistory, emptyHistoricalWork, rowHistoryAssignments, scopeHistoryAssignments, type HistoricalWork } from './work-history'
import { TaskAssigneeMultiPicker } from './TaskAssigneeMultiPicker'
import { TaskAssigneePicker } from './TaskAssigneePicker'
import { collaborativeApi, type CollaborativeFile, type CollaborativeMember, type CollaborativeView } from './collaboration.api'
import { useCollaborativeAssignments } from './use-collaboration'
import { collaborativeScopeProgress, myCollaborativeAssignments, visibleCollaborativeSubmissions } from './collaborative-workspace.policy'

type Child = { id: number; title: string; description: string | null; priority: TaskPriority; dueDate: string | null; isCompleted: boolean }
type Tab = 'overview' | 'team' | 'discussion'
interface Props {
  taskId: number
  actorId: number | null
  ownerId: number | null
  meetingId: number | null
  children: Child[]
  enabled: boolean
  overviewContent?: ReactNode
  hasOverviewContent?: boolean
  taskInformationContent?: ReactNode
  expectedFinishContent?: (subtaskId: number) => ReactNode
  activityContent?: ReactNode
  discussionContent?: ReactNode
  discussionUnread?: number
  canManageSubtasks: boolean
  onAddSubtask: () => void
  onEditSubtask: (childId: number) => void
  onDeleteSubtask: (childId: number) => void
  onReorderSubtasks: (ids: number[]) => void
  reorderPending: boolean
  historyForScope?: (subtaskId: number | null) => HistoricalWork
  subtaskContent?: (subtaskId: number) => ReactNode
  focusSubtaskId?: number | null
}

const activeIds = (rows: CollaborativeMember[]) => [...new Set(rows.filter(row => row.isActive).map(row => row.userId))]

function Status({ row }: { row: CollaborativeMember }) {
  const { t } = useTranslation()
  return <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
    !row.isActive ? 'bg-muted text-muted-foreground' : row.state === 'DONE' ? 'bg-success/10 text-success' : 'bg-primary/10 text-primary')}>
    {!row.isActive ? t('tasks.workspace.removed') : row.state === 'DONE' ? t('tasks.collaboration.done') : row.state === 'IN_PROGRESS' ? t('tasks.collaboration.inProgress') : t('tasks.collaboration.todo')}
  </span>
}

function Progress({ total, completed, label }: { total: number; completed: number; label: string }) {
  const percentage = total ? Math.round(completed / total * 100) : 0
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums" dir="ltr">{completed} / {total}</span>
    </div>
    <div className="bg-muted h-2 overflow-hidden rounded-full" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}>
      <div className="bg-primary h-full rounded-full transition-[width]" style={{ width: `${percentage}%` }} />
    </div>
  </div>
}


function CollaborativeProxyPicker({row,actorId,ownerId,actions}: {
  row:CollaborativeMember;actorId:number|null;ownerId:number|null;
  actions:ReturnType<typeof useCollaborativeAssignments>;
}){
  const {t}=useTranslation()
  const [draft,setDraft]=useState<number|null>(row.proxyUserId??null)
  useEffect(()=>setDraft(row.proxyUserId??null),[row.id,row.proxyUserId])
  const canManage=actorId===row.userId && actorId!==ownerId
  if(!canManage && !row.proxyUserId)return null
  return <div className="bg-muted/20 space-y-2 rounded-lg border p-3">
    <p className="text-sm font-semibold">{t('tasks.proxy.title')}</p>
    {canManage ? <>
      <TaskAssigneePicker isProxy value={draft} onChange={setDraft} disabled={actions.proxy.isPending}
        excludedUserIds={[row.userId,...(ownerId!==null?[ownerId]:[])]}/>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">{t('tasks.proxy.accountability')}</p>
        <Button type="button" size="sm" disabled={actions.proxy.isPending || draft===(row.proxyUserId??null)}
          onClick={()=>actions.proxy.mutate({assignmentId:row.id,proxyUserId:draft},{
            onSuccess:()=>toast.success(t('tasks.proxy.saved')),
            onError:()=>toast.error(t('tasks.proxy.failed')),
          })}>{t('common.save')}</Button>
      </div>
    </> : <p className="text-sm">{row.proxyName}</p>}
  </div>
}

function CollaborativeEvidence({files,view,actorId,actions}: {
  files:CollaborativeFile[];view:CollaborativeView;actorId:number|null;actions:ReturnType<typeof useCollaborativeAssignments>
}) {
  const {t}=useTranslation()
  const [previewFile,setPreviewFile]=useState<CollaborativeFile|null>(null)
  const [deleteFile,setDeleteFile]=useState<CollaborativeFile|null>(null)
  const mayMutateAssignment=(id:number)=>view.members.some(member=>actorId!==null && member.id===id && member.isActive && (actorId===member.userId || actorId===member.proxyUserId))
  if(!files.length) return null
  return <div className="mt-2 space-y-1">
      {files.map(file => <div key={file.id} className="hover:bg-muted/30 flex min-w-0 items-center gap-2 rounded-lg border bg-background/55 px-3 py-2">
        <span className="bg-primary/8 text-primary grid size-8 shrink-0 place-items-center rounded-lg"><FileUp aria-hidden="true" className="size-4" /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm" title={file.originalFileName}>{file.originalFileName}</span>
          <span className="text-muted-foreground block truncate text-xs">{file.uploadedByName ?? `#${file.uploadedByUserId}`}</span></span>
        {attachmentPreviewKind(file) !== 'unsupported' ? <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0"
          aria-label={t('attachments.previewFile', { name: file.originalFileName })} onClick={() => setPreviewFile(file)}>
          <Eye aria-hidden="true" className="size-4" />
        </Button> : null}
        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0"
          aria-label={t('attachments.downloadFile', { name: file.originalFileName })}
          onClick={() => void collaborativeApi.download(file.id, file.originalFileName).catch(() => toast.error(t('tasks.collaboration.fileError')))}>
          <Download aria-hidden="true" className="size-4" />
        </Button>
        {mayMutateAssignment(file.assignmentId) && actorId === file.uploadedByUserId ? <Button type="button" variant="ghost" size="icon"
          className="text-destructive hover:text-destructive size-8 shrink-0"
          aria-label={t('attachments.deleteFile', { name: file.originalFileName })}
          onClick={() => setDeleteFile(file)}>
          <Trash2 aria-hidden="true" className="size-4" />
        </Button> : null}
      </div>)}
      <AttachmentPreviewDialog attachment={previewFile} onOpenChange={open => { if (!open) setPreviewFile(null) }}
        getPreview={collaborativeApi.preview} download={file => collaborativeApi.download(file.id, file.originalFileName)} />
      <ConfirmModal open={deleteFile !== null} danger title={t('attachments.deleteTitle')}
        message={t('attachments.deleteConfirm', { name: deleteFile?.originalFileName ?? '' })}
        confirmText={t('common.delete')} cancelText={t('common.cancel')}
        loading={actions.removeFile.isPending} onCancel={() => setDeleteFile(null)}
        onConfirm={() => { if (deleteFile) actions.removeFile.mutate(deleteFile.id, {
          onSuccess: () => { setDeleteFile(null); toast.success(t('attachments.deleted')) },
          onError: () => toast.error(t('attachments.deleteFailed')),
        }) }} />
  </div>
}

type CollaborationActions = ReturnType<typeof useCollaborativeAssignments>
interface HistoryProps {
  history: HistoricalWork
  view: CollaborativeView
  assignmentIds: ReadonlySet<number>
  main: boolean
  actorId: number | null
  actions: CollaborationActions
}

function CollaborativeHistory({ history, view, assignmentIds, main, actorId, actions }: HistoryProps) {
  const { t } = useTranslation()
  const entries = buildWorkHistory(history, view, assignmentIds)
  const files = view.files.filter(file => assignmentIds.has(file.assignmentId))
  const mayMutate = (id: number | null) => view.members.some(member => actorId !== null &&
    member.id === id && member.isActive && (actorId === member.userId || actorId === member.proxyUserId))
  return <WorkHistoryList entries={entries} legacy={history.legacy} main={main}
    renderAttachments={entry => entry.assignmentId === null ? history.renderAttachments?.(entry.id) :
      <CollaborativeEvidence files={files.filter(file => file.assignmentId === entry.assignmentId && file.workEntryId === entry.id)}
        view={view} actorId={actorId} actions={actions} />}
    actions={item => item.assignmentId !== null && mayMutate(item.assignmentId) && actorId === item.authorUserId ?
      <WorkNoteEntryActions content={item.content} editVersion={item.editVersion}
        disabled={actions.editNote.isPending || actions.deleteNote.isPending}
        onEdit={(text, editVersion, done) => actions.editNote.mutate({ assignmentId: item.assignmentId!, noteId: item.id, editVersion, note: text }, {
          onSuccess: done, onError: () => toast.error(t('tasks.workNoteActions.failed')) })}
        onDelete={(editVersion, done) => actions.deleteNote.mutate({ assignmentId: item.assignmentId!, noteId: item.id, editVersion }, {
          onSuccess: done, onError: () => toast.error(t('tasks.workNoteActions.failed')) })} /> : null} />
}

function AssignmentControls({ row, actorId, owner, ownerId, actions, showIdentity = true }: {
  row: CollaborativeMember
  actorId: number | null
  owner: boolean
  ownerId: number | null
  actions: CollaborationActions
  showIdentity?: boolean
}) {
  const { t, i18n } = useTranslation()
  const mine = actorId !== null && (actorId === row.userId || actorId === row.proxyUserId)
  const canReopen = row.isActive && (mine || owner) && row.state === 'DONE'
  return <div className="min-w-0 space-y-3">
    {showIdentity && <div className="bg-muted/25 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2">
      <div className="min-w-0">
        <p className="[overflow-wrap:anywhere] text-sm font-semibold"><bdi>{row.userName}</bdi> <span className="text-muted-foreground text-xs font-normal">({row.userCode})</span></p>
        {actorId === row.proxyUserId && actorId !== row.userId && <p className="text-primary text-xs font-semibold">{t('tasks.proxy.badge')} · {row.userName}</p>}
      </div>
      <Status row={row} />
    </div>}
    {mine && row.isActive && <WorkUpdateComposer key={row.id} main={row.subtaskId === null}
      pending={actions.note.isPending} maxLength={4000} auditHint="tasks.workNoteActions.auditHint"
      onAdd={(note, done, files) => actions.note.mutate({ assignmentId: row.id, note, files }, {
        onSuccess: () => { done(); toast.success(t('tasks.assignment.notesSaved')) },
        onError: () => toast.error(t('tasks.collaboration.saveFailed')),
      })} />}
    <div className="flex flex-wrap items-center gap-2">
      {row.isActive && row.state !== 'DONE' && mine && <Button type="button" disabled={actions.complete.isPending}
        onClick={() => actions.complete.mutate({ assignmentId: row.id, completed: true }, {
          onError: () => toast.error(t('tasks.collaboration.saveFailed')),
        })}><CheckCircle2 className="size-4" />{t('tasks.collaboration.completeMine')}</Button>}
      {canReopen && <Button type="button" variant="outline" disabled={actions.complete.isPending}
        onClick={() => actions.complete.mutate({ assignmentId: row.id, completed: false }, {
          onError: () => toast.error(t('tasks.collaboration.saveFailed')),
        })}><RotateCcw className="size-4" />{t('tasks.collaboration.reopen')}</Button>}
      {row.completedAtUtc && <p className="text-muted-foreground text-xs">{t('tasks.workspace.completedAt')}: {new Date(row.completedAtUtc).toLocaleString(i18n.language)}</p>}
    </div>
    {((actorId === row.userId && actorId !== ownerId && row.isActive) || row.proxyUserId) && <details className="rounded-lg border p-2">
      <summary className="cursor-pointer text-xs font-medium">{t('tasks.proxy.title')}{row.proxyName ? ` · ${row.proxyName}` : ''}</summary>
      <div className="mt-2"><CollaborativeProxyPicker row={row} actorId={actorId} ownerId={ownerId} actions={actions} /></div>
    </details>}
  </div>
}

/** General files stay distinct from files rendered under an individual work entry. */
function GeneralFiles({ view, assignmentIds, writableRows, actorId, actions, originalContent, asCard = false }: {
  view: CollaborativeView
  assignmentIds: ReadonlySet<number>
  writableRows: readonly CollaborativeMember[]
  actorId: number | null
  actions: CollaborationActions
  originalContent?: ReactNode
  asCard?: boolean
}) {
  const { t } = useTranslation()
  const generalFiles = unlinkedWorkFiles(view.files.filter(file => assignmentIds.has(file.assignmentId)),
    new Set(view.notes.filter(note => assignmentIds.has(note.assignmentId)).map(note => note.id)), file => file.workEntryId)
  if (!generalFiles.length && !writableRows.length && !originalContent) return null
  const content = <div className="space-y-3">
    {writableRows.length > 0 && <div className="flex flex-wrap items-center gap-2">
      {writableRows.map(row => <label key={row.id} className="hover:bg-muted focus-within:ring-ring inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs focus-within:ring-2">
        <FileUp className="size-4" />{t('attachments.addGeneralFile')}{writableRows.length > 1 ? ` · ${row.userName}` : ''}
        <input className="sr-only" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
          aria-label={`${t('attachments.addGeneralFile')}${writableRows.length > 1 ? ` · ${row.userName}` : ''}`}
          disabled={actions.upload.isPending} onChange={event => {
            const file = event.target.files?.[0]
            if (file) actions.upload.mutate({ assignmentId: row.id, file }, { onError: () => toast.error(t('tasks.collaboration.fileError')) })
            event.target.value = ''
          }} />
      </label>)}
    </div>}
    <CollaborativeEvidence files={generalFiles} view={view} actorId={actorId} actions={actions} />
    {originalContent}
  </div>
  return asCard ? <Card>
    <CardHeader className="pb-3"><CardTitle>{t('tasks.workspace.generalAttachments')}</CardTitle>
      <p className="text-muted-foreground text-xs">{t('tasks.workspace.generalAttachmentsHint')}</p></CardHeader>
    <CardContent>{content}</CardContent>
  </Card> : <div className="space-y-2 border-t pt-3"><p className="text-sm font-semibold">{t('tasks.workspace.generalAttachments')}</p>{content}</div>
}

function ScopeWork({ history, view, scope, actorId, owner, ownerId, actions }: {
  history: HistoricalWork
  view: CollaborativeView
  scope: number | null
  actorId: number | null
  owner: boolean
  ownerId: number | null
  actions: CollaborationActions
}) {
  const { t } = useTranslation()
  const rows = myCollaborativeAssignments(view.members, actorId, scope)
  return <div className="space-y-3">
    <CollaborativeHistory history={history} view={view} assignmentIds={scopeHistoryAssignments(view, scope)}
      main={scope === null} actorId={actorId} actions={actions} />
    {rows.map(row => <AssignmentControls key={row.id} row={row} actorId={actorId} owner={owner} ownerId={ownerId} actions={actions} />)}
    {!rows.length && owner && <p className="text-muted-foreground text-xs">{t('tasks.workspace.creatorHelp')}</p>}
    {!rows.length && !owner && scope !== null && <p className="text-muted-foreground text-xs">{t('tasks.workspace.noAssignment')}</p>}
  </div>
}

/** Owner review retains exact-assignment history, including removed rows, rather than scope-wide results. */
function Submission({ row, view, actorId, owner, ownerId, actions }: {
  row: CollaborativeMember
  view: CollaborativeView
  actorId: number | null
  owner: boolean
  ownerId: number | null
  actions: CollaborationActions
}) {
  const ids = rowHistoryAssignments(row)
  return <div className="space-y-3">
    <CollaborativeHistory history={emptyHistoricalWork} view={view} assignmentIds={ids}
      main={row.subtaskId === null} actorId={actorId} actions={actions} />
    <AssignmentControls row={row} actorId={actorId} owner={owner} ownerId={ownerId} actions={actions} showIdentity={false} />
    <GeneralFiles view={view} assignmentIds={ids}
      writableRows={myCollaborativeAssignments([row], actorId, row.subtaskId)} actorId={actorId} actions={actions} />
  </div>
}

function ManageTeamDialog({ scope, onClose, view, meetingId, actions }: {
  scope: number | null | undefined
  onClose: () => void
  view: CollaborativeView
  meetingId: number | null
  actions: ReturnType<typeof useCollaborativeAssignments>
}) {
  const { t } = useTranslation()
  const originalMode = scope === null ? 'CUSTOM' : view.modes.find(item => item.subtaskId === scope)?.mode ?? 'INHERIT'
  const assigned = view.members.filter(member => member.subtaskId === scope && member.isActive)
  const [mode, setMode] = useState<'INHERIT' | 'CUSTOM'>(originalMode)
  const [users, setUsers] = useState<number[]>(activeIds(assigned))
  useEffect(() => {
    if (scope !== undefined) {
      setMode(scope === null ? 'CUSTOM' : view.modes.find(item => item.subtaskId === scope)?.mode ?? 'INHERIT')
      setUsers(activeIds(view.members.filter(member => member.subtaskId === scope)))
    }
  }, [scope, view])
  const knownUsers: EligibleTaskUser[] = view.members.filter(member => member.subtaskId === scope).map(member => ({
    userId: member.userId, userName: member.userName, userCode: member.userCode, email: member.email,
  }))
  const pending = actions.team.isPending || actions.childTeam.isPending
  function save() {
    const options = { onSuccess: () => { toast.success(t('tasks.assignment.assignmentSaved')); onClose() },
      onError: (error: unknown) => toast.error(t(toApiClientError(error).code === 'TASK_ASSIGN_OTHERS_REQUIRED'
        ? 'tasks.assignment.permissionRequired' : 'tasks.collaboration.saveFailed')) }
    if (scope === null) actions.team.mutate({ userIds: users }, options)
    else if (scope !== undefined) actions.childTeam.mutate({ subtaskId: scope, mode, userIds: mode === 'CUSTOM' ? users : [] }, options)
  }
  return <Dialog open={scope !== undefined} onOpenChange={open => { if (!open && !pending) onClose() }}>
    <DialogContent variant="modal" closeLabel={t('common.close')}>
      <DialogTitle>{t('tasks.workspace.manageAssignees')}</DialogTitle>
      <DialogDescription>{t('tasks.workspace.manageDescription')}</DialogDescription>
      <div className="mt-5 space-y-4">
        {scope !== null && <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">{t('tasks.workspace.assignmentMethod')}</legend>
          <label className={cn('flex cursor-pointer gap-3 rounded-lg border p-3', mode === 'INHERIT' && 'border-primary bg-primary/5')}>
            <input type="radio" name="child-team-mode" checked={mode === 'INHERIT'} onChange={() => setMode('INHERIT')} />
            <span><span className="block text-sm font-semibold">{t('tasks.workspace.inheritTeam')}</span>
              <span className="text-muted-foreground text-xs">{t('tasks.workspace.inheritHelp')}</span></span>
          </label>
          <label className={cn('flex cursor-pointer gap-3 rounded-lg border p-3', mode === 'CUSTOM' && 'border-primary bg-primary/5')}>
            <input type="radio" name="child-team-mode" checked={mode === 'CUSTOM'} onChange={() => setMode('CUSTOM')} />
            <span><span className="block text-sm font-semibold">{t('tasks.workspace.customTeam')}</span>
              <span className="text-muted-foreground text-xs">{t('tasks.workspace.customHelp')}</span></span>
          </label>
        </fieldset>}
        {mode === 'CUSTOM' ? <div className="space-y-2">
          <p className="text-sm font-semibold">{t('tasks.collaboration.selectUsers')}</p>
          <TaskAssigneeMultiPicker value={users} onChange={setUsers} meetingId={meetingId} knownUsers={knownUsers} disabled={pending} />
          <p className="text-muted-foreground text-xs">{t('tasks.workspace.selectedCount', { count: users.length })}</p>
        </div> : null}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" disabled={pending} onClick={onClose}>{t('common.cancel')}</Button>
        <Button disabled={pending || (mode === 'CUSTOM' && users.length === 0)} onClick={save}>{t('common.save')}</Button>
      </div>
    </DialogContent>
  </Dialog>
}

export function CollaborativeAssignmentsPanel({ taskId, actorId, ownerId, meetingId,
  children, enabled, overviewContent, hasOverviewContent = false, taskInformationContent, expectedFinishContent,
  activityContent, discussionContent, discussionUnread=0, canManageSubtasks,
  onAddSubtask, onEditSubtask, onDeleteSubtask, onReorderSubtasks, reorderPending,
  historyForScope, subtaskContent, focusSubtaskId = null }: Props) {
  const { t, i18n } = useTranslation()
  const reduceMotion = useReducedMotion()
  const actions = useCollaborativeAssignments(taskId, enabled || actorId === ownerId)
  const view = actions.query.data
  const owner = Boolean(view?.canManage && actorId === ownerId)
  const discussionRequested=typeof window!=='undefined' && new URLSearchParams(window.location.search).get('discussion')==='1'
  const [tab, setTab] = useState<Tab>(discussionRequested ? 'discussion' : 'overview')
  const [expandedChildIds, setExpandedChildIds] = useState<number[]>(focusSubtaskId===null?[]:[focusSubtaskId])
  const [manageScope, setManageScope] = useState<number | null | undefined>(undefined)
  const [teamScope, setTeamScope] = useState<number | null>(null)
  const [expandedMemberId, setExpandedMemberId] = useState<number | null>(null)
  const [showRemoved, setShowRemoved] = useState(false)
  const main = useMemo(() => view?.members.filter(member => member.subtaskId === null && member.isActive) ?? [], [view])
  const mainProgress = view ? collaborativeScopeProgress(view, null) : null
  const accessibleChildren = children
  const showSubtasks = accessibleChildren.length > 0 || (owner && canManageSubtasks)
  const history = (scope:number|null) => historyForScope?.(scope) ?? emptyHistoricalWork
  const availableTabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: t('tasks.workspace.overview') },
    ...(owner ? [{ id: 'team' as const, label: t('tasks.workspace.teamProgress') }] : []),
    { id: 'discussion', label: `${t('discussions.title')}${discussionUnread>0?` (${discussionUnread})`:''}` },
  ]
  const focusedSubtaskAvailable = focusSubtaskId !== null && accessibleChildren.some(child => child.id === focusSubtaskId)
  useEffect(() => {
    if (focusedSubtaskAvailable) {
      setTab(discussionRequested ? 'discussion' : 'overview')
      setExpandedChildIds(current=>current.includes(focusSubtaskId!)?current:[...current,focusSubtaskId!])
    }
  }, [focusSubtaskId, focusedSubtaskAvailable, discussionRequested])
  useEffect(() => {
    if (!view?.enabled || !focusedSubtaskAvailable || discussionRequested) return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`subtask-${focusSubtaskId}`)?.scrollIntoView({ block: 'center', behavior: 'auto' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [view?.enabled, focusedSubtaskAvailable, focusSubtaskId, discussionRequested])
  useEffect(() => {
    if (tab === 'team' && !owner) setTab('overview')
  }, [tab, owner])
  if (actions.query.isLoading) return <div className="text-muted-foreground p-5 text-sm">{t('common.loading')}</div>
  if (actions.query.isError) return <div className="text-destructive p-5 text-sm">{t('tasks.collaboration.loadFailed')}</div>
  if (!view || (!view.enabled && !owner)) return null

  const teamMembers = showRemoved && owner ? view.members.filter(member => member.subtaskId === teamScope) :
    visibleCollaborativeSubmissions(view, actorId, owner, teamScope)
  if (!view.enabled && owner) return <Card className="mb-5">
    <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="space-y-1">
        <p className="text-sm font-semibold">{t('tasks.collaboration.title')}</p>
        <p className="text-muted-foreground text-xs">{t('tasks.collaboration.enableHint')}</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => setManageScope(null)}>
        <UsersRound className="size-4" />{t('tasks.collaboration.enable')}
      </Button>
    </CardContent>
    {manageScope !== undefined && <ManageTeamDialog scope={manageScope} onClose={() => setManageScope(undefined)}
      view={view} meetingId={meetingId} actions={actions} />}
  </Card>
  const teamProgress = collaborativeScopeProgress(view, teamScope)
  return <section className="space-y-5" aria-label={t('tasks.collaboration.title')}>
    <TaskDetailsNavigation tabs={availableTabs} active={tab} onChange={setTab}
      actions={owner && <Button variant="outline" size="sm" onClick={() => setManageScope(null)}>
        <UsersRound className="size-4" />{t('tasks.workspace.manageAssignees')}
      </Button>} />

    <div hidden={tab !== 'overview'}>
    <TaskDetailsOverview work={<>
        <Card>
          <CardHeader className="pb-3"><CardTitle>{t('tasks.assignment.completionSummary')}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <ScopeWork history={history(null)} view={view} scope={null} actorId={actorId} owner={owner} ownerId={ownerId} actions={actions} />
            {!owner && !myCollaborativeAssignments(view.members, actorId, null).length && showSubtasks &&
              <p className="text-muted-foreground text-xs">{t('tasks.workspace.subtaskOnlyHelp')}</p>}
          </CardContent>
        </Card>
        {showSubtasks && <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 pb-3">
          <div><CardTitle>{t('tasks.details.subtasks')}</CardTitle>
            <p className="text-muted-foreground mt-1 text-xs">{t('tasks.details.subtaskCount', { count: accessibleChildren.length })}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={!accessibleChildren.length}
              onClick={() => setExpandedChildIds(accessibleChildren.map(child=>child.id))}>
              {t('tasks.details.expandAllSubtasks')}
            </Button>
            <Button variant="outline" size="sm" disabled={!expandedChildIds.length}
              onClick={() => setExpandedChildIds([])}>{t('tasks.details.collapseAllSubtasks')}</Button>
            {owner && canManageSubtasks && <Button size="sm" onClick={onAddSubtask}><Plus className="size-4" />{t('tasks.details.add')}</Button>}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {!accessibleChildren.length && <p className="text-muted-foreground py-6 text-center text-sm">{t('tasks.assignment.noAssignedSubtasks')}</p>}
          {accessibleChildren.map((child, index) => {
            const progress=collaborativeScopeProgress(view,child.id)
            const expanded=expandedChildIds.includes(child.id)
            const dueDate=child.dueDate ? new Date(`${child.dueDate}T12:00:00`).toLocaleDateString(i18n.language) : t('tasks.details.notSet')
            return <div key={child.id} id={`subtask-${child.id}`} className="overflow-hidden rounded-xl border">
              <div className={cn('flex items-center gap-1',expanded && 'bg-muted/30')}>
                <button type="button" onClick={()=>setExpandedChildIds(current=>current.includes(child.id)?current.filter(id=>id!==child.id):[...current,child.id])}
                  aria-expanded={expanded} aria-label={t(expanded?'tasks.details.hideSubtask':'tasks.details.showSubtask')}
                  className="hover:bg-muted/50 flex min-w-0 flex-1 items-center gap-3 p-3 text-start">
                  <CheckCircle2 className={cn('size-5 shrink-0', child.isCompleted ? 'text-success' : 'text-muted-foreground/50')} />
                  <span className="min-w-0 flex-1"><span className="block whitespace-normal [overflow-wrap:anywhere] text-sm font-semibold">{child.title}</span>
                    <span className="mt-1 block"><TaskPriorityIndicator priority={child.priority} /></span>
                    <span className="text-muted-foreground mt-1 block text-xs">{progress.completed}/{progress.total} · {dueDate}</span></span>
                  <ChevronDown className={cn('text-muted-foreground size-4 shrink-0 transition-transform', expanded && 'rotate-180')} />
                </button>
                {owner && canManageSubtasks && <div className="flex shrink-0 flex-col pe-2">
                  <Button type="button" variant="ghost" size="icon" className="size-7"
                    aria-label={t('tasks.workspace.moveUp', {name:child.title})} disabled={reorderPending || index===0}
                    onClick={()=>{const order=accessibleChildren.map(item=>item.id);[order[index-1],order[index]]=[order[index]!,order[index-1]!];onReorderSubtasks(order)}}>
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-7"
                    aria-label={t('tasks.workspace.moveDown', {name:child.title})} disabled={reorderPending || index===accessibleChildren.length-1}
                    onClick={()=>{const order=accessibleChildren.map(item=>item.id);[order[index],order[index+1]]=[order[index+1]!,order[index]!];onReorderSubtasks(order)}}>
                    <ArrowDown className="size-3.5" />
                  </Button>
                </div>}
              </div>
              <AnimatePresence initial={false}>
              {expanded && <motion.div className="overflow-hidden border-t"
                initial={reduceMotion ? false : {height:0,opacity:0}} animate={{height:'auto',opacity:1}}
                exit={reduceMotion ? {} : {height:0,opacity:0}}
                transition={{duration:reduceMotion ? 0 : 0.22,ease:[0.22,1,0.36,1]}}>
                <div className="space-y-3 p-3 sm:p-4">
                {owner && canManageSubtasks && <div className="flex justify-end"><Button size="sm" variant="outline" onClick={()=>onEditSubtask(child.id)}>
                    <Pencil className="size-4" />{t('tasks.details.editSubtask')}</Button></div>}
                {expectedFinishContent?.(child.id)}
                {child.description && <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{child.description}</p>}
                <Progress total={progress.total} completed={progress.completed} label={t('tasks.workspace.mainAssignments')} />
                {owner && <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={()=>setManageScope(child.id)}>
                    <UsersRound className="size-4" />{t('tasks.workspace.manageAssignees')}</Button>
                  <Button size="sm" variant="outline" onClick={()=>{setTeamScope(child.id);setExpandedMemberId(null);setTab('team')}}>
                    {t('tasks.workspace.reviewContributions')}</Button>
                  {canManageSubtasks && <Button size="sm" variant="ghost" className="text-destructive" onClick={()=>onDeleteSubtask(child.id)}>
                    {t('tasks.details.deleteSubtask')}</Button>}
                </div>}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">{t('tasks.assignment.workNotes')}</h4>
                  <ScopeWork history={history(child.id)} view={view} scope={child.id} actorId={actorId} owner={owner} ownerId={ownerId} actions={actions} />
                </div>
                <GeneralFiles view={view} assignmentIds={scopeHistoryAssignments(view, child.id)}
                  writableRows={myCollaborativeAssignments(view.members, actorId, child.id)} actorId={actorId} actions={actions}
                  originalContent={subtaskContent?.(child.id)} />
                </div>
              </motion.div>}
              </AnimatePresence>
            </div>
          })}
        </CardContent>
      </Card>}
        <GeneralFiles asCard view={view} assignmentIds={scopeHistoryAssignments(view, null)}
          writableRows={myCollaborativeAssignments(view.members, actorId, null)} actorId={actorId} actions={actions}
          originalContent={hasOverviewContent ? overviewContent : null} />
      </>} sidebar={<>
        {taskInformationContent}
        <Card><CardHeader className="pb-3"><CardTitle>{t('tasks.workspace.teamSummary')}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Progress total={mainProgress?.total ?? main.length} completed={mainProgress?.completed ?? 0} label={t('tasks.workspace.mainAssignments')} />
            {owner && <Button variant="outline" size="sm" onClick={() => { setTeamScope(null); setExpandedMemberId(null); setTab('team') }}>{t('tasks.workspace.reviewContributions')}</Button>}
          </CardContent>
        </Card>
        {activityContent}
      </>} />
    </div>

    {tab === 'team' && owner && <Card>
      <CardHeader className="pb-3"><CardTitle>{t('tasks.workspace.teamProgress')}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[{ id: null, title: t('tasks.collaboration.mainTask') }, ...accessibleChildren.map(child => ({ id: child.id, title: child.title }))].map(scope =>
            <Button key={scope.id ?? 'main'} type="button" variant={teamScope === scope.id ? 'default' : 'outline'} size="sm"
              onClick={() => {setTeamScope(scope.id);setExpandedMemberId(null)}}>{scope.title}</Button>)}
        </div>
        <Progress total={teamProgress.total} completed={teamProgress.completed} label={t('tasks.workspace.mainAssignments')} />
        <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={() => {setShowRemoved(value=>!value);setExpandedMemberId(null)}}>
          {showRemoved ? t('tasks.workspace.hideRemoved') : t('tasks.workspace.showRemoved')}
        </Button></div>
        {!teamMembers.length && <p className="text-muted-foreground py-4 text-sm">{t('tasks.workspace.noAssignees')}</p>}
        <div className="divide-border divide-y">
          {teamMembers.map(member => <div key={member.id} className="py-2">
            <button type="button" className="hover:bg-muted/40 flex w-full items-center gap-3 rounded-lg p-3 text-start"
              aria-expanded={expandedMemberId === member.id}
              onClick={() => setExpandedMemberId(expandedMemberId === member.id ? null : member.id)}>
              <span className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-full"><UsersRound className="size-4" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{member.userName}</span>
                <span className="text-muted-foreground block text-xs">{member.userCode}</span>
                {member.email && <span dir="ltr" className="text-muted-foreground block truncate text-start text-xs">{member.email}</span>}</span>
              <Status row={member} />
              <ChevronDown className={cn('text-muted-foreground size-4', expandedMemberId === member.id && 'rotate-180')} />
            </button>
            {expandedMemberId === member.id && <div className="px-3 pb-3"><Submission row={member} view={view} actorId={actorId} owner={owner} ownerId={ownerId} actions={actions}/></div>}
          </div>)}
        </div>
      </CardContent>
    </Card>}

    {tab === 'discussion' && <div>{discussionContent}</div>}
    <div className="text-muted-foreground flex items-start gap-2 px-2 text-xs">
      <LockKeyhole className="mt-0.5 size-4 shrink-0" />{t('tasks.collaboration.privateDescription')}
    </div>
    {manageScope !== undefined && <ManageTeamDialog scope={manageScope} onClose={() => setManageScope(undefined)}
      view={view} meetingId={meetingId} actions={actions} />}
  </section>
}





