import type { ManagementBreakdown } from './oversight.api'

/** The original status counts remain available for filtering and tooltips.
 * Do not infer how overdue was distributed from a total or older API response. */
export function breakdownSegments(row: ManagementBreakdown) {
  const valid = Number.isInteger(row.overdueTodo) && Number.isInteger(row.overdueInProgress)
    && row.overdueTodo >= 0 && row.overdueTodo <= row.todo
    && row.overdueInProgress >= 0 && row.overdueInProgress <= row.inProgress
    && row.overdueTodo + row.overdueInProgress === row.overdue
  return [
    {key:'todo',count:row.todo-(valid?row.overdueTodo:0)},
    {key:'inProgress',count:row.inProgress-(valid?row.overdueInProgress:0)},
    {key:'done',count:row.done},
    {key:'cancelled',count:row.cancelled},
    {key:'overdue',count:valid?row.overdue:0},
  ] as const
}
