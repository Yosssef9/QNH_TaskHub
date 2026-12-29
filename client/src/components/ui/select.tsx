import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp, Circle, Clock3, CheckCircle2, XCircle, Eye, Pencil, ListFilter, AlertTriangle, CalendarCheck2, CalendarDays, CalendarX2, Flag, type LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useDialogFloatingContainer } from '@/components/ui/dialog'
import { cn } from '@/lib/cn'

export function Select({ dir, ...props }: ComponentProps<typeof SelectPrimitive.Root>) {
  const { i18n } = useTranslation()
  return <SelectPrimitive.Root dir={dir ?? i18n.dir()} {...props} />
}

export function SelectValue({ className, ...props }: ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value className={cn('min-w-0 flex-1 text-start', className)} {...props} />
}

export const SelectTrigger = forwardRef<
  HTMLButtonElement,
  ComponentProps<typeof SelectPrimitive.Trigger>
>(({ children, className, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      'border-input bg-background transition-colors hover:border-primary/40 data-[state=open]:border-primary/60 focus-visible:border-ring focus-visible:ring-ring/30 group flex h-10 w-full items-center justify-between gap-2 rounded-md border px-3 text-start text-sm shadow-xs outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown aria-hidden="true" className="text-muted-foreground size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
))
SelectTrigger.displayName = 'SelectTrigger'

export const SelectContent = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof SelectPrimitive.Content>
>(function SelectContent({ children, className, position = 'popper', ...props }, ref) {
  // Keep dropdowns inside an active modal's focus scope (including full-screen chat).
  const dialogContainer = useDialogFloatingContainer()
  return <SelectPrimitive.Portal container={dialogContainer ?? undefined}>
    <SelectPrimitive.Content
      ref={ref}
      position={position}
      className={cn(
        'ui-popover-motion bg-popover text-popover-foreground z-50 max-h-80 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border text-start shadow-xl',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ScrollUpButton className="flex h-7 items-center justify-center">
        <ChevronUp aria-hidden="true" className="size-4" />
      </SelectPrimitive.ScrollUpButton>
      <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      <SelectPrimitive.ScrollDownButton className="flex h-7 items-center justify-center">
        <ChevronDown aria-hidden="true" className="size-4" />
      </SelectPrimitive.ScrollDownButton>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
})
SelectContent.displayName = 'SelectContent'

// Explicit semantic codes shared by feature dropdowns. Existing custom labels
// (including TaskStatusIndicator/TaskPriorityIndicator) are left untouched.
const semanticOptions:Record<string,{icon:LucideIcon;tone:string}> = {
  ALL:{icon:ListFilter,tone:'text-muted-foreground'},TODO:{icon:Circle,tone:'text-muted-foreground'},
  IN_PROGRESS:{icon:Clock3,tone:'text-info-foreground'},DONE:{icon:CheckCircle2,tone:'text-success-foreground'},
  CANCELLED:{icon:XCircle,tone:'text-destructive'},EDIT:{icon:Pencil,tone:'text-primary'},
  READ_ONLY:{icon:Eye,tone:'text-muted-foreground'},OVERDUE:{icon:AlertTriangle,tone:'text-destructive'},
  TODAY:{icon:CalendarCheck2,tone:'text-info-foreground'},UPCOMING:{icon:CalendarDays,tone:'text-success-foreground'},
  NO_DATE:{icon:CalendarX2,tone:'text-muted-foreground'},LOW:{icon:Flag,tone:'text-info-foreground'},
  MEDIUM:{icon:Flag,tone:'text-warning-foreground'},HIGH:{icon:Flag,tone:'text-destructive'},
}
export const SelectItem = forwardRef<HTMLDivElement, ComponentProps<typeof SelectPrimitive.Item>>(
  ({ children, className, ...props }, ref) => {
    const semantic=typeof children==='string'?semanticOptions[props.value]:undefined
    const Icon=semantic?.icon
    return <SelectPrimitive.Item
      ref={ref}
      className={cn(
        'focus:bg-accent focus:text-accent-foreground data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary relative flex cursor-pointer items-center rounded-md min-h-9 py-2 ps-2 pe-8 transition-colors text-sm outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{Icon?<span className="inline-flex min-w-0 items-center gap-2"><Icon aria-hidden="true" className={cn('size-4 shrink-0',semantic?.tone)}/><span className="truncate">{children}</span></span>:children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute end-2 inline-flex items-center">
        <Check aria-hidden="true" className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  },
)
SelectItem.displayName = 'SelectItem'

