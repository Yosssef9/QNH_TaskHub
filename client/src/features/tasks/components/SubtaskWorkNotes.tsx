import type { ReactNode } from 'react'
import { WorkUpdateComposer } from './WorkUpdateComposer'
import { WorkHistoryList } from './WorkHistoryList'
import { originalWorkHistory } from '../assignment/work-history'
import { useTranslation } from 'react-i18next'
import type { Subtask } from '../types/task.types'
import { WorkNoteEntryActions } from './WorkNoteEntryActions'

/** Legacy shared notes remain read-only; authored entries support audited corrections. */
type WorkNoteActions = {
  actorId: number | null
  canAdd: boolean
  pending: boolean
  onEdit: (noteId:number,editVersion:number,text:string,done:()=>void)=>void
  onDelete: (noteId:number,editVersion:number,done:()=>void)=>void
  onAdd: (value: string, onSuccess: () => void, files?: File[]) => void
}

export function SubtaskWorkNotes({ item, actions, historical = false, renderAttachments }: {
  item: Subtask
  actions?: WorkNoteActions
  historical?: boolean
  renderAttachments?: (noteId:number)=>ReactNode
}) {
  // Collaborative history is read-only; new contributions use the assignment composer.
  const editable = !historical && actions?.canAdd ? actions : null
  const { t } = useTranslation()
  const entries = item.workNoteEntries ?? []
  if (!item.workNotes && !entries.length && !editable) return null
  return <div className="border-border/60 space-y-2 border-t px-3 py-2.5">
    <p className="text-muted-foreground text-xs font-semibold">{t(historical ? 'tasks.assignment.historicalWorkNotes' : 'tasks.assignment.workNotes')}</p>
    <WorkHistoryList entries={originalWorkHistory(entries)} legacy={item.workNotes ?? null} main={false}
      originalReadOnly={historical} renderAttachments={entry => renderAttachments?.(entry.id)}
      actions={entry => editable && editable.actorId === entry.authorUserId ? <WorkNoteEntryActions
        content={entry.content} editVersion={entry.editVersion} disabled={editable.pending}
        onEdit={(text, version, done) => editable.onEdit(entry.id, version, text, done)}
        onDelete={(version, done) => editable.onDelete(entry.id, version, done)} /> : null} />
    {editable && <WorkUpdateComposer main={false} pending={editable.pending} maxLength={4000}
      auditHint="tasks.workNoteActions.auditHint" onAdd={editable.onAdd} />}
  </div>
}




