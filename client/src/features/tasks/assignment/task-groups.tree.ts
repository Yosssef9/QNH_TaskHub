import type { TaskGroup } from './task-groups.api'
import { DEFAULT_GROUP_COLOR, effectiveGroupColor } from './task-group-colors'

export type GroupTreeRow = TaskGroup & { depth: number; path: string; ancestorIds:number[]; effectiveColor:string }

/** Flat, parent-before-child traversal. No recursive calls or artificial depth cap. */
export function buildGroupTree(groups:TaskGroup[]):GroupTreeRow[]{
  const children=new Map<number|null,TaskGroup[]>()
  for(const g of groups){const list=children.get(g.parentGroupId)??[];list.push(g);children.set(g.parentGroupId,list)}
  for(const list of children.values())list.sort((a,b)=>a.displayOrder-b.displayOrder||a.id-b.id)
  const result:GroupTreeRow[]=[]
  const stack=(children.get(null)??[]).slice().reverse().map(g=>({g,depth:0,path:g.name,ancestors:[] as number[],parentColor:DEFAULT_GROUP_COLOR}))
  const seen=new Set<number>()
  while(stack.length){
    const entry=stack.pop()!
    if(seen.has(entry.g.id))continue
    seen.add(entry.g.id)
    const effectiveColor=effectiveGroupColor(entry.g.color,entry.parentColor)
    result.push({...entry.g,depth:entry.depth,path:entry.path,ancestorIds:entry.ancestors,effectiveColor})
    for(const child of (children.get(entry.g.id)??[]).slice().reverse()){
      stack.push({g:child,depth:entry.depth+1,path:`${entry.path} / ${child.name}`,ancestors:[...entry.ancestors,entry.g.id],parentColor:effectiveColor})
    }
  }
  return result
}

