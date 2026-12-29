import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Animate actual content-height changes without keeping removed results in the DOM.
 * Intrinsic height is used until measured; unrelated scroll containers are untouched.
 */
export function StableRegion({children,className}:{children:ReactNode;className?:string}) {
  const inner=useRef<HTMLDivElement>(null)
  const [height,setHeight]=useState<number>()
  useLayoutEffect(()=>{
    const node=inner.current
    if(!node||typeof ResizeObserver==='undefined')return
    const measure=()=>setHeight(Math.ceil(node.getBoundingClientRect().height))
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(node)
    return ()=>observer.disconnect()
  },[])
  return <div className={cn('ui-stable-region',className)} style={{height}}><div ref={inner} className="flow-root min-w-0">{children}</div></div>
}
