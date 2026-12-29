import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, LoaderCircle, AlertTriangle, CalendarClock, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock3, Eye, Pencil, PieChart, ListChecks, Building2, RotateCcw, UsersRound, UserRound, Filter, X, Layers3, ShieldCheck, SlidersHorizontal, CalendarRange, FolderTree, List, GripVertical, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/shared/SearchInput'
import { SearchableMultiSelect } from '@/components/shared/SearchableMultiSelect'
import { LoadingState } from '@/components/shared/LoadingState'
import { ErrorState } from '@/components/shared/ErrorState'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TaskDetailsDrawer } from '@/features/tasks/components/TaskDetailsDrawer'
import { TaskStatusIndicator } from '@/features/tasks/components/TaskStatusIndicator'
import { TaskPriorityIndicator, TaskDueIndicator } from '@/features/tasks/components/TaskSelectIndicators'
import { LatestActionCell } from './LatestActionCell'
import { formatRiyadhDateInput } from '@/lib/date-time'
import { cn } from '@/lib/cn'
import { getManagementDashboard, type OversightScope, type ManagementFilters, type ManagementMetric, type ManagementTask, type ManagementDepartment, type ManagementBreakdown, type Attention, type ManagementSort, type ActivityCategory } from './oversight.api'

import { DatePicker } from '@/components/shared/DatePicker'
import { SortableHeader } from '@/components/shared/SortableHeader'
import { useSortState } from '@/hooks/use-sort-state'
import { EmptyState } from '@/components/shared/EmptyState'
import { TablePagination } from '@/components/shared/TablePagination'
import { SegmentedTabs } from '@/components/shared/SegmentedTabs'
import { YouBadge } from '@/components/shared/YouBadge'
import { CollapseContent } from '@/components/shared/CollapseContent'
import { motion, useReducedMotion } from 'motion/react'
import { AnimatedState } from '@/components/shared/TaskHubMotion'
import { taskGroupPath, locationColor } from './task-location'
import { breakdownSegments } from './breakdown-segments'
import { DailyTaskCard } from './DailyExecutiveSummary'
import { activityVisuals } from './activity-visuals'
import { activityCategories } from './daily-activity'
import { EmployeeGroup } from '@/components/shared/EmployeeGroup'
import { ColumnOrderSettings } from '@/components/shared/ColumnOrder'
import { useColumnOrder, useColumnMovement } from '@/components/shared/column-order'
import { taskSurfaceClick } from '@/components/shared/task-surface'

const statuses = [
  {key:'TODO',count:'todo',color:'bg-slate-400',hex:'#94a3b8'},
  {key:'IN_PROGRESS',count:'inProgress',color:'bg-sky-500',hex:'#0ea5e9'},
  {key:'DONE',count:'done',color:'bg-emerald-500',hex:'#10b981'},
  {key:'CANCELLED',count:'cancelled',color:'bg-slate-600',hex:'#475569'},
] as const
const initialFilters = (groupId:number|null):ManagementFilters => ({
  ...(groupId===null?{}:{groupId}),ownerScope:'ALL',date:formatRiyadhDateInput(Date.now()),metric:'ALL',
  search:'',sort:'UPDATED',attention:'OVERDUE',feedPage:1,attentionPage:1,page:1,
})
function Panel({title,icon,action,children,className}:{title:string;icon:ReactNode;action?:ReactNode;children:ReactNode;className?:string}) {
  return <Card className={cn("min-w-0 gap-0 overflow-hidden py-0",className)}>
    <div className="flex min-h-13 flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
      <h3 className="flex min-w-0 items-center gap-2 text-sm font-bold sm:text-base"><span className="text-primary shrink-0">{icon}</span>{title}</h3>{action}
    </div>{children}
  </Card>
}
function Pager({page,total,size,onChange,busy=false}:{page:number;total:number;size:number;onChange:(page:number)=>void;busy?:boolean}) {
  return <CollapseContent open={total>size}><TablePagination busy={busy} page={page} totalPages={Math.ceil(total/size)} pageSize={size} totalRows={total}
    startRow={Math.min((page-1)*size+1,total)} endRow={Math.min(page*size,total)} pageSizes={[]} onPageChange={onChange} className="px-3 py-2"/></CollapseContent>
}
function Empty({title,description,icon=ClipboardList,action}:{title:string;description:string;icon?:LucideIcon;action?:ReactNode}) {
  return <EmptyState compact title={title} description={description} icon={icon} action={action} className="m-3 border-transparent bg-transparent"/>
}
const selectedClass='border-primary/60 bg-primary/9 ring-1 ring-inset ring-primary/20'
const filterButton='rounded-lg border border-transparent outline-none transition-[background-color,border-color,box-shadow] hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring'
function Breakdown({rows,name,onSelect,selected,search,employeeCodes}:{rows:ManagementBreakdown[];search:string;employeeCodes?:ReadonlyMap<number,string>|undefined;name:(d:ManagementDepartment)=>string;onSelect:(id:number)=>void;selected:number|undefined}) {
  const {t}=useTranslation()
  const query=search.trim().toLowerCase()
  const visibleRows=rows.filter(row=>!query||[name(row),row.nameAr,row.nameEn,employeeCodes?.get(row.id)].some(value=>value?.toLowerCase().includes(query)))
  const reducedMotion=useReducedMotion()

  return <div className="max-h-64 overflow-y-auto overscroll-contain p-2 space-y-1">
    {!rows.length&&<Empty title={t('management.emptyBreakdown')} description={t('management.emptyBreakdownDescription')} icon={Building2}/>}
    {rows.length>0&&!visibleRows.length&&<Empty title={t('management.breakdownNoMatches')} description={t('management.breakdownNoMatchesDescription')} icon={Filter}/>}
    {visibleRows.map(row=><motion.button layout={reducedMotion?false:'position'} initial={reducedMotion?false:{opacity:0}} animate={{opacity:1}} transition={{duration:reducedMotion?0:0.18}} key={row.id} type="button" onClick={()=>onSelect(row.id)} aria-pressed={selected===row.id}
      className={cn(filterButton,'grid w-full grid-cols-[minmax(6rem,1fr)_minmax(4rem,1.5fr)_2.5rem] items-center gap-2 px-2.5 py-2.5 text-start text-xs sm:gap-3',selected===row.id&&selectedClass)}>
      <span className="min-w-0 break-words font-semibold leading-5">{name(row)}</span>
      <span className="flex h-3.5 w-full min-w-0 overflow-hidden rounded-full bg-muted" title={[...statuses.map(s=>`${t('tasks.statuses.'+s.key)}: ${row[s.count]}`),`${t('management.overdue')}: ${row.overdue}`].join(' · ')} aria-label={[...statuses.map(s=>`${t('tasks.statuses.'+s.key)}: ${row[s.count]}`),`${t('management.overdue')}: ${row.overdue}`].join(', ')}>
        {breakdownSegments(row).map(segment=><span key={segment.key} data-segment={segment.key} data-count={segment.count} className={cn(segment.key==='overdue'?'bg-red-500 dark:bg-red-400':statuses.find(s=>s.count===segment.key)?.color,'min-w-0 basis-0 shrink-0 transition-[flex-grow] duration-300 motion-reduce:transition-none')} style={{flexGrow:segment.count}}/>)}
      </span>
      <span className="flex items-center justify-end gap-1 text-end font-bold tabular-nums">{row.total}{selected===row.id&&<Check className="size-3 text-primary" aria-hidden="true"/>}</span>
    </motion.button>)}
  </div>
}
function FilterSelect({label,value,onChange,options}:{label:string;value:string;onChange:(v:string)=>void;options:readonly {value:string;label:ReactNode}[]}) {
  return <Select value={value} onValueChange={onChange}><SelectTrigger className="h-10 w-full min-w-0 max-w-full" aria-label={label}><SelectValue/></SelectTrigger><SelectContent>{options.map(option=><SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select>
}
function Choice({icon:Icon,children,tone='text-primary'}:{icon:LucideIcon;children:ReactNode;tone?:string}) {
  return <span className="inline-flex min-w-0 items-center gap-2"><Icon aria-hidden="true" className={cn('size-4 shrink-0',tone)}/><span className="truncate">{children}</span></span>
}
function FilterField({label,children}:{label:string;children:ReactNode}) {
  return <div className="min-w-0"><div className="mb-1.5 text-xs font-semibold text-muted-foreground">{label}</div>{children}</div>
}
function Permission({permission}:{permission:ManagementTask['permission']}) {
  const {t}=useTranslation()
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap',permission==='EDIT'?'bg-primary/10 text-primary':'bg-muted text-muted-foreground')}>
    {permission==='EDIT'?<Pencil className="size-3.5"/>:<Eye className="size-3.5"/>}{t(permission==='EDIT'?'oversight.edit':'oversight.readOnly')}
  </span>
}
function DateRange({from,to,onFrom,onTo,label,maxDate}:{from?:string|undefined;to?:string|undefined;onFrom:(v:string)=>void;onTo:(v:string)=>void;label:string;maxDate?:string}) {
  const {t}=useTranslation()
  return <div className="grid min-w-0 grid-cols-2 gap-2">
    <DatePicker compact label={label+' · '+t('management.from')} labelPlacement="above" value={from??null} onChange={onFrom} minDate="1900-01-01" maxDate={to||maxDate||'9999-12-30'}/>
    <DatePicker compact label={label+' · '+t('management.to')} labelPlacement="above" value={to??null} onChange={onTo} minDate={from||'1900-01-01'} maxDate={maxDate||'9999-12-30'}/>
  </div>
}
const columns = [
  ['TITLE','oversight.task'],['DEPARTMENT','management.department'],['OWNER','oversight.owner'],['ASSIGNEE','oversight.assignee'],
  ['STATUS','oversight.status'],['PRIORITY','oversight.priority'],['PROGRESS','management.progress'],['DEADLINE','oversight.due'],
  ['UPDATED','oversight.lastUpdate'],['ACTION','management.latestAction'],['PERMISSION','oversight.permission'],
] as const satisfies ReadonlyArray<readonly [ManagementSort,string]>

const orderedColumns=[...columns,['LOCATION','management.taskLocation'] as const] as const
type ColumnId=typeof orderedColumns[number][0]
const defaultOrder=orderedColumns.map(([id])=>id)
export function OversightTasksPanel({scope,actorId,initialGroup=null}:{scope:OversightScope;actorId:number;initialGroup?:number|null}) {
  const {t,i18n}=useTranslation()
  const cache=useQueryClient()
  const defaultGroup=initialGroup??(scope.groups.length===1?scope.groups[0]!.id:null)
  const [filters,setFilters]=useState(()=>initialFilters(defaultGroup))
  const [taskId,setTaskId]=useState<number|null>(null)
  const [expanded,setExpanded]=useState<number|null>(null)
  const [breakdown,setBreakdown]=useState<'department'|'employee'>('department')
  const [breakdownSearch,setBreakdownSearch]=useState('')
  const [advanced,setAdvanced]=useState(false)
  const reduced=useReducedMotion()
  const columnOrder=useColumnOrder<ColumnId>(actorId,'management-monitor',defaultOrder)
  const tableRef=useRef<HTMLTableElement>(null)

  useColumnMovement(tableRef,columnOrder.order)
  const columnLabel=(id:ColumnId)=>t(orderedColumns.find(([column])=>column===id)![1])
  const sort=useSortState<ManagementSort>('UPDATED','desc')
  const effectiveFilters:ManagementFilters={...filters,sort:sort.sortColumn??'UPDATED',sortDirection:sort.sortDirection,sortLanguage:i18n.dir()==='rtl'?'ar':'en'}
  const scopeSignature=JSON.stringify([scope.ownAllowed,scope.canManage,scope.groups.map(g=>[g.id,g.permission,g.members.map(m=>m.userId)])])
  const query=useInfiniteQuery({queryKey:['oversight','tasks','dashboard',actorId,effectiveFilters,scopeSignature],initialPageParam:1,queryFn:async({pageParam})=>({...await getManagementDashboard({...effectiveFilters,page:pageParam}),report:effectiveFilters}),getNextPageParam:(last,pages)=>last.items.length===20&&pages.length*20<last.counts.tableTotal?pages.length+1:undefined,placeholderData:(previous,previousQuery)=>{
    const former=previousQuery?.queryKey[4] as ManagementFilters|undefined
    return previousQuery?.queryKey[3]===actorId&&previousQuery.queryKey[5]===scopeSignature&&former&&former.groupId===filters.groupId&&former.ownerId===filters.ownerId&&former.ownerScope===filters.ownerScope?previous:undefined
  },refetchInterval:30000,staleTime:0})
  const data=useMemo(()=>{
    const first=query.data?.pages[0]
    if(!first)return undefined
    const items=[...new Map(query.data!.pages.flatMap(p=>p.items).map(task=>[task.id,task])).values()]
    return {...first,items}
  },[query.data])
  const report=data?.report??effectiveFilters
  const desktopPageRef=useRef<HTMLDivElement>(null)
  const mobilePageRef=useRef<HTMLDivElement>(null)
  const desktopSentinel=useRef<HTMLDivElement>(null)
  const mobileSentinel=useRef<HTMLDivElement>(null)
  const resultKey=JSON.stringify([actorId,scopeSignature,effectiveFilters])
  useEffect(()=>{
    for(const element of [desktopPageRef.current,mobilePageRef.current])if(element)element.scrollTop=0
  },[resultKey])
  const canLoad=!!query.hasNextPage&&!query.isFetching&&!query.isPlaceholderData&&!query.isFetchNextPageError
  const fetchNext=query.fetchNextPage
  useEffect(()=>{
    if(!canLoad||typeof IntersectionObserver==='undefined')return
    const observers:IntersectionObserver[]=[]
    for(const [root,target] of [[desktopPageRef.current,desktopSentinel.current],[mobilePageRef.current,mobileSentinel.current]]){
      if(!root||!target)continue
      const observer=new IntersectionObserver(entries=>{
        if(root.getClientRects().length&&entries.some(entry=>entry.isIntersecting))void fetchNext({cancelRefetch:false})
      },{root,rootMargin:'0px 0px 160px 0px'})
      observer.observe(target);observers.push(observer)
    }
    return ()=>observers.forEach(observer=>observer.disconnect())
  },[canLoad,fetchNext,resultKey,data?.items.length])
  const loadFooter=(ref:typeof desktopSentinel)=><div ref={ref} className="relative border-t bg-card px-3 py-2 text-center text-xs text-muted-foreground" aria-live="polite">
    {query.isFetchingNextPage?<><div aria-hidden="true" className="space-y-2 py-2 motion-safe:animate-pulse">{[0,1].map(n=><div key={n} className="flex gap-4"><span className="h-5 flex-1 rounded bg-muted"/><span className="h-5 w-1/4 rounded bg-muted"/><span className="h-5 w-1/5 rounded bg-muted"/></div>)}</div><span className="inline-flex items-center gap-2"><LoaderCircle className="size-3.5 motion-safe:animate-spin"/>{t('management.loadingMore')}</span></>:query.isFetchNextPageError?<Button size="sm" variant="outline" onClick={()=>void fetchNext({cancelRefetch:false})}>{t('management.retryMore')}</Button>:!query.hasNextPage&&!query.isPlaceholderData?<span>{t('management.allLoaded')}</span>:<span className="sr-only">{t('management.loadingMore')}</span>}
  </div>
  const groups=useMemo(()=>new Map((data?.taskGroups??[]).map(g=>[g.id,g])),[data?.taskGroups])
  const lists=useMemo(()=>new Map((data?.lists??[]).map(l=>[l.id,l])),[data?.lists])
  const pathFor=(id:number|null)=>taskGroupPath(groups,id)
  const pathLabel=(id:number|null)=>pathFor(id).map(g=>g.name).join(' › ')
  const groupOptions=(data?.taskGroups??[]).filter(g=>filters.listId===undefined||g.listId===filters.listId).map(g=>{
    const path=pathFor(g.id)
    return {value:g.id,label:g.name,description:[lists.get(g.listId)?.name,path.map(n=>n.name).join(' › ')].filter(Boolean).join(' · '),icon:FolderTree,iconColor:locationColor(path),depth:path.length-1}
  }).sort((a,b)=>a.description.localeCompare(b.description,i18n.language))
  const selectedList=filters.listId===undefined?undefined:lists.get(filters.listId)
  function selectList(value:number|null){setFilters(f=>{const next={...f,page:1};delete next.taskGroupId;if(value===null)delete next.listId;else next.listId=value;return next})}
  function selectTaskGroup(value:number|null){setFilters(f=>{const next={...f,page:1};if(value===null)delete next.taskGroupId;else next.taskGroupId=value;return next})}
  const location=(task:ManagementTask)=>{
    const list=lists.get(task.listId),path=pathFor(task.taskGroupId)
    const breadcrumb=path.map(g=>g.name).join(' › ')
    const groupLabel=breadcrumb||t('management.ungrouped')
    return <div className="min-w-0 space-y-1" title={[groupLabel,list?.name].filter(Boolean).join(' · ')}>
      <div className="flex items-start gap-1.5 font-semibold leading-5">
        <FolderTree aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0',!path.length&&'text-muted-foreground')} style={path.length?{color:locationColor(path)}:undefined}/>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{groupLabel}</span>
      </div>
      <div className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
        <List aria-hidden="true" className="size-3 shrink-0"/>
        <span className="min-w-0 truncate">{list?.name??'—'}</span>
      </div>
    </div>
  }
  const openedTask=taskId===null?undefined:[...(data?.items??[]),...(data?.feed??[]),...(data?.attention??[])].find(task=>task.id===taskId)
  const openedLocation=openedTask?[lists.get(openedTask.listId)?.name,...pathFor(openedTask.taskGroupId).map(group=>group.name)].filter((name):name is string=>Boolean(name)):[]
  const counts=!query.isPlaceholderData?data?.counts:undefined
  if(counts&&!query.isFetching){
    const safePage=Math.min(filters.page,Math.max(1,Math.ceil(counts.tableTotal/20)))
    const safeAttention=Math.min(filters.attentionPage,Math.max(1,Math.ceil(counts.attentionTotal/15)))
    const safeFeed=Math.min(filters.feedPage,Math.max(1,Math.ceil(counts.feedTotal/15)))
    if(safePage!==filters.page||safeAttention!==filters.attentionPage||safeFeed!==filters.feedPage)
      setFilters({...filters,page:safePage,attentionPage:safeAttention,feedPage:safeFeed})
  }
  const selectedGroup=scope.groups.find(group=>group.id===filters.groupId)
  const members=[...new Map((selectedGroup?[selectedGroup]:scope.groups).flatMap(group=>group.members).map(member=>[member.userId,member])).values()]
  const [today,setToday]=useState(()=>formatRiyadhDateInput(Date.now()))
  useEffect(()=>{
    const timer=window.setInterval(()=>setToday(formatRiyadhDateInput(Date.now())),60000)
    return ()=>window.clearInterval(timer)
  },[])
  function change(patch:Partial<ManagementFilters>) {setFilters(f=>({...f,page:1,attentionPage:1,feedPage:1,...patch}))}
  function tableChange(patch:Partial<ManagementFilters>) {setFilters(f=>({...f,page:1,...patch}))}
  function page(key:'page'|'attentionPage'|'feedPage',value:number){setExpanded(null);setFilters(f=>({...f,[key]:value}))}
  function optional(key:'groupId'|'ownerId'|'departmentId'|'employeeId',value:number|null){
    setExpanded(null);setFilters(f=>{const next={...f,page:1,feedPage:1,attentionPage:1};if(value===null)delete next[key];else next[key]=value;
      if(key==='groupId'){delete next.listId;delete next.taskGroupId;delete next.ownerId;delete next.departmentId;delete next.employeeId;next.ownerScope='ALL'}
      if(key==='ownerId'){delete next.listId;delete next.taskGroupId;delete next.departmentId;delete next.employeeId;next.ownerScope='ALL'}
      return next})
  }
  function setOwnerScope(v:ManagementFilters['ownerScope']){setFilters(f=>{const next={...f,ownerScope:v,page:1,feedPage:1,attentionPage:1};delete next.listId;delete next.taskGroupId;delete next.ownerId;delete next.departmentId;delete next.employeeId;return next});setExpanded(null)}
  const deptName=(d:ManagementDepartment)=>d.id===0?t('management.unassignedDepartment'):(i18n.dir()==='rtl'?d.nameAr||d.nameEn:d.nameEn||d.nameAr)||String(d.id)
  const departments=(task:ManagementTask)=>task.departments.map(deptName).join(' · ')||t('management.unassignedDepartment')
  const fmt=(value:string|null,time=false)=>value?new Intl.DateTimeFormat(i18n.language.startsWith('ar')?'ar-SA-u-ca-gregory':'en-GB',{...(time?{dateStyle:'short',timeStyle:'short'}:{dateStyle:'medium'}),timeZone:'Asia/Riyadh'}).format(new Date(value.length===10?value+'T12:00:00+03:00':value)):'—'
  const overdueDays=(due:string|null)=>due?Math.max(0,Math.round((Date.parse(today)-Date.parse(due))/86400000)):0
  const action=(task:ManagementTask)=><LatestActionCell task={task}/>
  function metric(value:ManagementMetric){tableChange({metric:filters.metric===value?'ALL':value})}
  function setDate(value:string){if(value&&value>= '1900-01-01'&&value<=today)change({date:value})}
  function moveDate(days:number){const next=new Date(filters.date+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+days);setDate(next.toISOString().slice(0,10))}
  function setRange(key:'dueFrom'|'dueTo'|'updatedFrom'|'updatedTo',value:string) {setFilters(f=>{const next={...f,page:1};if(value)next[key]=value;else delete next[key];return next})}
  function setDeadline(v:NonNullable<ManagementFilters['deadline']>){setFilters(f=>{const next={...f,deadline:v,page:1};if(v!=='CUSTOM'){delete next.dueFrom;delete next.dueTo}return next})}
  function clearAll(){setFilters(initialFilters(defaultGroup));sort.clearSort();setExpanded(null)}
  const kpis=[
    {key:'ALL',label:'total',count:data?.summary.total,Icon:ClipboardList,tone:'text-primary'},
    {key:'UPDATED',label:'updated',count:data?.summary.updated,Icon:Activity,tone:'text-sky-600 dark:text-sky-300'},
    {key:'OVERDUE',label:'overdue',count:data?.summary.overdue,Icon:AlertTriangle,tone:'text-destructive'},
    {key:'TODAY',label:'dueToday',count:data?.summary.today,Icon:CalendarClock,tone:'text-amber-600 dark:text-amber-300'},
    {key:'IN_PROGRESS',label:'inProgress',count:data?.summary.inProgress,Icon:Clock3,tone:'text-sky-600 dark:text-sky-300'},
    {key:'COMPLETED',label:'completed',count:data?.summary.completed,Icon:CheckCircle2,tone:'text-emerald-600 dark:text-emerald-300'},
  ] as const
  const stops=statuses.map((_,i)=> (data?.summary.total?statuses.slice(0,i+1).reduce((sum,status)=>sum+data.summary[status.count],0)/data.summary.total*100:0)+'%')
  const donutStyle={'--management-donut-a':stops[0],'--management-donut-b':stops[1],'--management-donut-c':stops[2],'--management-donut-d':stops[3]} as CSSProperties
  const nameButton=(task:ManagementTask)=><button type="button" className="text-start font-semibold leading-5 [overflow-wrap:anywhere] text-primary hover:underline focus-visible:ring-2 rounded-sm" onClick={()=>setTaskId(task.id)}>{task.title}</button>
  const rowClick=(task:ManagementTask)=>taskSurfaceClick(()=>setTaskId(task.id))
  const owner=(task:ManagementTask)=><><span className="inline-flex flex-wrap items-center gap-1 font-medium leading-5">{task.ownerName}{task.ownerUserId===actorId&&<YouBadge/>}</span>{task.assignedByNames&&task.assignedByNames!==task.ownerName&&<p className="text-muted-foreground mt-1 text-xs">{t('oversight.actualAssigner',{name:task.assignedByNames})}</p>}</>
  const progress=(task:ManagementTask)=>task.subtaskCount?task.completedCount===task.subtaskCount?100:Math.min(99,Math.round(task.completedCount/task.subtaskCount*100)):task.status==='DONE'?100:null
  const progressCell=(task:ManagementTask)=>{const percent=progress(task);return percent===null?'—':<div className="flex items-center gap-2"><span className="h-2 w-14 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary transition-[width]" style={{width:percent+'%'}}/></span><span className="tabular-nums">{percent}%</span></div>}
  const metricLabel=(v:ManagementMetric)=>v==='ALL'?t('tasks.allStatuses'):statuses.some(s=>s.key===v)?t('tasks.statuses.'+v):t('management.'+({UPDATED:'updated',COMPLETED:'completed',OVERDUE:'overdue',TODAY:'dueToday',IN_PROGRESS:'inProgress'} as Record<string,string>)[v])
  const deadlineLabel=(v:string)=>v==='CUSTOM'?t('management.customRange'):t('tasks.dueFilters.'+v)
  const priority=filters.priority??'ALL',deadline=filters.deadline??'ALL',progressFilter=filters.progress??'ALL',type=filters.taskType??'ALL',permission=filters.permission??'ALL'
  const chips:{key:string;label:string;remove:()=>void}[]=[]
  const chip=(key:string,label:string,remove:()=>void)=>chips.push({key,label,remove})
  if(filters.groupId!==undefined&&scope.groups.length>1)chip('group',selectedGroup?.name??t('oversight.groups'),()=>optional('groupId',null))
  if(filters.ownerScope!=='ALL')chip('scope',t(filters.ownerScope==='MINE'?'oversight.myAssignments':'oversight.colleagueAssignments'),()=>setOwnerScope('ALL'))
  if(filters.ownerId!==undefined)chip('owner',members.find(m=>m.userId===filters.ownerId)?.userName??t('oversight.owner'),()=>optional('ownerId',null))
  if(filters.departmentId!==undefined)chip('department',deptName(data?.departments.find(d=>d.id===filters.departmentId)??{id:filters.departmentId,nameAr:null,nameEn:null}),()=>optional('departmentId',null))
  if(filters.employeeId!==undefined)chip('employee',data?.employees.find(e=>e.id===filters.employeeId)?.name??t('management.employee'),()=>optional('employeeId',null))
  if(filters.date!==today)chip('date',fmt(filters.date),()=>setDate(today))
  if(filters.metric!=='ALL')chip('metric',metricLabel(filters.metric),()=>tableChange({metric:'ALL'}))
  if(filters.search)chip('search',filters.search,()=>tableChange({search:''}))
  if(priority!=='ALL')chip('priority',t('tasks.priorities.'+priority),()=>tableChange({priority:'ALL'}))
  if(deadline!=='ALL')chip('deadline',deadlineLabel(deadline)+(deadline==='CUSTOM'&&(filters.dueFrom||filters.dueTo)?' · '+(filters.dueFrom??'—')+' – '+(filters.dueTo??'—'):''),()=>setDeadline('ALL'))
  if(progressFilter!=='ALL')chip('progress',t('management.progressOptions.'+progressFilter),()=>tableChange({progress:'ALL'}))
  if(type!=='ALL')chip('type',t('management.typeOptions.'+type),()=>tableChange({taskType:'ALL'}))
  if(permission!=='ALL')chip('permission',t(permission==='EDIT'?'oversight.edit':'oversight.readOnly'),()=>tableChange({permission:'ALL'}))
  if(filters.listId!==undefined)chip('list',selectedList?.name??t('management.taskList'),()=>selectList(null))
  if(filters.taskGroupId!==undefined)chip('taskGroup',filters.taskGroupId===0?t('management.ungrouped'):pathLabel(filters.taskGroupId)||t('management.taskGroup'),()=>selectTaskGroup(null))
  if(filters.updatedFrom||filters.updatedTo)chip('updated',t('oversight.lastUpdate')+' · '+(filters.updatedFrom??'—')+' – '+(filters.updatedTo??'—'),()=>setFilters(f=>{const next={...f,page:1};delete next.updatedFrom;delete next.updatedTo;return next}))
  const scopeHasFilters=chips.some(c=>['group','scope','owner','department','employee'].includes(c.key))
  const tableHasFilters=chips.some(c=>['metric','search','priority','deadline','progress','type','permission','updated','list','taskGroup'].includes(c.key))
  const advancedCount=chips.filter(c=>['progress','type','permission','updated','list','taskGroup'].includes(c.key)).length
  const Previous=i18n.dir()==='rtl'?ChevronRight:ChevronLeft
  const Next=i18n.dir()==='rtl'?ChevronLeft:ChevronRight
  const dateControls=<div className="flex flex-wrap items-center gap-1.5">
    <Button size="icon" variant="outline" className="size-8" aria-label={t('management.previousDay')} disabled={filters.date<='1900-01-01'} onClick={()=>moveDate(-1)}><Previous className="size-4"/></Button>
    <DatePicker compact required value={filters.date} label={t('management.reportDate')} onChange={setDate} minDate="1900-01-01" maxDate={today} className="w-36"/>
    <Button size="icon" variant="outline" className="size-8" aria-label={t('management.nextDay')} disabled={filters.date>=today} onClick={()=>moveDate(1)}><Next className="size-4"/></Button>
    <Button size="sm" variant="ghost" disabled={filters.date===today} onClick={()=>setDate(today)}>{t('management.today')}</Button>
  </div>
  return <section className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      {scope.groups.length===1?<div className="flex min-w-0 items-center gap-2 text-sm"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><UsersRound className="size-5"/></span><div className="min-w-0"><div className="text-xs text-muted-foreground">{t('oversight.groups')}</div><div className="break-words font-semibold">{scope.groups[0]!.name}</div></div></div>:scope.groups.length>1?<div className="w-64 max-w-full"><FilterSelect label={t('oversight.groups')} value={filters.groupId===undefined?'ALL':String(filters.groupId)} onChange={v=>optional('groupId',v==='ALL'?null:Number(v))} options={[{value:'ALL',label:<Choice icon={UsersRound}>{t('management.allMyGroups')}</Choice>},...scope.groups.map(g=>({value:String(g.id),label:<Choice icon={UsersRound}>{g.name}</Choice>}))]}/></div>:<div/>}
      <SegmentedTabs label={t('oversight.owner')} value={filters.ownerScope} onChange={setOwnerScope} options={(['ALL','MINE','OTHERS'] as const).filter(v=>scope.groups.length||v!=='OTHERS').map(v=>({value:v,label:<Choice icon={v==='MINE'?UserRound:v==='OTHERS'?UsersRound:ClipboardList}>{t(v==='ALL'?'oversight.allTasks':v==='MINE'?'oversight.myAssignments':'oversight.colleagueAssignments')}</Choice>}))}/>
    </div>
    <div className="rounded-xl border bg-card p-3">
      <div className={cn('grid gap-3 sm:grid-cols-2',members.length>1?'lg:grid-cols-3':'lg:grid-cols-2')}>
        {members.length>1&&<FilterField label={t('oversight.owner')}><SearchableMultiSelect icon={UserRound} value={filters.ownerId??null} onChange={v=>optional('ownerId',v===null?null:Number(v))} options={members.map(m=>({value:m.userId,label:m.userName,description:m.userCode,employeeCode:m.userCode}))} placeholder={t('oversight.allManagers')} ariaLabel={t('oversight.owner')}/></FilterField>}
        <FilterField label={t('management.department')}><SearchableMultiSelect icon={Building2} value={filters.departmentId??null} onChange={v=>optional('departmentId',v===null?null:Number(v))} options={(data?.departments??[]).map(d=>({value:d.id,label:deptName(d),icon:Building2}))} placeholder={t('management.allDepartments')} ariaLabel={t('management.department')}/></FilterField>
        <FilterField label={t('management.employee')}><SearchableMultiSelect icon={UsersRound} value={filters.employeeId??null} onChange={v=>optional('employeeId',v===null?null:Number(v))} options={(data?.employees??[]).map(e=>({value:e.id,label:e.name,employeeCode:e.code,description:e.code}))} placeholder={t('management.allEmployees')} ariaLabel={t('management.employee')}/></FilterField>
      </div>
      <CollapseContent open={chips.length>0}><div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3"><Filter className="size-4 text-primary"/><span className="me-1 text-xs font-semibold">{t('management.activeFilters')}</span>{chips.map(c=><button key={c.key} type="button" onClick={c.remove} aria-label={t('management.removeFilter',{label:c.label})} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 py-1 ps-2.5 pe-2 text-xs font-medium text-primary hover:bg-primary/15 focus-visible:ring-2"><span className="min-w-0 truncate">{c.label}</span><X className="size-3 shrink-0"/></button>)}<Button size="sm" variant="ghost" className="ms-auto h-8" onClick={clearAll}><RotateCcw className="size-3.5"/>{t('management.clearAll')}</Button></div></CollapseContent>
    </div>
    {query.isError&&!data?<ErrorState onRetry={()=>void query.refetch()}/>:query.isPending?<div aria-busy="true" className="space-y-3"><div className="h-24 animate-pulse rounded-xl bg-muted"/><div className="grid gap-3 lg:grid-cols-2">{[1,2,3,4].map(n=><div key={n} className="h-72 animate-pulse rounded-xl bg-muted"/>)}</div><LoadingState/></div>:data&&<div className="space-y-4" aria-busy={query.isFetching&&!query.isFetchingNextPage}>
      <div className="relative grid grid-cols-2 overflow-hidden rounded-xl border bg-card sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map(({key,label,count,Icon,tone})=><button type="button" key={key} onClick={()=>metric(key)} aria-label={t('management.'+label)+' '+(count??0)} aria-pressed={filters.metric===key} className={cn('relative flex min-h-22 items-center gap-2.5 border-e border-b px-3 py-3 text-start transition-colors hover:bg-muted/50 focus-visible:ring-2 xl:border-b-0 last:border-e-0',filters.metric===key&&key!=='ALL'&&selectedClass)}>
          <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg bg-current/5',tone)}><Icon className="size-5"/></span><span className="min-w-0"><span className="block break-words text-xs font-medium text-muted-foreground">{t('management.'+label)}</span><span className={cn('block text-2xl font-bold tabular-nums leading-7',tone)}><motion.span key={count??0} initial={reduced?false:{opacity:0.5}} animate={{opacity:1}} transition={{duration:reduced?0:0.18}}>{count??0}</motion.span></span></span>{filters.metric===key&&key!=='ALL'&&<Check className="absolute end-1.5 top-1.5 size-3.5 text-primary"/>}
        </button>)}
        <span role="status" className={cn('pointer-events-none absolute bottom-0 start-0 h-0.5 w-full bg-primary/50 transition-opacity',query.isFetching&&!query.isFetchingNextPage?'opacity-100':'opacity-0')}><span className="sr-only">{query.isFetching&&!query.isFetchingNextPage?t('management.refreshing'):''}</span></span>
      </div>
      <div className={cn("text-xs text-muted-foreground",!query.isPlaceholderData&&report.date===today&&"sr-only")} role="status">{query.isPlaceholderData?t('management.showingPrevious',{date:fmt(report.date)}):report.date!==today?t('management.historicalNote'):null}</div>
      <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title={t('management.dailySummary')} icon={<Activity className="size-5"/>} action={dateControls}>
          <div className="grid gap-2 border-b p-3 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,auto)]"><SearchInput className="w-full" value={filters.feedSearch??''} onChange={v=>setFilters(f=>({...f,feedSearch:v.slice(0,100),feedPage:1}))} ariaLabel={t('management.feedSearch')} placeholder={t('management.feedSearch')}/>
            <FilterSelect label={t('management.feedType')} value={filters.feedType??'ALL'} onChange={v=>setFilters(f=>({...f,feedType:v as ActivityCategory|'ALL',feedPage:1}))} options={[{value:'ALL',label:<Choice icon={Activity}>{t('management.allActivity')}</Choice>},...activityCategories.map(value=>({value,label:<Choice icon={activityVisuals[value].icon} tone={activityVisuals[value].tone}>{t('management.activityCategories.'+value)}</Choice>}))]}/>
          </div>
          <AnimatedState stateKey={JSON.stringify([report.date,report.feedPage,report.feedSearch,report.feedType,report.departmentId,report.employeeId,data.feed.map(task=>task.id)])}><div className="max-h-[40rem] overflow-y-auto overscroll-contain space-y-2.5 p-2.5">
            {data.feed.length===0?<Empty title={t('management.emptyActivity')} description={report.feedSearch||report.feedType&&report.feedType!=='ALL'?t('management.emptyFilteredDescription'):t('management.noUpdates')} icon={Activity}/>:data.feed.map(task=><DailyTaskCard key={task.id} task={task} date={report.date} departments={departments(task)} owner={task.ownerName} expanded={expanded===task.id} onToggle={()=>setExpanded(expanded===task.id?null:task.id)} onOpen={()=>setTaskId(task.id)}/>)}
          </div></AnimatedState><Pager page={report.feedPage} total={data.counts.feedTotal} size={15} onChange={v=>page('feedPage',v)}/>
        </Panel>
        <Panel title={t('management.attention')} icon={<AlertTriangle className="size-5"/>} action={<span className="text-xs font-semibold text-muted-foreground tabular-nums">{data.summary.overdue+data.summary.today+data.summary.upcoming}</span>}>
          <div className="border-b p-2"><SegmentedTabs className="w-full" label={t('management.attention')} value={filters.attention} onChange={a=>setFilters(f=>({...f,attention:a,attentionPage:1}))} options={(['OVERDUE','TODAY','UPCOMING'] as Attention[]).map(a=>({value:a,label:<span className="flex items-center justify-center gap-1 whitespace-nowrap">{t('management.'+(a==='OVERDUE'?'overdue':a==='TODAY'?'dueToday':'upcoming'))}<span className={cn('rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',a==='OVERDUE'?'bg-destructive/10 text-destructive':'bg-primary/10 text-primary')}>{a==='OVERDUE'?data.summary.overdue:a==='TODAY'?data.summary.today:data.summary.upcoming}</span></span>}))}/></div>
          <AnimatedState stateKey={report.attention+'-'+report.attentionPage+'-'+data.attention.map(task=>task.id).join(',')}><div className="max-h-80 overflow-y-auto overscroll-contain divide-y px-2">
            {data.attention.length===0?<Empty title={t('management.emptyAttention')} description={t('management.noAttention')} icon={CheckCircle2}/>:data.attention.map(task=><div key={task.id} onClick={rowClick(task)} className="task-surface flex items-center gap-2 rounded-md px-2 py-3"><div className={cn('w-1 self-stretch shrink-0 rounded-full',report.attention==='OVERDUE'?'bg-destructive':'bg-amber-500')}/><div className="min-w-0 flex-1">{nameButton(task)}<div className="text-muted-foreground text-xs break-words">{departments(task)} · {owner(task)}</div></div><span className={cn('max-w-28 shrink-0 text-end text-xs tabular-nums',report.attention==='OVERDUE'?'text-destructive font-semibold':'text-muted-foreground')}>{report.attention==='OVERDUE'?<><span className="block rounded-md bg-destructive/10 px-1.5 py-1">{t('management.daysOverdue',{count:overdueDays(task.dueDate)})}</span><span className="mt-1 block font-normal text-muted-foreground">{fmt(task.dueDate)}</span></>:fmt(task.dueDate)}</span></div>)}
          </div></AnimatedState><Pager page={report.attentionPage} total={data.counts.attentionTotal} size={15} onChange={v=>page('attentionPage',v)}/>
        </Panel>
        <Panel className="flex flex-col lg:self-stretch" title={t('management.breakdown')} icon={<Building2 className="size-5"/>} action={<div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 sm:flex-initial"><div className="min-w-0 flex-1 basis-48"><SearchInput key={breakdown} value={breakdownSearch} onChange={setBreakdownSearch} debounceMs={300} placeholder={t(breakdown==='department'?'management.breakdownSearchDepartment':'management.breakdownSearchEmployee')} ariaLabel={t(breakdown==='department'?'management.breakdownSearchDepartment':'management.breakdownSearchEmployee')}/></div><SegmentedTabs label={t('management.breakdown')} value={breakdown} onChange={value=>{setBreakdown(value);setBreakdownSearch('')}} options={(['department','employee'] as const).map(value=>({value,label:<Choice icon={value==='department'?Building2:UserRound}>{t('management.'+value)}</Choice>}))}/></div>}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-xs text-muted-foreground">{statuses.map(s=><span key={s.key} className="flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm',s.color)}/>{t('tasks.statuses.'+s.key)}</span>)}<span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-red-500 dark:bg-red-400"/>{t('management.overdue')}</span></div>
          <div className="grid grid-cols-[minmax(6rem,1fr)_minmax(4rem,1.5fr)_2.5rem] items-center gap-2 border-y bg-muted/20 px-5 py-2 text-[11px] font-semibold text-muted-foreground sm:gap-3"><span>{t('management.'+breakdown)}</span><span>{t('management.statusMix')}</span><span className="text-end">{t('management.count')}</span></div>
          <div className="min-h-0 flex-1"><AnimatedState stateKey={breakdown}><Breakdown search={breakdownSearch} employeeCodes={breakdown==='employee'?new Map(data.employees.map(employee=>[employee.id,employee.code])):undefined} rows={breakdown==='department'?data.byDepartment:data.byEmployee} name={breakdown==='department'?deptName:d=>d.nameEn??String(d.id)} selected={breakdown==='department'?filters.departmentId:filters.employeeId} onSelect={id=>{const key=breakdown==='department'?'departmentId':'employeeId';optional(key,filters[key]===id?null:id)}}/></AnimatedState></div>
          <p className="mt-auto shrink-0 border-t bg-muted/20 px-4 py-2 text-xs text-muted-foreground">{t('management.multiDepartmentNote')}</p>
        </Panel>
        <Panel className="flex flex-col lg:self-stretch" title={t('management.distribution')} icon={<PieChart className="size-5"/>}>
          <div className="flex flex-1 items-center justify-center p-4 sm:p-5">
            <div className="flex w-full max-w-[40rem] flex-wrap items-center justify-center gap-x-6 gap-y-5">
              <div role="img" aria-label={t('management.distribution')+' '+statuses.map(s=>t('tasks.statuses.'+s.key)+': '+data.summary[s.count]).join(', ')} className="management-donut relative grid size-[clamp(11rem,20vw,16rem)] max-w-full shrink-0 place-items-center rounded-full" style={donutStyle}>
                <div className="grid size-[78%] place-content-center rounded-full bg-card text-center">
                  <span className="text-4xl font-bold tabular-nums">{data.summary.total}</span>
                  <span className="text-sm text-muted-foreground">{t('management.total')}</span>
                </div>
              </div>
              <div className="w-full min-w-0 max-w-[20rem] flex-[1_1_15rem] space-y-2">
                {statuses.map(s=>{
                  const percentage=data.summary.total?data.summary[s.count]/data.summary.total*100:0
                  return <button key={s.key} type="button" aria-pressed={filters.metric===s.key} onClick={()=>metric(s.key)} className={cn(filterButton,'block w-full px-2 py-2.5 text-start text-base',filters.metric===s.key&&selectedClass)}>
                    <span className="flex items-center gap-2">
                      <span className={cn('size-2.5 shrink-0 rounded-full',s.color)}/>
                      <span className="min-w-0 flex-1 break-words">{t('tasks.statuses.'+s.key)}</span>
                      <span className="font-bold tabular-nums">{data.summary[s.count]}</span>
                      <span className="w-11 shrink-0 text-end text-sm tabular-nums text-muted-foreground">{Math.round(percentage)}%</span>
                      <Check className={cn('size-3.5 shrink-0 text-primary',filters.metric!==s.key&&'invisible')}/>
                    </span>
                    <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className={cn('block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none',s.color)} style={{width:percentage+'%'}}/>
                    </span>
                  </button>
                })}
              </div>
            </div>
          </div>
        </Panel>
      </div>
      <Panel title={t('management.monitoring')} icon={<ListChecks className="size-5"/>} action={<div className="flex items-center gap-2"><span className="text-xs font-semibold text-muted-foreground">{t('oversight.total',{count:data.counts.tableTotal})}</span><ColumnOrderSettings order={columnOrder.order} defaults={defaultOrder} label={columnLabel} onChange={columnOrder.update} onReset={columnOrder.reset}/></div>}>
        <div className="space-y-3 border-b p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 md:hidden">
            <FilterField label={t('management.sort')}><FilterSelect label={t('management.sort')} value={sort.sortColumn??'UPDATED'} onChange={v=>{if(v!==(sort.sortColumn??'UPDATED')){sort.handleSort(v as ManagementSort);tableChange({})}}} options={columns.map(([value,key])=>({value,label:<Choice icon={SlidersHorizontal}>{t(key)}</Choice>}))}/></FilterField>
            <Button variant="outline" className="h-10" onClick={()=>{sort.handleSort(sort.sortColumn??'UPDATED');tableChange({})}}>{t(sort.sortDirection==='asc'?'tasks.toolbar.ascending':'tasks.toolbar.descending')}</Button>
          </div>

          <div className="grid items-end gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(16rem,2fr)_repeat(3,minmax(8rem,1fr))_auto]">
            <FilterField label={t('management.searchLabel')}><SearchInput className="w-full" value={filters.search} onChange={s=>tableChange({search:s.slice(0,100)})} placeholder={t('management.search')} ariaLabel={t('management.search')}/></FilterField>
            <FilterField label={t('oversight.status')}><FilterSelect label={t('oversight.status')} value={filters.metric} onChange={v=>tableChange({metric:v as ManagementMetric})} options={[{value:'ALL',label:<TaskStatusIndicator status="ALL"/>},...statuses.map(s=>({value:s.key,label:<TaskStatusIndicator status={s.key}/>})),...(['OVERDUE','TODAY','UPDATED','COMPLETED'] as const).map((m,i)=>({value:m,label:<Choice icon={[AlertTriangle,CalendarClock,Activity,CheckCircle2][i]!} tone={m==='OVERDUE'?'text-destructive':m==='COMPLETED'?'text-emerald-600':'text-primary'}>{metricLabel(m)}</Choice>}))]}/></FilterField>
            <FilterField label={t('oversight.priority')}><FilterSelect label={t('oversight.priority')} value={priority} onChange={v=>tableChange({priority:v as NonNullable<ManagementFilters['priority']>})} options={(['ALL','LOW','MEDIUM','HIGH'] as const).map(p=>({value:p,label:<TaskPriorityIndicator priority={p}/>}))}/></FilterField>
            <FilterField label={t('oversight.due')}><FilterSelect label={t('oversight.due')} value={deadline} onChange={v=>setDeadline(v as NonNullable<ManagementFilters['deadline']>)} options={[...(['ALL','OVERDUE','TODAY','UPCOMING','NO_DATE'] as const).map(d=>({value:d,label:<TaskDueIndicator due={d}/>})),{value:'CUSTOM',label:<Choice icon={CalendarRange}>{t('management.customRange')}</Choice>}]}/></FilterField>
            <Button className="h-10 justify-center" variant={advanced||advancedCount?'default':'outline'} aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><SlidersHorizontal className="size-4"/>{t('management.moreFilters')}{advancedCount>0&&<span className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums text-primary">{advancedCount}</span>}<ChevronDown className={cn('size-4 transition-transform',advanced&&'rotate-180')}/></Button>
          </div>
          <CollapseContent open={deadline==='CUSTOM'}><div className="max-w-md"><DateRange label={t('oversight.due')} from={filters.dueFrom} to={filters.dueTo} onFrom={v=>setRange('dueFrom',v)} onTo={v=>setRange('dueTo',v)}/></div></CollapseContent>
          <CollapseContent open={advanced}><div className="grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-2 xl:grid-cols-3">
            <FilterField label={t('management.progress')}><FilterSelect label={t('management.progress')} value={progressFilter} onChange={v=>tableChange({progress:v as NonNullable<ManagementFilters['progress']>})} options={['ALL','NOT_STARTED','PARTIAL','COMPLETE','UNTRACKED'].map(v=>({value:v,label:<Choice icon={v==='COMPLETE'?CheckCircle2:ListChecks}>{t('management.progressOptions.'+v)}</Choice>}))}/></FilterField>
            <FilterField label={t('management.taskType')}><FilterSelect label={t('management.taskType')} value={type} onChange={v=>tableChange({taskType:v as NonNullable<ManagementFilters['taskType']>})} options={['ALL','LEGACY','COLLABORATIVE'].map(v=>({value:v,label:<Choice icon={v==='COLLABORATIVE'?UsersRound:Layers3}>{t('management.typeOptions.'+v)}</Choice>}))}/></FilterField>
            <FilterField label={t('oversight.permission')}><FilterSelect label={t('oversight.permission')} value={permission} onChange={v=>tableChange({permission:v as NonNullable<ManagementFilters['permission']>})} options={[{value:'ALL',label:<Choice icon={ShieldCheck}>{t('management.allPermissions')}</Choice>},{value:'EDIT',label:<Choice icon={Pencil}>{t('oversight.edit')}</Choice>},{value:'READ_ONLY',label:<Choice icon={Eye} tone="text-muted-foreground">{t('oversight.readOnly')}</Choice>}]}/></FilterField>
            <FilterField label={t('management.taskList')}><SearchableMultiSelect icon={List} value={filters.listId??null} onChange={v=>selectList(v===null?null:Number(v))} options={(data.lists??[]).map(l=>({value:l.id,label:l.name,description:l.ownerName,icon:List}))} placeholder={t('management.allLists')} ariaLabel={t('management.taskList')}/></FilterField>
            <FilterField label={t('management.taskGroup')}><SearchableMultiSelect icon={FolderTree} value={filters.taskGroupId??null} onChange={v=>selectTaskGroup(v===null?null:Number(v))} options={[{value:0,label:t('management.ungrouped'),icon:FolderTree},...groupOptions]} placeholder={t('management.allTaskGroups')} ariaLabel={t('management.taskGroup')}/></FilterField>
            <DateRange label={t('oversight.lastUpdate')} from={filters.updatedFrom} to={filters.updatedTo} maxDate={today} onFrom={v=>setRange('updatedFrom',v)} onTo={v=>setRange('updatedTo',v)}/>
          </div></CollapseContent>
        </div>
        <div>{!data.items.length?<Empty title={t(tableHasFilters||scopeHasFilters?'management.emptyFiltered':'management.emptyTasks')} description={t(tableHasFilters||scopeHasFilters?'management.emptyFilteredDescription':'management.emptyTasksDescription')} action={tableHasFilters?<Button variant="outline" size="sm" onClick={()=>{setFilters(f=>{const next:ManagementFilters={...f,metric:'ALL',search:'',priority:'ALL',deadline:'ALL',progress:'ALL',taskType:'ALL',permission:'ALL',page:1};delete next.dueFrom;delete next.dueTo;delete next.updatedFrom;delete next.updatedTo;delete next.listId;delete next.taskGroupId;return next})}}>{t('management.clearTableFilters')}</Button>:scopeHasFilters?<Button variant="outline" size="sm" onClick={clearAll}>{t('management.clearAll')}</Button>:undefined}/>:<>
          <div ref={desktopPageRef} className="relative hidden max-h-[36rem] overflow-auto overscroll-contain md:block"><table ref={tableRef} className="w-full text-start text-xs">
          <thead className="sticky top-0 z-10 bg-muted text-muted-foreground"><tr>{columnOrder.order.map(column=>{
            const dragProps=columnOrder.target(column), style=cn('whitespace-nowrap px-3 py-2 transition-colors',columnOrder.over===column&&'bg-primary/15 ring-inset ring-1 ring-primary',column==='TITLE'&&columnOrder.order[0]===column&&'sticky start-0 z-20 bg-muted')
            const dragHandle=<span draggable onDragStart={e=>columnOrder.dragStart(e,column)} onDragEnd={columnOrder.dragEnd} className="inline-flex cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted-foreground/10 active:cursor-grabbing" title={t('management.columnHint')}><GripVertical className="size-3.5"/></span>
            return column==='LOCATION'?<th key={column} scope="col" {...dragProps} data-column-key={'head-'+column} className={style}><span className="flex items-center gap-2">{dragHandle}{columnLabel(column)}</span></th>:<SortableHeader key={column} {...dragProps} data-column-key={'head-'+column} column={column} label={columnLabel(column)} sortColumn={sort.sortColumn??'UPDATED'} sortDirection={sort.sortDirection} onSort={v=>{sort.handleSort(v);tableChange({})}} accessory={dragHandle} className={style}/>
          })}</tr></thead>
          <tbody className="divide-y">{data.items.map(task=><motion.tr key={task.id} initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={{duration:reduced?0:0.22}} onClick={rowClick(task)} className="task-surface group/monitor align-middle">
            {columnOrder.order.map(column=>{
              const content:Record<ColumnId,ReactNode>={TITLE:nameButton(task),DEPARTMENT:departments(task),OWNER:owner(task),ASSIGNEE:<EmployeeGroup employees={task.assignees}/>,STATUS:<TaskStatusIndicator status={task.status} pill/>,PRIORITY:<TaskPriorityIndicator priority={task.priority} pill/>,PROGRESS:progressCell(task),DEADLINE:fmt(task.dueDate),UPDATED:fmt(task.updatedAtUtc,true),ACTION:action(task),PERMISSION:<Permission permission={task.permission}/>,LOCATION:location(task)}
              return <td key={column} data-column-key={task.id+'-'+column} className={cn('px-3 py-3',column==='TITLE'?'min-w-44 max-w-64':column==='LOCATION'?'min-w-36 max-w-60':column==='ASSIGNEE'?'min-w-32 max-w-48':column==='PROGRESS'?'min-w-24':['STATUS','PRIORITY','DEADLINE','UPDATED','PERMISSION'].includes(column)?'whitespace-nowrap':'min-w-28 max-w-48 break-words',column==='TITLE'&&columnOrder.order[0]===column&&'sticky start-0 z-[1]',column==='DEADLINE'&&task.dueDate&&task.dueDate<today&&['TODO','IN_PROGRESS'].includes(task.status)&&'font-semibold text-destructive',column==='UPDATED'&&'text-muted-foreground')}>{content[column]}</td>
            })}
          </motion.tr>)}</tbody></table>{loadFooter(desktopSentinel)}</div>
          <div ref={mobilePageRef} className="relative max-h-[36rem] overflow-y-auto overscroll-contain md:hidden"><div data-page-rows className="divide-y">{data.items.map(task=><motion.article key={task.id} initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={{duration:reduced?0:0.22}} onClick={rowClick(task)} className="task-surface space-y-2 p-3"><div className="flex items-start justify-between gap-2">{nameButton(task)}<TaskStatusIndicator className="shrink-0" status={task.status} pill/></div><div className="grid grid-cols-2 gap-2 text-xs">{[[t('management.taskLocation'),location(task)],[t('management.department'),departments(task)],[t('oversight.owner'),owner(task)],[t('oversight.assignee'),<EmployeeGroup employees={task.assignees}/>],[t('oversight.due'),fmt(task.dueDate)],[t('oversight.lastUpdate'),fmt(task.updatedAtUtc,true)],[t('management.progress'),progressCell(task)],[t('management.latestAction'),action(task)],[t('oversight.permission'),<Permission permission={task.permission}/>]].map(([label,value],i)=><div key={i} className="min-w-0 break-words"><div className="text-muted-foreground">{label}</div><div className="font-medium">{value}</div></div>)}</div><TaskPriorityIndicator priority={task.priority} pill/></motion.article>)}</div>{loadFooter(mobileSentinel)}</div>
        </>}</div>
        <div className="border-t px-3 py-2 text-xs text-muted-foreground" role="status"><div className="flex items-center justify-between gap-2"><span>{t('management.loadedTasks',{loaded:data.items.length,total:data.counts.tableTotal})}</span><span className="tabular-nums">{data.counts.tableTotal?Math.min(100,Math.round(data.items.length/data.counts.tableTotal*100)):0}%</span></div><div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-300" style={{width:`${data.counts.tableTotal?Math.min(100,data.items.length/data.counts.tableTotal*100):0}%`}}/></div></div>
      </Panel>
    </div>}
    {taskId!==null&&<TaskDetailsDrawer taskId={taskId} locationLabels={openedLocation} onOpenChange={open=>{if(!open){setTaskId(null);void cache.invalidateQueries({queryKey:['oversight','tasks']})}}}/>}
  </section>
}


