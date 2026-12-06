import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Subtask } from '../types/task.types'
import { WorkNoteEntryActions } from './WorkNoteEntryActions'

/** Legacy shared notes remain read-only; authored entries support audited corrections. */
type WorkNoteActions = {
  actorId: number | null
  canAdd: boolean
  pending: boolean
  onEdit: (noteId:number,editVersion:number,text:string,done:()=>void)=>void
  onDelete: (noteId:number,editVersion:number,done:()=>void)=>void
  onAdd: (value: string, onSuccess: () => void) => void
}

export function SubtaskWorkNotes({ item, actions, historical = false }: {
  item: Subtask
  actions?: WorkNoteActions
  historical?: boolean
}) {
  // Collaborative history is read-only; new contributions use the assignment composer.
  const editable = !historical && actions?.canAdd ? actions : null
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState('')
  const entries = item.workNoteEntries ?? []
  if (!item.workNotes && !entries.length && !editable) return null
  return <div className="border-border/80 space-y-3 border-t px-4 py-3">
    <p className="text-muted-foreground text-xs font-semibold">{t(historical ? 'tasks.assignment.historicalWorkNotes' : 'tasks.assignment.workNotes')}</p>
    {item.workNotes ? <div className="bg-muted/40 rounded-lg border p-3">
      <p className="text-muted-foreground mb-1 text-xs">{t('tasks.assignment.legacyNote')}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{item.workNotes}</p>
    </div> : null}
    {entries.map(entry => <div key={entry.id} className="rounded-lg border p-3">
      <div className="text-muted-foreground mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-foreground font-semibold">{entry.authorName}</span>
        <span className="flex items-center gap-2">
          <time dateTime={entry.createdAtUtc}>{new Date(entry.createdAtUtc).toLocaleString(i18n.language)}</time>
          {entry.editedAtUtc ? <span>{t('tasks.workNoteActions.edited')}</span> : null}
          {editable && editable.actorId === entry.authorUserId ? <WorkNoteEntryActions
            content={entry.content} editVersion={entry.editVersion} disabled={editable.pending}
            onEdit={(text,version,done)=>editable.onEdit(entry.id,version,text,done)}
            onDelete={(version,done)=>editable.onDelete(entry.id,version,done)} /> : null}
        </span>
      </div>
      <p className="whitespace-pre-wrap break-words text-sm">{entry.content}</p>
    </div>)}
    {editable ? <div className="space-y-2">
      <Textarea rows={2} value={draft} maxLength={4000} disabled={editable.pending}
        placeholder={t('tasks.assignment.newNotePlaceholder')}
        aria-label={t('tasks.assignment.newNotePlaceholder')}
        onChange={event => setDraft(event.target.value)} />
      <div className="flex justify-end">
        <Button type="button" size="sm" disabled={editable.pending || !draft.trim()}
          onClick={() => {
            const text = draft.trim()
            if (!text) return
            editable.onAdd(text, () => setDraft(''))
          }}>{t('tasks.assignment.addNote')}</Button>
      </div>
      <p className="text-muted-foreground text-xs">{t('tasks.workNoteActions.auditHint')}</p>
    </div> : null}
  </div>
}

