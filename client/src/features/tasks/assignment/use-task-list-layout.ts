import { useMemo, useState } from 'react'

export type TaskListLayout = 'ALL' | 'GROUPED' | 'TREE'

export function readTaskListLayout(listId: number | null): TaskListLayout {
  if (listId === null) return 'ALL'
  try {
    const saved = window.localStorage.getItem(`taskhub:task-layout:${listId}`)
    return saved === 'TREE' || saved === 'GROUPED' ? saved : 'ALL'
  } catch { return 'ALL' }
}

/** List IDs are stable; never write one list's selection into another list's key. */
export function useTaskListLayout(listId: number | null) {
  const saved = useMemo(() => readTaskListLayout(listId), [listId])
  const [choices, setChoices] = useState<Record<number, TaskListLayout>>({})
  const layout = listId === null ? 'ALL' : choices[listId] ?? saved
  const change = (next: TaskListLayout) => {
    if (listId === null) return
    setChoices(current => ({ ...current, [listId]: next }))
    try { window.localStorage.setItem(`taskhub:task-layout:${listId}`, next) } catch { /* Session choice still works. */ }
  }
  return [layout, change] as const
}
