import type { TaskActivity } from '@/features/tasks/types/task.types'
import { taskActivityDetails } from '@/features/tasks/components/task-activity-details'
import type { ActivityCategory } from './oversight.api'

const groupedCodes=new Set(['COLLAB_ASSIGNED','COLLAB_REMOVED','SUBTASK_CREATED','SUBTASK_COMPLETED','COLLAB_SUBTASK_COMPLETED','ATTACHMENT_ADDED','COLLAB_FILE_ADDED'])
export const activityCategories=['CREATED','ASSIGNED','REMOVED','STATUS','COMPLETED','REOPENED','SUBTASK','DATES','WORK','FILES','OTHER'] as const satisfies readonly ActivityCategory[]

/** Adjacent records of the same operation, actor and scope only. Every source
 * record remains available, including timestamps, and reversals are never merged. */
export function groupDailyEvents(activity:readonly TaskActivity[]):TaskActivity[][] {
  const ordered=[...activity].sort((a,b)=>Date.parse(a.createdAtUtc)-Date.parse(b.createdAtUtc)||a.id-b.id)
  const groups:TaskActivity[][]=[]
  for(const event of ordered){
    const last=groups.at(-1), previous=last?.at(-1)
    const identified=(e:TaskActivity)=>{
      const d=taskActivityDetails(e,[])
      if(d.from!==null||d.to!==null||d.oldTitle||d.newTitle||Array.isArray(e.eventData?.changes))return false
      return Boolean(d.assigneeName||d.subtaskTitle||d.fileName||e.eventData?.subtaskId||e.eventData?.assigneeUserId)
    }
    // Subtasks created/completed are grouped across child scopes; assignment and
    // attachment records never merge across task/subtask scopes.
    const sameScope=event.activityType.startsWith('SUBTASK_')||event.activityType==='COLLAB_SUBTASK_COMPLETED'||
      (previous?.eventData?.subtaskId??null)===(event.eventData?.subtaskId??null)
    if(last&&previous&&groupedCodes.has(event.activityType)&&previous.activityType===event.activityType&&previous.actorUserId===event.actorUserId&&sameScope&&identified(event)&&identified(previous)&&Date.parse(event.createdAtUtc)-Date.parse(previous.createdAtUtc)<=120000)last.push(event)
    else groups.push([event])
  }
  return groups
}

/** Related groups share a single actor/time heading. Never cross a different
 * actor or a gap of more than two minutes, and retain operation order. */
export function batchDailyGroups(groups: TaskActivity[][]) {
  const batches: TaskActivity[][][]=[]
  for(const group of groups){
    const first=group[0]
    if(!first)continue
    const batch=batches.at(-1),prev=batch?.at(-1)?.at(-1)
    if(batch&&prev&&prev.actorUserId===first.actorUserId&&Date.parse(first.createdAtUtc)-Date.parse(prev.createdAtUtc)<=120000)batch.push(group)
    else batches.push([group])
  }
  return batches
}

export function isSecondaryActivity(event:TaskActivity) {
  return event.activityType==='TAGS_CHANGED'||event.activityType==='SUBTASKS_REORDERED'
}
