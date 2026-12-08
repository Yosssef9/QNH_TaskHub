import type { ReactNode } from 'react'
import type { TaskCompletionSummaryEntry } from '../types/task.types'
import type { CollaborativeMember, CollaborativeView } from './collaboration.api'

export interface HistoricalWork {
  legacy: string | null
  entries: readonly TaskCompletionSummaryEntry[]
  renderAttachments?: (noteId:number)=>ReactNode
}
export const emptyHistoricalWork: HistoricalWork = { legacy: null, entries: [] }

/** Identity includes the source table; SQL IDs can overlap. Never copy records. */
export interface WorkHistoryEntry extends TaskCompletionSummaryEntry {
  key: string
  assignmentId: number | null
}

export function originalWorkHistory(entries: readonly TaskCompletionSummaryEntry[]): WorkHistoryEntry[] {
  return orderedHistory(entries.map(entry => ({ ...entry, key: `original:${entry.id}`, assignmentId: null })))
}

function orderedHistory(entries: readonly WorkHistoryEntry[]): WorkHistoryEntry[] {
  return [...new Map(entries.map(entry => [entry.key, entry])).values()].sort((left, right) =>
    left.createdAtUtc.localeCompare(right.createdAtUtc) || left.key.localeCompare(right.key))
}

/** The API already enforces access. Scope filtering is a presentation boundary;
 * only same-task and same-subtask memberships may appear in a single history. */
export function scopeHistoryAssignments(view: CollaborativeView, scope: number | null): Set<number> {
  return new Set(view.members.filter(member => member.subtaskId === scope).map(member => member.id))
}

export function rowHistoryAssignments(row: CollaborativeMember): Set<number> {
  return new Set([row.id])
}

export function buildWorkHistory(history: HistoricalWork, view: CollaborativeView,
  assignmentIds: ReadonlySet<number>): WorkHistoryEntry[] {
  const entries: WorkHistoryEntry[] = [
    ...originalWorkHistory(history.entries),
    ...view.notes.filter(entry => assignmentIds.has(entry.assignmentId)).map(entry => ({
      id: entry.id, key: `collaborative:${entry.id}`, assignmentId: entry.assignmentId,
      authorUserId: entry.authorUserId, authorName: entry.authorName ?? `#${entry.authorUserId}`,
      content: entry.note, createdAtUtc: entry.createdAtUtc, editedAtUtc: entry.editedAtUtc,
      editVersion: entry.editVersion,
    })),
  ]
  return orderedHistory(entries)
}


