import { useEffect, useState } from 'react'
import { ChevronDown, UserRoundCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { CollapseContent } from '@/components/shared/CollapseContent'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'
import { TaskAssigneePicker } from '../assignment/TaskAssigneePicker'
import { useSetTaskProxy } from '../assignment/use-general-assignment'
import type { TaskProxyGrant } from '../types/task.types'

/** One active proxy per scope. The owner can see the proxy, but cannot appoint one. */
export function TaskProxyControl({taskId,subtaskId=null,principalUserId,actorUserId,ownerUserId,grant}:
  {taskId:number;subtaskId?:number|null;principalUserId:number|null;actorUserId:number|null;
    ownerUserId:number|null;grant:TaskProxyGrant|null}){
  const {t}=useTranslation()
  const canManage=principalUserId!==null && actorUserId===principalUserId && actorUserId!==ownerUserId
  const [draft,setDraft]=useState<number|null>(grant?.proxyUserId??null)
  const mutation=useSetTaskProxy()
  const [open,setOpen]=useState(false)
  useEffect(()=>setDraft(grant?.proxyUserId??null),[grant?.proxyUserId,taskId,subtaskId])
  if(!canManage&&!grant)return null
  return <section className="rounded-lg border border-border/80 bg-card">
    {canManage ? <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="flex w-full select-none items-center gap-2 rounded-lg px-3 py-2 text-start transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset">
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/8 text-primary"><UserRoundCheck className="size-4"/></span>
      <span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">{t('tasks.proxy.title')}</span><span className="block truncate text-sm font-medium">{grant?.proxyName??t('tasks.assignment.unassigned')}</span></span>
      <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform',open&&'rotate-180')}/>
    </button>:<div className="flex items-center gap-2 px-3 py-2"><UserRoundCheck className="size-4 text-primary"/><div className="min-w-0"><p className="text-xs text-muted-foreground">{t('tasks.proxy.title')}</p><p className="truncate text-sm font-medium">{grant?.proxyName}</p></div></div>}
    {canManage&&<CollapseContent open={open}><div className="space-y-2 border-t px-3 py-3">
      <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><TaskAssigneePicker compact isProxy value={draft} onChange={setDraft}
        disabled={mutation.isPending} excludedUserIds={[principalUserId,ownerUserId].filter((v):v is number=>v!=null)}/></div>
        <Button type="button" size="sm" disabled={mutation.isPending || draft===(grant?.proxyUserId??null)}
          onClick={()=>mutation.mutate({taskId,subtaskId,proxyUserId:draft},{
            onSuccess:()=>{toast.success(t('tasks.proxy.saved'));setOpen(false)},
            onError:()=>toast.error(t('tasks.proxy.failed')),
          })}>{t('common.save')}</Button></div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t('tasks.proxy.accountability')}</p>
    </div></CollapseContent>}
  </section>
}
