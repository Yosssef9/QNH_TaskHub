import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { collaborativeApi } from './collaboration.api'

const root=['collaboration'] as const
function useCollaborationMutation<T>(fn:(input:T)=>Promise<unknown>){
  const client=useQueryClient()
  return useMutation({mutationFn:fn,onSuccess:async()=>{
    await Promise.all([
      client.invalidateQueries({queryKey:root}),
      client.invalidateQueries({queryKey:['expected-finishes']}),
      client.invalidateQueries({queryKey:['tasks']}),
      client.invalidateQueries({queryKey:['oversight','tasks']}),
      client.invalidateQueries({queryKey:['calendar']}),
      client.invalidateQueries({queryKey:['general-assignments']}),
      client.invalidateQueries({queryKey:['assigned-action-items']}),
      client.invalidateQueries({queryKey:['meetings','action-items']}),
      client.invalidateQueries({queryKey:['notifications']}),
    ])
  }})
}
export function useCollaborativeAssignments(taskId:number|null,enabled:boolean){
  const query=useQuery({queryKey:[...root,taskId],queryFn:()=>collaborativeApi.view(taskId!),
    enabled:enabled&&taskId!==null})
  const team=useCollaborationMutation(({userIds}:{userIds:number[]})=>collaborativeApi.setTeam(taskId!,userIds))
  const childTeam=useCollaborationMutation(({subtaskId,mode,userIds}:{subtaskId:number;mode:'INHERIT'|'CUSTOM';userIds:number[]})=>
    collaborativeApi.setChildTeam(taskId!,subtaskId,mode,userIds))
  const proxy=useCollaborationMutation(({assignmentId,proxyUserId}:{assignmentId:number;proxyUserId:number|null})=>
    collaborativeApi.setProxy(assignmentId,proxyUserId))
  const note=useCollaborationMutation(({assignmentId,note,files}:{assignmentId:number;note:string;files?:File[]})=>collaborativeApi.addNote(assignmentId,note,files))
  const editNote=useCollaborationMutation(({assignmentId,noteId,editVersion,note}:{assignmentId:number;noteId:number;editVersion:number;note:string})=>
    collaborativeApi.editNote(assignmentId,noteId,editVersion,note))
  const deleteNote=useCollaborationMutation(({assignmentId,noteId,editVersion}:{assignmentId:number;noteId:number;editVersion:number})=>
    collaborativeApi.deleteNote(assignmentId,noteId,editVersion))
  const complete=useCollaborationMutation(({assignmentId,completed}:{assignmentId:number;completed:boolean})=>collaborativeApi.complete(assignmentId,completed))
  const upload=useCollaborationMutation(({assignmentId,file}:{assignmentId:number;file:File})=>collaborativeApi.upload(assignmentId,file))
  const removeFile=useCollaborationMutation((id:string)=>collaborativeApi.removeFile(id))
  return {query,team,childTeam,proxy,note,editNote,deleteNote,complete,upload,removeFile}
}





