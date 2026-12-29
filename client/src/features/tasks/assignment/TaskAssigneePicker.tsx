import { Check, ChevronsUpDown, Loader2, Search, UserRound, X } from 'lucide-react'
import { useMemo, useState, type UIEvent } from 'react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useMeetingActionItemAssignees } from '@/features/meetings/action-items/use-meeting-action-items'

import type { EligibleTaskUser } from './general-assignment.api'
import { matchesTaskAssigneeSearch } from './task-assignee-search'
import { useTaskAssignmentPermission } from './use-task-assignment-permission'
import { useInfiniteEligibleTaskUsers, useEligibleTaskUser } from './use-general-assignment'

type DisplayUser = Pick<EligibleTaskUser, 'userId' | 'userName' | 'userCode' | 'email'>

/** Shared task assignee picker. Eligibility remains enforced by each existing API. */
export function TaskAssigneePicker({
  value,
  onChange,
  disabled = false,
  inherit = false,
  meetingId = null,
  allowClear = true,
  isProxy = false,
  excludedUserIds = [],
  compact = false,
}: {
  value: number | null
  onChange: (value: number | null) => void
  disabled?: boolean
  inherit?: boolean
  meetingId?: number | null
  allowClear?: boolean
  isProxy?: boolean
  excludedUserIds?: number[]
  compact?: boolean
}) {
  const { t } = useTranslation()
  const {canAssignOthers, currentUserId} = useTaskAssignmentPermission()
  const limited = meetingId === null && !isProxy && !canAssignOthers;
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedUser, setSelectedUser] = useState<DisplayUser | null>(null)
  const isMeeting = meetingId !== null
  const generalQuery = useInfiniteEligibleTaskUsers(search, open && !isMeeting)
  const meetingQuery = useMeetingActionItemAssignees(meetingId, open && isMeeting)
  const generalUsers = useMemo(() => generalQuery.data?.pages.flatMap(page => page.items) ?? [], [generalQuery.data])
  const available: DisplayUser[] = (isMeeting
    ? (meetingQuery.data ?? []).filter(
        (user) => user.eligible && matchesTaskAssigneeSearch(user, search),
      )
    : generalUsers).filter((user) => !excludedUserIds.includes(user.userId) && matchesTaskAssigneeSearch(user,search))
  function handleScroll(event: UIEvent<HTMLDivElement>) {
    if (isMeeting) return
    const element = event.currentTarget
    const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 64
    if (nearBottom && generalQuery.hasNextPage && !generalQuery.isFetching) {
      void generalQuery.fetchNextPage()
    }
  }
  const byId = useEligibleTaskUser(value)
  const selected = (selectedUser?.userId === value ? selectedUser : null)
    ?? available.find((user) => user.userId === value)
    ?? (byId.data?.userId === value ? byId.data : null)
  const isLoading = isMeeting ? meetingQuery.isLoading : generalQuery.isPending
  const isError = isMeeting ? meetingQuery.isError : generalQuery.isError

  function attemptChange(next: number | null) {
    if (limited && ((next !== null && next !== currentUserId) ||
      (value !== null && value !== currentUserId))) {
      toast.error(t('tasks.assignment.permissionRequired'))
      return
    }
    onChange(next)
  }
  const noSelectionLabel = t(inherit ? 'tasks.assignment.inherit' : 'tasks.assignment.unassigned')

  return (
    <Popover open={open} onOpenChange={(nextOpen) => {
      setOpen(nextOpen)
      if (nextOpen) setSearch('')
    }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled}
          className={compact?"h-9 w-full min-w-0 justify-between gap-2 px-2 font-normal":"h-auto min-h-10 w-full min-w-0 justify-between gap-2 py-2 font-normal"}
          aria-label={t('tasks.assignment.assignTo')}>
          <span className="flex min-w-0 items-center gap-2 text-start">
            <UserRound className="size-4 shrink-0" />
            {value === null ? <span className="truncate">{noSelectionLabel}</span> : (
              <span className="flex min-w-0 flex-col text-start leading-tight">
                <span className="truncate">{selected?.userName ?? t('tasks.assignment.userCode', { code: value })}</span>
                {selected ? (
                  <span className="text-muted-foreground max-w-full truncate text-xs">
                    {t('tasks.assignment.userCodeLabel', { code: selected.userCode })}
                    {selected.email && !compact ? <span dir="ltr" className="ms-1 inline-block"> · {selected.email}</span> : null}
                  </span>
                ) : null}
              </span>
            )}
          </span>
          <ChevronsUpDown className="text-muted-foreground size-4 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(27rem,calc(100vw-2rem))] space-y-2 rounded-xl p-2 shadow-xl">
        {limited && <p className="text-destructive px-2 text-xs" role="note">{t('tasks.assignment.permissionRequired')}</p>}
        <div className="relative">
          <Search className="text-muted-foreground absolute top-2.5 start-2.5 size-4" />
          <Input autoFocus value={search} onChange={(event) => setSearch(event.target.value)}
            className="ps-8" placeholder={t('tasks.assignment.searchUsers')}
            aria-label={t('tasks.assignment.searchUsers')} />
        </div>
        <div className="min-h-24 max-h-64 space-y-0.5 overflow-y-auto overscroll-contain" role="listbox" aria-label={t('tasks.assignment.assignTo')}
          aria-busy={isLoading || (!isMeeting && generalQuery.isFetchingNextPage)} onScroll={handleScroll}>
          {allowClear && !search.trim() ? (
            <button type="button" role="option" aria-selected={value === null}
              className="hover:bg-muted focus-visible:bg-muted flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-start text-sm"
              onClick={() => { attemptChange(null); setSelectedUser(null); setOpen(false) }}>
              <span className="flex items-center gap-2"><X className="size-4" /> {noSelectionLabel}</span>
              {value === null ? <Check className="size-4" /> : null}
            </button>
          ) : null}
          {available.map((user) => (
            <button type="button" key={user.userId} role="option" aria-selected={value === user.userId}
              className="hover:bg-muted focus-visible:bg-muted flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-start text-sm"
              onClick={() => { attemptChange(user.userId); setSelectedUser(user); setOpen(false) }}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{user.userName}</span>
                <span className="text-muted-foreground block truncate text-[11px] leading-4">
                  {t('tasks.assignment.userCodeLabel', { code: user.userCode })}
                </span>
                {user.email ? (
                  <span dir="ltr" className="text-muted-foreground block truncate text-start text-xs">{user.email}</span>
                ) : null}
              </span>
              {value === user.userId ? <Check className="size-4 shrink-0" /> : null}
            </button>
          ))}
          {isLoading ? <p className="text-muted-foreground p-2 text-xs">{t('common.loading')}</p> : null}
          {!isLoading && !isError && !available.length ? (
            <p className="text-muted-foreground p-2 text-xs">{t('tasks.assignment.noUsers')}</p>
          ) : null}
          {isError ? <p className="text-destructive p-2 text-xs">{t('tasks.assignment.searchError')}</p> : null}
          {!isMeeting && generalQuery.isFetchingNextPage ? (
            <div className="text-muted-foreground flex items-center justify-center gap-2 px-3 py-3 text-xs" role="status">
              <Loader2 aria-hidden="true" className="size-4 animate-spin" /> {t('common.loading')}
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}




