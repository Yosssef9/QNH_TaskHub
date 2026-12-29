import { taskSurfaceClick } from '@/components/shared/task-surface'
import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { TaskPriorityIndicator } from '../components/TaskSelectIndicators'
import { TaskTeamIndicator } from '../components/TaskTeamIndicator'
import type { PersonalTask } from '../types/task.types'

type Props = {
  task: PersonalTask
  selection: ReactNode
  discussion: ReactNode
  menu: ReactNode
  onOpen: () => void
}

/** Two stable rows, regardless of optional metadata or action availability.
 * The task's checkbox remains the existing bulk-selection control, not a status toggle.
 */
export function TaskTreeTaskCard({ task, selection, discussion, menu, onOpen }: Props) {
  const { t, i18n } = useTranslation()
  const status = t(`tasks.statuses.${task.status}`)
  const priority = t(`tasks.priorities.${task.priority}`)
  const locale = i18n.language.startsWith('ar') ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB'
  const date = task.dueDate ? new Date(`${task.dueDate}T00:00:00Z`) : null
  const fullDate = date ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date) : t('tasks.dueFilters.NO_DATE')
  const shortDate = date ? new Intl.DateTimeFormat(locale, { year: '2-digit', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).format(date) : null
  const hasTeam = Boolean(task.teamRoster?.length || task.teamMemberCount)
  return <div className="task-tree-task-row task-surface" onClick={taskSurfaceClick(onOpen)}>
    <div className="task-tree-task-select">{selection}</div>
    <button type="button" onClick={onOpen} className="task-tree-task-open focus-visible:ring-ring rounded text-start focus-visible:ring-2 focus-visible:outline-none" title={task.title}>
      <span className={cn('task-tree-task-title', task.status === 'DONE' && 'text-muted-foreground')}>{task.title}</span>
    </button>
    <div className="task-tree-task-actions">
      <div className="task-tree-task-discussion">{discussion}</div>
      <div className="task-tree-task-menu">{menu}</div>
    </div>
    <div className="task-tree-task-details">
      <span className="task-tree-task-meta-slot" title={status}>
        <span className={cn('task-tree-task-status', task.status === 'DONE' ? 'bg-success/10 text-success-foreground' : 'bg-muted text-muted-foreground')}>{status}</span>
      </span>
      <span className="task-tree-task-meta-slot" title={priority}>
        <TaskPriorityIndicator priority={task.priority} className="task-tree-task-priority gap-1 text-[11px]" />
      </span>
      <span className={cn('task-tree-task-meta-slot task-tree-task-date', task.isOverdue && 'text-destructive')} title={fullDate} aria-label={`${t('tasks.dueDate')}: ${fullDate}`}>
        <CalendarDays className="size-3 shrink-0" aria-hidden="true" />
        {shortDate ? <span dir="ltr">{shortDate}</span> : <span aria-hidden="true">—</span>}
      </span>
      <div className="task-tree-task-team-slot">
        {hasTeam ? <TaskTeamIndicator summary={task} compact condensed className="task-tree-task-team" /> : <span title={t('tasks.assignment.unassigned')} className="text-muted-foreground/50">—</span>}
      </div>
    </div>
  </div>
}

