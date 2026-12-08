/** Individual collaborative activity is visible to the owner, or to its current
 * assignee only. The event payload never contains private note bodies or file keys.
 * A subtask-only assignee cannot see events for sibling subtasks.
 */
export interface TaskActivityVisibilityRecord {
  activityType: string;
  eventDataJson: string | null;
}

/** Estimate changes are private to the employee whose estimate changed, or
 * to the task owner (owner is handled by the Task Details service). Visibility
 * also requires a currently active assignment for the same task/subtask scope.
 * Missing or malformed event identities must never expose history to a peer.
 */
export function canViewExpectedFinishActivity(
  event: TaskActivityVisibilityRecord,
  actorId: number,
  visibleChildIds: ReadonlySet<number>,
  hasMainAssignment: boolean,
): boolean {
  if (event.activityType !== 'EXPECTED_FINISH_CHANGED' || !event.eventDataJson) return false;
  let payload: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(event.eventDataJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    payload = parsed as Record<string, unknown>;
  } catch { return false; }
  if (typeof payload.assigneeUserId !== 'number' || payload.assigneeUserId !== actorId) return false;
  if (payload.subtaskId === null) return hasMainAssignment;
  if (typeof payload.subtaskId !== 'number' || !Number.isSafeInteger(payload.subtaskId)) return false;
  return visibleChildIds.has(payload.subtaskId);
}

export function canViewCollaborativeActivity(
  event: TaskActivityVisibilityRecord,
  actorId: number,
  visibleChildIds: ReadonlySet<number>,
  proxyChildPrincipals: ReadonlyMap<number, ReadonlySet<number>> = new Map(),
  proxyMainPrincipalIds: ReadonlySet<number> = new Set<number>(),
  hasMainAssignment = false,
  directChildIds: ReadonlySet<number> = visibleChildIds,
): boolean {
  if (event.activityType === 'EXPECTED_FINISH_CHANGED')
    return canViewExpectedFinishActivity(event, actorId, directChildIds, hasMainAssignment);
  if (event.activityType === 'CREATED' || event.activityType === 'STATUS_CHANGED' ||
      event.activityType === 'COLLAB_PARENT_STATUS_CHANGED' || event.activityType === 'COLLAB_ENABLED') return true;
  const childMetadataEvent = ['SUBTASK_CREATED','SUBTASK_UPDATED','SUBTASK_DELETED',
    'SUBTASK_COMPLETED','SUBTASK_REOPENED'].includes(event.activityType);
  if (!event.activityType.startsWith('COLLAB_') && !childMetadataEvent) return false;
  let data: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = event.eventDataJson ? JSON.parse(event.eventDataJson) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
  } catch { return false; }
  if (!data) return false;
  if (childMetadataEvent) return data.subtaskId != null && visibleChildIds.has(Number(data.subtaskId));
  if (event.activityType === 'COLLAB_SUBTASK_COMPLETED' || event.activityType === 'COLLAB_SUBTASK_REOPENED' ||
      event.activityType === 'COLLAB_TEAM_MODE_CHANGED')
    return data.subtaskId !== null && data.subtaskId !== undefined &&
      visibleChildIds.has(Number(data.subtaskId));
  if (typeof data.assigneeUserId!=='number') return false;
  if (data.subtaskId === null) return (data.assigneeUserId === actorId && hasMainAssignment) ||
    proxyMainPrincipalIds.has(data.assigneeUserId);
  if (typeof data.subtaskId!=='number' || !visibleChildIds.has(data.subtaskId)) return false;
  return (data.assigneeUserId === actorId && directChildIds.has(data.subtaskId)) ||
    Boolean(proxyChildPrincipals.get(data.subtaskId)?.has(data.assigneeUserId));
}



/** Only the actor's own historical work events in a currently held direct scope.
 * Explicit scope is mandatory for child events; missing/malformed IDs fail closed. */
export function canViewHistoricalActivity(
  event: TaskActivityVisibilityRecord & {actorUserId:number}, actorId:number,
  scopes:ReadonlySet<number|null>, isAssignee:boolean,
):boolean {
  if (!isAssignee || event.actorUserId!==actorId || !event.eventDataJson) return false;
  let data:Record<string,unknown>;
  try {
    const parsed:unknown=JSON.parse(event.eventDataJson);
    if (!parsed || typeof parsed!=='object' || Array.isArray(parsed)) return false;
    data=parsed as Record<string,unknown>;
  } catch {return false;}
  if (['COMPLETION_SUMMARY_UPDATED','COMPLETION_SUMMARY_EDITED','COMPLETION_SUMMARY_DELETED'].includes(event.activityType))
    return scopes.has(null);
  if (!['SUBTASK_WORK_NOTES_UPDATED','SUBTASK_WORK_NOTE_EDITED','SUBTASK_WORK_NOTE_DELETED',
    'ATTACHMENT_ADDED','ATTACHMENT_REMOVED'].includes(event.activityType)) return false;
  if (data.subtaskId===null) return event.activityType.startsWith('ATTACHMENT_') && scopes.has(null);
  return typeof data.subtaskId==='number' && Number.isSafeInteger(data.subtaskId) && scopes.has(data.subtaskId);
}
