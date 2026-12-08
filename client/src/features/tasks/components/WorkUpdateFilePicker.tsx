import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Paperclip, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MAX_WORK_UPDATE_FILES, MAX_WORK_UPDATE_FILE_BYTES, WORK_UPDATE_FILE_ACCEPT } from '../assignment/work-update-files'

export function WorkUpdateFilePicker({ files, onChange, disabled }: {files:File[];onChange:(files:File[])=>void;disabled:boolean}) {
  const {t}=useTranslation()
  const [invalid,setInvalid]=useState(false)
  return <div className="space-y-1.5">
    <label className="hover:bg-muted focus-within:ring-ring inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs focus-within:ring-2">
      <Paperclip className="size-4" />{t('attachments.addToUpdate')}
      <input className="sr-only" type="file" multiple accept={WORK_UPDATE_FILE_ACCEPT} disabled={disabled}
        aria-label={t('attachments.addToUpdate')} onChange={event=>{
          const next=[...files,...Array.from(event.target.files??[])]
          const allowed=WORK_UPDATE_FILE_ACCEPT.split(',')
          const bad=next.length>MAX_WORK_UPDATE_FILES || next.some(file=>file.size<1 || file.size>MAX_WORK_UPDATE_FILE_BYTES || !allowed.some(ext=>file.name.toLowerCase().endsWith(ext)))
          setInvalid(bad)
          if(!bad) onChange(next)
          event.target.value=''
        }}/>
    </label>
    <p className="text-muted-foreground text-xs">{t('attachments.updateLimits')}</p>
    {invalid && <p role="alert" className="text-destructive text-xs">{t('attachments.updateInvalid')}</p>}
    {files.map((file,index)=><div key={`${index}:${file.name}`} className="bg-muted/40 flex items-center gap-2 rounded-md px-2 py-1 text-xs">
      <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
      <Button type="button" size="icon" variant="ghost" className="size-7" disabled={disabled}
        aria-label={t('attachments.removeFromUpdate',{name:file.name})} onClick={()=>{onChange(files.filter((_,i)=>i!==index));setInvalid(false)}}><X className="size-3.5"/></Button>
    </div>)}
  </div>
}
