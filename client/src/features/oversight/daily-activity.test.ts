import { expect, it } from 'vitest'
import { groupDailyEvents, batchDailyGroups, isSecondaryActivity } from './daily-activity'
import type { TaskActivity } from '@/features/tasks/types/task.types'
const event=(id:number,activityType='COLLAB_ASSIGNED',actorUserId=1,subtaskId=4, seconds=id):TaskActivity=>({id,activityType,actorUserId,actorName:'Manager',eventData:{subtaskId,assigneeName:'Employee '+id},createdAtUtc:new Date(Date.UTC(2026,11,28,7,0,seconds)).toISOString()})
it('groups adjacent matching events without losing records, never across actors, scopes or reversals',()=>{
 const rows=[event(7),event(6,'COLLAB_ASSIGNED',1,5),event(5,'COLLAB_ASSIGNED',2),event(4,'COLLAB_REMOVED'),event(3),event(2),event(1)]
 expect(groupDailyEvents(rows).map(g=>g.map(e=>e.id))).toEqual([[1,2,3],[4],[5],[6],[7]])
})
it('does not group distant events or events with recorded changes',()=>{
 const first=event(1),later=event(2,'COLLAB_ASSIGNED',1,4,180)
 expect(groupDailyEvents([first,later])).toHaveLength(2)
 expect(groupDailyEvents([first,{...event(2),eventData:{...event(2).eventData,from:'TODO',to:'DONE'}}])).toHaveLength(2)
})

it('consolidates eight same-actor assignments while preserving creation, reversal and all source records',()=>{
 const rows=[event(1,'CREATED'),...Array.from({length:8},(_,i)=>event(i+2)),event(10,'COLLAB_REMOVED'),event(11,'TAGS_CHANGED'),event(12,'STATUS_CHANGED',2)]
 const groups=groupDailyEvents(rows)
 expect(groups.map(g=>g.length)).toEqual([1,8,1,1,1])
 expect(batchDailyGroups(groups).map(b=>b.flat().map(e=>e.id))).toEqual([[1,2,3,4,5,6,7,8,9,10,11],[12]])
 expect(isSecondaryActivity(rows[10]!)).toBe(true)
 expect(isSecondaryActivity(rows[9]!)).toBe(false)
})
