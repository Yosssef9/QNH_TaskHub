import { beforeEach, describe, expect, it, vi } from 'vitest';
import { oversightCapabilities } from '../../src/modules/oversight/oversight.policy.js';
import { assignedEmployeePredicate, oversightRepository } from '../../src/modules/oversight/oversight.repository.js';
import { resolveTaskAccess } from '../../src/modules/meeting-action-items/meeting-action-items.access.js';
import { meetingActionItemsRepository } from '../../src/modules/meeting-action-items/meeting-action-items.repository.js';
import { generalTaskAssignmentsRepository as general } from '../../src/modules/general-task-assignments/general-task-assignments.repository.js';
import { taskDetailsRepository } from '../../src/modules/task-details/task-details.repository.js';
import { taskDetailsService } from '../../src/modules/task-details/task-details.service.js';
import { tasksRepository } from '../../src/modules/tasks/tasks.repository.js';
import { mockNoAdditionalTaskGrants } from '../fixtures/legacy-task-access.fixture.js';
import { taskRecord, subtaskRecord, attachmentRecord } from '../fixtures/meeting-action-items.fixture.js';
import { assertDiscussionAccess } from '../../src/modules/task-discussions/task-discussions.policy.js';

const OWNER=100, ACTOR=200,TASK=42;
const relation={taskId:TASK,ownerUserId:OWNER,assigneeUserId:300,assignedByUserId:OWNER,assignedAtUtc:'2026-12-27T00:00:00Z',rowVersion:'0x01'};
beforeEach(()=>{
  mockNoAdditionalTaskGrants();
  vi.spyOn(meetingActionItemsRepository,'findContext').mockResolvedValue(null);
  vi.spyOn(general,'findContext').mockResolvedValue(relation);
  vi.spyOn(general,'hasAccessToTask').mockResolvedValue(false);
});
describe('Task oversight permissions',()=>{
  it('read-only does not grant any write capability',()=>{
    const c=oversightCapabilities('READ_ONLY');
    expect(c.role).toBe('VIEWER');
    for (const [key,value] of Object.entries(c)) if (key!=='role') expect(value).toBe(false);
  });
  it('editor manages metadata and children without impersonating the owner or executor',()=>{
    expect(oversightCapabilities('EDIT')).toMatchObject({
      role:'VIEWER',canEditDetails:true,canManageSubtasks:true,canChangeNonCompletionStatus:true,
      canCompleteTask:false,canCompleteSubtasks:false,canDeleteRestoreTask:false,
      canDeleteAnyAttachment:false,canUploadAttachments:false,
    });
  });
  it('requires a current group grant and revokes immediately when it disappears',async()=>{
    const grant=vi.mocked(oversightRepository.grant);
    grant.mockResolvedValueOnce({ownerUserId:OWNER,permission:'EDIT'});
    expect(await resolveTaskAccess(ACTOR,TASK)).toMatchObject({ownerUserId:OWNER,oversightPermission:'EDIT',capabilities:{role:'VIEWER',canEditDetails:true}});
    expect(await resolveTaskAccess(ACTOR,TASK)).toBeNull();
  });
  it('does not revoke an independent executor grant',async()=>{
    vi.mocked(general.hasAccessToTask).mockResolvedValue(true);
    vi.mocked(general.findContext).mockResolvedValue({...relation,assigneeUserId:ACTOR});
    vi.mocked(oversightRepository.grant).mockResolvedValueOnce({ownerUserId:OWNER,permission:'READ_ONLY'});
    expect((await resolveTaskAccess(ACTOR,TASK))?.capabilities.canCompleteTask).toBe(true);
    expect((await resolveTaskAccess(ACTOR,TASK))?.capabilities.canCompleteTask).toBe(true);
  });
  it('never asks for oversight access to deleted tasks',async()=>{
    expect(await resolveTaskAccess(ACTOR,TASK,true)).toBeNull();
    expect(oversightRepository.grant).not.toHaveBeenCalled();
  });
  it('excludes KPI, meeting, deleted, unassigned and owner-only scopes in the shared SQL predicate',()=>{
    expect(assignedEmployeePredicate).toContain('t.kpi_instance_id IS NULL');
    expect(assignedEmployeePredicate).toContain('t.deleted_at_utc IS NULL');
    expect(assignedEmployeePredicate).toContain('TM_meeting_action_items');
    expect(assignedEmployeePredicate).toContain('ca.is_active=1');
    expect(assignedEmployeePredicate).toContain('ca.assignee_user_id<>t.owner_user_id');
    expect(assignedEmployeePredicate).toContain('g.assignee_user_id<>t.owner_user_id');
    expect(assignedEmployeePredicate).toContain('s.deleted_at_utc IS NULL');
  });
  it('reads both sibling subtask histories and attachments without revealing private list IDs',async()=>{
    vi.mocked(oversightRepository.grant).mockResolvedValue({ownerUserId:OWNER,permission:'READ_ONLY'});
    vi.spyOn(tasksRepository,'findOwnedById').mockResolvedValue(taskRecord({id:TASK}));
    vi.spyOn(taskDetailsRepository,'listSubtasks').mockResolvedValue([{...subtaskRecord(),id:1,taskId:TASK},{...subtaskRecord(),id:2,taskId:TASK}]);
    vi.spyOn(taskDetailsRepository,'listAttachments').mockResolvedValue([attachmentRecord({subtaskId:2,taskId:null})]);
    vi.spyOn(taskDetailsRepository,'listActivity').mockResolvedValue([]);
    vi.spyOn(taskDetailsRepository,'findCreator').mockResolvedValue(null);
    vi.spyOn(general,'listWorkNoteEntries').mockResolvedValue([{id:1,subtaskId:2,authorUserId:300,authorName:'Employee',content:'Submitted',createdAtUtc:'2026-12-27T00:00:00Z',editedAtUtc:null,editVersion:0}]);
    vi.spyOn(general,'listCompletionSummaryEntries').mockResolvedValue([]);
    const details=await taskDetailsService.get(ACTOR,TASK);
    expect(details.task.listId).toBeNull();
    expect(details.subtasks).toHaveLength(2);
    expect(details.subtasks[1]?.workNoteEntries?.[0]?.content).toBe('Submitted');
    expect(details.attachments).toHaveLength(1);
    expect(details.capabilities.canEditDetails).toBe(false);
  });
  it('does not grant discussion access to oversight-only members',async()=>{
    vi.mocked(oversightRepository.grant).mockResolvedValue({ownerUserId:OWNER,permission:'EDIT'});
    await expect(assertDiscussionAccess(ACTOR,{taskId:TASK,subtaskId:null})).rejects.toMatchObject({code:'DISCUSSION_NOT_FOUND'});
  });
});
