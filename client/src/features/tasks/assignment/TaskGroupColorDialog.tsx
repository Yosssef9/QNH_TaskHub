import { Check, FolderOpen, GitBranch } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/cn'
import { effectiveGroupColor, groupColorStyle, GROUP_COLOR_PALETTE } from './task-group-colors'
import type { GroupTreeRow } from './task-groups.tree'

type Props = {
  group: GroupTreeRow | null
  parentColor: string
  value: string | null
  onChange: (color: string | null) => void
  onClose: () => void
  onSave: () => void
  busy: boolean
}

export function TaskGroupColorDialog({ group, parentColor, value, onChange, onClose, onSave, busy }: Props) {
  const { t } = useTranslation()
  const preview = effectiveGroupColor(value, parentColor)
  return <Dialog open={group !== null} onOpenChange={open => { if (!open && !busy) onClose() }}>
    <DialogContent variant="modal" closeLabel={t('common.close')}>
      <DialogTitle>{t('taskGroups.changeColor')}</DialogTitle>
      <DialogDescription>{group?.path}</DialogDescription>
      <div className="mt-5 space-y-4">
        <button type="button" disabled={busy} aria-pressed={value === null} onClick={() => onChange(null)}
          className={cn('group-color-option flex w-full items-center gap-3 rounded-xl border p-3 text-start', value === null && 'border-primary bg-primary/5')}>
          <span className="grid size-9 shrink-0 place-items-center rounded-lg" style={{ backgroundColor: `${parentColor}20`, color: parentColor }}><GitBranch className="size-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{t(group?.parentGroupId == null ? 'taskGroups.defaultColor' : 'taskGroups.inheritColor')}</span><span className="text-muted-foreground block text-xs">{t('taskGroups.inheritColorHint')}</span></span>
          {value === null && <Check className="text-primary size-4" />}
        </button>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('taskGroups.customColor')}</p>
          <div className="flex flex-wrap gap-3" role="group" aria-label={t('taskGroups.customColor')}>
            {GROUP_COLOR_PALETTE.map(item => <button key={item.value} type="button" disabled={busy}
              className="group-color-swatch grid size-10 place-items-center rounded-full border-2 border-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              style={{ backgroundColor: item.value }} aria-pressed={value === item.value} title={t(`taskGroups.colors.${item.label}`)}
              aria-label={t(`taskGroups.colors.${item.label}`)} onClick={() => onChange(item.value)}>
              {value === item.value && <Check className="size-5 rounded-full bg-black/50 p-0.5 text-white" />}
            </button>)}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-muted-foreground text-xs font-medium">{t('taskGroups.colorPreview')}</p>
          <div className="group-color-preview flex items-center gap-3 rounded-xl border p-4" style={groupColorStyle(preview)}>
            <span className="group-color-icon grid size-10 shrink-0 place-items-center rounded-lg"><FolderOpen className="size-5" /></span>
            <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{group?.name}</p><p className="text-muted-foreground text-xs">{t('taskGroups.treeTotalTasks', { count: group?.totalTaskCount ?? 0 })}</p></div>
            <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: preview }} />
          </div>
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={onClose}>{t('common.cancel')}</Button>
        <Button disabled={busy || value === (group?.color ?? null)} onClick={onSave}>{t('common.save')}</Button>
      </div>
    </DialogContent>
  </Dialog>
}
