import type { ReactNode } from 'react'
import { LayoutGrid, MessageSquareText, History, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SegmentedTabs } from '@/components/shared/SegmentedTabs'

/** One navigation style; only authorized, relevant secondary views are supplied. */
export function TaskDetailsNavigation<T extends string>({ tabs, active, onChange, actions }: {
  tabs: readonly { id: T; label: string }[]
  active: T
  onChange: (tab: T) => void
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  return <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
    <SegmentedTabs label={t('tasks.workspace.navigation')} value={active} onChange={onChange}
      options={tabs.map(tab=>{
        const Icon=tab.id==='activity'?History:tab.id==='discussion'?MessageSquareText:tab.id==='team'?UsersRound:LayoutGrid
        return {value:tab.id,label:<><Icon className="size-3.5" aria-hidden="true"/>{tab.label}</>}
      })}/>
    {actions}
  </div>
}

