import { useId, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { cn } from '@/lib/cn'

/** A compact, accessible view switcher with a shared sliding selection surface. */
export function SegmentedTabs<T extends string>({options,value,onChange,label,className}:{
  options:readonly {value:T;label:ReactNode}[];value:T;onChange:(value:T)=>void;label:string;className?:string
}) {
  const layoutId=useId()
  const reduced=useReducedMotion()
  return <div role="group" aria-label={label} className={cn('inline-flex max-w-full min-w-0 flex-nowrap items-center gap-0.5 overflow-x-auto rounded-lg bg-muted/70 p-0.5',className)}>
    {options.map(option=><button key={option.value} type="button" aria-pressed={value===option.value} onClick={()=>{if(value!==option.value)onChange(option.value)}}
      className={cn('relative isolate flex flex-none min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',value===option.value?'text-primary':'text-muted-foreground hover:text-foreground')}>
      {value===option.value&&<motion.span layoutId={layoutId} transition={reduced?{duration:0}:{type:'spring',stiffness:460,damping:38}} className="absolute inset-0 -z-10 rounded-md bg-card shadow-sm" aria-hidden="true"/>}
      {option.label}
    </button>)}
  </div>
}
