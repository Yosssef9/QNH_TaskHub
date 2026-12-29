import { UserRound } from 'lucide-react'
import { cn } from '@/lib/cn'

export function EmployeeAvatar({name,className}:{name:string;className?:string}) {
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]??'').join('')
  return <span aria-hidden="true" className={cn('grid size-7 shrink-0 place-items-center rounded-full border border-primary/10 bg-primary/8 text-[10px] font-semibold text-primary uppercase',className)}>
    {initials||<UserRound className="size-3.5"/>}
  </span>
}
