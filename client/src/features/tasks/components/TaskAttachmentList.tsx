import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { taskHubItemMotion } from '@/components/shared/TaskHubMotion'
import type { TaskAttachment } from '../types/task.types'
import { getAttachmentPreview } from '../api/tasks.api'
import { WorkAttachmentRow } from './WorkAttachmentRow'

interface Props {
  attachments: TaskAttachment[]
  emptyLabel?: string
  compact?: boolean
  readOnly: boolean
  canDelete?: ((attachment: TaskAttachment) => boolean) | undefined
  onOpen: (attachment: TaskAttachment) => void
  onDownload: (attachment: TaskAttachment) => void
  onDelete: (attachment: TaskAttachment) => void
}

export function TaskAttachmentList({ attachments, emptyLabel, compact = false, readOnly, canDelete, onOpen, onDownload, onDelete }: Props) {
  const { t } = useTranslation()
  if (!attachments.length) return emptyLabel ? <p className="text-muted-foreground py-2 text-xs">{emptyLabel}</p> : null
  return <ul className={compact ? 'space-y-1' : 'space-y-1.5'}>
    <AnimatePresence initial={false}>
      {attachments.map(item => <motion.li key={item.id} {...taskHubItemMotion}>
        <WorkAttachmentRow file={item} getPreview={getAttachmentPreview} subtitle={t('tasks.actionItem.uploadedBy',{name:item.uploadedByName})}
          onPreview={()=>onOpen(item)} onDownload={()=>onDownload(item)}
          {...(!readOnly && (canDelete?.(item) ?? true) ? {onRemove:()=>onDelete(item)} : {})}/>
      </motion.li>)}
    </AnimatePresence>
  </ul>
}
