import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Eye, Pencil, Plus, ShieldCheck, Trash2, UsersRound, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import toast from 'react-hot-toast'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { matchesSelectSearch } from '@/components/shared/select-search'
import { LoadingState } from '@/components/shared/LoadingState'
import { ErrorState } from '@/components/shared/ErrorState'
import { useCurrentUser } from '@/features/auth/hooks/use-current-user'
import { toApiClientError } from '@/lib/api-error'
import { cn } from '@/lib/cn'
import { deleteOversightGroup, getOversightAdminData, saveOversightGroup, type GroupInput, type OversightGroup, type OversightPermission, type OversightUser } from './oversight.api'

function MemberIdentity({user}: {user:OversightUser}) {
  const initials=user.userName.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()
  return <div className="flex min-w-0 items-center gap-2.5">
    <span aria-hidden="true" className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold">{initials}</span>
    <div className="min-w-0"><p className="break-words text-sm font-medium leading-5">{user.userName}</p><p className="text-muted-foreground text-xs tabular-nums" dir="auto">{user.userCode}</p></div>
  </div>
}
function PermissionBadge({permission}: {permission:OversightPermission}) {
  const {t}=useTranslation()
  const Icon=permission==='EDIT'?Pencil:Eye
  return <Badge variant="secondary" className={cn('gap-1 whitespace-nowrap font-medium',permission==='EDIT'&&'bg-primary/10 text-primary')}><Icon aria-hidden="true" className="size-3"/>{t(permission==='EDIT'?'oversight.edit':'oversight.readOnly')}</Badge>
}

export function OversightGroupManager() {
  const {t}=useTranslation()
  const reducedMotion=useReducedMotion()
  const cache=useQueryClient()
  const currentUser=useCurrentUser().data?.user.userId
  const query=useQuery({queryKey:['oversight','admin'],queryFn:getOversightAdminData})
  const [editor,setEditor]=useState<{group?:OversightGroup|undefined;input:GroupInput}|null>(null)
  const [removing,setRemoving]=useState<OversightGroup|null>(null)
  const [search,setSearch]=useState('')
  const [searchOpen,setSearchOpen]=useState(false)
  async function refresh() { await cache.invalidateQueries({queryKey:['oversight']}) }
  const save=useMutation({
    mutationFn:(value:NonNullable<typeof editor>)=>saveOversightGroup(value.input,value.group),
    onSuccess:()=>{setEditor(null);void refresh();toast.success(t('oversight.saved'))},
    onError:(error)=>{toast.error(t(toApiClientError(error).code==='OVERSIGHT_GROUP_CONFLICT'?'oversight.conflict':toApiClientError(error).code==='OVERSIGHT_GROUP_NAME_EXISTS'?'oversight.duplicate':'oversight.saveFailed'));void refresh()},
  })
  const remove=useMutation({
    mutationFn:deleteOversightGroup,
    onSuccess:()=>{setRemoving(null);void refresh();toast.success(t('oversight.removed'))},
    onError:()=>{toast.error(t('oversight.saveFailed'));void refresh()},
  })
  function open(group?:OversightGroup) {
    setSearch('');setSearchOpen(false)
    setEditor({group,input:{name:group?.name??'',members:group?.members.map(({userId,permission})=>({userId,permission}))??[]}})
  }
  const users=query.data?.users??[]
  const allUsers=[...users,...(editor?.group?.members.filter(member=>!users.some(user=>user.userId===member.userId))??[])]
  const available=users.filter(user=>!editor?.input.members.some(m=>m.userId===user.userId)&&matchesSelectSearch({value:user.userId,label:user.userName,employeeCode:user.userCode},search))
  function add(userId:number) {
    if(!editor||editor.input.members.length>=100||editor.input.members.some(m=>m.userId===userId))return
    setEditor({...editor,input:{...editor.input,members:[...editor.input.members,{userId,permission:'READ_ONLY'}]}})
    setSearch('');setSearchOpen(false)
  }
  function setPermission(userId:number,permission:OversightPermission) {
    if(editor)setEditor({...editor,input:{...editor.input,members:editor.input.members.map(m=>m.userId===userId?{...m,permission}:m)}})
  }

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">{t('oversight.groups')}</h2><p className="text-muted-foreground mt-1 text-sm">{t('oversight.adminDescription')}</p></div>
      <Button onClick={()=>open()} disabled={!query.data}><Plus className="size-4"/>{t('oversight.newGroup')}</Button>
    </div>
    {query.isPending?<LoadingState/>:query.isError||!query.data?<ErrorState onRetry={()=>void query.refetch()}/>:query.data.groups.length===0?
      <Card className="text-muted-foreground flex flex-col items-center gap-3 p-10 text-center text-sm"><UsersRound className="size-9 opacity-50"/>{t('oversight.noGroups')}<Button size="sm" variant="outline" onClick={()=>open()}><Plus className="size-4"/>{t('oversight.newGroup')}</Button></Card>:
      <div className="grid items-start gap-4 xl:grid-cols-2">{query.data.groups.map(group=><Card key={group.id} className="min-w-0 overflow-hidden">
        <div className="flex items-start gap-3 border-b px-4 py-4">
          <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl"><UsersRound className="size-5"/></span>
          <div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{group.name}</h3><p className="text-muted-foreground mt-0.5 text-xs">{t('oversight.memberCount',{count:group.members.length})}</p></div>
          <div className="flex shrink-0 items-center gap-1">
            <Button size="icon" variant="ghost" className="size-8" onClick={()=>open(group)} aria-label={t('common.edit')} title={t('common.edit')}><Pencil className="size-4"/></Button>
            <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-destructive size-8" onClick={()=>setRemoving(group)} aria-label={t('common.delete')} title={t('common.delete')}><Trash2 className="size-4"/></Button>
          </div>
        </div>
        <div className="divide-y px-4">{group.members.map(member=><div key={member.userId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
          <MemberIdentity user={member}/><div className="flex shrink-0 items-center gap-2">{!member.active&&<span className="text-muted-foreground text-xs">{t('access.inactive')}</span>}<PermissionBadge permission={member.permission}/></div>
        </div>)}</div>
        {group.members.some(member=>member.active&&member.userId===currentUser)&&<div className="border-t bg-muted/15 px-4 py-2.5"><Link to={`/?workspace=management&group=${group.id}`} className="text-primary inline-flex items-center gap-1.5 rounded text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none">{t('oversight.viewGroupTasks')}<ArrowUpRight className="size-4 rtl:-scale-x-100"/></Link></div>}
      </Card>)}</div>}
    {editor&&<Dialog open onOpenChange={value=>{if(!value&&!save.isPending)setEditor(null)}}>
      <DialogContent variant="modal" closeLabel={t('common.close')} className="w-[min(43rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-start gap-3 border-b px-5 py-5 pe-14 sm:px-6 sm:pe-16">
          <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl"><ShieldCheck className="size-5"/></span>
          <div className="min-w-0"><DialogTitle className="text-lg font-bold">{t(editor.group?'oversight.editGroup':'oversight.newGroup')}</DialogTitle><DialogDescription className="text-muted-foreground mt-1 text-sm">{t('oversight.permissionDescription')}</DialogDescription></div>
        </div>
        <form onSubmit={event=>{event.preventDefault();if(editor.input.name.trim()&&editor.input.members.length&&!save.isPending)save.mutate(editor)}}>
          <div className="space-y-5 px-5 py-5 sm:px-6">
            <div className="space-y-1.5"><label htmlFor="oversight-name" className="text-sm font-medium">{t('oversight.groupName')}</label>
              <Input id="oversight-name" autoFocus required maxLength={150} value={editor.input.name} disabled={save.isPending} onChange={event=>setEditor({...editor,input:{...editor.input,name:event.target.value}})}/>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{t('oversight.members')}</h3><span className="text-muted-foreground text-xs">{t('oversight.memberCount',{count:editor.input.members.length})}</span></div>
              <Command shouldFilter={false} label={t('oversight.addMember')} className="rounded-lg border bg-background">
                <CommandInput value={search} disabled={save.isPending||editor.input.members.length>=100} placeholder={t('oversight.searchMembers')} onFocus={()=>setSearchOpen(true)} onValueChange={value=>{setSearch(value);setSearchOpen(true)}} onKeyDown={event=>{if(event.key==='Escape'&&searchOpen){event.stopPropagation();setSearchOpen(false);setSearch('')}}}/>
                <AnimatePresence initial={false}>{searchOpen&&<motion.div key="member-search-results" initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0,pointerEvents:'none'}} transition={{duration:reducedMotion?0:0.18,ease:[0.22,1,0.36,1]}} className="overflow-hidden">
                  <CommandList className="max-h-52 p-1">
                  {available.length===0?<p className="text-muted-foreground px-3 py-5 text-center text-sm">{t('common.noOptions')}</p>:available.map(user=><CommandItem value={String(user.userId)} key={user.userId} onSelect={()=>add(user.userId)} className="justify-between rounded-lg px-2 py-2 transition-colors"><MemberIdentity user={user}/><Plus aria-hidden="true" className="text-muted-foreground size-4 shrink-0"/></CommandItem>)}
                </CommandList></motion.div>}</AnimatePresence>
              </Command>
              {!editor.input.members.length?<div className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-sm">{t('oversight.noMembers')}</div>:<div className="divide-y rounded-lg border">
                {editor.input.members.map(member=>{
                  const user=allUsers.find(user=>user.userId===member.userId)??{userId:member.userId,userName:String(member.userId),userCode:''}
                  return <div key={member.userId} className="flex flex-wrap items-center gap-2 px-3 py-3 sm:flex-nowrap">
                    <div className="min-w-0 flex-1 basis-40"><MemberIdentity user={user}/>{editor.group?.members.some(m=>m.userId===member.userId&&!m.active)&&<p className="text-muted-foreground text-xs">{t('access.inactive')}</p>}</div>
                    <div role="group" aria-label={`${t('oversight.permission')} — ${user.userName}`} className="bg-muted flex shrink-0 gap-0.5 rounded-lg p-0.5">
                      {(['READ_ONLY','EDIT'] as const).map(permission=><button key={permission} type="button" aria-pressed={member.permission===permission} disabled={save.isPending} onClick={()=>setPermission(member.userId,permission)} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',member.permission===permission?'bg-background text-primary shadow-sm':'text-muted-foreground hover:text-foreground')}>{permission==='EDIT'?<Pencil className="size-3.5"/>:<Eye className="size-3.5"/>}{t(permission==='EDIT'?'oversight.edit':'oversight.readOnly')}</button>)}
                    </div>
                    <Button type="button" size="icon" variant="ghost" className="text-muted-foreground hover:text-destructive size-8 shrink-0" disabled={save.isPending} aria-label={t('oversight.removeMember',{name:user.userName})} onClick={()=>setEditor({...editor,input:{...editor.input,members:editor.input.members.filter(m=>m.userId!==member.userId)}})}><X className="size-4"/></Button>
                  </div>
                })}
              </div>}
            </div>
          </div>
          <div className="bg-muted/15 flex flex-wrap justify-end gap-2 border-t px-5 py-4 sm:px-6"><Button type="button" variant="outline" disabled={save.isPending} onClick={()=>setEditor(null)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={save.isPending||!editor.input.name.trim()||!editor.input.members.length||editor.input.members.length>100}>{save.isPending?t('common.loading'):t(editor.group?'common.save':'oversight.createGroup')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>}
    {removing&&<Dialog open onOpenChange={value=>{if(!value&&!remove.isPending)setRemoving(null)}}>
      <DialogContent variant="modal" closeLabel={t('common.close')}>
        <DialogTitle className="text-lg font-bold">{t('oversight.deleteGroup')}</DialogTitle><DialogDescription className="text-muted-foreground my-3 text-sm">{t('oversight.deleteDescription',{name:removing.name})}</DialogDescription>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setRemoving(null)} disabled={remove.isPending}>{t('common.cancel')}</Button><Button variant="destructive" onClick={()=>remove.mutate(removing)} disabled={remove.isPending}>{t('common.delete')}</Button></div>
      </DialogContent>
    </Dialog>}
  </section>
}
