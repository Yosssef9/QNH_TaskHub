import { Check, ChevronDown, Loader2, Search, UsersRound, UserRound } from 'lucide-react'
import { useMemo, useState, type UIEvent } from 'react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useMeetingActionItemAssignees } from '@/features/meetings/action-items/use-meeting-action-items'

import type { EligibleTaskUser } from './general-assignment.api'
import { matchesTaskAssigneeSearch } from './task-assignee-search'
import { useTaskAssignmentPermission } from './use-task-assignment-permission'
import { useInfiniteEligibleTaskUsers } from './use-general-assignment'

interface Props {
  value: number[]
  onChange: (ids: number[]) => void
  meetingId?: number | null
  knownUsers?: EligibleTaskUser[]
  onUserPicked?: (user: EligibleTaskUser) => void
  disabled?: boolean
  excludedUserIds?: number[]
}

/** Reuses the existing backend-filtered user lists and name/code/email matching. */
export function TaskAssigneeMultiPicker({ value, onChange, meetingId = null, knownUsers = [], onUserPicked, disabled = false, excludedUserIds=[] }: Props) {
  const { t } = useTranslation()
  const {canAssignOthers, currentUserId} = useTaskAssignmentPermission()
  const limited = meetingId === null && !canAssignOthers;
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [remembered, setRemembered] = useState<EligibleTaskUser[]>([])
  const general = useInfiniteEligibleTaskUsers(search, open && meetingId === null)
  const meeting = useMeetingActionItemAssignees(meetingId, open && meetingId !== null)
  const generalUsers = useMemo(() => general.data?.pages.flatMap(page => page.items) ?? [], [general.data])
  const available: EligibleTaskUser[] = (meetingId === null ? generalUsers :
    (meeting.data ?? []).filter(item => item.eligible && matchesTaskAssigneeSearch(item, search))).filter(user=>(!excludedUserIds.includes(user.userId)||value.includes(user.userId))&&matchesTaskAssigneeSearch(user,search))
  const isLoading = meetingId === null ? general.isPending : meeting.isPending
  const isError = meetingId === null ? general.isError : meeting.isError
  function handleScroll(event: UIEvent<HTMLDivElement>) {
    if (meetingId !== null) return
    const container = event.currentTarget
    const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 64
    if (nearBottom && general.hasNextPage && !general.isFetching) {
      void general.fetchNextPage()
    }
  }
  const allUsers = useMemo(() => new Map([...knownUsers, ...remembered, ...available].map(user => [user.userId, user])),
    [knownUsers, remembered, available])
  function toggle(user: EligibleTaskUser) {
    if (limited && user.userId !== currentUserId) {
      toast.error(t('tasks.assignment.permissionRequired'))
      return
    }
    onUserPicked?.(user)
    setRemembered(prev => [...prev.filter(item => item.userId !== user.userId), user])
    onChange(value.includes(user.userId) ? value.filter(id => id !== user.userId) : [...value, user.userId])
  }
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button variant="outline" type="button" disabled={disabled} className="h-auto min-h-10 w-full justify-between gap-2 text-start">
        <span className="flex min-w-0 items-center gap-2"><UsersRound className="size-4 shrink-0" />
          <span className="min-w-0 truncate">{value.length ? value.map(id => allUsers.get(id)?.userName ?? `#${id}`).join(', ') : t('tasks.collaboration.selectUsers')}</span>
        </span><ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform",open&&"rotate-180")}/>
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-[min(29rem,calc(100vw-2rem))] space-y-2 rounded-xl p-2 shadow-xl">
      {limited && <p className="text-destructive px-2 text-xs" role="note">{t('tasks.assignment.permissionRequired')}</p>}
      <div className="relative"><Search className="text-muted-foreground absolute top-2.5 start-2.5 size-4" />
        <Input autoFocus className="ps-8" value={search} onChange={event => setSearch(event.target.value)}
          placeholder={t('tasks.assignment.searchUsers')} aria-label={t('tasks.assignment.searchUsers')}/>
      </div>
      <div className="max-h-64 space-y-0.5 overflow-y-auto overscroll-contain" onScroll={handleScroll}
        aria-busy={isLoading || (meetingId === null && general.isFetchingNextPage)}
        aria-label={t('tasks.collaboration.selectUsers')}>
        {available.map(user => <button key={user.userId} type="button" aria-pressed={value.includes(user.userId)}
          className={cn("hover:bg-muted flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start transition-colors focus-visible:ring-2",value.includes(user.userId)&&"bg-primary/10 text-primary")}
          onClick={() => toggle(user)}>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/8 text-primary"><UserRound className="size-4"/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{user.userName}</span>
            <span className="text-muted-foreground block truncate text-[11px] leading-4">{t('tasks.assignment.userCodeLabel',{code:user.userCode})}</span>
            {user.email && <span dir="ltr" className="text-muted-foreground block truncate text-start text-xs">{user.email}</span>}
          </span>{value.includes(user.userId) && <Check className="size-4 shrink-0" />}
        </button>)}
        {isLoading && !available.length && <p className="text-muted-foreground p-2 text-xs">{t('common.loading')}</p>}
        {!isLoading && !isError && !available.length && <p className="text-muted-foreground p-2 text-xs">{t('tasks.assignment.noUsers')}</p>}
        {isError && <p className="text-destructive p-2 text-xs">{t('tasks.assignment.searchError')}</p>}
        {meetingId === null && general.isFetchingNextPage &&
          <div className="text-muted-foreground flex items-center justify-center gap-2 px-3 py-3 text-xs" role="status">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" /> {t('common.loading')}
          </div>}
      </div>
      <Button type="button" className="w-full" size="sm" onClick={()=>setOpen(false)}>{t('common.done',{defaultValue:'Done'})}</Button>
    </PopoverContent>
  </Popover>
}




