import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Keep children mounted so form values and height are preserved during the exit. */
export function CollapseContent({open,children,className,id}:{
  open:boolean;children:ReactNode;className?:string;id?:string
}) {
  const fallbackId=useId()
  return <div id={id??fallbackId} data-open={open} aria-hidden={!open} inert={!open} className={cn('ui-collapse',className)}>
    <div className="ui-collapse-inner">{children}</div>
  </div>
}
