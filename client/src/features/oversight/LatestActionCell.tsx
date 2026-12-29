import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { useTaskDetails } from '@/features/tasks/hooks/use-tasks'
import { taskActivityLabel } from '@/features/tasks/components/task-activity-details'
import { LoadingState } from '@/components/shared/LoadingState'
import { ErrorState } from '@/components/shared/ErrorState'
import { cn } from '@/lib/cn'
import { activityVisuals } from './activity-visuals'
import { ActivityPopoverDetails, category } from './ActivityPopoverDetails'
import type { ManagementTask } from './oversight.api'

export function LatestActionCell({task}:{task:ManagementTask}) {
  const {t}=useTranslation()
  const [open,setOpen]=useState(false)
  const query=useTaskDetails(open?task.id:null)
  if(!task.latestAction)return <span className="text-muted-foreground">—</span>
  const visual=activityVisuals[category(task.latestAction)],Icon=visual.icon
  const label=taskActivityLabel(t,task.latestAction,task.latestAssignee)
  // Only show details returned by the existing permission-filtered task endpoint.
  const latest=query.data?.activity.slice().sort((a,b)=>Date.parse(b.createdAtUtc)-Date.parse(a.createdAtUtc)||b.id-a.id)[0]
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><button type="button" onClick={e=>e.stopPropagation()} className="flex w-full min-w-0 items-start gap-1.5 rounded-md p-1 text-start hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring">
      <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0',visual.tone)}/><span className="line-clamp-3 min-w-0 flex-1 font-medium leading-4 [overflow-wrap:anywhere]">{label}</span><ChevronDown aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-muted-foreground"/>
    </button></PopoverTrigger>
    <PopoverContent align="start" collisionPadding={12} className="w-[23rem] max-w-[calc(100vw-24px)] max-h-[min(65vh,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain rounded-xl p-0 text-sm" onClick={e=>e.stopPropagation()}>
      {query.isPending?<div className="p-4"><LoadingState/></div>:query.isError?<div className="p-4"><ErrorState onRetry={()=>void query.refetch()}/></div>:latest&&query.data?<ActivityPopoverDetails activity={latest} subtasks={query.data.subtasks}/>:<div className="p-4 text-muted-foreground">{t('tasks.details.noActivity')}</div>}
    </PopoverContent>
  </Popover>
}
