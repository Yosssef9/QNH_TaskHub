import { useMemo, useState } from 'react'
import { Activity, CalendarDays, CheckCircle2, CirclePlus, FileText, MessageSquareText, UsersRound, ListChecks, CircleDot } from 'lucide-react'
import { SearchInput } from '@/components/shared/SearchInput'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useTimeFormatPreference } from '@/features/preferences/hooks/use-time-format'
import { formatDateTime, formatRiyadhDateInput } from '@/lib/date-time'

import { TASK_STATUSES, TASK_PRIORITIES } from '../types/task.types'
import type { Subtask, TaskActivity } from '../types/task.types'

import { taskActivityDetails, taskActivityLabel, activityChanges, activityFieldLabel } from './task-activity-details'

/** Keep each person's name, user code and email together in both RTL and LTR. */
function ActivityPerson({ label, name, code, email }: {
  label: string
  name: string
  code: string | null
  email: string | null
}) {
  return <div className="min-w-0 space-y-1">
    <p className="text-muted-foreground text-xs font-medium">{label}</p>
    <div className="min-w-0 space-y-1">
      <p className="min-w-0 text-sm">
        <span dir="ltr" className="inline-flex max-w-full flex-wrap items-baseline gap-x-1.5 gap-y-0.5 align-baseline [unicode-bidi:isolate]">
          <bdi dir="auto" className="min-w-0 break-words font-medium">{name}</bdi>
          {code && <>
            <span aria-hidden="true" className="text-muted-foreground">-</span>
            <bdi dir="ltr" className="text-muted-foreground text-xs tabular-nums">{code}</bdi>
          </>}
        </span>
      </p>
      {email && <p className="min-w-0 text-xs text-muted-foreground">
        <bdi dir="ltr" className="inline-block max-w-full break-all [unicode-bidi:isolate]">{email}</bdi>
      </p>}
    </div>
  </div>
}

export function TaskActivityTimeline({ activity, subtasks }: {
  activity: TaskActivity[]
  subtasks: Subtask[]
}) {
  const { t, i18n } = useTranslation()
  const timeFormat = useTimeFormatPreference()

  const [search,setSearch]=useState('')
  const [type,setType]=useState('ALL')
  const types=useMemo(()=>[...new Set(activity.map(item=>item.activityType))].sort(),[activity])
  const groups=useMemo(()=>{
    const dates=new Map<string,TaskActivity[]>()
    const sorted=[...activity].sort((a,b)=>Date.parse(b.createdAtUtc)-Date.parse(a.createdAtUtc)||b.id-a.id)
    const q=search.trim().toLocaleLowerCase(i18n.language)
    for(const item of sorted){
      if(type!=='ALL'&&types.includes(type)&&item.activityType!==type)continue
      const detail=taskActivityDetails(item,subtasks)
      const haystack=[taskActivityLabel(t,item.activityType,detail.assigneeName),detail.actorName,detail.assigneeName,detail.subtaskTitle,detail.fileName,detail.from,detail.to].filter(Boolean).join(' ').toLocaleLowerCase(i18n.language)
      if(q&&!haystack.includes(q))continue
      const date=formatRiyadhDateInput(item.createdAtUtc)
      const rows=dates.get(date)??[]
      rows.push(item); dates.set(date,rows)
    }
    return [...dates]
  },[activity,subtasks,search,type,types,t,i18n.language])
  function auditValue(value:string|null, field?:string){
    if(value===null)return t('tasks.details.notSet')
    if(field==='status'&&TASK_STATUSES.some(status=>status===value))return t('tasks.statuses.'+value)
    if(field==='priority'&&TASK_PRIORITIES.some(priority=>priority===value))return t('tasks.priorities.'+value)
    return value
  }
  function activityIcon(code:string){
    if(code==='CREATED')return {Icon:CirclePlus,tone:'text-emerald-600 dark:text-emerald-300 bg-emerald-500/10'}
    if(code.includes('COMPLETED'))return {Icon:CheckCircle2,tone:'text-emerald-600 dark:text-emerald-300 bg-emerald-500/10'}
    if(code.includes('ASSIGN')||code.includes('PROXY'))return {Icon:UsersRound,tone:'text-sky-600 dark:text-sky-300 bg-sky-500/10'}
    if(code.includes('FILE')||code.includes('ATTACHMENT'))return {Icon:FileText,tone:'text-muted-foreground bg-muted'}
    if(code.includes('NOTE')||code.includes('SUMMARY'))return {Icon:MessageSquareText,tone:'text-primary bg-primary/10'}
    if(code.includes('DUE')||code.includes('FINISH'))return {Icon:CalendarDays,tone:'text-amber-600 dark:text-amber-300 bg-amber-500/10'}
    if(code.includes('SUBTASK'))return {Icon:ListChecks,tone:'text-primary bg-primary/10'}
    if(code.includes('STATUS'))return {Icon:CircleDot,tone:'text-primary bg-primary/10'}
    return {Icon:Activity,tone:'text-muted-foreground bg-muted'}
  }
  return <Card className="shadow-none">
    <CardHeader className="flex-row items-center justify-between gap-3 p-3 sm:p-4">
      <CardTitle className="text-sm">{t('tasks.details.activity')}</CardTitle>
      <span className="text-muted-foreground text-xs tabular-nums">{activity.length}</span>
    </CardHeader>
    <CardContent className="px-3 pb-3 sm:px-4 sm:pb-4">
      {activity.length>0 && <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,16rem)]">
        <SearchInput value={search} onChange={setSearch} placeholder={t('tasks.workspace.searchActivity')} ariaLabel={t('tasks.workspace.searchActivity')}/>
        <Select value={types.includes(type)?type:'ALL'} onValueChange={setType}>
          <SelectTrigger aria-label={t('management.feedType')}><SelectValue/></SelectTrigger>
          <SelectContent><SelectItem value="ALL">{t('management.allActivity')}</SelectItem>{types.map(code=><SelectItem key={code} value={code}>{taskActivityLabel(t,code,null)}</SelectItem>)}</SelectContent>
        </Select>
      </div>}
      {groups.length ? <div className="space-y-4">{groups.map(([date,items])=><section key={date}>
        <h3 className="mb-2 border-b pb-2 text-xs font-semibold text-muted-foreground">{new Intl.DateTimeFormat(i18n.language,{dateStyle:'long',timeZone:'Asia/Riyadh',calendar:'gregory'}).format(new Date(date+'T12:00:00+03:00'))}</h3>
        <ol>
        {items.map(item => {
          const detail = taskActivityDetails(item, subtasks)
          const changes = activityChanges(item.eventData)
          const {Icon,tone}=activityIcon(item.activityType)
          return <li key={item.id} className="flex gap-2.5 py-2.5 text-sm border-b border-border/50 last:border-0">
            <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="size-4"/></span>
            <div className="min-w-0 flex-1 space-y-1 text-start">
              <div className="min-w-0 space-y-1">
                <p className="break-words font-semibold">{taskActivityLabel(t,item.activityType,detail.assigneeName)}</p>
                {item.activityType==='STATUS_CHANGED' && typeof item.eventData?.proxyOfName==='string' ?
                  <p className="text-muted-foreground text-xs">{t('tasks.proxy.completedByProxy', {
                    actor:item.actorName,principal:item.eventData.proxyOfName,
                  })}</p>:null}
                {detail.subtaskTitle && <p className="break-words text-xs font-medium">{t('tasks.details.activitySubtask', {name:detail.subtaskTitle})}</p>}
                {detail.fileName && <p className="text-muted-foreground break-all text-xs">{t('tasks.details.activityFile',{name:detail.fileName})}</p>}
                {detail.from && detail.to && <p className="text-muted-foreground text-xs">
                  <bdi dir="auto" className="break-words">{auditValue(detail.from,item.activityType.includes('STATUS')?'status':undefined)}</bdi> <span aria-hidden="true">→</span> <bdi dir="auto" className="break-words">{auditValue(detail.to,item.activityType.includes('STATUS')?'status':undefined)}</bdi>
                </p>}
                {changes.length > 0 && <ul className="space-y-1 rounded-md border border-border/60 bg-muted/20 p-2 text-xs">
                  {changes.map((change) => <li key={change.field} className="min-w-0 break-words">
                    <span className="font-semibold">{activityFieldLabel(t,change.field)}:</span>{' '}
                    <bdi dir="auto">{auditValue(change.from,change.field)}</bdi>{' '}
                    <span aria-hidden="true">→</span>{' '}
                    <bdi dir="auto">{auditValue(change.to,change.field)}</bdi>
                  </li>)}
                </ul>}
                {detail.oldTitle && detail.newTitle && detail.oldTitle !== detail.newTitle && <p className="text-muted-foreground text-xs">
                  <bdi dir="auto" className="break-words">{detail.oldTitle}</bdi> <span aria-hidden="true">→</span> <bdi dir="auto" className="break-words">{detail.newTitle}</bdi>
                </p>}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <bdi className="font-medium text-foreground/80">{detail.actorName}</bdi>
                <time dateTime={item.createdAtUtc}>{formatDateTime(item.createdAtUtc, i18n.language, timeFormat)}</time>
              </div>
              <details className="text-xs text-muted-foreground">
                <summary className="w-fit cursor-pointer rounded-sm py-1 font-medium hover:text-primary focus-visible:ring-2">{t('tasks.workspace.auditDetails')}</summary>
                <div className="grid gap-2 rounded-md bg-muted/30 p-2 sm:grid-cols-2">
                  {detail.assigneeName && <ActivityPerson label={t('tasks.details.activityAffectedUser')} name={detail.assigneeName} code={detail.assigneeCode} email={detail.assigneeEmail}/>}
                  <ActivityPerson label={t('tasks.details.activityActor')} name={detail.actorName} code={detail.actorCode} email={detail.actorEmail}/>
                </div>
              </details>
            </div>
          </li>
        })}
      </ol></section>)}</div> : <p className="text-muted-foreground py-4 text-sm">{t(activity.length?'tasks.workspace.noMatchingActivity':'tasks.details.noActivity')}</p>}
    </CardContent>
  </Card>
}



