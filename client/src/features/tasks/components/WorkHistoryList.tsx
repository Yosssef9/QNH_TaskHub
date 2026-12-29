import type { ReactNode } from 'react'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { useTranslation } from 'react-i18next'
import type { WorkHistoryEntry } from '../assignment/work-history'

export function WorkHistoryList({ entries, legacy, main, actions, renderAttachments, originalReadOnly = true }: {
  entries: readonly WorkHistoryEntry[]
  legacy: string | null
  main: boolean
  originalReadOnly?: boolean
  actions?: (entry: WorkHistoryEntry) => ReactNode
  renderAttachments?: (entry: WorkHistoryEntry) => ReactNode
}) {
  const {t,i18n}=useTranslation()
  return <div className="space-y-1">
    {legacy ? <div className="bg-muted/35 rounded-lg px-3 py-2">
      <p className="text-muted-foreground mb-1 text-xs">{t(main?'tasks.assignment.legacySummary':'tasks.assignment.legacyNote')} · {t('tasks.assignment.historyReadOnly')}</p>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{legacy}</p>
    </div> : null}
    {entries.map(entry => <article key={entry.key} className="min-w-0 space-y-1.5 border-b border-border/60 px-1 py-3 last:border-0">
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex min-w-0 items-center gap-2"><EmployeeAvatar name={entry.authorName}/><bdi dir="auto" className="text-foreground [overflow-wrap:anywhere] font-semibold">{entry.authorName}</bdi></span>
        <span className="flex flex-wrap items-center gap-2">
          <time dateTime={entry.createdAtUtc}>{new Date(entry.createdAtUtc).toLocaleString(i18n.language)}</time>
          {entry.editedAtUtc && <span>{t('tasks.workNoteActions.edited')}</span>}
          {originalReadOnly && entry.assignmentId===null && <span>{t('tasks.assignment.historyReadOnly')}</span>}
          {actions?.(entry)}
        </span>
      </div>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{entry.content}</p>
      {renderAttachments?.(entry)}
    </article>)}
    {!legacy && !entries.length && <p className="text-muted-foreground py-2 text-xs">{t('tasks.workspace.noUpdates')}</p>}
  </div>
}



