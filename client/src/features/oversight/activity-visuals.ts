import { CalendarClock, CheckCircle2, ClipboardList, FileText, FilePlus, UsersRound, UserRoundMinus, ListChecks, MessageSquareText, RefreshCw, type LucideIcon } from 'lucide-react'
import type { ActivityCategory } from './oversight.api'

export const activityVisuals:Record<ActivityCategory,{icon:LucideIcon;tone:string}> = {
  CREATED:{icon:FilePlus,tone:'text-emerald-600 dark:text-emerald-300'},
  ASSIGNED:{icon:UsersRound,tone:'text-sky-600 dark:text-sky-300'},
  REMOVED:{icon:UserRoundMinus,tone:'text-destructive'},
  STATUS:{icon:RefreshCw,tone:'text-sky-600 dark:text-sky-300'},
  COMPLETED:{icon:CheckCircle2,tone:'text-emerald-600 dark:text-emerald-300'},
  REOPENED:{icon:RefreshCw,tone:'text-amber-600 dark:text-amber-300'},
  SUBTASK:{icon:ListChecks,tone:'text-primary'},
  DATES:{icon:CalendarClock,tone:'text-amber-600 dark:text-amber-300'},
  WORK:{icon:MessageSquareText,tone:'text-primary'},
  FILES:{icon:FileText,tone:'text-primary'},
  OTHER:{icon:ClipboardList,tone:'text-muted-foreground'},
}
