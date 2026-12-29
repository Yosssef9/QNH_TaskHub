import { Download, Eye, FileText, FileSpreadsheet, FileImage, File, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { attachmentPreviewKind, safePreviewMime, type PreviewableAttachment } from '@/components/shared/attachment-preview'
import { cn } from '@/lib/cn'

export type WorkAttachment = PreviewableAttachment & { sizeBytes: number }
type PreviewLoader = (id: string, signal: AbortSignal) => Promise<Blob>

function formatBytes(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Fetch protected thumbnails only when visible; use the same MIME allowlist as full preview. */
function AttachmentThumbnail({ file, localFile, getPreview }: {
  file: WorkAttachment; localFile?: File; getPreview?: PreviewLoader
}) {
  const kind = attachmentPreviewKind(file)
  const mime = safePreviewMime(file,kind)
  const id = file.id
  const container = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(Boolean(localFile)||typeof IntersectionObserver==='undefined')
  const [thumbnail, setThumbnail] = useState<{ id: string; url: string } | null>(null)
  useEffect(() => {
    if (localFile || kind !== 'image' || !getPreview) return
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect() }
    })
    if (container.current) observer.observe(container.current)
    return () => observer.disconnect()
  }, [localFile, kind, getPreview])
  useEffect(() => {
    if (kind !== 'image' || !visible || (!localFile && !getPreview)) return
    const controller = new AbortController()
    let url: string | undefined
    const load = localFile ? Promise.resolve(localFile) : getPreview!(id, controller.signal)
    void load.then(blob => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(new Blob([blob], { type: mime }))
      setThumbnail({ id, url })
    }).catch(() => {})
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [id, mime, localFile, kind, visible, getPreview])
  const extension = file.originalFileName.split('.').at(-1)?.toLowerCase()
  const Icon = kind === 'image' ? FileImage : ['xls','xlsx'].includes(extension ?? '') ? FileSpreadsheet : kind === 'pdf' || kind === 'text' || ['doc','docx'].includes(extension ?? '') ? FileText : File
  return <span ref={container} className={cn('grid size-9 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground', kind==='image' && 'text-sky-600 dark:text-sky-300', kind==='pdf' && 'text-destructive', ['xls','xlsx'].includes(extension??'') && 'text-emerald-600 dark:text-emerald-300')}>
    {thumbnail?.id===file.id ? <img src={thumbnail.url} alt="" className="size-full object-cover" onError={()=>setThumbnail(null)}/> : <Icon className="size-4" aria-hidden="true"/>}
  </span>
}

export function WorkAttachmentRow({ file, localFile, getPreview, subtitle, onPreview, onDownload, onRemove, disabled = false }: {
  file: WorkAttachment; localFile?: File; getPreview?: PreviewLoader; subtitle?: string; onPreview: () => void; onDownload: () => void; onRemove?: () => void; disabled?: boolean
}) {
  const { t } = useTranslation()
  const previewable = attachmentPreviewKind(file) !== 'unsupported'
  const extension = file.originalFileName.includes('.') ? file.originalFileName.split('.').at(-1)?.toUpperCase() : undefined
  return <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border/70 bg-background/60 p-1.5 transition-colors hover:bg-muted/30">
    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 rounded text-start focus-visible:ring-2" aria-label={t('tasks.details.openAttachment',{name:file.originalFileName})} onClick={onPreview}>
      <AttachmentThumbnail file={file} {...(localFile ? {localFile} : {})} {...(getPreview ? {getPreview} : {})}/>
      <span className="min-w-0 flex-1"><span title={file.originalFileName} className="block truncate text-xs font-medium sm:text-sm">{file.originalFileName}</span>
        <span className="text-muted-foreground block truncate text-[11px]" title={subtitle}>{[extension,formatBytes(file.sizeBytes),subtitle].filter(Boolean).join(' · ')}</span></span>
    </button>
    <div className="flex shrink-0 items-center gap-0.5">
      {previewable && <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-foreground" aria-label={t('attachments.previewFile',{name:file.originalFileName})} onClick={onPreview}><Eye className="size-4" aria-hidden="true"/></Button>}
      <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-foreground" aria-label={t('attachments.downloadFile',{name:file.originalFileName})} onClick={onDownload}><Download className="size-4" aria-hidden="true"/></Button>
      {onRemove && <Button type="button" variant="ghost" size="icon" disabled={disabled} className="size-8 text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={t(localFile?'attachments.removeFromUpdate':'attachments.deleteFile',{name:file.originalFileName})} onClick={onRemove}>{localFile?<X className="size-4" aria-hidden="true"/>:<Trash2 className="size-4" aria-hidden="true"/>}</Button>}
    </div>
  </div>
}
