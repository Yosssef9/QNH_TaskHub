import { AnimatedState } from '@/components/shared/TaskHubMotion'
import { Clock3, FileText, Mail, Tags } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/shared/ErrorState'
import { LoadingState } from '@/components/shared/LoadingState'
import { PageHeader } from '@/components/shared/PageHeader'
import { hasAccessPermission } from '@/features/auth/access-permissions'
import { useCurrentUser } from '@/features/auth/hooks/use-current-user'
import { TagsSettingsPanel } from '@/features/tasks/tags/TagsSettingsPanel'
import { ContractSettingsPanel } from '@/features/contracts/components/ContractSettingsPanel'
import { EmailSettingsPanel } from '@/features/email-settings/components/EmailSettingsPanel'
import { useEmailSettings } from '@/features/email-settings/hooks/use-email-settings'
import { TimeFormatSettingsPanel } from '@/features/preferences/components/TimeFormatSettingsPanel'
import { cn } from '@/lib/cn'

type SettingsTab = 'general' | 'email' | 'contracts' | 'tags'

export function SettingsPage() {
  const { t } = useTranslation()
  const emailQuery = useEmailSettings()
  const currentUser = useCurrentUser()
  const canAccessContracts = hasAccessPermission(currentUser.data?.access, 'CONTRACTS')
  const [activeTab, setActiveTab] = useState<SettingsTab>('general')

  useEffect(() => {
    if (!canAccessContracts && activeTab === 'contracts') setActiveTab('general')
  }, [activeTab, canAccessContracts])

  const emailDependentTab = activeTab === 'email' || activeTab === 'contracts'

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('settings.eyebrow')}
        title={t('settings.pageTitle')}
        description={t('settings.pageDescription')}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem] xl:items-start">
        <main className="min-w-0"><AnimatedState stateKey={activeTab}>
          {activeTab === 'general' ? (
            <TimeFormatSettingsPanel />
          ) : activeTab === 'tags' ? (
            <TagsSettingsPanel />
          ) : emailDependentTab && emailQuery.isPending ? (
            <LoadingState />
          ) : emailDependentTab && emailQuery.isError ? (
            <ErrorState onRetry={() => void emailQuery.refetch()} />
          ) : activeTab === 'email' && emailQuery.data ? (
            <EmailSettingsPanel settings={emailQuery.data} />
          ) : activeTab === 'contracts' && emailQuery.data ? (
            <ContractSettingsPanel
              emailSystemEnabled={emailQuery.data.systemEnabled}
              emailNotificationsEnabled={emailQuery.data.notificationsEnabled}
              hasActiveEmail={Boolean(emailQuery.data.activeEmail)}
            />
          ) : null}
        </AnimatedState></main>

        <aside className="order-first xl:order-last">
          <div className="bg-card sticky top-20 z-20 rounded-xl border p-2 shadow-sm supports-[backdrop-filter]:bg-card/95 supports-[backdrop-filter]:backdrop-blur">
            <nav
              aria-label={t('settings.navigationLabel')}
              className="grid gap-1 sm:grid-cols-4 xl:grid-cols-1"
            >
              <SettingsTabButton
                active={activeTab === 'general'}
                icon={Clock3}
                title={t('settings.generalSection')}
                description={t('settings.generalSectionDescription')}
                onClick={() => setActiveTab('general')}
              />
              <SettingsTabButton
                active={activeTab === 'email'}
                icon={Mail}
                title={t('settings.emailSection')}
                description={t('settings.emailSectionDescription')}
                onClick={() => setActiveTab('email')}
              />
              <SettingsTabButton active={activeTab === 'tags'} icon={Tags}
                title={t('tags.management')} description={t('tags.settingsDescription')}
                onClick={()=>setActiveTab('tags')}/>
              {canAccessContracts ? (
                <SettingsTabButton
                  active={activeTab === 'contracts'}
                  icon={FileText}
                  title={t('settings.contractsSection')}
                  description={t('settings.contractsSectionDescription')}
                  onClick={() => setActiveTab('contracts')}
                />
              ) : null}
            </nav>
          </div>
        </aside>
      </div>
    </div>
  )
}

function SettingsTabButton({
  active,
  icon: Icon,
  title,
  description,
  onClick,
}: {
  active: boolean
  icon: LucideIcon
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={cn(
        'focus-visible:ring-ring relative flex min-w-0 items-center gap-3 rounded-lg px-3 py-3 text-start outline-none focus-visible:ring-2',
        active
          ? 'bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
    >
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-lg',
          active ? 'bg-primary text-primary-foreground' : 'bg-muted',
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span
          className={cn(
            'mt-0.5 hidden text-xs leading-5 sm:block xl:block',
            active ? 'text-primary/80' : 'text-muted-foreground',
          )}
        >
          {description}
        </span>
      </span>
      {active ? (
        <span aria-hidden="true" className="bg-primary absolute inset-y-2 start-0 w-1 rounded-full" />
      ) : null}
    </button>
  )
}



