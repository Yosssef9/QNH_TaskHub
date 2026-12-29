import { useState } from 'react'
import { ChevronDown, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { EmployeeAvatar } from './EmployeeAvatar'
import { SearchInput } from './SearchInput'
import { StableRegion } from './StableRegion'
import { matchesSelectSearch } from './select-search'

export interface DisplayEmployee {id:number;name:string;code?:string}
export function EmployeeGroup({employees}:{employees:readonly DisplayEmployee[]}) {
  const {t}=useTranslation()
  const [search,setSearch]=useState('')
  const [open,setOpen]=useState(false)
  const filtered=employees.filter(e=>matchesSelectSearch({label:e.name,value:e.id,...(e.code!==undefined?{employeeCode:e.code}:{})},search))
  if(!employees.length)return <span className="text-muted-foreground">{t('tasks.assignment.unassigned')}</span>
  return <Popover open={open} onOpenChange={v=>{setOpen(v);if(!v)setSearch('')}}>
    <PopoverTrigger asChild><button type="button" aria-label={t('tasks.teamCards.viewTeam')} onClick={e=>e.stopPropagation()} className="inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-start hover:bg-muted/75 transition-colors focus-visible:ring-2">
      {employees.length<=2?<span className="flex min-w-0 flex-col gap-1">{employees.map(e=><span key={e.id} className="flex min-w-0 items-center gap-1.5"><EmployeeAvatar name={e.name} className="size-5"/><span className="max-w-36 truncate font-medium" title={e.name}>{e.name}</span></span>)}</span>:<span className="flex items-center gap-0.5">{employees.slice(0,3).map(e=><EmployeeAvatar key={e.id} name={e.name}/>)}{employees.length>3&&<span className="grid size-7 place-items-center rounded-full border bg-muted text-[10px] font-semibold">+{employees.length-3}</span>}</span>}<ChevronDown className="size-3.5 shrink-0 text-muted-foreground"/>
    </button></PopoverTrigger>
    <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-3" onClick={e=>e.stopPropagation()}>
      <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold"><span className="flex items-center gap-2"><UsersRound className="size-4 text-primary"/>{t('tasks.teamCards.roster')}</span><span className="text-xs text-muted-foreground">{t('tasks.teamCards.members',{count:employees.length})}</span></div>
      {employees.length>4&&<SearchInput value={search} onChange={setSearch} ariaLabel={t('tasks.teamCards.search')} placeholder={t('tasks.teamCards.search')}/>}
      <StableRegion><div className="max-h-64 divide-y overflow-y-auto overscroll-contain">{filtered.length?filtered.map(e=><div key={e.id} className="flex items-center gap-2 py-2"><EmployeeAvatar name={e.name}/><div className="min-w-0"><p className="break-words text-xs font-medium">{e.name}</p>{e.code&&<p className="text-xs text-muted-foreground">{e.code}</p>}</div></div>):<p className="py-3 text-center text-xs text-muted-foreground">{t('tasks.teamCards.noMatch')}</p>}</div></StableRegion>
    </PopoverContent>
  </Popover>
}
