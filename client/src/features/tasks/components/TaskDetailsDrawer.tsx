import { CollapseContent } from '@/components/shared/CollapseContent'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { move as moveSortable } from '@dnd-kit/helpers'
import {
  Briefcase,
  CalendarDays,
  Check,
  ChevronDown,
  Circle,
  Clock3,
  Ellipsis,
  FolderTree,
  MessageSquareText,
  ShieldCheck,
  Trash2,
  Flag,
  Gauge,
  Paperclip,
  Pencil,
  Plus,
  Share2,
  UserRound,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { AttachmentDeleteConfirmation } from './AttachmentDeleteConfirmation'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useLists } from '@/features/lists/hooks/use-lists'
import { ErrorState } from '@/components/shared/ErrorState'
import { LoadingState } from '@/components/shared/LoadingState'
import { AnimatedState, taskHubFadeMotion } from '@/components/shared/TaskHubMotion'
import {
  SortableDragHandle,
  SortableDropIndicator,
  TaskHubDragDropProvider,
  useTaskHubSortable,
} from '@/components/shared/TaskHubSortable'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useCurrentUser } from '@/features/auth/hooks/use-current-user'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toApiClientError } from '@/lib/api-error'
import { useWorkCycle } from '@/features/work-cycles/hooks/use-work-cycles'
import { parseDateOnly } from '@/lib/date-only'
import { APP_TIME_ZONE } from '@/lib/date-time'
import { cn } from '@/lib/cn'

import { downloadAttachment } from '../api/tasks.api'
import { TaskAssigneePicker } from '../assignment/TaskAssigneePicker'
import { TaskProxyControl } from './TaskProxyControl'
import { TaskGroupSelect } from '../assignment/TaskGroupSelect'
import { useTaskGroups,useTaskGroupActions } from '../assignment/use-task-groups'
import { CollaborativeAssignmentsPanel } from '../assignment/CollaborativeAssignmentsPanel'
import { ExpectedFinishInline } from '../assignment/ExpectedFinishInline'
import { useAssignMainTask, useAssignSubtask, useSaveWorkNotes, useEditWorkNote, useDeleteWorkNote, useSaveCompletionSummary, useEditCompletionSummary, useDeleteCompletionSummary, useEligibleTaskUser } from '../assignment/use-general-assignment'
import {
  useCompleteSubtask,
  useDeleteAttachment,
  useDeleteSubtask,
  useReorderSubtasks,
  useTaskDetails,
  useChangeTaskStatus,
  useUploadAttachment,
} from '../hooks/use-tasks'
import { TASK_STATUSES } from '../types/task.types'
import type { Subtask, TaskAttachment, TaskStatus, TaskCompletionSummaryEntry } from '../types/task.types'
import { AttachmentPreviewDialog } from './AttachmentPreviewDialog'
import { TaskEditorDialog } from './TaskEditorDialog'
import { SubtaskEditorDialog } from './SubtaskEditorDialog'
import { SubtaskWorkNotes } from './SubtaskWorkNotes'
import { WorkUpdateComposer } from './WorkUpdateComposer'
import { WorkHistoryList } from './WorkHistoryList'
import { originalWorkHistory } from '../assignment/work-history'
import { TaskDetailsNavigation } from './TaskDetailsNavigation'
import { TaskDetailsOverview } from './TaskDetailsOverview'
import { unlinkedWorkFiles } from '../assignment/work-update-files'
import { WorkNoteEntryActions } from './WorkNoteEntryActions'
import { TaskAttachmentList } from './TaskAttachmentList'
import { TaskDueIndicator, TaskPriorityIndicator } from './TaskSelectIndicators'
import { TaskStatusIndicator } from './TaskStatusIndicator'
import { taskStatusErrorKey, taskStatusToastId } from '../status/task-status-error'
import { TaskTags } from '../tags/TaskTags'
import { TagPicker } from '../tags/TagPicker'
import { setTaskTags } from '../tags/tags.api'
import { TaskTeamIndicator } from './TaskTeamIndicator'
import { TaskActivityTimeline } from './TaskActivityTimeline'
import { ShareTaskDialog } from '@/features/task-shares/ShareTaskDialog'
import { TaskDiscussions } from '../discussions/TaskDiscussions'
import { discussionApi } from '../discussions/discussions.api'
import { DiscussionShortcut } from '../discussions/DiscussionShortcut'

// Match the existing server-side tasks.policy transition graph. Backend is authoritative.
const permittedTransitions: Record<TaskStatus, readonly TaskStatus[]> = {
  TODO: ['IN_PROGRESS', 'DONE', 'CANCELLED'],
  IN_PROGRESS: ['TODO', 'DONE', 'CANCELLED'],
  DONE: ['TODO'],
  CANCELLED: ['TODO'],
}

interface Props {
  taskId: number | null
  focusSubtaskId?: number | null
  locationLabels?: readonly string[]
  onOpenChange: (open: boolean) => void
}

function sameSubtaskOrder(left: Subtask[], right: Subtask[]) {
  return left.length === right.length && left.every((item, index) => item.id === right[index]?.id)
}

function sameSubtaskSet(left: Subtask[], right: Subtask[]) {
  if (left.length !== right.length) return false
  const ids = new Set(right.map((item) => item.id))
  return left.every((item) => ids.has(item.id))
}

function formatDate(value: string | null, locale: string): string | null {
  const date = value ? parseDateOnly(value) : null
  return date
    ? date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
    : null
}

function getCurrentDateOnlyInAppTimeZone(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

/** Legacy unattributed summaries stay read-only; authored entries can be corrected with audit. */
function CompletionSummaryHistory({ legacy, entries, actorId, canAdd, pending, onAdd, onEdit, onDelete, renderAttachments }: {
  legacy: string | null
  entries: TaskCompletionSummaryEntry[]
  actorId: number | null
  canAdd: boolean
  pending: boolean
  onAdd: (text: string, onSuccess: () => void, files?: File[]) => void
  renderAttachments?: (entryId:number)=>ReactNode
  onEdit: (entryId:number,version:number,text:string,done:()=>void)=>void
  onDelete: (entryId:number,version:number,done:()=>void)=>void
}) {
  if (!legacy && !entries.length && !canAdd) return null
  return <div className="space-y-3">
    <WorkHistoryList entries={originalWorkHistory(entries)} legacy={legacy} main originalReadOnly={false}
      renderAttachments={entry => renderAttachments?.(entry.id)}
      actions={entry => canAdd && actorId === entry.authorUserId ? <WorkNoteEntryActions
        content={entry.content} editVersion={entry.editVersion} maxLength={10000}
        labelsPrefix="tasks.summaryActions" disabled={pending}
        onEdit={(text, version, done) => onEdit(entry.id, version, text, done)}
        onDelete={(version, done) => onDelete(entry.id, version, done)} /> : null} />
    {canAdd && <WorkUpdateComposer main pending={pending} maxLength={10000}
      auditHint="tasks.assignment.summaryImmutableHint" onAdd={onAdd} />}
  </div>
}

function SortableSubtaskRow({
  attachments,
  taskId,
  showExpectedFinish,
  expanded,
  onExpand,
  dragDisabled,
  canComplete,
  canEditNotes,
  canManage,
  canEditMetadata,
  canAssign,
  meetingId,
  excludedAssigneeIds,
  assigneePending,
  notesPending,
  onAssign,
  onSaveNotes,
  onEditNote,
  onDeleteNote,
  actorId,
  canUpload,
  canDeleteAttachment,
  proxyControl,
  index,
  item,
  justMoved,
  focused,
  onDelete,
  onEdit,
  onDiscussion,
  discussionAvailable,
  discussionUnread,
  onToggle,
  onUpload,
  onOpenAttachment,
  onDownloadAttachment,
  onDeleteAttachment,
}: {
  attachments: TaskAttachment[]
  taskId: number
  showExpectedFinish: boolean
  expanded: boolean
  onExpand: () => void
  dragDisabled: boolean
  canComplete: boolean
  canEditNotes: boolean
  canManage: boolean
  canEditMetadata: boolean
  canAssign: boolean
  meetingId: number | null
  excludedAssigneeIds: number[]
  assigneePending: boolean
  notesPending: boolean
  onAssign: (userId: number | null) => void
  onSaveNotes: (value: string, onSuccess: () => void, files?:File[]) => void
  onEditNote: (noteId:number,version:number,text:string,done:()=>void)=>void
  onDeleteNote: (noteId:number,version:number,done:()=>void)=>void
  actorId: number | null
  canUpload: boolean
  canDeleteAttachment: (attachment: TaskAttachment) => boolean
  proxyControl?: ReactNode
  index: number
  item: Subtask
  justMoved: boolean
  focused: boolean
  onDelete: () => void
  onEdit: () => void
  onDiscussion: () => void
  discussionAvailable: boolean
  discussionUnread: number
  onToggle: () => void
  onUpload: (file: File) => void
  onOpenAttachment: (attachment: TaskAttachment) => void
  onDownloadAttachment: (attachment: TaskAttachment) => void
  onDeleteAttachment: (attachment: TaskAttachment) => void
}) {
  const { i18n, t } = useTranslation()
  const [visited,setVisited]=useState(expanded)
  if(expanded&&!visited)setVisited(true)
  const sortable = useTaskHubSortable({ id: item.id, index, disabled: dragDisabled })
  const dueDate = formatDate(item.dueDate, i18n.language)

  return (
    <motion.li
      id={`subtask-${item.id}`}
      ref={sortable.ref}
      initial={taskHubFadeMotion.initial}
      animate={taskHubFadeMotion.animate}
      exit={taskHubFadeMotion.exit}
      transition={taskHubFadeMotion.transition}
      className="relative"
    >
      <SortableDropIndicator position={sortable.dropPosition} insetClassName="inset-x-3" />

      <div
        className={cn(
          'group bg-card hover:border-primary/20 rounded-lg border border-border/70 transition-colors duration-180 ease-out motion-reduce:transform-none motion-reduce:transition-none',
          item.isCompleted && 'bg-muted/30',
          sortable.isDragging && 'border-primary/35 ring-primary/15 scale-[1.01] shadow-xl ring-1',
          sortable.isDropTarget &&
            !sortable.isDragging &&
            'border-primary/50 bg-primary/[0.035] ring-primary/15 ring-1',
          justMoved && !sortable.isDragging && 'bg-primary/[0.07] ring-primary/20 ring-1',
          focused &&
            !sortable.isDragging &&
            'border-primary/40 bg-primary/[0.06] ring-primary/20 ring-2',
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5 px-2 py-2 sm:flex-nowrap">
          <SortableDragHandle
            handleRef={sortable.handleRef}
            label={t('common.dragToReorder', { name: item.title })}
            disabled={dragDisabled}
            className="self-center"
          />

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={!canComplete}
                onClick={onToggle}
                aria-label={t('tasks.details.toggleSubtask')}
                className="text-muted-foreground hover:bg-success/10 hover:text-success focus-visible:ring-ring grid size-8 shrink-0 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {item.isCompleted ? (
                  <Check className="text-success size-5 rounded-full border p-0.5" />
                ) : (
                  <Circle className="size-5" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>{t('tasks.details.toggleSubtask')}</TooltipContent>
          </Tooltip>

          <div className="min-w-0 flex-1">
            <button type="button" onClick={onExpand} aria-expanded={expanded}
              aria-label={t(expanded ? 'tasks.details.hideSubtask' : 'tasks.details.showSubtask')}
              className={cn('flex w-full items-center gap-2 text-start font-medium',
                item.isCompleted && 'text-muted-foreground line-through')}>
              <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{item.title}</span>
              <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', expanded && 'rotate-180')} />
            </button>
            <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2 text-xs">
              {dueDate && !expanded ? (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" />
                  {dueDate}
                </span>
              ) : null}
              <TaskPriorityIndicator priority={item.priority} />
              {(item.workNoteEntries?.length??0)>0 && <span className="inline-flex items-center gap-1"><MessageSquareText className="size-3.5" aria-label={t('tasks.assignment.workNotes')}/>{item.workNoteEntries?.length}</span>}
              {attachments.length > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <Paperclip className="size-3.5" />
                  {t('tasks.details.attachmentCount', { count: attachments.length })}
                </span>
              ) : null}
            </div>
          </div>

        </div>

        <CollapseContent open={expanded}>
        {(visited||expanded) && <div>
          {(discussionAvailable||canEditMetadata||canManage||canUpload) && <div className="flex flex-wrap items-center gap-1 px-3 py-1.5 border-t border-border/60">
          <DiscussionShortcut available={discussionAvailable}
            unread={discussionUnread} onOpen={onDiscussion} />
          {canEditMetadata || canManage || canUpload ? (
            <div className="flex items-center gap-1 ms-auto flex-wrap">
              {canUpload ? <Tooltip>
                <TooltipTrigger asChild>
                  <label
                    role="button"
                    tabIndex={0}
                    aria-label={t('tasks.details.attachToSubtask')}
                    className="text-info hover:bg-info/10 focus-visible:ring-ring grid size-8 cursor-pointer place-items-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        event.currentTarget.querySelector('input')?.click()
                      }
                    }}
                  >
                    <Paperclip className="size-4" />
                    <span className="sr-only">{t('tasks.details.attachToSubtask')}</span>
                    <input
                      className="hidden"
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) onUpload(file)
                        event.target.value = ''
                      }}
                    />
                  </label>
                </TooltipTrigger>
                <TooltipContent>{t('tasks.details.attachToSubtask')}</TooltipContent>
              </Tooltip> : null}

              {canEditMetadata ? <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-primary hover:bg-primary/10 hover:text-primary size-8"
                    onClick={onEdit}
                    aria-label={t('tasks.details.editSubtask')}
                  >
                    <Pencil className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('tasks.details.editSubtask')}</TooltipContent>
              </Tooltip> : null}

              {canManage ? <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive size-8"
                    onClick={onDelete}
                    aria-label={t('tasks.details.deleteSubtask')}
                  >
                    <Trash2 className="size-4"/>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('tasks.details.deleteSubtask')}</TooltipContent>
              </Tooltip> : null}
            </div>
          ) : null}
          </div>}
          {(showExpectedFinish||item.description) && <div className="px-3 pb-2 text-sm">
            {showExpectedFinish ? (
              <div className="mt-2 space-y-1">
                <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
                  <CalendarDays className="size-3.5" />
                  {t('expectedFinish.ownerDueDate')}:
                  <span className="text-foreground font-medium">{dueDate ?? t('tasks.details.notSet')}</span>
                </div>
                <ExpectedFinishInline taskId={taskId} subtaskId={item.id} compact />
              </div>
            ) : null}
            {item.description && <p className="text-muted-foreground mt-2 whitespace-pre-wrap break-words text-sm">{item.description}</p>}
          </div>}
        {canAssign ? <div className="border-border/60 border-t px-3 py-2 space-y-1.5">
          <label className="text-muted-foreground text-xs font-semibold">{t('tasks.assignment.assignSubtask')}</label>
          <TaskAssigneePicker value={item.assigneeUserId ?? null} onChange={onAssign}
            inherit disabled={assigneePending} meetingId={meetingId}
            excludedUserIds={excludedAssigneeIds} />
        </div> : null}
        {proxyControl ? <div className="border-t px-3 py-2">{proxyControl}</div> : null}
        <SubtaskWorkNotes key={item.id} item={item} actions={{ actorId, canAdd: canEditNotes,
          pending: notesPending, onAdd: onSaveNotes, onEdit: onEditNote, onDelete: onDeleteNote }}
          renderAttachments={id=><TaskAttachmentList compact attachments={attachments.filter(file=>file.subtaskWorkNoteEntryId===id)} readOnly={false}
            canDelete={canDeleteAttachment} onOpen={onOpenAttachment} onDownload={onDownloadAttachment} onDelete={onDeleteAttachment} />} />
        {unlinkedWorkFiles(attachments,new Set((item.workNoteEntries??[]).map(entry=>entry.id)),file=>file.subtaskWorkNoteEntryId).length > 0 ? (
          <div className="border-border/60 border-t px-3 py-2">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
              <Paperclip className="text-muted-foreground size-3.5" />
              <span>{t('tasks.workspace.generalAttachments')}</span>
            </div>
            <TaskAttachmentList
              compact
              attachments={unlinkedWorkFiles(attachments,new Set((item.workNoteEntries??[]).map(entry=>entry.id)),file=>file.subtaskWorkNoteEntryId)}
              readOnly={false}
              canDelete={canDeleteAttachment}
              onOpen={onOpenAttachment}
              onDownload={onDownloadAttachment}
              onDelete={onDeleteAttachment}
            />
          </div>
        ) : null}
        </div>}
        </CollapseContent>
      </div>
    </motion.li>
  )
}

export function TaskDetailsDrawer({ taskId, focusSubtaskId = null, locationLabels, onOpenChange }: Props) {
  const [shareOpen,setShareOpen]=useState(false)
  const reduceMotion=useReducedMotion()
  const [legacyTab,setLegacyTab]=useState<'overview'|'discussion'|'activity'>('overview')
  const [discussionSubtaskId,setDiscussionSubtaskId]=useState<number|null>(null)
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const tagQueryClient=useQueryClient()
  const [tagEditorOpen,setTagEditorOpen]=useState(false)
  const [tagDraft,setTagDraft]=useState<number[]>([])
  const [savingTags,setSavingTags]=useState(false)
  const currentUser = useCurrentUser()
  const actorId = currentUser.data?.user.userId ?? null
  const assignMain = useAssignMainTask()
  const assignChild = useAssignSubtask()
  const saveNotes = useSaveWorkNotes()
  const editNote = useEditWorkNote()
  const deleteNote = useDeleteWorkNote()
  const saveSummary = useSaveCompletionSummary()
  const editSummary = useEditCompletionSummary()
  const deleteSummary = useDeleteCompletionSummary()
  const [oversightEditOpen,setOversightEditOpen]=useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [subtaskEditorOpen, setSubtaskEditorOpen] = useState(false)
  const [subtaskEditorSession, setSubtaskEditorSession] = useState(0)
  const [editingSubtask, setEditingSubtask] = useState<Subtask | null>(null)
  const [attachmentToDelete,setAttachmentToDelete]=useState<TaskAttachment|null>(null)
  const [headerActionsOpen,setHeaderActionsOpen]=useState(false)
  const [previewAttachment, setPreviewAttachment] = useState<TaskAttachment | null>(null)
  const [orderedSubtasks, setOrderedSubtasks] = useState<Subtask[]>([])
  const [expandedSubtaskIds, setExpandedSubtaskIds] = useState<number[]>([])
  const [recentlyMovedSubtaskId, setRecentlyMovedSubtaskId] = useState<number | null>(null)
  const subtaskDraggingRef = useRef(false)
  const taskFileRef = useRef<HTMLInputElement>(null)
  const query = useTaskDetails(taskId)
  const discussionCounts=useQuery({queryKey:['discussions',taskId,'scopes'],
    queryFn:()=>discussionApi.scopes(taskId!),
    enabled:taskId!==null && query.data?.task.kpiInstanceId===null && (!query.data?.oversightPermission || query.data.capabilities.role==='ASSIGNEE'),
    refetchInterval:30000})
  const unreadDiscussions=discussionCounts.data?.reduce((total,scope)=>total+scope.unread,0)??0
  useEffect(()=>{
    setOversightEditOpen(false)
    setAttachmentToDelete(null)
    setHeaderActionsOpen(false)
    setExpandedSubtaskIds([])
    setDiscussionSubtaskId(null)
    if(taskId!==null) setLegacyTab(new URLSearchParams(window.location.search).get('discussion')==='1'?'discussion':'overview')
  },[taskId])
  const groupQuery=useTaskGroups(query.data?.capabilities.role==='OWNER' &&
    query.data.task.kpiInstanceId===null && query.data.task.meetingActionItem===null
      ? query.data.task.listId : null)
  // Only use the existing owner-authorized lists and group queries for breadcrumbs.
  const listsQuery=useLists(query.data?.capabilities.role==='OWNER' && query.data.task.listId!==null)
  const groupActions=useTaskGroupActions()
  const [groupDraft,setGroupDraft]=useState<{taskId:number;groupId:number|null}|null>(null)
  const completeMutation = useCompleteSubtask()
  const statusMutation = useChangeTaskStatus()
  const deleteMutation = useDeleteSubtask()
  const reorderMutation = useReorderSubtasks()
  const uploadMutation = useUploadAttachment()
  const deleteAttachmentMutation = useDeleteAttachment()
  const taskCycleId = query.data?.task.cycleId ?? null
  const cycleQuery = useWorkCycle(taskCycleId)
  const taskInstanceId = query.data?.task.kpiInstanceId ?? null
  const taskInstance =
    taskInstanceId === null
      ? null
      : (cycleQuery.data?.instances.find((item) => item.id === taskInstanceId) ?? null)
  const subtaskDueDateRequired = taskInstance?.taskPolicy.subtaskDueDateMode === 'REQUIRED'

  const legacyFocusAvailable = focusSubtaskId !== null && Boolean(query.data?.subtasks.some(item => item.id === focusSubtaskId)) &&
    !(query.data?.collaborationActive && ['OWNER', 'ASSIGNEE'].includes(query.data.capabilities.role))
  useEffect(() => {
    if (!legacyFocusAvailable || focusSubtaskId === null) return
    setExpandedSubtaskIds(current => current.includes(focusSubtaskId) ? current : [...current, focusSubtaskId])
    if (new URLSearchParams(window.location.search).get('discussion') === '1') return
    setLegacyTab('overview')
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`subtask-${focusSubtaskId}`)?.scrollIntoView({ behavior: 'auto', block: 'center' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [taskId, focusSubtaskId, legacyFocusAvailable])

  const capabilities = query.data?.capabilities
  const collaborationActive = Boolean(query.data?.collaborationActive)
  const oversight = query.data?.oversightPermission
  const oversightEdit = oversight==='EDIT'
  const canEditOversightMetadata = Boolean(oversight && capabilities?.canEditDetails)
  const canDiscuss = !oversight || capabilities?.role==='ASSIGNEE'
  const isMeetingViewer = capabilities?.role === 'VIEWER' && !capabilities.canEditDetails
  // isReadOnly on shared task projections protects metadata edits; use specific
  // server capabilities for executor operations instead of disabling all controls.
  const readOnly = isMeetingViewer || Boolean(query.data?.task.kpiInstanceId && query.data.task.isReadOnly)
  const isGeneralTask = Boolean(query.data && !query.data.actionItem && query.data.task.kpiInstanceId === null)
  const supportsSubtaskAssignment = !collaborationActive && Boolean(query.data && (isGeneralTask || query.data.actionItem))
  const isOwner = capabilities?.role === 'OWNER'
  const mainAssigneeId = query.data?.generalAssignment?.assigneeUserId ?? null
  const ownerId = query.data?.oversightOwnerUserId ?? query.data?.generalAssignment?.ownerUserId ?? query.data?.actionItem?.organizerUserId ?? actorId
  const effectiveMainAssignee = query.data?.actionItem?.assigneeUserId ?? mainAssigneeId ?? ownerId
  const mainAssigneeLookup = useEligibleTaskUser(mainAssigneeId)
  const canEditSummary = !collaborationActive && !readOnly && Boolean(
    query.data?.actionItem ? actorId === query.data.actionItem.assigneeUserId :
      query.data?.generalAssignment ? (actorId === effectiveMainAssignee && Boolean(capabilities?.canCompleteTask)) ||
        (query.data.proxyGrant?.subtaskId===null && actorId===query.data.proxyGrant.proxyUserId) : capabilities?.role === 'OWNER' 
  )
  const canManageSubtasks = !readOnly && (capabilities?.canManageSubtasks ?? true)
  const canCreateSubtasks = canManageSubtasks && (!query.data?.sharedPermission || oversightEdit)
  const canCompleteSubtasks = !collaborationActive && !readOnly && (capabilities?.canCompleteSubtasks ?? true)
  const canUploadAttachments = (!collaborationActive || isOwner || query.data?.sharedPermission==='EDIT') && !readOnly && (capabilities?.canUploadAttachments ?? true)
  const canDeleteAttachment = (item: TaskAttachment) => {
    if (collaborationActive && !isOwner) return false
    if (readOnly || !capabilities) return !readOnly
    if (capabilities.canDeleteAnyAttachment) return true
    return capabilities.role === 'ASSIGNEE' && item.uploadedByUserId === actorId
  }
  const canProxyWorkOnSubtask = (child: Subtask): boolean => {
    return Boolean(query.data?.taskProxies?.some(grant => actorId===grant.proxyUserId &&
      (grant.subtaskId===child.id ||
        (grant.subtaskId===null && grant.principalUserId===(child.assigneeUserId??effectiveMainAssignee)))))
  }
  const serverSubtasks = query.data?.subtasks ?? []
  const displayedSubtasks = sameSubtaskSet(orderedSubtasks, serverSubtasks)
    ? orderedSubtasks
    : serverSubtasks
  const drawerState = query.isPending ? 'loading' : query.isError ? 'error' : 'content'

  const taskAttachments = useMemo(
    () => query.data?.attachments.filter((attachment) => attachment.subtaskId === null) ?? [],
    [query.data?.attachments],
  )
  const subtaskAttachments = useMemo(() => {
    const grouped = new Map<number, TaskAttachment[]>()
    for (const attachment of query.data?.attachments ?? []) {
      if (attachment.subtaskId === null) continue
      const current = grouped.get(attachment.subtaskId) ?? []
      current.push(attachment)
      grouped.set(attachment.subtaskId, current)
    }
    return grouped
  }, [query.data?.attachments])

  useEffect(() => {
    if (query.data && !subtaskDraggingRef.current) {
      setOrderedSubtasks(query.data.subtasks)
    }
  }, [query.data])

  useEffect(() => {
    if (recentlyMovedSubtaskId === null) return
    const timeout = window.setTimeout(() => setRecentlyMovedSubtaskId(null), 650)
    return () => window.clearTimeout(timeout)
  }, [recentlyMovedSubtaskId])

  function toggle(item: Subtask) {
    if (!canCompleteSubtasks) return
    completeMutation.mutate(
      { subtaskId: item.id, isCompleted: !item.isCompleted },
      { onError: () => toast.error(t('tasks.details.errors.subtask')) },
    )
  }

  function changeDrawerStatus(next: TaskStatus) {
    if (!taskId || !query.data || next === query.data.task.status) return
    if (next === 'CANCELLED') { setCancelOpen(true); return }
    if (next === 'DONE' && query.data.progress.total > query.data.progress.completed) {
      toast.error(t('tasks.assignment.incompleteToast', {
        count: query.data.progress.total - query.data.progress.completed,
        total: query.data.progress.total,
      }))
      return
    }
    statusMutation.mutate({taskId, status:next}, {
      onSuccess: () => toast.success(t('tasks.statusUpdated')),
      onError: error => toast.error(t(taskStatusErrorKey(error)), { id: taskStatusToastId(taskId) }),
    })
  }

  function upload(file: File, subtaskId?: number) {
    if (!canUploadAttachments || !taskId) return
    uploadMutation.mutate(
      { ...(subtaskId ? { subtaskId } : { taskId }), file },
      {
        onSuccess: () => toast.success(t('tasks.details.attachmentAdded')),
        onError: () => toast.error(t('tasks.details.errors.attachment')),
      },
    )
  }

  async function download(item: TaskAttachment) {
    try {
      await downloadAttachment(item)
    } catch {
      toast.error(t('tasks.details.errors.download'))
    }
  }

  function removeAttachment(item: TaskAttachment) {
    if (!canDeleteAttachment(item) || deleteAttachmentMutation.isPending) return
    setAttachmentToDelete(item)
  }
  function confirmAttachmentRemoval() {
    const current=query.data?.attachments.find(file=>file.id===attachmentToDelete?.id)
    if (!current || !canDeleteAttachment(current) || deleteAttachmentMutation.isPending) return
    deleteAttachmentMutation.mutate(current.id, {
      onSuccess: () => { setAttachmentToDelete(null); toast.success(t('tasks.details.attachmentRemoved')) },
      onError: () => toast.error(t('tasks.details.errors.attachment')),
    })
  }

  const taskInfoData = query.data
  const locationPath = useMemo(()=>{
    if(query.data?.capabilities.role!=='OWNER' || query.data.task.listId===null) return locationLabels??[]
    const list=listsQuery.data?.find(item=>item.id===query.data?.task.listId)
    const byId=new Map(groupQuery.data?.groups.map(group=>[group.id,group])??[])
    const names:string[]=[]
    const seen=new Set<number>()
    let id=query.data.task.groupId??null
    while(id!==null&&!seen.has(id)){
      const group=byId.get(id)
      if(!group||group.listId!==query.data.task.listId)break
      seen.add(id);names.unshift(group.name);id=group.parentGroupId
    }
    return list||names.length ? [...(list?[list.name]:[]),...names] : locationLabels??[]
  },[query.data,listsQuery.data,groupQuery.data,locationLabels])
  const taskInformationCard = taskInfoData ? (
                    <Card className="shadow-none">
                      <CardHeader className="p-3 pb-2 sm:p-4 sm:pb-2">
                        <CardTitle className="text-sm font-semibold">{t('tasks.details.taskInformation')}</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-1 px-3 pb-3 sm:px-4 sm:pb-4">
                        {taskInfoData.createdBy ? <InfoRow
                          icon={UserRound}
                          label={t('tasks.details.createdBy')}
                          value={<span className="flex items-center gap-1.5"><EmployeeAvatar name={taskInfoData.createdBy.userName} className="size-6"/><bdi title={taskInfoData.createdBy.userCode??undefined}>{taskInfoData.createdBy.userName}</bdi></span>}
                        /> : null}
                        <InfoRow
                          icon={Flag}
                          label={t('tasks.priority')}
                          value={
                            <TaskPriorityIndicator priority={taskInfoData.task.priority} pill />
                          }
                        />
                        <InfoRow
                          icon={Circle}
                          label={t('tasks.sortFields.status')}
                          value={(!collaborationActive && !readOnly && (capabilities?.canCompleteTask || capabilities?.canChangeNonCompletionStatus)) ? (
                            <Select value={taskInfoData.task.status} onValueChange={value => changeDrawerStatus(value as TaskStatus)}
                              disabled={statusMutation.isPending}>
                              <SelectTrigger aria-label={t('tasks.assignment.changeStatus')} className="h-9 w-full">
                                <SelectValue><TaskStatusIndicator status={taskInfoData.task.status} /></SelectValue>
                              </SelectTrigger>
                              <SelectContent>{TASK_STATUSES.filter(value => (
                                (value === taskInfoData.task.status || permittedTransitions[taskInfoData.task.status].includes(value)) && (
                                value === 'DONE' ? capabilities?.canCompleteTask :
                                value === 'CANCELLED' ? ((capabilities?.role === 'OWNER' || oversightEdit) && capabilities?.canChangeNonCompletionStatus) :
                                capabilities?.canChangeNonCompletionStatus)
                              )).map(value => <SelectItem key={value} value={value}>
                                <TaskStatusIndicator status={value} />
                              </SelectItem>)}</SelectContent>
                            </Select>
                          ) : <TaskStatusIndicator status={taskInfoData.task.status} pill />}
                        />
                        {isGeneralTask && !collaborationActive ? <InfoRow icon={UserRound} label={t('tasks.assignment.assignTo')} value={
                          (isOwner || oversightEdit) && !readOnly ? <TaskAssigneePicker value={mainAssigneeId} disabled={assignMain.isPending} excludedUserIds={oversightEdit&&actorId!==null?[actorId]:[]}
                            onChange={value => assignMain.mutate({taskId:taskInfoData.task.id, assigneeUserId:value}, {
                              onSuccess: () => toast.success(t('tasks.assignment.assignmentSaved')),
                              onError: error => toast.error(toApiClientError(error).code === 'TASK_ASSIGN_OTHERS_REQUIRED'
                                ? t('tasks.assignment.permissionRequired') :
                                toApiClientError(error).code === 'SUBTASK_OWNER_OVERRIDE_EXISTS'
                                  ? t('tasks.assignment.clearCreatorSubtasksFirst') : t('tasks.assignment.saveFailed')),
                            })} /> : <span>{mainAssigneeId === null ? t('tasks.assignment.unassigned') :
                              (mainAssigneeLookup.data?.userName ?? t('tasks.assignment.userCode', {code:mainAssigneeId}))}</span>
                        } /> : null}
                        {groupQuery.data?.groups.length && taskInfoData.task.listId!==null &&
                          capabilities?.role==='OWNER' && taskInfoData.task.meetingActionItem===null ? (
                          <div className="space-y-2 py-2">
                            <label className="text-muted-foreground text-xs font-medium">{t('taskGroups.select')}</label>
                            <TaskGroupSelect groups={groupQuery.data.groups}
                              value={groupDraft?.taskId===taskInfoData.task.id?groupDraft.groupId:taskInfoData.task.groupId??null}
                              onChange={groupId=>setGroupDraft({taskId:taskInfoData.task.id,groupId})}/>
                            <Button type="button" variant="outline" size="sm"
                              disabled={groupActions.moveTask.isPending || groupDraft?.taskId!==taskInfoData.task.id ||
                                groupDraft.groupId===(taskInfoData.task.groupId??null)}
                              onClick={()=>groupActions.moveTask.mutate({taskId:taskInfoData.task.id,groupId:groupDraft?.groupId??null},{
                                onSuccess:()=>setGroupDraft(null),
                                onError:()=>toast.error(t('taskGroups.saveError')),
                              })}>{t('taskGroups.moveTask')}</Button>
                          </div>
                        ) : null}
                        <InfoRow
                          icon={CalendarDays}
                          label={t('tasks.startDate')}
                          value={
                            formatDate(taskInfoData.task.startDate, i18n.language) ??
                            t('tasks.details.notSet')
                          }
                        />
                        <InfoRow
                          icon={Clock3}
                          label={t('tasks.dueDate')}
                          value={
                            <TaskDueIndicator
                              due={
                                taskInfoData.task.dueDate === null
                                  ? 'NO_DATE'
                                  : taskInfoData.task.status === 'CANCELLED'
                                    ? 'ALL'
                                    : taskInfoData.task.isOverdue
                                      ? 'OVERDUE'
                                      : taskInfoData.task.dueDate ===
                                          getCurrentDateOnlyInAppTimeZone()
                                        ? 'TODAY'
                                        : 'UPCOMING'
                              }
                              label={
                                formatDate(taskInfoData.task.dueDate, i18n.language) ??
                                t('tasks.details.notSet')
                              }
                              pill
                            />
                          }
                        />
                        {taskInfoData.task.kpiInstanceId === null ? (
                          <ExpectedFinishInline taskId={taskInfoData.task.id} subtaskId={null} />
                        ) : null}
                        {taskInfoData.task.cycleTitle ? (
                          <InfoRow
                            icon={Briefcase}
                            label={t('workCycles.title')}
                            value={taskInfoData.task.cycleTitle}
                          />
                        ) : null}
                        {taskInfoData.task.kpiName ? (
                          <InfoRow
                            icon={Gauge}
                            label={t('tasks.kpi')}
                            value={taskInfoData.task.kpiName}
                          />
                        ) : null}
                      </CardContent>
                    </Card>
  ) : null

  return (
    <Dialog open={taskId !== null} onOpenChange={onOpenChange}>
      <DialogContent variant="page" className="[&>button:last-child]:z-20" closeLabel={t('common.close')}>
        <AnimatedState stateKey={drawerState}>
          {query.isPending ? (
            <div className="mx-auto w-[94vw] max-w-[90rem] px-5 py-12 sm:px-8 lg:px-10">
              <LoadingState />
            </div>
          ) : query.isError ? (
            <div className="mx-auto w-[94vw] max-w-[90rem] px-5 py-12 sm:px-8 lg:px-10">
              <ErrorState onRetry={() => void query.refetch()} />
            </div>
          ) : (
            query.data && (
              <div className="mx-auto min-h-full w-full max-w-[90rem] px-3 pb-5 sm:px-6 lg:px-8">
                <header className={cn("relative z-10 mb-3 border-b bg-background py-3 sm:py-3.5",query.data.task.title.length<=180&&"md:sticky md:top-0")}>
                  <div className="pe-12">
                    {locationPath.length>0 && <div className="mb-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"><FolderTree className="size-3.5 shrink-0"/><span className="truncate" title={locationPath.join(' › ')}>{locationPath.join(' › ')}</span></div>}
                    <DialogTitle className="min-w-0 whitespace-normal [overflow-wrap:anywhere] text-lg font-bold tracking-tight sm:text-xl">
                      {query.data.task.title}
                    </DialogTitle>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 font-semibold',
                          query.data.task.status === 'DONE'
                            ? 'bg-success/10 text-success'
                            : query.data.task.status === 'CANCELLED'
                              ? 'bg-muted text-muted-foreground'
                              : query.data.task.isOverdue
                                ? 'bg-destructive/10 text-destructive'
                                : 'bg-primary/10 text-primary',
                        )}
                      >
                        {t(`tasks.statuses.${query.data.task.status}`)}
                      </span>
                      <span className="bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium">
                        <Flag className="size-3.5" />
                        {t(`tasks.priorities.${query.data.task.priority}`)}
                      </span>
                      {query.data.task.dueDate ? (
                        <span className="bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium">
                          <CalendarDays className="size-3.5" />
                          {formatDate(query.data.task.dueDate, i18n.language)}
                        </span>
                      ) : null}
                      {query.data.task.kpiName ? (
                        <span className="bg-primary/8 text-primary inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 font-medium">
                          <Gauge className="size-3.5 shrink-0" />
                          <span className="truncate">{query.data.task.kpiName}</span>
                        </span>
                      ) : null}
                    </div>


                    {query.data.task.kpiInstanceId === null ? <div className="mt-3 flex flex-wrap items-center gap-3">
                      {oversight && <span title={t('oversight.scopeDescription')} className="inline-flex items-center gap-1 rounded-md bg-primary/8 px-2 py-1 text-xs font-medium text-primary"><ShieldCheck className="size-3.5"/>{t('oversight.tasks')} · {t(oversightEdit?'oversight.edit':'oversight.readOnly')}</span>}
                      {query.data.actionItem && isOwner && capabilities?.canEditDetails && !readOnly && query.data.task.listId !== null ? (
                        <Button type="button" size="sm" variant="outline"
                          onClick={() => {
                            const meetingId = query.data?.actionItem?.meetingId
                            if (!meetingId || !query.data) return
                            onOpenChange(false)
                            navigate(`/meetings/${meetingId}?tab=follow-up&editTask=${query.data.task.id}`)
                          }}>
                          <Pencil className="size-4" />{t('tasks.editTitle')}
                        </Button>
                      ) : null}
                      {canEditOversightMetadata && <Button variant="outline" size="sm" onClick={()=>setOversightEditOpen(true)}><Pencil className="size-4"/>{t('tasks.editTitle')}</Button>}
                      {(capabilities?.role==='OWNER'||(capabilities?.canEditDetails&&!oversight)) && <Popover open={headerActionsOpen} onOpenChange={setHeaderActionsOpen}>
                        <PopoverTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={t('tasks.workspace.moreActions')}><Ellipsis className="size-4"/></Button></PopoverTrigger>
                        <PopoverContent align="end" className="w-56 space-y-1 p-1.5">
                          {capabilities?.role==='OWNER' && <Button className="w-full justify-start" variant="ghost" size="sm" onClick={()=>{setHeaderActionsOpen(false);setShareOpen(true)}}><Share2 className="size-4"/>{t('taskSharing.share')}</Button>}
                          {capabilities?.canEditDetails&&!oversight&&<Button className="w-full justify-start" variant="ghost" size="sm" onClick={()=>{setHeaderActionsOpen(false);setTagDraft(query.data?.task.tags?.map(x=>x.id)??[]);setTagEditorOpen(true)}}>{t('tags.editTaskTags')}</Button>}
                        </PopoverContent>
                      </Popover>}
                    </div>:null}
                  </div>
                </header>
                {query.data.task.kpiInstanceId===null && ((query.data.task.tags?.length??0)>0 || query.data.task.teamRoster?.length || query.data.task.teamTask) ? <div className="mb-3 flex flex-wrap items-center gap-2">
                  <TaskTags tags={query.data.task.tags??[]}/>
                  {(query.data.task.teamRoster?.length || query.data.task.teamTask) ? <TaskTeamIndicator summary={query.data.task} compact/>:null}
                </div>:null}
                <DialogDescription className={cn('mb-3 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed text-muted-foreground',!query.data.task.description&&'sr-only')}>
                  {query.data.task.description || t('tasks.details.noDescription')}
                </DialogDescription>

                {oversight ? null : isMeetingViewer ? (
                  <div className="border-primary/20 bg-primary/5 mb-5 rounded-xl border p-4 text-sm">
                    <p className="font-semibold">{t('tasks.actionItem.readOnly')}</p>
                    <p className="text-muted-foreground mt-1 leading-6">
                      {t('tasks.actionItem.viewerDescription', {
                        name: query.data.actionItem?.assigneeName ?? '',
                      })}
                    </p>
                  </div>
                ) : readOnly ? (
                  <div className="border-warning/30 bg-warning/10 text-warning-foreground mb-5 rounded-xl border p-4 text-sm">
                    {t('workCycles.readOnlyDescription')}
                  </div>
                ) : null}


                {query.data.actionItem ? (
                  <div className={cn('border-primary/20 bg-primary/5 mb-5 rounded-xl border text-sm', collaborationActive ? 'px-4 py-3' : 'p-4')}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{t('tasks.actionItem.badge')}</p>
                        <button
                          type="button"
                          className="text-primary mt-1 inline-flex items-center gap-1.5 rounded-md font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          onClick={() => {
                            onOpenChange(false)
                            navigate(`/meetings/${query.data.actionItem!.meetingId}`)
                          }}
                        >
                          <CalendarDays className="size-4 shrink-0" />
                          <span>{query.data.actionItem.meetingTitle}</span>
                        </button>
                        {!collaborationActive && <p className="text-muted-foreground mt-1">
                          {capabilities?.role === 'ASSIGNEE'
                            ? t('tasks.actionItem.assignedBy', { name: query.data.actionItem.organizerName })
                            : t('tasks.actionItem.assignedTo', { name: query.data.actionItem.assigneeName })}
                        </p>}
                      </div>

                    </div>
                  </div>
                ) : null}

                {query.data.task.kpiInstanceId === null &&
                  (isOwner || (collaborationActive && (capabilities?.role === 'ASSIGNEE' || oversight)) || oversightEdit) ? (
                  <CollaborativeAssignmentsPanel
                    key={query.data.task.id}
                    taskId={query.data.task.id}
                    actorId={actorId}
                    ownerId={ownerId}
                    meetingId={query.data.actionItem?.meetingId ?? null}
                    children={query.data.subtasks.map(item => ({
                      id: item.id, title: item.title, description: item.description,
                      priority: item.priority, dueDate: item.dueDate, isCompleted: item.isCompleted,
                    }))}
                    enabled={collaborationActive}
                    {...(oversight?{oversight}: {})}
                    allowDiscussion={canDiscuss}
                    focusSubtaskId={focusSubtaskId}
                    canManageSubtasks={canManageSubtasks}
                    onAddSubtask={() => {
                      setEditingSubtask(null)
                      setSubtaskEditorSession(current => current + 1)
                      setSubtaskEditorOpen(true)
                    }}
                    onEditSubtask={childId => {
                      const child = query.data.subtasks.find(item => item.id === childId)
                      if (!child) return
                      setEditingSubtask(child)
                      setSubtaskEditorSession(current => current + 1)
                      setSubtaskEditorOpen(true)
                    }}
                    onDeleteSubtask={childId => deleteMutation.mutate(childId, {
                      onError: error => toast.error(t(['SUBTASK_WORK_HISTORY_EXISTS','SUBTASK_DISCUSSION_EXISTS'].includes(toApiClientError(error).code??'') ? 'tasks.details.errors.subtaskHistory' : 'tasks.details.errors.subtask')),
                    })}
                    reorderPending={reorderMutation.isPending}
                    onReorderSubtasks={subtaskIds => reorderMutation.mutate({taskId:query.data.task.id,subtaskIds}, {
                      onError: () => toast.error(t('tasks.details.errors.reorder')),
                    })}
                    historyForScope={childId => {
                      const renderAttachments=(id:number)=><TaskAttachmentList compact
                        attachments={childId===null ? taskAttachments.filter(file=>file.completionSummaryEntryId===id) : (subtaskAttachments.get(childId)??[]).filter(file=>file.subtaskWorkNoteEntryId===id)}
                        readOnly={false} canDelete={canDeleteAttachment} onOpen={setPreviewAttachment}
                        onDownload={file=>void download(file)} onDelete={removeAttachment} />
                      if (childId===null) return {legacy:query.data.task.completionSummary??null, entries:query.data.completionSummaryEntries,renderAttachments}
                      const child=query.data.subtasks.find(item=>item.id===childId)
                      return {legacy:child?.workNotes??null, entries:child?.workNoteEntries??[],renderAttachments}
                    }}
                    subtaskContent={childId => {
                      const attachments = unlinkedWorkFiles(subtaskAttachments.get(childId) ?? [],
                        new Set((query.data.subtasks.find(child=>child.id===childId)?.workNoteEntries??[]).map(entry=>entry.id)),file=>file.subtaskWorkNoteEntryId)
                      return attachments.length > 0 ? <TaskAttachmentList compact attachments={attachments} readOnly={false}
                        canDelete={canDeleteAttachment} onOpen={setPreviewAttachment}
                        onDownload={item => void download(item)} onDelete={removeAttachment} /> : null
                    }}
                    discussionContent={canDiscuss?<TaskDiscussions taskId={query.data.task.id} actorId={actorId} initialSubtaskId={focusSubtaskId} />:undefined}
                    discussionUnread={unreadDiscussions}
                    taskInformationContent={taskInformationCard}
                    expectedFinishContent={childId => <ExpectedFinishInline
                      taskId={query.data.task.id} subtaskId={childId} compact />}
                    activityContent={<TaskActivityTimeline activity={query.data.activity} subtasks={query.data.subtasks} />}
                    overviewContent={<>
                      {isOwner && <div className="flex justify-end">
                        <input ref={taskFileRef} type="file" className="hidden"
                          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                          onChange={event => {
                            const file = event.target.files?.[0]
                            if (file) upload(file)
                            event.target.value = ''
                          }} />
                        <Button size="sm" variant="outline" disabled={!canUploadAttachments || uploadMutation.isPending}
                          onClick={() => taskFileRef.current?.click()}>
                          <Paperclip className="size-4" />{t('attachments.addGeneralFile')}
                        </Button>
                      </div>}
                      <TaskAttachmentList attachments={unlinkedWorkFiles(taskAttachments,new Set(query.data.completionSummaryEntries.map(entry=>entry.id)),file=>file.completionSummaryEntryId)}
                        readOnly={false} canDelete={canDeleteAttachment} onOpen={setPreviewAttachment}
                        onDownload={item => void download(item)} onDelete={removeAttachment} />
                    </>}
                    hasOverviewContent={isOwner || unlinkedWorkFiles(taskAttachments,new Set(query.data.completionSummaryEntries.map(entry=>entry.id)),file=>file.completionSummaryEntryId).length > 0}
                  />
                ) : null}

                {(!collaborationActive || (!isOwner && capabilities?.role !== 'ASSIGNEE' && !oversight)) && <>
                  <div className="mb-3">
                    <TaskDetailsNavigation tabs={[
                      { id: 'overview' as const, label: t('tasks.workspace.overview') },
                      ...(canDiscuss&&query.data.task.kpiInstanceId===null ? [{ id: 'discussion' as const, label: `${t('discussions.title')}${unreadDiscussions>0?` (${unreadDiscussions})`:''}` }] : []),
                      { id: 'activity' as const, label: t('tasks.details.activity') },
                    ]} active={legacyTab==='discussion'&&(!canDiscuss||query.data.task.kpiInstanceId!==null)?'overview':legacyTab} onChange={setLegacyTab} />
                  </div>
                  <AnimatePresence initial={false} mode="wait">
                    {canDiscuss&&legacyTab==='discussion'&&query.data.task.kpiInstanceId===null && <motion.div key="discussion" initial={reduceMotion?false:{opacity:0,y:4}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-3}} transition={{duration:reduceMotion?0:0.16}}><TaskDiscussions taskId={query.data.task.id} actorId={actorId} initialSubtaskId={discussionSubtaskId??focusSubtaskId}/></motion.div>}
                    {legacyTab==='activity' && <motion.div key="activity" initial={reduceMotion?false:{opacity:0,y:4}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-3}} transition={{duration:reduceMotion?0:0.16}}><TaskActivityTimeline activity={query.data.activity} subtasks={query.data.subtasks}/></motion.div>}
                  </AnimatePresence>
                  <CollapseContent key={query.data.task.id} open={legacyTab==='overview'||(legacyTab==='discussion'&&(!canDiscuss||query.data.task.kpiInstanceId!==null))}>
                  <TaskDetailsOverview work={<>
                    {(canEditSummary || query.data.task.completionSummary || query.data.completionSummaryEntries.length > 0) ? <Card className="shadow-none">
                      <CardHeader className="p-3 pb-2 sm:p-4 sm:pb-2"><CardTitle className="text-sm font-semibold">{t('tasks.assignment.completionSummary')}</CardTitle></CardHeader>
                      <CardContent className="px-3 pb-3 sm:px-4 sm:pb-4">
                        <CompletionSummaryHistory key={`summary-${query.data.task.id}`}
                          legacy={query.data.task.completionSummary ?? null}
                          entries={query.data.completionSummaryEntries} actorId={actorId} canAdd={canEditSummary}
                          pending={saveSummary.isPending || editSummary.isPending || deleteSummary.isPending}
                          renderAttachments={id=><TaskAttachmentList compact attachments={taskAttachments.filter(file=>file.completionSummaryEntryId===id)} readOnly={false}
                            canDelete={canDeleteAttachment} onOpen={setPreviewAttachment} onDownload={file=>void download(file)} onDelete={removeAttachment} />}
                          onAdd={(value, onSuccess, files=[]) => saveSummary.mutate({taskId: query.data.task.id, completionSummary:value,files}, {
                            onSuccess: () => { onSuccess(); toast.success(t('tasks.assignment.notesSaved')) },
                            onError: () => toast.error(t('tasks.assignment.saveFailed')),
                          })}
                          onEdit={(entryId,version,text,done)=>editSummary.mutate({taskId:query.data.task.id,entryId,editVersion:version,completionSummary:text},{
                            onSuccess:done,onError:()=>toast.error(t('tasks.summaryActions.failed')),
                          })}
                          onDelete={(entryId,version,done)=>deleteSummary.mutate({taskId:query.data.task.id,entryId,editVersion:version},{
                            onSuccess:done,onError:()=>toast.error(t('tasks.summaryActions.failed')),
                          })} />
                      </CardContent>
                    </Card> : null}
                    {(displayedSubtasks.length > 0 || canCreateSubtasks) && <Card className="shadow-none">
                      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
                        <div>
                          <CardTitle className="text-sm font-semibold">{t('tasks.details.subtasks')}</CardTitle>
                          <p className="text-muted-foreground mt-1 text-xs">
                            {t('tasks.details.subtaskCount', { count: query.data.subtasks.length })}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button size="sm" variant="outline" disabled={!displayedSubtasks.length}
                            onClick={() => setExpandedSubtaskIds(displayedSubtasks.map(item=>item.id))}>
                            {t('tasks.details.expandAllSubtasks')}
                          </Button>
                          <Button size="sm" variant="outline" disabled={!expandedSubtaskIds.length}
                            onClick={() => setExpandedSubtaskIds([])}>
                            {t('tasks.details.collapseAllSubtasks')}
                          </Button>
                        <Button
                          size="sm"
                          disabled={!canCreateSubtasks}
                          onClick={() => {
                            setEditingSubtask(null)
                            setSubtaskEditorSession((current) => current + 1)
                            setSubtaskEditorOpen(true)
                          }}
                        >
                          <Plus className="size-4" />
                          {t('tasks.details.add')}
                        </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="px-3 pb-3 sm:px-4 sm:pb-4">
                        <div className="mb-3 rounded-md bg-muted/35 px-3 py-2">
                          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                            <span className="font-medium">{t('tasks.details.progress')}</span>
                            <span className="font-bold tabular-nums">
                              {query.data.progress.completed}/{query.data.progress.total} ·{' '}
                              {query.data.progress.percentage}%
                            </span>
                          </div>
                          <div className="bg-muted h-2 overflow-hidden rounded-full">
                            <div
                              className="bg-primary h-full rounded-full transition-[width] duration-300"
                              style={{ width: `${query.data.progress.percentage}%` }}
                            />
                          </div>
                        </div>

                        <TooltipProvider>
                          <TaskHubDragDropProvider
                            onDragStart={() => {
                              subtaskDraggingRef.current = true
                            }}
                            onDragEnd={(event) => {
                              subtaskDraggingRef.current = false

                              if (!canManageSubtasks || event.canceled) {
                                setOrderedSubtasks(serverSubtasks)
                                return
                              }

                              const next = moveSortable(displayedSubtasks, event)
                              if (sameSubtaskOrder(next, displayedSubtasks)) return

                              const movedId = Number(event.operation.source?.id)
                              if (Number.isSafeInteger(movedId)) setRecentlyMovedSubtaskId(movedId)

                              setOrderedSubtasks(next)
                              reorderMutation.mutate(
                                {
                                  taskId: query.data.task.id,
                                  subtaskIds: next.map((item) => item.id),
                                },
                                {
                                  onError: () => {
                                    setOrderedSubtasks(serverSubtasks)
                                    toast.error(t('tasks.details.errors.reorder'))
                                  },
                                },
                              )
                            }}
                          >
                            <ul className="space-y-3" aria-busy={reorderMutation.isPending}>
                              <AnimatePresence initial={false}>
                                {displayedSubtasks.length === 0 ? (
                                  <motion.li
                                    key="no-subtasks"
                                    initial={taskHubFadeMotion.initial}
                                    animate={taskHubFadeMotion.animate}
                                    exit={taskHubFadeMotion.exit}
                                    transition={taskHubFadeMotion.transition}
                                    className="text-muted-foreground bg-muted/20 rounded-xl border border-dashed p-8 text-center text-sm"
                                  >
                                    {query.data.progress.total > 0 ? t('tasks.assignment.noAssignedSubtasks') : t('tasks.details.noSubtasks')}
                                  </motion.li>
                                ) : null}

                                {displayedSubtasks.map((item, index) => (
                                  <SortableSubtaskRow
                                    key={item.id}
                                    item={item}
                                    taskId={query.data.task.id}
                                    showExpectedFinish={query.data.task.kpiInstanceId === null}
                                    expanded={expandedSubtaskIds.includes(item.id)}
                                    onExpand={() => setExpandedSubtaskIds(current => current.includes(item.id)
                                      ? current.filter(id=>id!==item.id) : [...current,item.id])}
                                    index={index}
                                    attachments={subtaskAttachments.get(item.id) ?? []}
                                    dragDisabled={!canCreateSubtasks || reorderMutation.isPending}
                                    canComplete={!collaborationActive && canCompleteSubtasks &&
                                      (actorId === (item.assigneeUserId ?? effectiveMainAssignee) || canProxyWorkOnSubtask(item))}
                                    canEditNotes={!collaborationActive && canCompleteSubtasks &&
                                      (actorId === (item.assigneeUserId ?? effectiveMainAssignee) || canProxyWorkOnSubtask(item))}
                                    canManage={canCreateSubtasks}
                                    canEditMetadata={canManageSubtasks}
                                    canAssign={supportsSubtaskAssignment && (isOwner || oversightEdit) && canManageSubtasks}
                                    meetingId={query.data.actionItem?.meetingId ?? null}
                                    excludedAssigneeIds={!query.data.actionItem && mainAssigneeId !== null &&
                                      mainAssigneeId !== ownerId && ownerId !== null ? [ownerId,...(oversightEdit&&actorId!==null?[actorId]:[])] : oversightEdit&&actorId!==null?[actorId]:[]}
                                    assigneePending={assignChild.isPending}
                                    notesPending={saveNotes.isPending || editNote.isPending || deleteNote.isPending}
                                    actorId={actorId}
                                    onEditNote={(noteId,editVersion,workNotes,done)=>editNote.mutate({subtaskId:item.id,noteId,editVersion,workNotes},{
                                      onSuccess:done,onError:()=>toast.error(t('tasks.workNoteActions.failed'))})}
                                    onDeleteNote={(noteId,editVersion,done)=>deleteNote.mutate({subtaskId:item.id,noteId,editVersion},{
                                      onSuccess:done,onError:()=>toast.error(t('tasks.workNoteActions.failed'))})}
                                    onAssign={value => assignChild.mutate({subtaskId:item.id,assigneeUserId:value}, {
                                      onSuccess: () => toast.success(t('tasks.assignment.assignmentSaved')),
                                      onError: error => toast.error(toApiClientError(error).code === 'TASK_ASSIGN_OTHERS_REQUIRED'
                                        ? t('tasks.assignment.permissionRequired') :
                                        toApiClientError(error).code === 'SUBTASK_CREATOR_SELF_ASSIGNMENT'
                                          ? t('tasks.assignment.creatorSelfBlocked') : t('tasks.assignment.saveFailed')),
                                    })}
                                    onSaveNotes={(value, onSuccess, files=[]) => saveNotes.mutate({subtaskId:item.id,workNotes:value,files}, {
                                      onSuccess: () => {onSuccess();toast.success(t('tasks.assignment.notesSaved'))},
                                      onError: () => toast.error(t('tasks.assignment.saveFailed')),
                                    })}
                                    canUpload={canUploadAttachments && !collaborationActive}
                                    proxyControl={isGeneralTask && !collaborationActive ?
                                      <TaskProxyControl taskId={query.data.task.id} subtaskId={item.id}
                                        principalUserId={item.assigneeUserId??effectiveMainAssignee}
                                        actorUserId={actorId} ownerUserId={ownerId}
                                        grant={query.data.taskProxies?.find(g=>g.subtaskId===item.id)??null}/> : null}
                                    canDeleteAttachment={canDeleteAttachment}
                                    justMoved={recentlyMovedSubtaskId === item.id}
                                    focused={focusSubtaskId === item.id}
                                    onToggle={() => toggle(item)}
                                    onUpload={(file) => upload(file, item.id)}
                                    onOpenAttachment={setPreviewAttachment}
                                    onDownloadAttachment={(attachment) => void download(attachment)}
                                    onDeleteAttachment={removeAttachment}
                                    discussionAvailable={Boolean(discussionCounts.data?.some(scope => scope.subtaskId === item.id)) &&
                                      (item.assigneeUserId ?? effectiveMainAssignee) !== ownerId}
                                    discussionUnread={discussionCounts.data?.find(scope => scope.subtaskId === item.id)?.unread ?? 0}
                                    onDiscussion={()=>{setDiscussionSubtaskId(item.id);setLegacyTab('discussion')}}
                                    onEdit={() => {
                                      setEditingSubtask(item)
                                      setSubtaskEditorSession((current) => current + 1)
                                      setSubtaskEditorOpen(true)
                                    }}
                                    onDelete={() =>
                                      deleteMutation.mutate(item.id, {
                                        onError: error =>
                                          toast.error(t(['SUBTASK_WORK_HISTORY_EXISTS','SUBTASK_DISCUSSION_EXISTS'].includes(toApiClientError(error).code??'') ? 'tasks.details.errors.subtaskHistory' : 'tasks.details.errors.subtask')),
                                      })
                                    }
                                  />
                                ))}
                              </AnimatePresence>
                            </ul>
                          </TaskHubDragDropProvider>
                        </TooltipProvider>
                      </CardContent>
                    </Card>}

                    <Card className="shadow-none">
                      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
                        <div>
                          <CardTitle className="text-sm font-semibold">{t('tasks.workspace.generalAttachments')}</CardTitle>

                        </div>
                        <>
                          <input
                            ref={taskFileRef}
                            className="hidden"
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              if (file) upload(file)
                              event.target.value = ''
                            }}
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canUploadAttachments || Boolean((query.data.generalAssignment || query.data.actionItem) && actorId !== ownerId && effectiveMainAssignee !== actorId && query.data.proxyGrant?.subtaskId!==null)}
                            onClick={() => taskFileRef.current?.click()}
                          >
                            <Paperclip className="size-4" />
                            {t('attachments.addGeneralFile')}
                          </Button>
                        </>
                      </CardHeader>
                      <CardContent className="px-3 pb-3 sm:px-4 sm:pb-4">
                        <TaskAttachmentList
                          attachments={unlinkedWorkFiles(taskAttachments,new Set(query.data.completionSummaryEntries.map(entry=>entry.id)),file=>file.completionSummaryEntryId)}
                          emptyLabel={t('tasks.details.noTaskFiles')}
                          readOnly={false}
                          canDelete={canDeleteAttachment}
                          onOpen={setPreviewAttachment}
                          onDownload={(attachment) => void download(attachment)}
                          onDelete={removeAttachment}
                        />
                      </CardContent>
                    </Card>
                  </>} sidebar={<>
                    {taskInformationCard}
                    {isGeneralTask && !collaborationActive && mainAssigneeId!==null ?
                      <TaskProxyControl taskId={query.data.task.id} principalUserId={mainAssigneeId}
                        actorUserId={actorId} ownerUserId={ownerId}
                        grant={query.data.taskProxies?.find(g=>g.subtaskId===null)??null}/>:null}
                  </>} />
                  </CollapseContent></>}
              </div>
            )
          )}
        </AnimatedState>
      </DialogContent>

      <AttachmentDeleteConfirmation name={taskId===null?null:attachmentToDelete?.originalFileName??null}
        pending={deleteAttachmentMutation.isPending}
        allowed={Boolean(query.data?.attachments.some(file=>file.id===attachmentToDelete?.id && canDeleteAttachment(file)))}
        onCancel={()=>setAttachmentToDelete(null)} onConfirm={confirmAttachmentRemoval}/>

      <AttachmentPreviewDialog
        key={previewAttachment?.id ?? 'closed'}
        attachment={previewAttachment}
        onOpenChange={(open) => !open && setPreviewAttachment(null)}
      />

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent variant="modal" closeLabel={t('common.close')}>
          <DialogTitle>{t('tasks.cancelTitle')}</DialogTitle>
          <DialogDescription>{t('tasks.cancelDescription')}</DialogDescription>
          <label className="mt-4 block text-sm font-medium" htmlFor="drawer-cancel-reason">{t('tasks.cancellationReason')}</label>
          <Textarea id="drawer-cancel-reason" value={cancelReason} maxLength={1000}
            onChange={event => setCancelReason(event.target.value)} />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={!cancelReason.trim() || statusMutation.isPending} onClick={() => {
              if (!taskId) return
              statusMutation.mutate({taskId,status:'CANCELLED',cancellationReason:cancelReason.trim()}, {
                onSuccess: () => { setCancelOpen(false); setCancelReason(''); toast.success(t('tasks.statusUpdated')) },
                onError: error => toast.error(t(taskStatusErrorKey(error)), { id: taskStatusToastId(taskId) }),
              })
            }}>{t('tasks.cancelTask')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={tagEditorOpen} onOpenChange={open=>!savingTags&&setTagEditorOpen(open)}>
        <DialogContent variant="modal" closeLabel={t('common.close')}>
          <DialogTitle>{t('tags.editTaskTags')}</DialogTitle>
          <DialogDescription>{t('tags.chooseDescription')}</DialogDescription>
          <div className="mt-4 space-y-4">
            <TagPicker value={tagDraft} onChange={setTagDraft} disabled={savingTags}/>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={()=>setTagEditorOpen(false)} disabled={savingTags}>{t('common.cancel')}</Button>
              <Button disabled={savingTags || !taskId} onClick={async()=>{
                if(!taskId)return
                setSavingTags(true)
                try {await setTaskTags(taskId,tagDraft);await tagQueryClient.invalidateQueries({queryKey:['tasks']});
                  await tagQueryClient.invalidateQueries({queryKey:['assigned-action-items']});
                  await tagQueryClient.invalidateQueries({queryKey:['general-assignments']});
                  await tagQueryClient.invalidateQueries({queryKey:['meetings','action-items']});
                  setTagEditorOpen(false);toast.success(t('tags.saved'))}
                catch {toast.error(t('tags.saveFailed'))}
                finally {setSavingTags(false)}
              }}>{t('common.save')}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {canEditOversightMetadata && query.data && oversightEditOpen && <TaskEditorDialog
        open={oversightEditOpen} onOpenChange={setOversightEditOpen} task={query.data.task}
        lists={[]} oversightEdit onSaved={()=>{void query.refetch()}}/>}
      {taskId && shareOpen ? <ShareTaskDialog taskId={taskId} open onOpenChange={setShareOpen}/> : null}
      {taskId && canManageSubtasks ? (
        <SubtaskEditorDialog
          key={subtaskEditorSession}
          open={subtaskEditorOpen}
          onOpenChange={setSubtaskEditorOpen}
          taskId={taskId}
          subtask={editingSubtask}
          parentPriority={query.data?.task.priority ?? 'MEDIUM'}
          collaborationActive={collaborationActive}
          dueDateRequired={subtaskDueDateRequired}
          generalAssignmentEnabled={supportsSubtaskAssignment}
          meetingId={query.data?.actionItem?.meetingId ?? null}
          excludedAssigneeIds={!query.data?.actionItem && mainAssigneeId !== null &&
            mainAssigneeId !== ownerId && ownerId !== null ? [ownerId,...(oversightEdit&&actorId!==null?[actorId]:[])] : oversightEdit&&actorId!==null?[actorId]:[]}
        />
      ) : null}
    </Dialog>
  )
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Flag
  label: string
  value: ReactNode
}) {
  return (
    <div className="flex items-start gap-2 py-1.5">
      <span className="text-muted-foreground grid size-6 shrink-0 place-items-center">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-[11px] font-medium">{label}</p>
        <div className="mt-0.5 text-sm font-medium break-words">{value}</div>
      </div>
    </div>
  )
}










