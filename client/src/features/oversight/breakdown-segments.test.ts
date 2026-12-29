import { expect, it } from 'vitest'
import { breakdownSegments } from './breakdown-segments'
import type { ManagementBreakdown } from './oversight.api'
const row: ManagementBreakdown={id:1,nameAr:null,nameEn:'Quality',total:11,todo:6,inProgress:3,done:1,cancelled:1,overdue:4,overdueTodo:3,overdueInProgress:1}
it('partitions actual overdue tasks while preserving total and original statuses',()=>{
  const segments=breakdownSegments(row)
  expect(segments.map(s=>s.count)).toEqual([3,2,1,1,4])
  expect(segments.reduce((n,s)=>n+s.count,0)).toBe(row.total)
  expect([row.todo,row.inProgress]).toEqual([6,3])
})
it('supports zero and fully overdue active tasks',()=>{
  expect(breakdownSegments({...row,overdue:0,overdueTodo:0,overdueInProgress:0}).map(s=>s.count)).toEqual([6,3,1,1,0])
  expect(breakdownSegments({...row,overdue:9,overdueTodo:6,overdueInProgress:3}).map(s=>s.count)).toEqual([0,0,1,1,9])
})
it('does not invent an overdue split if a stale or inconsistent response is encountered',()=>{
  expect(breakdownSegments({...row,overdueTodo:5}).map(s=>s.count)).toEqual([6,3,1,1,0])
})
