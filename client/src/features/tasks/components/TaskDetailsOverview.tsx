import type { ReactNode } from 'react'

/** Same reading order, columns and spacing for all task details. */
export function TaskDetailsOverview({ work, sidebar }: { work: ReactNode; sidebar: ReactNode }) {
  return <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.38fr)]">
    <main className="min-w-0 space-y-3">{work}</main>
    <aside className="min-w-0 space-y-3">{sidebar}</aside>
  </div>
}

