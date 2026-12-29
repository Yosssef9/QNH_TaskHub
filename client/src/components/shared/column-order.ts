import { useLayoutEffect, useRef, useState, type DragEvent, type RefObject } from 'react'

export function normalizeColumnOrder<T extends string>(defaults:readonly T[],saved:unknown):T[] {
  const valid=Array.isArray(saved)?saved.filter((v):v is T=>typeof v==='string'&&defaults.includes(v as T)):[]
  return [...new Set([...valid,...defaults])]
}
export function moveColumn<T extends string>(order:readonly T[],from:T,to:T):T[] {
  const next=[...order], index=next.indexOf(from), target=next.indexOf(to)
  if(index<0||target<0||index===target)return next
  next.splice(index,1);next.splice(target,0,from)
  return next
}
function readOrder<T extends string>(key:string,defaults:readonly T[]):T[] {
  try{return normalizeColumnOrder(defaults,JSON.parse(localStorage.getItem(key)??'null'))}catch{return [...defaults]}
}
export function useColumnOrder<T extends string>(actorId:number,tableId:string,defaults:readonly T[]) {
  const storageKey='taskhub:columns:'+actorId+':'+tableId
  const [stored,setStored]=useState(()=>({key:storageKey,order:readOrder(storageKey,defaults)}))
  const order=stored.key===storageKey?stored.order:readOrder(storageKey,defaults)
  function update(next:T[]){
    setStored({key:storageKey,order:next})
    try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{/* browser storage may be unavailable */}
  }
  const [dragging,setDragging]=useState<T|null>(null)
  const [over,setOver]=useState<T|null>(null)
  function dragStart(e:DragEvent,from:T){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',from);setDragging(from)}
  function dragEnd(){setDragging(null);setOver(null)}
  function target(to:T){return {
    onDragOver:(e:DragEvent)=>{if(dragging!==null){e.preventDefault();e.dataTransfer.dropEffect='move';setOver(to)}},
    onDrop:(e:DragEvent)=>{if(dragging!==null){e.preventDefault();update(moveColumn(order,dragging,to))}dragEnd()},
  }}
  return {order,update,reset:()=>update([...defaults]),dragStart,dragEnd,target,dragging,over}
}
/** FLIP only horizontal offsets after a user-driven reorder; no layout animation on data changes. */
export function useColumnMovement(ref:RefObject<HTMLTableElement|null>,order:readonly string[]) {
  const previous=useRef(new Map<string,number>())
  const signature=order.join('|')
  const priorSignature=useRef(signature)
  useLayoutEffect(()=>{
    const nodes=ref.current?.querySelectorAll<HTMLElement>('[data-column-key]')
    if(!nodes)return
    const positions=new Map<string,number>()
    const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    for(const cell of nodes){
      const key=cell.dataset.columnKey
      if(!key)continue
      const x=cell.getBoundingClientRect().left, old=previous.current.get(key)
      positions.set(key,x)
      if(priorSignature.current!==signature&&!reduce&&old!==undefined&&old!==x&&cell.animate)cell.animate([{transform:'translateX('+(old-x)+'px)'},{transform:'translateX(0)'}],{duration:180,easing:'cubic-bezier(.22,1,.36,1)'})
    }
    previous.current=positions
    priorSignature.current=signature
  })
}
