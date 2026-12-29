import { useTranslation } from 'react-i18next'
import { ArrowRight, CalendarDays, Clock, FileText, FileImage, FileSpreadsheet, File, Folder, ListChecks, UserRound } from 'lucide-react'
import { useTimeFormatPreference } from '@/features/preferences/hooks/use-time-format'
import { formatDateTime } from '@/lib/date-time'
import { cn } from '@/lib/cn'
import { taskActivityDetails, taskActivityLabel, activityChanges, activityFieldLabel } from '@/features/tasks/components/task-activity-details'
import { TASK_STATUSES, TASK_PRIORITIES, type TaskActivity, type Subtask } from '@/features/tasks/types/task.types'
import { TaskStatusIndicator } from '@/features/tasks/components/TaskStatusIndicator'
import { TaskPriorityIndicator } from '@/features/tasks/components/TaskSelectIndicators'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { parseDateOnly } from '@/lib/date-only'
import { activityVisuals } from './activity-visuals'
import type { ActivityCategory } from './oversight.api'

export function category(code:string):ActivityCategory {
  if(code==='CREATED')return 'CREATED'
  if(code.includes('NOTE')||code.includes('SUMMARY'))return 'WORK'
  if(code.includes('FILE')||code.includes('ATTACHMENT'))return 'FILES'
  if(code.includes('ASSIGNED')||code==='COLLAB_ENABLED')return 'ASSIGNED'
  if(code.includes('REMOVED'))return 'REMOVED'
  if(code.includes('STATUS'))return 'STATUS'
  if(code.includes('COMPLETED'))return 'COMPLETED'
  if(code.includes('REOPENED'))return 'REOPENED'
  if(code.includes('DUE')||code.includes('FINISH'))return 'DATES'
  if(code.includes('SUBTASK'))return 'SUBTASK'
  return 'OTHER'
}

function fileIcon(name:string) {
  const extension=name.split('.').at(-1)?.toLowerCase()??''
  if(['png','jpg','jpeg','gif','webp','bmp'].includes(extension))return FileImage
  if(['xls','xlsx','csv'].includes(extension))return FileSpreadsheet
  if(['pdf','doc','docx','txt'].includes(extension))return FileText
  return File
}

/** Presentation only: accepts an already-authorized activity, never fetches data. */
export function ActivityPopoverDetails({activity,subtasks}:{activity:TaskActivity;subtasks:Pick<Subtask,'id'|'title'>[]}) {
  const {t,i18n}=useTranslation()
  const timeFormat=useTimeFormatPreference()
  const detail=taskActivityDetails(activity,subtasks)
  const changes=activityChanges(activity.eventData)
  const visual=activityVisuals[category(activity.activityType)],Icon=visual.icon
  const value=(v:string|null,field?:string)=>{
    if(v===null)return <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">{t('tasks.details.notSet')}</span>
    const status=field==='status'?TASK_STATUSES.find(x=>x===v):undefined
    if(status)return <TaskStatusIndicator status={status} pill/>
    const priority=field==='priority'?TASK_PRIORITIES.find(x=>x===v):undefined
    if(priority)return <TaskPriorityIndicator priority={priority} pill/>
    const dateField=field==='startDate'||field==='dueDate'||field==='expectedFinishDate'
    const date=dateField?parseDateOnly(v):undefined
    const employeeField=field==='assigneeName'||field==='delegateName'||field==='proxyName'
    const folderField=field==='groupName'||field==='groupPath'||field==='listName'
    const ValueIcon=dateField?CalendarDays:folderField?Folder:field==='fileName'?fileIcon(v):undefined
    return <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium">
      {employeeField&&<EmployeeAvatar name={v} className="size-5"/>}
      {ValueIcon&&<ValueIcon aria-hidden="true" className="size-4 shrink-0 text-primary"/>}
      <bdi className="min-w-0 [overflow-wrap:anywhere]">{date?new Intl.DateTimeFormat(i18n.language,{dateStyle:'short',calendar:'gregory',numberingSystem:'latn'}).format(date):v}</bdi>
    </span>
  }
  const transition=(from:string|null,to:string|null,field?:string)=><div className="flex flex-wrap items-center gap-2 text-sm">
    {value(from,field)}
    <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"/>
    {value(to,field)}
  </div>
  const fields=[
    {value:detail.subtaskTitle,icon:ListChecks,label:detail.subtaskTitle?t('tasks.details.activitySubtask',{name:detail.subtaskTitle}):''},
    {value:detail.assigneeName,icon:UserRound,label:detail.assigneeName?t('workDashboard.activityAssignee',{name:detail.assigneeName}):''},
    {value:detail.fileName,icon:detail.fileName?fileIcon(detail.fileName):FileText,label:detail.fileName?t('tasks.details.activityFile',{name:detail.fileName}):''},
  ].filter(x=>x.value)
  const hasTransition=detail.from!==null||detail.to!==null
  const hasTitleChange=Boolean(detail.oldTitle&&detail.newTitle&&detail.oldTitle!==detail.newTitle)
  return <div dir={i18n.dir()} className="text-start">
    <div className="flex items-start gap-3 border-b bg-muted/40 px-4 py-3">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl border border-border/50 bg-background',visual.tone)}><Icon aria-hidden="true" className="size-5"/></span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-medium text-muted-foreground">{t('management.latestAction')}</p>
        <p className="text-sm font-semibold leading-relaxed [overflow-wrap:anywhere]">{taskActivityLabel(t,activity.activityType,detail.assigneeName)}</p>
      </div>
    </div>
    <div className="space-y-3 p-4">
      <div className="flex items-center gap-2.5">
        {detail.actorName&&<EmployeeAvatar name={detail.actorName} className="size-9 text-xs"/>}
        <div className="min-w-0 flex-1 space-y-1">
          {detail.actorName&&<div><p className="text-[11px] text-muted-foreground">{t('tasks.details.activityActor')}</p><bdi className="text-sm font-medium [overflow-wrap:anywhere]">{detail.actorName}</bdi></div>}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock aria-hidden="true" className="size-3.5 shrink-0"/><time dateTime={activity.createdAtUtc}><bdi>{formatDateTime(activity.createdAtUtc,i18n.language,timeFormat)}</bdi></time></div>
        </div>
      </div>
      {(fields.length>0||hasTransition||hasTitleChange||changes.length>0)&&<div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
        {fields.map(({icon:FieldIcon,label},i)=><div key={i} className="flex items-start gap-2 text-sm">{FieldIcon===UserRound&&detail.assigneeName?<EmployeeAvatar name={detail.assigneeName} className="size-5"/>:<FieldIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground"/>}<bdi className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{label}</bdi></div>)}
        {hasTransition&&transition(detail.from,detail.to,activity.activityType.includes('STATUS')?'status':activity.activityType.includes('PRIORITY')?'priority':activity.activityType.includes('DUE')?'dueDate':activity.activityType.includes('FINISH')?'expectedFinishDate':undefined)}
        {hasTitleChange&&transition(detail.oldTitle,detail.newTitle)}
        {changes.map((change,i)=><div key={i} className="space-y-1.5"><p className="text-xs font-medium text-muted-foreground">{activityFieldLabel(t,change.field)}</p>{transition(change.from,change.to,change.field)}</div>)}
      </div>}
    </div>
  </div>
}
