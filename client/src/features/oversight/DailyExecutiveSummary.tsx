import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronDown, FileText, Download, ExternalLink, MessageSquareText, Building2, Clock3, UserRound, CalendarDays, Paperclip, ListChecks, ClipboardList, CheckCircle2, ListTodo, Eye } from 'lucide-react'
import { useState, useId } from 'react'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { useTranslation } from 'react-i18next'
import { EmployeeGroup, type DisplayEmployee } from '@/components/shared/EmployeeGroup'
import { Button } from '@/components/ui/button'
import { LoadingState } from '@/components/shared/LoadingState'
import { ErrorState } from '@/components/shared/ErrorState'
import { CollapseContent } from '@/components/shared/CollapseContent'
import { collaborativeApi } from '@/features/tasks/assignment/collaboration.api'
import { useTaskDetails } from '@/features/tasks/hooks/use-tasks'
import { TaskStatusIndicator } from '@/features/tasks/components/TaskStatusIndicator'
import { TaskPriorityIndicator } from '@/features/tasks/components/TaskSelectIndicators'
import { taskActivityDetails, taskActivityLabel, activityChanges, activityFieldLabel } from '@/features/tasks/components/task-activity-details'
import { AttachmentPreviewDialog } from '@/components/shared/AttachmentPreviewDialog'
import { attachmentPreviewKind } from '@/components/shared/attachment-preview'
import { downloadAttachment, getAttachmentPreview } from '@/features/tasks/api/tasks.api'
import { formatRiyadhDateInput } from '@/lib/date-time'
import { cn } from '@/lib/cn'
import toast from 'react-hot-toast'
import type { TaskActivity } from '@/features/tasks/types/task.types'
import type { ActivityCategory, ManagementTask } from './oversight.api'
import { groupDailyEvents, batchDailyGroups, isSecondaryActivity } from './daily-activity'
import { activityVisuals } from './activity-visuals'

const groupedCategory=(code:string):ActivityCategory=>code.includes('ASSIGNED')?'ASSIGNED':code.includes('REMOVED')?'REMOVED':code.includes('COMPLETED')?'COMPLETED':code.includes('REOPENED')?'REOPENED':code.includes('FILE')||code.includes('ATTACHMENT')?'FILES':code.includes('SUBTASK')?'SUBTASK':code==='COLLAB_ENABLED'?'ASSIGNED':'OTHER'

export function DayEvents({taskId,date}:{taskId:number;date:string}) {
  const {t,i18n}=useTranslation()
  const [preview,setPreview]=useState<{file: Parameters<typeof downloadAttachment>[0]}|{collab: NonNullable<Awaited<ReturnType<typeof collaborativeApi.view>>['files']>[number]}|null>(null)
  const [changesOpen,setChangesOpen]=useState(false)
  const changesId=useId()
  const query=useTaskDetails(taskId)
  const collaboration=useQuery({queryKey:['collaboration',taskId],queryFn:()=>collaborativeApi.view(taskId),enabled:query.data?.collaborationActive===true})
  if(query.isPending)return <LoadingState/>
  if(query.isError)return <ErrorState onRetry={()=>void query.refetch()}/>
  const details=query.data
  const events=details.activity.filter(event=>formatRiyadhDateInput(event.createdAtUtc)===date).slice().sort((a,b)=>Date.parse(b.createdAtUtc)-Date.parse(a.createdAtUtc)||b.id-a.id)
  const sameDay=(value:string|null|undefined)=>Boolean(value&&formatRiyadhDateInput(value)===date)
  const notes=[
    ...details.completionSummaryEntries.filter(n=>sameDay(n.createdAtUtc)||sameDay(n.editedAtUtc)).map(n=>({kind:'summary',key:'summary-'+n.id,body:n.content,author:n.authorName,label:t('management.summaryEntry'),at:sameDay(n.editedAtUtc)?n.editedAtUtc:n.createdAtUtc})),
    ...details.subtasks.flatMap(child=>(child.workNoteEntries??[]).filter(n=>sameDay(n.createdAtUtc)||sameDay(n.editedAtUtc)).map(n=>({kind:'subtask',key:'note-'+n.id,body:n.content,author:n.authorName,label:child.title,at:sameDay(n.editedAtUtc)?n.editedAtUtc:n.createdAtUtc}))),
    ...(collaboration.data?.notes??[]).filter(n=>sameDay(n.createdAtUtc)||sameDay(n.editedAtUtc)).map(n=>({kind:'collab',key:'collab-'+n.id,body:n.note,author:n.authorName??'',label:t('management.workEntry'),at:sameDay(n.editedAtUtc)?n.editedAtUtc:n.createdAtUtc})),
  ].sort((a,b)=>Date.parse(b.at??'')-Date.parse(a.at??''))
  // Associate only explicit links on files already returned by the authorized detail APIs.
  // Keep files uploaded on the selected report date even when their note is not in this report.
  const files=[
    ...details.attachments.filter(f=>sameDay(f.uploadedAtUtc)).map(f=>({
      source:f,open:()=>setPreview({file:f}),key:'original-'+f.id,name:f.originalFileName,uploadedAt:f.uploadedAtUtc,
      noteKey:f.completionSummaryEntryId?'summary-'+f.completionSummaryEntryId:f.subtaskWorkNoteEntryId?'note-'+f.subtaskWorkNoteEntryId:null,
      download:()=>downloadAttachment(f),
    })),
    ...(collaboration.data?.files??[]).filter(f=>sameDay(f.uploadedAtUtc)).map(f=>({
      source:f,open:()=>setPreview({collab:f}),key:'collab-'+f.id,name:f.originalFileName,uploadedAt:f.uploadedAtUtc,
      noteKey:f.workEntryId?'collab-'+f.workEntryId:null,
      download:()=>collaborativeApi.download(f.id,f.originalFileName),
    })),
  ]
  const noteKeys=new Set(notes.map(n=>n.key))
  const otherFiles=files.filter(f=>!f.noteKey||!noteKeys.has(f.noteKey))

  const time=(at:string)=>new Intl.DateTimeFormat(i18n.language,{timeStyle:'short',timeZone:'Asia/Riyadh'}).format(new Date(at))
  const renderFile=(file:typeof files[number])=><div key={file.key} className="inline-flex w-fit max-w-full min-w-0 items-center gap-2 rounded-md border border-border bg-muted/60 px-2 py-1">
    <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><FileText aria-hidden="true" className="size-4"/></span>
    <span className="min-w-0 flex-1"><span className="block text-xs font-medium [overflow-wrap:anywhere]"><bdi dir="auto">{file.name}</bdi></span><time dateTime={file.uploadedAt} className="block text-[11px] tabular-nums text-muted-foreground"><bdi>{time(file.uploadedAt)}</bdi></time></span>
    {attachmentPreviewKind(file.source)!=='unsupported'&&<Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label={t('attachments.previewFile',{name:file.name})} onClick={file.open}><Eye className="size-4"/></Button>}
    <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label={t('attachments.downloadFile',{name:file.name})} onClick={()=>void file.download().catch(()=>toast.error(t('attachments.downloadFailed')))}><Download className="size-4"/></Button>
  </div>
  const status=(value:string,field?:string)=>['TODO','IN_PROGRESS','DONE','CANCELLED'].includes(value)?<TaskStatusIndicator status={value as ManagementTask['status']} pill/>:field==='priority'&&['LOW','MEDIUM','HIGH'].includes(value)?<TaskPriorityIndicator priority={value as ManagementTask['priority']} pill/>:<bdi className="break-words">{value}</bdi>
  const groups=groupDailyEvents(events)
  const batches=batchDailyGroups(groups)
  const renderGroup=(group:TaskActivity[])=>{
    const first=group[0]!, detail=taskActivityDetails(first,details.subtasks)
    const category:ActivityCategory=first.activityType.includes('STATUS')?(detail.to==='DONE'?'COMPLETED':detail.from==='DONE'?'REOPENED':'STATUS'):(first.activityType.includes('FINISH')||first.activityType.includes('DUE')||activityChanges(first.eventData).some(c=>['dueDate','startDate','expectedFinishDate'].includes(c.field)))?'DATES':first.activityType.includes('NOTE')||first.activityType.includes('SUMMARY')?'WORK':first.activityType==='CREATED'?'CREATED':groupedCategory(first.activityType)
    const visual=activityVisuals[category], Icon=visual.icon
    const isAssignment=category==='ASSIGNED'||category==='REMOVED'
    const roster:DisplayEmployee[]=group.flatMap(event=>{
      const d=taskActivityDetails(event,details.subtasks)
      return d.assigneeName?[{id:typeof event.eventData?.assigneeUserId==='number'?event.eventData.assigneeUserId:-event.id,name:d.assigneeName,...(d.assigneeCode?{code:d.assigneeCode}:{})}]:[]
    })
    const distinctRoster=[...new Map(roster.map(e=>[e.id,e])).values()]
    const showRoster=isAssignment&&group.length>1&&roster.length===group.length&&distinctRoster.length===group.length
    const knownDistinct=showRoster&&roster.every(e=>e.id>0)
    const label=knownDistinct&&first.activityType==='COLLAB_ASSIGNED'?t('management.assignedEmployees',{count:roster.length}):group.length>1?t('management.activityGrouped.'+category,{count:group.length}):taskActivityLabel(t,first.activityType,detail.assigneeName)
    const range=time(first.createdAtUtc)+(group.length>1&&time(first.createdAtUtc)!==time(group.at(-1)!.createdAtUtc)?' – '+time(group.at(-1)!.createdAtUtc):'')
    const children=group.map(event=>taskActivityDetails(event,details.subtasks))
    return <li key={first.id} className="relative flex items-start gap-2 py-1.5 before:absolute before:inset-y-0 before:start-[7px] before:w-px before:bg-border/70 last:before:bottom-1/2">
      <Icon aria-hidden="true" className={cn('relative z-10 mt-0.5 size-4 shrink-0 bg-card',visual.tone)}/>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-medium text-foreground" title={range}>{label}</span>
          {showRoster&&<EmployeeGroup employees={distinctRoster}/>}
          {showRoster&&detail.subtaskTitle&&<span className="text-muted-foreground">{detail.subtaskTitle}</span>}
        </div>
        {group.length>1&&!showRoster&&<ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">{group.map((event,i)=>{const d=children[i]!;return <li key={event.id} title={time(event.createdAtUtc)} className="break-words [overflow-wrap:anywhere]">{[d.subtaskTitle,d.assigneeName,d.fileName].filter(Boolean).join(' · ')||taskActivityLabel(t,event.activityType)}</li>})}</ul>}
        {group.length===1&&<>
          {detail.subtaskTitle&&first.activityType!=='CREATED'&&<p className="text-muted-foreground break-words">{detail.subtaskTitle}</p>}
          {detail.assigneeName&&!label.includes(detail.assigneeName)&&<p className="text-muted-foreground break-words">{detail.assigneeName}</p>}
          {(detail.from!==null||detail.to!==null)&&<div className="mt-1 flex flex-wrap items-center gap-1.5">{status(detail.from??t('tasks.details.notSet'))}<ArrowRight className="size-3 shrink-0 text-muted-foreground rtl:rotate-180"/>{status(detail.to??t('tasks.details.notSet'))}</div>}
          {detail.fileName&&<p className="break-all text-muted-foreground">{detail.fileName}</p>}
          {detail.oldTitle&&detail.newTitle&&detail.oldTitle!==detail.newTitle&&<p className="break-words"><bdi>{detail.oldTitle}</bdi> → <bdi>{detail.newTitle}</bdi></p>}
          {activityChanges(first.eventData).map(change=><div key={change.field} className="mt-1 flex flex-wrap items-center gap-1.5"><span className="font-medium text-muted-foreground">{activityFieldLabel(t,change.field)}:</span>{status(change.from??t('tasks.details.notSet'),change.field)}<ArrowRight className="size-3 text-muted-foreground rtl:rotate-180"/>{status(change.to??t('tasks.details.notSet'),change.field)}</div>)}
        </>}
      </div>
    </li>
  }
  return <div className="px-3 pb-3 text-xs">
    <ul className="space-y-3">
    {notes.length>0&&<li className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2 text-primary">
        <h4 className="flex items-center gap-2 text-sm font-semibold"><MessageSquareText aria-hidden="true" className="size-4 text-primary"/>{t('management.workContent')}</h4>
        <span className="text-[11px] text-muted-foreground">{t('management.workContentCurrent')}</span>
      </div>
      <ol className="space-y-1.5">
        {notes.map(n=><li key={n.key} className="flex min-w-0 items-start gap-2.5 rounded-lg bg-card px-3 py-2">
          <EmployeeAvatar name={n.author} className="size-8"/>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <bdi dir="auto" className="min-w-0 font-semibold [overflow-wrap:anywhere]">{n.author||t('management.unknownAuthor')}</bdi>
              {n.at&&<time dateTime={n.at} className="shrink-0 text-[11px] tabular-nums text-muted-foreground"><bdi>{time(n.at)}</bdi></time>}
            </div>
            <span className={cn('inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium',n.kind==='summary'?'bg-success/12 text-success-foreground':n.kind==='subtask'?'bg-primary/10 text-primary':'bg-muted text-foreground')}>
              {n.kind==='summary'?<CheckCircle2 className="size-3.5 shrink-0"/>:n.kind==='subtask'?<ListTodo className="size-3.5 shrink-0"/>:<MessageSquareText className="size-3.5 shrink-0"/>}<bdi dir="auto" className="[overflow-wrap:anywhere]">{n.label}</bdi></span>
            <p className="whitespace-pre-wrap text-start text-sm leading-relaxed [overflow-wrap:anywhere]"><bdi dir="auto">{n.body}</bdi></p>
            {files.some(f=>f.noteKey===n.key)&&<div className="flex flex-wrap gap-1.5 pt-1">{files.filter(f=>f.noteKey===n.key).map(renderFile)}</div>}
          </div>
        </li>)}
      </ol>
    </li>}
    {otherFiles.length>0&&<li className="min-w-0 space-y-2 rounded-lg bg-card p-3">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold"><Paperclip aria-hidden="true" className="size-4 text-primary"/>{t('management.filesAdded')}</h4>
      <div className="flex flex-wrap gap-1.5">{otherFiles.map(renderFile)}</div>
    </li>}
    {events.length>0&&<li className="min-w-0 rounded-md bg-card/40 px-2 pb-1 pt-0">
      <h4><button type="button" aria-expanded={changesOpen} aria-controls={changesId} onClick={()=>setChangesOpen(v=>!v)} className="flex w-full items-center gap-2 rounded-md bg-muted/40 px-2 py-2 text-start text-sm font-semibold text-foreground/80 transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <ListChecks aria-hidden="true" className="size-4 shrink-0 text-muted-foreground"/>{t('management.dailyChanges')}
        <span className="text-xs font-normal tabular-nums text-muted-foreground">({new Intl.NumberFormat(i18n.language).format(events.length)})</span>
        <ChevronDown aria-hidden="true" className={cn('ms-auto size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',!changesOpen&&'-rotate-90 rtl:rotate-90')}/>
      </button></h4>
      <CollapseContent open={changesOpen} id={changesId}>
      <ol className="divide-y divide-border/60 px-2">
    {batches.map(batch=>{
      const first=batch[0]![0]!,last=batch.at(-1)!.at(-1)!
      const actor=taskActivityDetails(first,details.subtasks).actorName
      const primary=batch.filter(group=>!isSecondaryActivity(group[0]!))
      const secondary=batch.filter(group=>isSecondaryActivity(group[0]!))
      return <li key={first.id} className="py-1.5">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <span className="flex min-w-0 items-center gap-2"><EmployeeAvatar name={actor} className="size-6"/><bdi dir="auto" className="font-medium [overflow-wrap:anywhere]">{actor}</bdi></span>
          <bdi className="shrink-0 tabular-nums">{time(first.createdAtUtc)}{time(first.createdAtUtc)!==time(last.createdAtUtc)?' – '+time(last.createdAtUtc):''}</bdi>
        </div>
        <ul>{primary.map(renderGroup)}</ul>
        {secondary.length>0&&<SecondaryEvents count={secondary.reduce((n,g)=>n+g.length,0)}>{secondary.map(renderGroup)}</SecondaryEvents>}
      </li>
    })}
      </ol>
      </CollapseContent>
    </li>}
    {collaboration.isError&&<li className="text-xs text-destructive">{t('management.collaborationError')}</li>}
    {!events.length&&!notes.length&&!files.length&&<li className="text-xs text-muted-foreground">{t('management.noUpdates')}</li>}
    </ul>
    <AttachmentPreviewDialog attachment={preview&&'file' in preview?preview.file:null} onOpenChange={open=>{if(!open)setPreview(null)}} getPreview={getAttachmentPreview} download={downloadAttachment}/>
    <AttachmentPreviewDialog attachment={preview&&'collab' in preview?preview.collab:null} onOpenChange={open=>{if(!open)setPreview(null)}} getPreview={collaborativeApi.preview} download={file=>collaborativeApi.download(file.id,file.originalFileName)}/>
  </div>
}

function SecondaryEvents({count,children}:{count:number;children:React.ReactNode}) {
  const {t}=useTranslation()
  const [open,setOpen]=useState(false)
  return <div className="mt-1">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="inline-flex items-center gap-1 rounded px-1 py-1 text-[11px] text-muted-foreground hover:bg-muted transition-colors">
      <ChevronDown className={cn('size-3 transition-transform motion-reduce:transition-none',!open&&'-rotate-90 rtl:rotate-90')}/>{t('management.secondaryUpdates',{count})}
    </button>
    <CollapseContent open={open}><ul>{children}</ul></CollapseContent>
  </div>
}

export function DailyTaskCard({task,date,departments,owner,onOpen,expanded,onToggle}:{task:ManagementTask;date:string;departments:string;owner:React.ReactNode;onOpen:()=>void;expanded:boolean;onToggle:()=>void}) {
  const {t,i18n}=useTranslation()
  const [visited,setVisited]=useState(false)
  const contentId=useId()
  const time=task.dayLatest?new Intl.DateTimeFormat(i18n.language,{timeStyle:'short',timeZone:'Asia/Riyadh'}).format(new Date(task.dayLatest)):'—'
  const due=task.dueDate?new Intl.DateTimeFormat(i18n.language,{dateStyle:'medium',timeZone:'Asia/Riyadh',calendar:'gregory'}).format(new Date(task.dueDate+'T12:00:00+03:00')):null
  const important:ActivityCategory[]=['COMPLETED','REOPENED','STATUS','ASSIGNED','REMOVED','DATES','WORK','SUBTASK','FILES','CREATED']
  const highlights=important.flatMap(category=>(task.dayHighlights??[]).filter(h=>h.category===category&&h.count>0))
  const preview=highlights.slice(0,2).map(h=>t('management.activityHighlights.'+h.category,{count:h.count})).join(' · ')
  const more=highlights.length>2?t('management.moreActivityTypes',{count:highlights.length-2}):''
  const summary=[preview,more].filter(Boolean).join(' · ')||t('management.recordedUpdates',{count:task.eventCount})
  return <article className={cn('min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm transition-colors motion-reduce:transition-none',expanded?'border-primary/60 ring-1 ring-primary/15':'border-border')}>
    <div className={cn('flex items-start transition-colors motion-reduce:transition-none',expanded?'bg-primary/10':'hover:bg-muted/40')}>
      <button type="button" aria-expanded={expanded} aria-controls={contentId} aria-label={t('management.expandUpdates',{title:task.title})} aria-description={summary} onClick={()=>{setVisited(true);onToggle()}} className="min-w-0 flex-1 px-3 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset">
        <span className="flex min-w-0 items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><ClipboardList className="size-4" aria-hidden="true"/></span>
          <ChevronDown aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',!expanded&&'-rotate-90 rtl:rotate-90')}/>
          <span className="min-w-0 flex-1 text-start text-sm font-bold leading-snug [overflow-wrap:anywhere]" title={task.title}><bdi dir="auto">{task.title}</bdi></span>
          <TaskStatusIndicator status={task.status} pill className="!gap-1 !px-1.5 !py-0.5 !text-[11px] shrink-0"/>
        </span>
        <span className="ms-10 mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Clock3 aria-hidden="true" className="size-3 shrink-0"/><bdi className="tabular-nums">{time}</bdi></span>
          <span className="inline-flex min-w-0 items-center gap-1"><Building2 aria-hidden="true" className="size-3 shrink-0"/><bdi dir="auto" className="[overflow-wrap:anywhere]">{departments}</bdi></span>
          <span className="inline-flex min-w-0 items-center gap-1"><UserRound aria-hidden="true" className="size-3 shrink-0"/><bdi dir="auto" className="[overflow-wrap:anywhere]">{owner}</bdi></span>
        </span>
        <span className="ms-10 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-foreground/80" title={summary}>
          {highlights.slice(0,2).map(highlight=>{const visual=activityVisuals[highlight.category],Icon=visual.icon;return <span key={highlight.category} className="inline-flex items-center gap-1"><Icon aria-hidden="true" className={cn('size-3.5 shrink-0',visual.tone)}/>{t('management.activityHighlights.'+highlight.category,{count:highlight.count})}</span>})}
          {more&&<span className="text-muted-foreground">{more}</span>}
          {!highlights.length&&<span>{summary}</span>}
        </span>
      </button>
      <Button size="icon" variant="ghost" className="me-2 mt-2.5 size-8 shrink-0 border border-border bg-card text-muted-foreground hover:bg-primary/10 hover:text-primary" aria-label={t('management.openTask')} title={t('management.openTask')} onClick={onOpen}><ExternalLink className="size-3.5"/></Button>
    </div>
    <CollapseContent open={expanded} id={contentId}>{(visited||expanded)&&<div className="border-t border-primary/25 bg-muted/45 pt-3">
      {due&&<p className="mb-2 flex items-center gap-1.5 px-3 text-xs text-muted-foreground"><CalendarDays aria-hidden="true" className="size-3.5"/>{t('oversight.due')}: <bdi>{due}</bdi></p>}
      <DayEvents key={`${task.id}:${date}`} taskId={task.id} date={date}/>
    </div>}</CollapseContent>
  </article>
}
