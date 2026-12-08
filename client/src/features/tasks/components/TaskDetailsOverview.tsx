import type { ReactNode } from 'react'

/** Same reading order, columns and spacing for all task details. */
export function TaskDetailsOverview({ work, sidebar }: { work: ReactNode; sidebar: ReactNode }) {
  return <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,0.75fr)]">
    <main className="min-w-0 space-y-5">{work}</main>
    <aside className="min-w-0 space-y-5">{sidebar}</aside>
  </div>
}
