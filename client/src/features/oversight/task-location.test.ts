import {describe,it,expect} from 'vitest'
import { taskGroupPath, locationColor } from './task-location'
import type { ManagementGroup } from './oversight.api'
const rows:ManagementGroup[]=[
  {id:1,listId:1,parentId:null,name:'Root',color:'#098B70'},
  {id:2,listId:1,parentId:1,name:'Child',color:null},
  {id:3,listId:1,parentId:2,name:'Leaf',color:null},
  {id:4,listId:2,parentId:3,name:'Other list',color:null},
  {id:5,listId:1,parentId:6,name:'Cycle A',color:null},
  {id:6,listId:1,parentId:5,name:'Cycle B',color:null},
]
describe('authorized task location',()=>{
  const groups=new Map(rows.map(g=>[g.id,g]))
  it('returns full root-to-leaf path and inherited color',()=>{
    const path=taskGroupPath(groups,3)
    expect(path.map(g=>g.id)).toEqual([1,2,3])
    expect(locationColor(path)).toBe('#098B70')
  })
  it('never follows cross-list relationships or loops on malformed records',()=>{
    expect(taskGroupPath(groups,4).map(g=>g.id)).toEqual([4])
    expect(taskGroupPath(groups,5)).toHaveLength(2)
    expect(taskGroupPath(groups,null)).toEqual([])
  })
})
