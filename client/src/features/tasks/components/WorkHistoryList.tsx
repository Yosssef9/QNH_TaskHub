import type { ReactNode } from 'react'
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
  return <div className="space-y-2">
    {legacy ? <div className="bg-muted/40 rounded-lg border p-3">
      <p className="text-muted-foreground mb-1 text-xs">{t(main?'tasks.assignment.legacySummary':'tasks.assignment.legacyNote')} · {t('tasks.assignment.historyReadOnly')}</p>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{legacy}</p>
    </div> : null}
    {entries.map(entry => <article key={entry.key} className="bg-card min-w-0 space-y-2 rounded-lg border p-3">
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
        <bdi dir="auto" className="text-foreground [overflow-wrap:anywhere] font-semibold">{entry.authorName}</bdi>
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
    {!legacy && !entries.length && <p className="text-muted-foreground text-sm">{t('tasks.workspace.noUpdates')}</p>}
  </div>
}


