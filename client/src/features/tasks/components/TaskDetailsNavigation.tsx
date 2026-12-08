import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

/** One navigation style; only authorized, relevant secondary views are supplied. */
export function TaskDetailsNavigation<T extends string>({ tabs, active, onChange, actions }: {
  tabs: readonly { id: T; label: string }[]
  active: T
  onChange: (tab: T) => void
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  return <div className="bg-card flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2">
    <div role="group" aria-label={t('tasks.workspace.navigation')} className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
      {tabs.map(tab => <Button key={tab.id} type="button" size="sm" variant={active === tab.id ? 'default' : 'ghost'}
        aria-pressed={active === tab.id} onClick={() => onChange(tab.id)}>{tab.label}</Button>)}
    </div>
    {actions}
  </div>
}
