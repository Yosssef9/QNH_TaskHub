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
  return <div className="space-y-2 rounded-lg border bg-background/70 p-2">
    <Textarea rows={2} className="min-h-16 resize-y [field-sizing:content] max-h-64 border-0 bg-transparent shadow-none focus-visible:ring-1" value={draft} maxLength={maxLength} disabled={pending}
      placeholder={placeholder} aria-label={placeholder}
      onChange={event => setDraft(event.target.value)} />
    <WorkUpdateFilePicker files={files} onChange={setFiles} disabled={pending} actions={
      <Button type="button" size="sm" disabled={pending || !draft.trim()}
        onClick={() => {
          const text = draft.trim()
          if (!text || pending) return
          onAdd(text, () => { setDraft(''); setFiles([]) }, files)
        }}>{t(main ? 'tasks.assignment.addSummary' : 'tasks.assignment.addNote')}</Button>}/>
    {auditHint && <p className="text-muted-foreground text-xs">{t(auditHint)}</p>}
  </div>
}

