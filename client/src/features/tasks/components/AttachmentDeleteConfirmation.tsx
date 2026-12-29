import { ConfirmModal } from '@/components/shared/ConfirmModal'
import { useTranslation } from 'react-i18next'

/** Presentation only. Callers retain the original, scope-specific permission checks and mutations. */
export function AttachmentDeleteConfirmation({ name, pending, allowed, onConfirm, onCancel }: {
  name: string | null; pending: boolean; allowed: boolean; onConfirm: () => void; onCancel: () => void
}) {
  const { t } = useTranslation()
  return <ConfirmModal open={name!==null} danger title={t('attachments.deleteTitle')}
    message={t('attachments.deleteConfirm',{name:name??''})}
    confirmText={t('common.delete')} cancelText={t('common.cancel')}
    loading={pending} confirmDisabled={!allowed}
    onCancel={onCancel} onConfirm={()=>{if(name!==null&&allowed&&!pending)onConfirm()}}/>
}
