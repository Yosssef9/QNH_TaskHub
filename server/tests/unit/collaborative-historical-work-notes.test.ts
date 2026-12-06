import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collaborationRepository, type CollaborativeAssignmentRow } from '../../src/modules/collaboration/collaboration.repository.js';
import { generalTaskAssignmentsRepository as general } from '../../src/modules/general-task-assignments/general-task-assignments.repository.js';
import { taskProxiesRepository } from '../../src/modules/general-task-assignments/task-proxies.repository.js';
import { resolveTaskAccess, type ResolvedTaskAccess } from '../../src/modules/meeting-action-items/meeting-action-items.access.js';
import { taskDetailsRepository } from '../../src/modules/task-details/task-details.repository.js';
import { taskDetailsService } from '../../src/modules/task-details/task-details.service.js';
import { tasksRepository } from '../../src/modules/tasks/tasks.repository.js';
import { OWNER, ASSIGNEE, TASK, SUBTASK, taskRecord, subtaskRecord, actionContext } from '../fixtures/meeting-action-items.fixture.js';

vi.mock('../../src/modules/meeting-action-items/meeting-action-items.access.js', () => ({ resolveTaskAccess: vi.fn() }));
const PEER = 301, PROXY = 302, SIBLING = SUBTASK + 1;
const relation = { taskId:TASK, ownerUserId:OWNER, assigneeUserId:ASSIGNEE, assignedByUserId:OWNER,
  assignedAtUtc:'2026-10-01T00:00:00Z', rowVersion:'0x0000000000000001' };
const createdAtUtc = '2026-10-28T07:00:00Z';
const notes = [
  {id:1, subtaskId:SUBTASK, authorUserId:ASSIGNEE, authorName:'Original author', content:'Original note', createdAtUtc, editedAtUtc:null, editVersion:0},
  {id:2, subtaskId:SUBTASK, authorUserId:OWNER, authorName:'Owner', content:'Private owner note', createdAtUtc, editedAtUtc:null, editVersion:0},
  {id:3, subtaskId:SIBLING, authorUserId:ASSIGNEE, authorName:'Original author', content:'Sibling note', createdAtUtc, editedAtUtc:null, editVersion:0},
];
function access(role: ResolvedTaskAccess['capabilities']['role']='ASSIGNEE', overrides: Partial<ResolvedTaskAccess> = {}): ResolvedTaskAccess {
  return { ownerUserId:OWNER, context:null, generalAssignment:relation, collaborationActive:true,
    capabilities:{role, canEditDetails:role==='OWNER', canManageSubtasks:role==='OWNER', canCompleteSubtasks:false,
      canUploadAttachments:false, canDeleteAnyAttachment:false, canCompleteTask:false,
      canChangeNonCompletionStatus:false, canDeleteRestoreTask:false}, ...overrides };
}
function member(assigneeUserId: number, subtaskId: number|null, overrides: Partial<CollaborativeAssignmentRow> = {}): CollaborativeAssignmentRow {
  return { id:assigneeUserId, taskId:TASK, subtaskId, assigneeUserId, proxyUserId:null, state:'TODO', isActive:true,
    assignmentOrigin:'INHERITED', completedAtUtc:null, assignedAtUtc:new Date('2026-12-03T04:21:24Z'), ...overrides };
}
beforeEach(() => {
  vi.mocked(resolveTaskAccess).mockResolvedValue(access());
  vi.spyOn(tasksRepository,'findOwnedById').mockResolvedValue(taskRecord());
  vi.spyOn(taskDetailsRepository,'listSubtasks').mockResolvedValue([
    {...subtaskRecord(), workNotes:'Unattributed historical text'},
    {...subtaskRecord(), id:SIBLING},
  ]);
  vi.spyOn(taskDetailsRepository,'listAttachments').mockResolvedValue([]);
  vi.spyOn(taskDetailsRepository,'listActivity').mockResolvedValue([]);
  vi.spyOn(taskDetailsRepository,'findCreator').mockResolvedValue({userId:OWNER,userName:'Owner',userCode:'100'});
  vi.spyOn(general,'listWorkNoteEntries').mockResolvedValue(notes);
  vi.spyOn(general,'listCompletionSummaryEntries').mockResolvedValue([]);
  vi.spyOn(general,'visibleSubtaskIds').mockResolvedValue([SUBTASK]);
  vi.spyOn(taskProxiesRepository,'grants').mockResolvedValue([]);
  vi.spyOn(collaborationRepository,'visibleChildIds').mockResolvedValue([SUBTASK]);
  vi.spyOn(collaborationRepository,'activeAssignments').mockResolvedValue([member(ASSIGNEE,SUBTASK), member(PEER,SUBTASK)]);
});
afterEach(() => vi.restoreAllMocks());

describe('Historical work notes after collaborative activation', () => {
  it('returns the original note with unchanged identity, author, date and content to its current child executor', async () => {
    const details = await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.subtasks.map(child=>child.id)).toEqual([SUBTASK]);
    expect(details.subtasks[0]?.workNoteEntries).toEqual([notes[0]]);
    expect(details.subtasks[0]?.workNotes).toBeNull();
  });
  it('does not disclose original notes to a newly assigned peer on the same subtask', async () => {
    const details = await taskDetailsService.get(PEER,TASK);
    expect(details.subtasks[0]?.workNoteEntries).toEqual([]);
  });
  it('keeps all original notes and legacy text visible to the owner', async () => {
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('OWNER'));
    const details = await taskDetailsService.get(OWNER,TASK);
    expect(details.subtasks.map(child=>child.workNoteEntries)).toEqual([[notes[0],notes[1]],[notes[2]]]);
    expect(details.subtasks[0]?.workNotes).toBe('Unattributed historical text');
  });
  it('does not restore notes to a former assignee with only parent membership', async () => {
    vi.mocked(collaborationRepository.visibleChildIds).mockResolvedValue([]);
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([member(ASSIGNEE,null),member(PEER,SUBTASK)]);
    expect((await taskDetailsService.get(ASSIGNEE,TASK)).subtasks).toEqual([]);
  });
  it('does not expose historical notes from an inactive child assignment', async () => {
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([member(ASSIGNEE,SUBTASK,{isActive:false}),member(PEER,SUBTASK)]);
    const details = await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.subtasks[0]?.workNoteEntries).toEqual([]);
  });
  it('does not treat a proxy as the original direct executor', async () => {
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([member(ASSIGNEE,SUBTASK,{proxyUserId:PROXY})]);
    const details = await taskDetailsService.get(PROXY,TASK);
    expect(details.subtasks[0]?.workNoteEntries).toEqual([]);
  });
  it('denies original note content even when a meeting viewer has a stale matching child row', async () => {
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('VIEWER',{context:actionContext(),generalAssignment:null}));
    const details = await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.subtasks[0]?.workNoteEntries).toEqual([]);
  });
  it('does not expose work notes through a share', async () => {
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('VIEWER',{sharedPermission:'VIEW'}));
    const details = await taskDetailsService.get(PEER,TASK);
    expect(details.subtasks.every(child=>child.workNoteEntries?.length===0 && child.workNotes===null)).toBe(true);
  });
  it('fails closed even if a collaborative task has no legacy assignment relation', async () => {
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('ASSIGNEE',{generalAssignment:null}));
    const details = await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.subtasks.map(child=>child.id)).toEqual([SUBTASK]);
    expect(details.subtasks[0]?.workNoteEntries).toEqual([notes[0]]);
  });
  it('keeps non-collaborative child visibility and existing note history unchanged', async () => {
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('ASSIGNEE',{collaborationActive:false}));
    const details = await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.subtasks.map(child=>child.id)).toEqual([SUBTASK]);
    expect(details.subtasks[0]?.workNoteEntries).toEqual([notes[0],notes[1]]);
    expect(details.subtasks[0]?.workNotes).toBe('Unattributed historical text');
  });
  it('rejects a user who no longer has any task access', async () => {
    vi.mocked(resolveTaskAccess).mockResolvedValue(null);
    await expect(taskDetailsService.get(ASSIGNEE,TASK)).rejects.toMatchObject({statusCode:404});
  });
});
