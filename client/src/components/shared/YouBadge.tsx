import { UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function YouBadge() {
  const { t } = useTranslation()
  return <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-primary/10 px-1 py-px text-[9px] font-semibold leading-3 align-middle shrink-0 text-primary"><UserRound className="size-2.5" aria-hidden="true"/>{t('oversight.you')}</span>
}
