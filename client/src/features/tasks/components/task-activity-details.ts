import type { TFunction } from 'i18next'
import type { TaskActivity, Subtask } from '../types/task.types'

const textValue = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null

export function taskActivityDetails(activity: TaskActivity, subtasks: Pick<Subtask, 'id' | 'title'>[]) {
  const event = activity.eventData
  const id = typeof event?.subtaskId === 'number' ? event.subtaskId : Number(event?.subtaskId)
  const subtaskTitle = textValue(event?.subtaskTitle) ?? textValue(event?.title) ??
    (Number.isSafeInteger(id) ? subtasks.find(child => child.id === id)?.title ?? null : null)
  // Prefer event-time identity when present; existing/legacy events fall back to
  // current directory data returned by the Task Details API.
  return {
    subtaskTitle,
    actorName: textValue(event?.actorName) ?? activity.actorName,
    actorCode: textValue(event?.actorCode) ?? activity.actorUserCode ?? null,
    actorEmail: textValue(event?.actorEmail) ?? activity.actorEmail ?? null,
    assigneeName: textValue(event?.assigneeName),
    assigneeCode: textValue(event?.assigneeCode),
    assigneeEmail: textValue(event?.assigneeEmail),
    fileName: textValue(event?.fileName),
    from: textValue(event?.from),
    to: textValue(event?.to),
    oldTitle: textValue(event?.oldTitle),
    newTitle: textValue(event?.newTitle),
  }
}


/** Never expose internal activity codes; historical events may lack a person's name. */
export function taskActivityLabel(t: TFunction, code: string, assigneeName?: string|null) {
  return t(`tasks.details.activities.${code}`, {
    defaultValue: t('tasks.details.activities.unknown'),
    assigneeName: assigneeName || t('tasks.details.activityAssigneeFallback'),
  })
}
type ChangedField = 'title' | 'description' | 'priority' | 'startDate' | 'dueDate' | 'agendaItemId' | 'assigneeUserIds' | 'tagIds' | 'expectedFinishDate' | 'completionSummary'
const AUDIT_FIELDS: readonly ChangedField[] = ['title', 'description', 'priority', 'startDate', 'dueDate', 'agendaItemId', 'assigneeUserIds', 'tagIds', 'expectedFinishDate', 'completionSummary']

export function activityChanges(event: TaskActivity['eventData']): Array<{field: ChangedField; from: string | null; to: string | null}> {
  const entries = event?.changes
  if (!Array.isArray(entries)) return []
  return entries.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return []
    const value = entry as Record<string, unknown>
    if (!AUDIT_FIELDS.some((field) => field === value.field)) return []
    if (!(value.from === null || typeof value.from === 'string')) return []
    if (!(value.to === null || typeof value.to === 'string')) return []
    return [{field: value.field as ChangedField, from: value.from as string | null, to: value.to as string | null}]
  })
}

export function activityFieldLabel(t:TFunction,field:ChangedField) {
  return t(field==='agendaItemId'?'meetings.followUp.relatedAgenda':field==='assigneeUserIds'?'meetings.followUp.assignTo':field==='tagIds'?'tags.title':`tasks.details.activityFields.${field}`)
}
