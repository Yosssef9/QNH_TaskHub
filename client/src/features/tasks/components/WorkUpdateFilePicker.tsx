import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Paperclip } from 'lucide-react'
import toast from 'react-hot-toast'
import { AttachmentPreviewDialog } from '@/components/shared/AttachmentPreviewDialog'
import { MAX_WORK_UPDATE_FILES, MAX_WORK_UPDATE_FILE_BYTES, WORK_UPDATE_FILE_ACCEPT } from '../assignment/work-update-files'
import { WorkAttachmentRow, type WorkAttachment } from './WorkAttachmentRow'

type LocalAttachment = WorkAttachment & { file: File }
function localAttachment(file: File, index: number): LocalAttachment {
  return {id:`local-${index}-${file.name}-${file.lastModified}`, originalFileName:file.name, mimeType:file.type, sizeBytes:file.size, file}
}
async function downloadLocal(attachment: LocalAttachment) {
  const url = URL.createObjectURL(attachment.file)
  const link = document.createElement('a')
  link.href = url; link.download = attachment.originalFileName
  document.body.appendChild(link)
  try { link.click() }
  finally {
    link.remove()
    // Allow the browser to start the download before revoking the URL.
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
}

export function WorkUpdateFilePicker({ files, onChange, disabled, actions }: {
  files: File[]; onChange: (files: File[]) => void; disabled: boolean; actions?: React.ReactNode
}) {
  const { t } = useTranslation()
  const [invalid,setInvalid] = useState(false)
  const [preview,setPreview] = useState<LocalAttachment|null>(null)
  if(preview&&!files.includes(preview.file))setPreview(null)
  const getPreview = useCallback(async () => {
    if (!preview) throw new Error('No selected file')
    return preview.file
  }, [preview])
  return <div className="space-y-1.5">
    {files.map((file,index) => {
      const attachment=localAttachment(file,index)
      return <WorkAttachmentRow key={attachment.id} file={attachment} localFile={file} disabled={disabled}
        subtitle={t('attachments.pendingUpload')} onPreview={()=>setPreview(attachment)}
        onDownload={()=>void downloadLocal(attachment).catch(()=>toast.error(t('attachments.downloadFailed')))}
        onRemove={()=>{onChange(files.filter((_,i)=>i!==index));setInvalid(false);if(preview?.file===file)setPreview(null)}}/>
    })}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="hover:bg-muted focus-within:ring-ring inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-primary focus-within:ring-2" title={t('attachments.updateLimits')}>
        <Paperclip className="size-4"/>{t('attachments.addToUpdate')}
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
      {actions}
    </div>
    {invalid && <p role="alert" className="text-destructive text-xs">{t('attachments.updateInvalid')}</p>}
    <AttachmentPreviewDialog attachment={preview && files.includes(preview.file) ? preview : null} onOpenChange={open=>!open&&setPreview(null)} getPreview={getPreview} download={downloadLocal}/>
  </div>
}
