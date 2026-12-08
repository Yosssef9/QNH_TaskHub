import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collaborationRepository, type CollaborativeAssignmentRow } from '../../src/modules/collaboration/collaboration.repository.js';
import { generalTaskAssignmentsRepository as general } from '../../src/modules/general-task-assignments/general-task-assignments.repository.js';
import { taskProxiesRepository } from '../../src/modules/general-task-assignments/task-proxies.repository.js';
import { resolveTaskAccess, type ResolvedTaskAccess } from '../../src/modules/meeting-action-items/meeting-action-items.access.js';
import { taskDetailsRepository } from '../../src/modules/task-details/task-details.repository.js';
import { taskDetailsService } from '../../src/modules/task-details/task-details.service.js';
import { tasksRepository } from '../../src/modules/tasks/tasks.repository.js';
import * as storage from "../../src/modules/task-details/attachment-storage.js";
import { OWNER, ASSIGNEE, TASK, SUBTASK, FILE, taskRecord, subtaskRecord, attachmentRecord, actionContext } from '../fixtures/meeting-action-items.fixture.js';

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
    expect(details.subtasks).toEqual([]);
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


describe('Preserved main summaries and original files', () => {
  const summaries = [
    {id:10, authorUserId:ASSIGNEE, authorName:'Original author', content:'Original summary', createdAtUtc, editedAtUtc:null, editVersion:0},
    {id:11, authorUserId:PEER, authorName:'Peer', content:'Private summary', createdAtUtc, editedAtUtc:null, editVersion:0},
  ];
  const ownFile=attachmentRecord({id:FILE,taskId:null,subtaskId:SUBTASK,uploadedByUserId:ASSIGNEE});
  const peerFile=attachmentRecord({id:'33333333-3333-4333-8333-333333333333',taskId:null,subtaskId:SUBTASK,uploadedByUserId:PEER});
  beforeEach(()=>{
    vi.mocked(general.listCompletionSummaryEntries).mockResolvedValue(summaries);
    vi.mocked(tasksRepository.findOwnedById).mockResolvedValue(taskRecord({completionSummary:'Unattributed summary'}));
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([
      member(ASSIGNEE,null),member(ASSIGNEE,SUBTASK),member(PEER,SUBTASK),
    ]);
    vi.mocked(taskDetailsRepository.listAttachments).mockResolvedValue([ownFile,peerFile]);
    vi.spyOn(taskDetailsRepository,'findAttachmentAccess').mockResolvedValue({taskId:TASK,ownerUserId:OWNER,subtaskId:SUBTASK,uploadedByUserId:ASSIGNEE});
    vi.spyOn(taskDetailsRepository,'findAttachment').mockResolvedValue(ownFile);
    vi.spyOn(storage,'readAttachment').mockResolvedValue(Buffer.from('original'));
  });
  it('restores the original author’s summary and file without exposing another author’s history',async()=>{
    const details=await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.completionSummaryEntries).toEqual([summaries[0]]);
    expect(details.task.completionSummary).toBeNull();
    expect(details.attachments.map(file=>file.id)).toEqual([FILE]);
    expect((await taskDetailsService.download(ASSIGNEE,FILE)).buffer.toString()).toBe('original');
  });
  it('keeps the owner’s full original history',async()=>{
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('OWNER'));
    const details=await taskDetailsService.get(OWNER,TASK);
    expect(details.completionSummaryEntries).toEqual(summaries);
    expect(details.task.completionSummary).toBe('Unattributed summary');
    expect(details.attachments).toHaveLength(2);
  });
  it('does not confuse child membership with main assignment authorization',async()=>{
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([member(ASSIGNEE,SUBTASK)]);
    expect((await taskDetailsService.get(ASSIGNEE,TASK)).completionSummaryEntries).toEqual([]);
  });
  it('does not grant access to a peer via a known file URL',async()=>{
    const details=await taskDetailsService.get(PEER,TASK);
    expect(details.completionSummaryEntries).toEqual([]);
    expect(details.attachments.map(file=>file.id)).toEqual([peerFile.id]);
    await expect(taskDetailsService.download(PEER,FILE)).rejects.toMatchObject({statusCode:404});
    expect(storage.readAttachment).not.toHaveBeenCalled();
  });
  it('does not restore access after revocation or via a new proxy',async()=>{
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([member(ASSIGNEE,SUBTASK,{isActive:false}),member(PEER,SUBTASK,{proxyUserId:ASSIGNEE})]);
    await expect(taskDetailsService.download(ASSIGNEE,FILE)).rejects.toMatchObject({statusCode:404});
    expect((await taskDetailsService.get(ASSIGNEE,TASK)).attachments).toEqual([]);
  });
  it('keeps direct assigned access when the same employee also has a share',async()=>{
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('ASSIGNEE',{sharedPermission:'VIEW'}));
    const details=await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.completionSummaryEntries).toEqual([summaries[0]]);
    expect(details.attachments.map(file=>file.id)).toEqual([FILE]);
    expect((await taskDetailsService.download(ASSIGNEE,FILE)).buffer.toString()).toBe('original');
  });
  it('denies share-only access to original private files and notes',async()=>{
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('VIEWER',{sharedPermission:'VIEW'}));
    const details=await taskDetailsService.get(ASSIGNEE,TASK);
    expect(details.completionSummaryEntries).toEqual([]);
    expect(details.attachments).toEqual([]);
    await expect(taskDetailsService.download(ASSIGNEE,FILE)).rejects.toMatchObject({statusCode:404});
  });
});



describe('Linked main-summary attachment privacy',()=>{
  const linked=attachmentRecord({id:FILE,taskId:TASK,subtaskId:null,uploadedByUserId:ASSIGNEE,completionSummaryEntryId:10});
  const generalFile=attachmentRecord({id:'44444444-4444-4444-8444-444444444444',taskId:TASK,subtaskId:null,uploadedByUserId:OWNER});
  beforeEach(()=>{
    vi.mocked(taskDetailsRepository.listAttachments).mockResolvedValue([linked,generalFile]);
    vi.spyOn(taskDetailsRepository,'findAttachmentAccess').mockResolvedValue({taskId:TASK,ownerUserId:OWNER,subtaskId:null,uploadedByUserId:ASSIGNEE,completionSummaryEntryId:10});
    vi.spyOn(taskDetailsRepository,'findAttachment').mockResolvedValue(linked);
    vi.spyOn(storage,'readAttachment').mockResolvedValue(Buffer.from('linked'));
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([member(ASSIGNEE,null),member(PEER,null)]);
  });
  it('keeps the original author’s main-summary file visible and downloadable',async()=>{
    expect((await taskDetailsService.get(ASSIGNEE,TASK)).attachments.map(file=>file.id)).toEqual([FILE,generalFile.id]);
    expect((await taskDetailsService.download(ASSIGNEE,FILE)).buffer.toString()).toBe('linked');
  });
  it('does not leak a linked main file to another collaborator or share-only viewer',async()=>{
    expect((await taskDetailsService.get(PEER,TASK)).attachments.map(file=>file.id)).toEqual([generalFile.id]);
    await expect(taskDetailsService.download(PEER,FILE)).rejects.toMatchObject({statusCode:404});
    vi.mocked(resolveTaskAccess).mockResolvedValue(access('VIEWER',{sharedPermission:'VIEW'}));
    expect((await taskDetailsService.get(ASSIGNEE,TASK)).attachments.map(file=>file.id)).toEqual([generalFile.id]);
    await expect(taskDetailsService.download(ASSIGNEE,FILE)).rejects.toMatchObject({statusCode:404});
  });
  it('does not let a child-only assignment expose a linked parent file',async()=>{
    vi.mocked(collaborationRepository.activeAssignments).mockResolvedValue([member(ASSIGNEE,SUBTASK)]);
    expect((await taskDetailsService.get(ASSIGNEE,TASK)).attachments.map(file=>file.id)).toEqual([generalFile.id]);
    await expect(taskDetailsService.download(ASSIGNEE,FILE)).rejects.toMatchObject({statusCode:404});
  });
});
