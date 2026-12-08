/** Historical authored work stays private to its author and task owner.
 * A direct, currently active assignment in the same scope is required for
 * non-owners. A proxy grant, shared link or historical authorship alone is not authority.
 * This policy does not grant access to unattributed legacy text. */
export interface HistoricalAssignmentScope {
  isActive: boolean;
  assigneeUserId: number;
  subtaskId: number | null;
}
export function directHistoricalScopes(actorId: number, members: readonly HistoricalAssignmentScope[]): ReadonlySet<number | null> {
  return new Set(members.filter(member => member.isActive && member.assigneeUserId === actorId)
    .map(member => member.subtaskId));
}
export function canReadHistoricalWork(input: {
  actorId: number; ownerId: number; authorId: number; subtaskId: number | null;
  isAssignee: boolean; externalShare: boolean; scopes: ReadonlySet<number | null>;
}): boolean {
  if (input.actorId === input.ownerId) return true;
  return !input.externalShare && input.isAssignee && input.authorId === input.actorId &&
    input.scopes.has(input.subtaskId);
}
