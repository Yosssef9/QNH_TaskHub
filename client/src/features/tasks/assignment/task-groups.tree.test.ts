import { describe, expect, it } from 'vitest'
import { buildGroupTree } from './task-groups.tree'
import type { TaskGroup } from './task-groups.api'

function group(id:number,parentGroupId:number|null,name:string,displayOrder=1):TaskGroup{
  return {id,parentGroupId,name,displayOrder,listId:5,directTaskCount:0,totalTaskCount:0,directDoneCount:0,totalDoneCount:0}
}
describe('Task Group hierarchy',()=>{
  it('orders roots and subgroups and builds full paths',()=>{
    const rows=buildGroupTree([group(3,2,'Orientation'),group(4,null,'IT',2),group(2,1,'Training'),group(1,null,'Nursing')])
    expect(rows.map(x=>x.id)).toEqual([1,2,3,4])
    expect(rows[2]?.path).toEqual('Nursing / Training / Orientation')
    expect(rows[2]?.ancestorIds).toEqual([1,2])
  })
  it('supports deep nested groups without recursive stack usage',()=>{
    const rows=buildGroupTree(Array.from({length:700},(_,n)=>group(n+1,n===0?null:n,`G${n+1}`)))
    expect(rows).toHaveLength(700)
    expect(rows[699]?.depth).toEqual(699)
  })
});



describe('Task Group color inheritance', () => {
  const root = { ...group(1, null, 'IT'), color: '#098B70' }
  const child = { ...group(2, 1, 'Infrastructure'), color: null }
  const override = { ...group(3, 2, 'Network'), color: '#8562bd' }
  const leaf = group(4, 3, 'Switches')
  const other = { ...group(5, null, 'Finance'), color: '#D99127' }
  const colors = (input: TaskGroup[]) => Object.fromEntries(buildGroupTree(input).map(row => [row.id, row.effectiveColor]))
  it('inherits the nearest override, normalizes its casing and preserves the stored null', () => {
    expect(colors([root, child, override, leaf, other])).toEqual({ 1: '#098B70', 2: '#098B70', 3: '#8562BD', 4: '#8562BD', 5: '#D99127' })
    expect(buildGroupTree([root, child])[1]?.color).toBeNull()
    expect(colors([group(1, null, 'Default')])).toEqual({ 1: '#287BC1' })
  })
  it('follows parent edits, reset and moves without overwriting explicit overrides', () => {
    expect(colors([{ ...root, color: '#169EB5' }, child, override, leaf, other])).toMatchObject({ 2: '#169EB5', 3: '#8562BD', 4: '#8562BD' })
    expect(colors([root, child, { ...override, color: null }, leaf, other])).toMatchObject({ 3: '#098B70', 4: '#098B70' })
    expect(colors([root, { ...child, parentGroupId: 5 }, override, leaf, other])).toMatchObject({ 2: '#D99127', 3: '#8562BD', 4: '#8562BD' })
    expect(colors([root, child, { ...override, parentGroupId: 5 }, leaf, other])).toMatchObject({ 3: '#8562BD', 4: '#8562BD' })
  })
  it('does not pass untrusted invalid colors to CSS', () => {
    expect(colors([{ ...root, color: 'url(javascript:bad)' }, child])).toMatchObject({ 1: '#287BC1', 2: '#287BC1' })
  })
})
