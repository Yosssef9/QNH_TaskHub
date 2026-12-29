import { withWorkUpdateFiles } from "../task-details/work-update-attachments.js";
import { withTransaction } from "../../database/transaction.js";
import { assertMayAssignOthers } from "../task-assignments/task-assign-others.permission.js";
import { sql } from "../../database/sql.js";
import type { DatabaseTransaction } from "../../database/types.js";
import { AppError } from "../../shared/errors/app-error.js";
import { resolveTaskAccess } from "../meeting-action-items/meeting-action-items.access.js";
import { meetingActionItemsRepository } from "../meeting-action-items/meeting-action-items.repository.js";
import { taskDetailsRepository } from "../task-details/task-details.repository.js";
import { tasksRepository } from "../tasks/tasks.repository.js";
import { assertTaskWritable } from "../tasks/tasks.policy.js";
import { generalTaskAssignmentsRepository as repo } from "./general-task-assignments.repository.js";
import { notifyGeneralTask, notifyRemovedAssignment, notifyTaskOwnerActivity } from "./general-task-assignments.email-events.js";
import { taskProxiesRepository } from "./task-proxies.repository.js";
import { collaborationRepository } from "../collaboration/collaboration.repository.js";

const missing = () => new AppError({statusCode:404,code:"TASK_NOT_FOUND",message:"Task not found."});
const denied = () => new AppError({statusCode:403,code:"TASK_ASSIGNMENT_FORBIDDEN",message:"Only the creator may manage assignments."});
export const creatorSelfAssignmentError = () => new AppError({statusCode:409,
  code:"SUBTASK_CREATOR_SELF_ASSIGNMENT",message:"The task creator cannot assign a subtask to themselves while another user is responsible for the main task."});

async function validateAssignee(userId: number, transaction: DatabaseTransaction) {
  if (!(await repo.isEligibleUser(userId, transaction))) {
    throw new AppError({statusCode:400,code:"TASK_ASSIGNEE_INVALID",message:"Select an active TaskHub user."});
  }
}

function nextAssigneeWillChange(previous:number|null,newExplicit:number|null,main:number|null,owner:number){
  return previous!==(newExplicit??main??owner);
}

export const generalTaskAssignmentsService = {
  async setProxy(actorUserId:number,taskId:number,subtaskId:number|null,proxyUserId:number|null){
    await withTransaction(async transaction=>{
      let access=await resolveTaskAccess(actorUserId,taskId,false,transaction);
      if(!access || !access.generalAssignment || access.context || access.collaborationActive ||
         access.ownerUserId===actorUserId) throw denied();
      const task=await tasksRepository.findOwnedForUpdate(transaction,access.ownerUserId,taskId);
      if(!task || task.kpiInstanceId!==null) throw missing();
      const currentAccess = await resolveTaskAccess(actorUserId,taskId,false,transaction);
      if (!currentAccess || !currentAccess.generalAssignment || currentAccess.context || currentAccess.collaborationActive ||
          currentAccess.ownerUserId !== access.ownerUserId || currentAccess.ownerUserId === actorUserId) throw denied();
      access = currentAccess;
      assertTaskWritable(task);
      let principal:number|null;
      if(subtaskId===null) principal=currentAccess.generalAssignment.assigneeUserId;
      else {
        const child=await taskDetailsRepository.findSubtask(access.ownerUserId,subtaskId,transaction);
        if(!child || Number(child.taskId)!==taskId) throw missing();
        principal=await repo.effectiveSubtaskAssignee(access.ownerUserId,subtaskId,transaction);
      }
      if(principal!==actorUserId) throw new AppError({statusCode:403,
        code:'TASK_PROXY_MANAGE_FORBIDDEN',message:'Only the responsible assignee can manage their task proxy.'});
      if(proxyUserId!==null){
        if(proxyUserId===actorUserId || proxyUserId===access.ownerUserId) throw new AppError({statusCode:400,
          code:'TASK_PROXY_INVALID',message:'Choose a different employee, not yourself or the task creator.'});
        await validateAssignee(proxyUserId,transaction);
      }
      const prior=(await taskProxiesRepository.grants(taskId,transaction)).find(g=>g.subtaskId===subtaskId);
      const changed=await taskProxiesRepository.set(transaction,{
        taskId,subtaskId,ownerId:access.ownerUserId,principalId:actorUserId,actorId:actorUserId,
        proxyId:proxyUserId,
      });
      if(!changed)return;
      await tasksRepository.addActivity(transaction,access.ownerUserId,taskId,
        proxyUserId===null?'TASK_PROXY_REMOVED':'TASK_PROXY_ASSIGNED',{
          subtaskId,principalUserId:actorUserId,proxyUserId,
          previousProxyUserId:prior?.proxyUserId??null,
        },actorUserId);
      if(prior?.proxyUserId && prior.proxyUserId!==proxyUserId){
        await notifyRemovedAssignment(transaction,actorUserId,prior.proxyUserId,taskId,subtaskId);
      }
      if(proxyUserId!==null){
        await notifyGeneralTask(transaction,[proxyUserId],actorUserId,{
          type:subtaskId===null?'GENERAL_TASK_ASSIGNED':'GENERAL_SUBTASK_ASSIGNED',
          taskId,subtaskId,listId:null,subjectTitle:task.title,
          contextTitle:'Authorized as a proxy for the responsible assignee',
        });
      }
    });
    return {taskId,subtaskId};
  },
  async assignMain(actorUserId: number, taskId: number, assigneeUserId: number | null) {
    await withTransaction(async transaction => {
      const access = await resolveTaskAccess(actorUserId, taskId, false, transaction);
      if (!access || (access.ownerUserId !== actorUserId && access.oversightPermission!=='EDIT') || access.context) throw denied();
      if (await collaborationRepository.active(taskId,transaction)) throw new AppError({statusCode:409,
        code:'COLLABORATION_USE_TEAM',message:'Manage the collaborative team instead.'});
      const task = await tasksRepository.findOwnedForUpdate(transaction, access.ownerUserId, taskId);
      if (!task) throw missing();
      const currentAccess = await resolveTaskAccess(actorUserId, taskId, false, transaction);
      if (!currentAccess || (currentAccess.ownerUserId !== actorUserId && currentAccess.oversightPermission!=='EDIT') || currentAccess.context) throw denied();
      if (currentAccess.collaborationActive) throw new AppError({statusCode:409,
        code:'COLLABORATION_USE_TEAM',message:'Manage the collaborative team instead.'});
      assertTaskWritable(task);
      if (task.kpiInstanceId !== null) throw denied();
      if (assigneeUserId !== null) await validateAssignee(assigneeUserId, transaction);
      const prior = await repo.findContext(taskId, transaction);
      if (prior?.assigneeUserId === assigneeUserId) return;
      if (currentAccess.oversightPermission && assigneeUserId===actorUserId) throw denied();
      await assertMayAssignOthers(actorUserId, [prior?.assigneeUserId, assigneeUserId], transaction);
      if (assigneeUserId !== null && assigneeUserId !== access.ownerUserId &&
          await repo.ownerHasExplicitSubtaskAssignment(taskId, access.ownerUserId, transaction)) {
        throw new AppError({statusCode:409,code:"SUBTASK_OWNER_OVERRIDE_EXISTS",
          message:"Remove existing creator self-assignments from subtasks before assigning the main task to another user."});
      }
      await taskProxiesRepository.revoke(transaction,taskId,null,actorUserId);
      // Inherited child assignments change when the main assignee changes.
      // Revoke their proxies now, so switching the main assignee back cannot revive access.
      await transaction.request().input('taskId',sql.BigInt,taskId).input('actor',sql.Int,actorUserId)
        .query(`UPDATE p SET revoked_at_utc=SYSUTCDATETIME(),revoked_by_user_id=@actor
          FROM dbo.TM_task_proxies p JOIN dbo.TM_subtasks s ON s.id=p.subtask_id
          WHERE p.task_id=@taskId AND p.revoked_at_utc IS NULL
            AND s.assignee_user_id IS NULL;`);
      // Preserve former employee estimates as immutable history. Inherited child
      // estimates belong to that assignment episode and must not resurface later.
      await transaction.request().input('taskId',sql.BigInt,taskId)
        .input('former',sql.Int,prior?.assigneeUserId??null).query(`
          UPDATE estimate SET is_active=0,updated_at_utc=SYSUTCDATETIME()
          FROM dbo.TM_assignment_expected_finishes estimate
          WHERE estimate.task_id=@taskId AND estimate.is_active=1
            AND estimate.collaboration_assignment_id IS NULL AND estimate.assignee_user_id=@former
            AND (estimate.subtask_id IS NULL OR EXISTS (
              SELECT 1 FROM dbo.TM_subtasks s WHERE s.id=estimate.subtask_id
                AND s.assignee_user_id IS NULL));`);
      await repo.ensureRelation(transaction, taskId, access.ownerUserId, actorUserId, assigneeUserId, true);
      await tasksRepository.addActivity(transaction, access.ownerUserId, taskId, "GENERAL_TASK_ASSIGNED",
        { previousAssigneeUserId: prior?.assigneeUserId ?? null, assigneeUserId }, actorUserId);
      await notifyRemovedAssignment(transaction, actorUserId,
        prior?.assigneeUserId ?? null, taskId, null);
      await notifyGeneralTask(transaction, [assigneeUserId], actorUserId, {
        type: "GENERAL_TASK_ASSIGNED", taskId, listId: task.listId,
        subjectTitle: task.title, contextTitle: "Task assigned to you",
      });
    });
    return repo.findContext(taskId);
  },

  async assignSubtask(actorUserId: number, subtaskId: number, assigneeUserId: number | null) {
    const link = await taskDetailsRepository.findSubtaskAccess(subtaskId);
    if (!link) throw missing();
    await withTransaction(async transaction => {
      let access = await resolveTaskAccess(actorUserId, link.taskId, false, transaction);
      if (!access || (access.ownerUserId !== actorUserId && access.oversightPermission!=='EDIT')) throw denied();
      if (await collaborationRepository.active(link.taskId,transaction)) throw new AppError({statusCode:409,
        code:'COLLABORATION_USE_TEAM',message:'Manage the collaborative subtask team instead.'});
      const task = await tasksRepository.findOwnedForUpdate(transaction, access.ownerUserId, link.taskId);
      if (!task) throw missing();
      const currentAccess = await resolveTaskAccess(actorUserId, link.taskId, false, transaction);
      if (!currentAccess || (currentAccess.ownerUserId !== actorUserId && currentAccess.oversightPermission!=='EDIT')) throw denied();
      if (currentAccess.collaborationActive) throw new AppError({statusCode:409,
        code:'COLLABORATION_USE_TEAM',message:'Manage the collaborative team instead.'});
      access = currentAccess;
      assertTaskWritable(task);
      if (task.kpiInstanceId !== null) throw denied();
      if (assigneeUserId !== null) {
        if (access.context) {
          if (!(await meetingActionItemsRepository.eligibleAssignee(transaction, access.context.meetingId,
              access.context.organizerUserId, assigneeUserId))) {
            throw new AppError({statusCode:400,code:"MEETING_ACTION_ITEM_ASSIGNEE_INVALID",
              message:"Choose an eligible Meeting attendee with active TaskHub access."});
          }
        } else await validateAssignee(assigneeUserId, transaction);
      }
      if (access.oversightPermission && assigneeUserId===actorUserId && await repo.effectiveSubtaskAssignee(access.ownerUserId,subtaskId,transaction)!==actorUserId) throw denied();
      if (!access.context && assigneeUserId === access.ownerUserId &&
          access.generalAssignment?.assigneeUserId != null &&
          access.generalAssignment.assigneeUserId !== access.ownerUserId) {
        throw creatorSelfAssignmentError();
      }
      const subtask = await taskDetailsRepository.findSubtask(access.ownerUserId, subtaskId, transaction);
      if (!subtask) throw missing();
      const former = await repo.effectiveSubtaskAssignee(access.ownerUserId, subtaskId, transaction);
      if (!access.context) await assertMayAssignOthers(actorUserId, [former, assigneeUserId], transaction);
      if (!access.context) await repo.ensureRelation(transaction, link.taskId, access.ownerUserId, actorUserId, null);
      if (nextAssigneeWillChange(former,assigneeUserId,access.generalAssignment?.assigneeUserId??null,access.ownerUserId))
        await taskProxiesRepository.revoke(transaction,link.taskId,subtaskId,actorUserId);
      await repo.setSubtaskAssignee(transaction, access.ownerUserId, subtaskId, assigneeUserId);
      await tasksRepository.addActivity(transaction, access.ownerUserId, link.taskId,
        "GENERAL_SUBTASK_ASSIGNED", {subtaskId, subtaskTitle:subtask.title, assigneeUserId}, actorUserId);
      const next = await repo.effectiveSubtaskAssignee(access.ownerUserId, subtaskId, transaction);
      if (next !== former) {
        await transaction.request().input('taskId',sql.BigInt,link.taskId)
          .input('subtaskId',sql.BigInt,subtaskId).input('former',sql.Int,former)
          .query(`UPDATE dbo.TM_assignment_expected_finishes
            SET is_active=0,updated_at_utc=SYSUTCDATETIME()
            WHERE task_id=@taskId AND subtask_id=@subtaskId AND assignee_user_id=@former
              AND collaboration_assignment_id IS NULL AND is_active=1;`);
        await notifyRemovedAssignment(transaction, actorUserId, former, link.taskId, subtaskId);
        await notifyGeneralTask(transaction, [next], actorUserId, {
          type: "GENERAL_SUBTASK_ASSIGNED", taskId: link.taskId, listId: access.context ? null : task.listId,
          subtaskId, subjectTitle: task.title, contextTitle: access.context?.meetingTitle ?? "Subtask assigned to you",
        });
      }
    });
    return { taskId: link.taskId, subtaskId };
  },

  async saveWorkNotes(actorUserId: number, subtaskId: number, workNotes: string | null, files: readonly Express.Multer.File[] = []) {
    const link = await taskDetailsRepository.findSubtaskAccess(subtaskId);
    if (!link) throw missing();
    await withWorkUpdateFiles(files, async (transaction, stage) => {
      let access = await resolveTaskAccess(actorUserId, link.taskId, false, transaction);
      if (!access) throw missing();
      if (access.collaborationActive) throw new AppError({statusCode:409,
        code:'COLLABORATION_PRIVATE_NOTES',message:'Save notes to your individual assignment.'});
      const task = await tasksRepository.findOwnedForUpdate(transaction, access.ownerUserId, link.taskId);
      if (!task) throw missing();
      // The task lock serializes conversion/reassignment. Refresh the grant after waiting.
      const currentAccess = await resolveTaskAccess(actorUserId, link.taskId, false, transaction);
      if (!currentAccess || currentAccess.ownerUserId !== access.ownerUserId) throw missing();
      if (currentAccess.collaborationActive) throw new AppError({statusCode:409,
        code:'COLLABORATION_PRIVATE_NOTES',message:'Use individual assignment notes.'});
      access = currentAccess;
      assertTaskWritable(task);
      const allowed = access.generalAssignment || access.context
        ? ((await repo.effectiveSubtaskAssignee(access.ownerUserId, subtaskId, transaction)) === actorUserId ||
          await taskProxiesRepository.isExecutor(link.taskId,subtaskId,actorUserId,transaction))
        : access.capabilities.canCompleteSubtasks;
      if (!allowed) throw new AppError({statusCode:403,code:"WORK_NOTES_FORBIDDEN",message:"Only the current subtask assignee can add Work Notes."});
      const content = workNotes?.trim();
      if (!content) throw new AppError({statusCode:400,code:"WORK_NOTE_EMPTY",
        message:"Enter a Work Note before saving."});
      const previous = await taskDetailsRepository.findSubtask(access.ownerUserId, subtaskId, transaction);
      if (!previous) throw missing();
      if (files.length && !access.capabilities.canUploadAttachments) throw new AppError({statusCode:403,code:"ATTACHMENT_UPLOAD_FORBIDDEN",message:"You cannot attach files to this work update."});
      const noteId = await repo.addWorkNote(transaction, access.ownerUserId, link.taskId,
        subtaskId, actorUserId, content);
      for (const file of await stage()) {
        const attachment=await taskDetailsRepository.createAttachment(transaction,{...file, ownerUserId:access.ownerUserId, uploadedByUserId:actorUserId,taskId:null,subtaskId,subtaskWorkNoteEntryId:noteId});
        if(!attachment) throw new Error("Attachment insert failed");
        await tasksRepository.addActivity(transaction,access.ownerUserId,link.taskId,"ATTACHMENT_ADDED",{attachmentId:attachment.id,fileName:file.name,subtaskId,subtaskTitle:previous.title,noteId},actorUserId);
      }
      await tasksRepository.addActivity(transaction, access.ownerUserId, link.taskId,
        "SUBTASK_WORK_NOTES_UPDATED", {subtaskId, subtaskTitle:previous.title, noteId}, actorUserId);
      if (actorUserId !== access.ownerUserId) {
        await notifyTaskOwnerActivity(transaction, access.ownerUserId, actorUserId, {
          type:"TASK_WORK_NOTE_ADDED",taskId:link.taskId,subtaskId,
          listId:task.listId,taskTitle:task.title,
        });
      }
    });
    return {taskId:link.taskId,subtaskId};
  },

  async reviseWorkNote(actorUserId:number,subtaskId:number,noteId:number,version:number,
    action:'EDIT'|'DELETE',content:string|null){
    const link=await taskDetailsRepository.findSubtaskAccess(subtaskId);
    if(!link) throw missing();
    if(action==='EDIT' && (!content?.trim() || content.trim().length>4000))
      throw new AppError({statusCode:400,code:'WORK_NOTE_INVALID',message:'Enter a valid Work Note.'});
    try {
      await withTransaction(async transaction=>{
        let access=await resolveTaskAccess(actorUserId,link.taskId,false,transaction);
        if(!access || access.collaborationActive) throw missing();
        const task=await tasksRepository.findOwnedForUpdate(transaction,access.ownerUserId,link.taskId);
        if(!task) throw missing();
        // The task lock serializes conversion/reassignment. Refresh the grant after waiting.
        const currentAccess = await resolveTaskAccess(actorUserId, link.taskId, false, transaction);
        if (!currentAccess || currentAccess.ownerUserId !== access.ownerUserId) throw missing();
        if (currentAccess.collaborationActive) throw missing();
        access = currentAccess;
        assertTaskWritable(task);
        const allowed=access.generalAssignment || access.context
          ? ((await repo.effectiveSubtaskAssignee(access.ownerUserId,subtaskId,transaction))===actorUserId ||
              await taskProxiesRepository.isExecutor(link.taskId,subtaskId,actorUserId,transaction))
          : access.capabilities.canCompleteSubtasks;
        if(!allowed) throw new AppError({statusCode:403,code:'WORK_NOTES_FORBIDDEN',message:'Not authorized to edit this Work Note.'});
        const child=await taskDetailsRepository.findSubtask(access.ownerUserId,subtaskId,transaction);
        if(!child) throw missing();
        const changed=await repo.reviseWorkNote(transaction,actorUserId,subtaskId,noteId,version,action,content?.trim()??null);
        if(!changed) throw new AppError({statusCode:404,code:'WORK_NOTE_NOT_FOUND',message:'Work Note not found.'});
        await tasksRepository.addActivity(transaction,access.ownerUserId,link.taskId,
          action==='EDIT'?'SUBTASK_WORK_NOTE_EDITED':'SUBTASK_WORK_NOTE_DELETED',
          {subtaskId,subtaskTitle:child.title,noteId},actorUserId);
      });
    } catch(error){
      if(error instanceof Error && error.message==='WORK_NOTE_CONFLICT')
        throw new AppError({statusCode:409,code:'WORK_NOTE_CONFLICT',message:'This note changed. Refresh and try again.'});
      throw error;
    }
    return {taskId:link.taskId,subtaskId,noteId};
  },
  async reviseCompletionSummary(actorUserId: number, taskId: number, entryId: number,
    version: number, action: 'EDIT' | 'DELETE', content: string | null) {
    if (action === 'EDIT' && (!content?.trim() || content.trim().length > 10000))
      throw new AppError({statusCode:400,code:'COMPLETION_SUMMARY_INVALID',message:'Enter a valid Completion Summary.'});
    try {
      await withTransaction(async transaction => {
        let access = await resolveTaskAccess(actorUserId, taskId, false, transaction);
        if (!access) throw missing();
        if (access.collaborationActive) throw new AppError({statusCode:409,
          code:'COLLABORATION_PRIVATE_NOTES',message:'Use individual assignment notes.'});
        const task = await tasksRepository.findOwnedForUpdate(transaction, access.ownerUserId, taskId);
        if (!task) throw missing();
        // The task lock serializes conversion/reassignment. Refresh the grant after waiting.
        const currentAccess = await resolveTaskAccess(actorUserId, taskId, false, transaction);
        if (!currentAccess || currentAccess.ownerUserId !== access.ownerUserId) throw missing();
        if (currentAccess.collaborationActive) throw new AppError({statusCode:409,
          code:'COLLABORATION_PRIVATE_NOTES',message:'Use individual assignment notes.'});
        access = currentAccess;
        assertTaskWritable(task);
        const allowed = access.generalAssignment
          ? ((access.generalAssignment.assigneeUserId ?? access.ownerUserId) === actorUserId ||
            await taskProxiesRepository.isExecutor(taskId,null,actorUserId,transaction))
          : (access.context ? access.context.assigneeUserId === actorUserId : access.capabilities.role === 'OWNER');
        if (!allowed) throw new AppError({statusCode:403,code:'COMPLETION_SUMMARY_FORBIDDEN',
          message:'Only the current responsible employee can correct their own Completion Summary.'});
        const revised = await repo.reviseCompletionSummaryEntry(transaction, access.ownerUserId,
          taskId, entryId, actorUserId, version, action, content?.trim()??null);
        if (!revised) throw new AppError({statusCode:404,code:'COMPLETION_SUMMARY_NOT_FOUND',
          message:'Completion Summary was not found or is not yours.'});
        await tasksRepository.addActivity(transaction, access.ownerUserId, taskId,
          action === 'EDIT' ? 'COMPLETION_SUMMARY_EDITED' : 'COMPLETION_SUMMARY_DELETED',
          {entryId, changes:[{field:'completionSummary',from:revised.previousContent,to:revised.newContent}]}, actorUserId);
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'COMPLETION_SUMMARY_CONFLICT')
        throw new AppError({statusCode:409,code:'COMPLETION_SUMMARY_CONFLICT',
          message:'This summary changed. Refresh and try again.'});
      throw error;
    }
    return {taskId,entryId};
  },
  async saveCompletionSummary(actorUserId: number, taskId: number, completionSummary: string | null, files: readonly Express.Multer.File[] = []) {
    await withWorkUpdateFiles(files, async (transaction, stage) => {
      let access = await resolveTaskAccess(actorUserId, taskId, false, transaction);
      if (!access) throw missing();
      if (access.collaborationActive) throw new AppError({statusCode:409,
        code:'COLLABORATION_PRIVATE_NOTES',message:'Use individual assignment notes.'});
      const task = await tasksRepository.findOwnedForUpdate(transaction, access.ownerUserId, taskId);
      if (!task) throw missing();
      // The task lock serializes conversion/reassignment. Refresh the grant after waiting.
      const currentAccess = await resolveTaskAccess(actorUserId, taskId, false, transaction);
      if (!currentAccess || currentAccess.ownerUserId !== access.ownerUserId) throw missing();
      if (currentAccess.collaborationActive) throw new AppError({statusCode:409,
        code:'COLLABORATION_PRIVATE_NOTES',message:'Use individual assignment notes.'});
      access = currentAccess;
      assertTaskWritable(task);
      const allowed = access.generalAssignment
        ? ((access.generalAssignment.assigneeUserId ?? access.ownerUserId) === actorUserId ||
          await taskProxiesRepository.isExecutor(taskId,null,actorUserId,transaction))
        : (access.context ? access.context.assigneeUserId === actorUserId : access.capabilities.role === "OWNER");
      if (!allowed) throw new AppError({statusCode:403,code:"COMPLETION_SUMMARY_FORBIDDEN",
        message:"Only the current responsible assignee can add a Completion Summary."});
      const content = completionSummary?.trim();
      if (!content) throw new AppError({statusCode:400,code:"COMPLETION_SUMMARY_EMPTY",
        message:"Enter a Completion Summary before saving."});
      if (files.length && !access.capabilities.canUploadAttachments) throw new AppError({statusCode:403,code:"ATTACHMENT_UPLOAD_FORBIDDEN",message:"You cannot attach files to this work update."});
      const entryId = await repo.addCompletionSummaryEntry(transaction, access.ownerUserId,
        taskId, actorUserId, content);
      for (const file of await stage()) {
        const attachment=await taskDetailsRepository.createAttachment(transaction,{...file,ownerUserId:access.ownerUserId,uploadedByUserId:actorUserId,taskId,subtaskId:null,completionSummaryEntryId:entryId});
        if(!attachment) throw new Error("Attachment insert failed");
        await tasksRepository.addActivity(transaction,access.ownerUserId,taskId,"ATTACHMENT_ADDED",{attachmentId:attachment.id,fileName:file.name,subtaskId:null,entryId},actorUserId);
      }
      await tasksRepository.addActivity(transaction, access.ownerUserId, taskId,
        "COMPLETION_SUMMARY_UPDATED", {entryId}, actorUserId);
    });
    return {taskId};
  },
};






