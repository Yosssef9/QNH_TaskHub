import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { WorkUpdateFilePicker } from './WorkUpdateFilePicker'

interface Props {
  main: boolean
  pending: boolean
  maxLength: number
  auditHint?: string
  onAdd: (text: string, onSuccess: () => void, files: File[]) => void
}

/** Every work-update surface submits text and files together through its existing mutation. */
export function WorkUpdateComposer({ main, pending, maxLength, auditHint, onAdd }: Props) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const placeholder = t(main ? 'tasks.assignment.newSummaryPlaceholder' : 'tasks.assignment.newNotePlaceholder')
  return <div className="bg-muted/15 space-y-3 rounded-xl border p-3 sm:p-4">
    <Textarea rows={3} value={draft} maxLength={maxLength} disabled={pending}
      placeholder={placeholder} aria-label={placeholder}
      onChange={event => setDraft(event.target.value)} />
    <WorkUpdateFilePicker files={files} onChange={setFiles} disabled={pending} />
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" size="sm" disabled={pending || !draft.trim()}
        onClick={() => {
          const text = draft.trim()
          if (!text || pending) return
          onAdd(text, () => { setDraft(''); setFiles([]) }, files)
        }}>{t(main ? 'tasks.assignment.addSummary' : 'tasks.assignment.addNote')}</Button>
    </div>
    {auditHint && <p className="text-muted-foreground text-xs">{t(auditHint)}</p>}
  </div>
}
