import {describe,expect,it} from 'vitest'
import {buildWorkHistory,scopeHistoryAssignments,originalWorkHistory, type HistoricalWork} from './work-history'
import type {CollaborativeView,CollaborativeMember,CollaborativeNote} from './collaboration.api'
const date='2026-10-28T07:00:00.000Z'
const member=(id:number,subtaskId:number|null,isActive:boolean):CollaborativeMember=>({
  id,taskId:40,subtaskId,userId:459,userName:'Author',userCode:'459',email:null,state:'TODO',isActive,
  completedAtUtc:null,assignedAtUtc:date,
})
const note=(id:number,assignmentId:number,createdAtUtc:string):CollaborativeNote=>({id,assignmentId,note:`Update ${id}`,createdAtUtc,
  editedAtUtc:null,editVersion:0,authorUserId:459,authorName:'Author'})
const view:CollaborativeView={enabled:true,canManage:false,members:[member(1,null,false),member(2,null,true),member(3,7,true)],
  notes:[note(1,2,'2026-12-06T07:00:00.000Z'),note(2,1,'2026-12-03T07:00:00.000Z'),note(3,3,date)],files:[],modes:[],progress:[]}
const history:HistoricalWork={legacy:null,entries:[{id:1,authorUserId:459,authorName:'Author',content:'Original',createdAtUtc:date,editedAtUtc:null,editVersion:0}]}
describe('Combined work history',()=>{
  it('shows original, previous assignment and current entries in order, excluding sibling scope',()=>{
    const entries=buildWorkHistory(history,view,scopeHistoryAssignments(view,null))
    expect(entries.map(entry=>entry.key)).toEqual(['original:1','collaborative:2','collaborative:1'])
    expect(entries.map(entry=>entry.content)).toEqual(['Original','Update 2','Update 1'])
  })
  it('does not collapse records from different sources with the same database ID',()=>{
    expect(buildWorkHistory(history,view,scopeHistoryAssignments(view,null)).filter(entry=>entry.id===1)).toHaveLength(2)
  })
  it('deduplicates only identical source identities',()=>{
    expect(buildWorkHistory({...history,entries:[...history.entries,...history.entries]},view,scopeHistoryAssignments(view,null))).toHaveLength(3)
  })
  it('keeps historical author, date and edit version',()=>{
    expect(buildWorkHistory(history,view,scopeHistoryAssignments(view,null))[0]).toMatchObject(history.entries[0]!)
  })
})



it('uses the same deduplicated chronological ordering for ordinary work history', () => {
  const first = history.entries[0]!
  const later = { ...first, id: 9, createdAtUtc: '2026-12-06T07:00:00Z' }
  expect(originalWorkHistory([later, first, first]).map(entry => entry.key)).toEqual(['original:1', 'original:9'])
})
