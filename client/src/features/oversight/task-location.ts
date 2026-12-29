import type { ManagementGroup } from './oversight.api'
import { effectiveGroupColor } from '@/features/tasks/assignment/task-group-colors'

/** Only paths returned by the authorized dashboard are traversed. */
export function taskGroupPath(groups: ReadonlyMap<number, ManagementGroup>, id: number|null): ManagementGroup[] {
  const result:ManagementGroup[]=[]
  const seen=new Set<number>()
  let node=id===null?undefined:groups.get(id)
  while(node&&!seen.has(node.id)){
    seen.add(node.id)
    result.unshift(node)
    const parent=node.parentId===null?undefined:groups.get(node.parentId)
    node=parent?.listId===node.listId?parent:undefined
  }
  return result
}

export function locationColor(path:readonly ManagementGroup[]):string {
  return path.reduce<string>((color,group)=>effectiveGroupColor(group.color,color),effectiveGroupColor(null))
}
