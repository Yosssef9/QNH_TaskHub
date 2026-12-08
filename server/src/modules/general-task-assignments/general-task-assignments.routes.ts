import { Router, type Router as ExpressRouter } from "express";
import { z } from "zod";
import { uploadWorkUpdate } from "../task-details/attachment-upload.middleware.js";
import { taskDetailsRepository } from "../task-details/task-details.repository.js";
import { verifyPortalJwt } from "../../middleware/verifyPortalJwt.middleware.js";
import { resolveTaskHubAccess } from "../../middleware/resolveTaskHubAccess.middleware.js";
import { validateRequest } from "../../middleware/validate.middleware.js";
import { getValidatedRequestPart } from "../../shared/http/validated-request.js";
import { AppError } from "../../shared/errors/app-error.js";
import { listGeneralAssignments, listGeneralEligibleUsers, findEligibleGeneralTaskUser } from "./general-task-assignments.repository.js";
import { generalTaskAssignmentsService as service } from "./general-task-assignments.service.js";
import {
  generalTaskIdSchema, generalSubtaskIdSchema, generalAssignmentBodySchema,
  workNotesBodySchema, completionSummaryBodySchema,
} from "./general-task-assignments.schemas.js";

export const generalTaskAssignmentsRouter: ExpressRouter = Router();
generalTaskAssignmentsRouter.use(verifyPortalJwt, resolveTaskHubAccess);
function actor(req: {authContext?:{user:{userId:number}}}): number {
  const id=req.authContext?.user.userId;
  if (!id) throw new AppError({statusCode:500,code:"AUTH_CONTEXT_MISSING",message:"Authentication required."});
  return id;
}

const taskProxyBodySchema=z.object({proxyUserId:z.number().int().positive().nullable()});
generalTaskAssignmentsRouter.put('/task/:taskId/proxy',
  validateRequest({params:generalTaskIdSchema,body:taskProxyBodySchema}),async(req,res)=>{
    const {taskId}=getValidatedRequestPart<{taskId:number}>(req,'params');
    const {proxyUserId}=getValidatedRequestPart<{proxyUserId:number|null}>(req,'body');
    res.json({success:true,data:await service.setProxy(actor(req),taskId,null,proxyUserId)});
  });
generalTaskAssignmentsRouter.put('/subtask/:subtaskId/proxy',
  validateRequest({params:generalSubtaskIdSchema,body:taskProxyBodySchema}),async(req,res)=>{
    const {subtaskId}=getValidatedRequestPart<{subtaskId:number}>(req,'params');
    const link=await taskDetailsRepository.findSubtaskAccess(subtaskId);
    if(!link) throw new AppError({statusCode:404,code:'SUBTASK_NOT_FOUND',message:'Subtask not found.'});
    const {proxyUserId}=getValidatedRequestPart<{proxyUserId:number|null}>(req,'body');
    res.json({success:true,data:await service.setProxy(actor(req),link.taskId,subtaskId,proxyUserId)});
  });
generalTaskAssignmentsRouter.put("/task/:taskId/assignee",
  validateRequest({params:generalTaskIdSchema,body:generalAssignmentBodySchema}), async(req,res)=>{
    const {taskId}=getValidatedRequestPart<{taskId:number}>(req,"params");
    const {assigneeUserId}=getValidatedRequestPart<{assigneeUserId:number|null}>(req,"body");
    res.json({success:true,data:await service.assignMain(actor(req),taskId,assigneeUserId)});
  });
generalTaskAssignmentsRouter.put("/subtask/:subtaskId/assignee",
  validateRequest({params:generalSubtaskIdSchema,body:generalAssignmentBodySchema}), async(req,res)=>{
    const {subtaskId}=getValidatedRequestPart<{subtaskId:number}>(req,"params");
    const {assigneeUserId}=getValidatedRequestPart<{assigneeUserId:number|null}>(req,"body");
    res.json({success:true,data:await service.assignSubtask(actor(req),subtaskId,assigneeUserId)});
  });
// Fail closed for stale clients trying to edit the historical shared text blob.
generalTaskAssignmentsRouter.patch("/subtask/:subtaskId/work-notes",
  validateRequest({params:generalSubtaskIdSchema,body:workNotesBodySchema}),async(_req,_res)=>{
    throw new AppError({statusCode:409,code:"WORK_NOTES_UPGRADE_REQUIRED",
      message:"Work Notes are now separate, author-attributed entries. Refresh TaskHub to add a new note."});
  });
generalTaskAssignmentsRouter.post("/subtask/:subtaskId/work-notes",
  uploadWorkUpdate, validateRequest({params:generalSubtaskIdSchema,body:workNotesBodySchema}),async(req,res)=>{
    const {subtaskId}=getValidatedRequestPart<{subtaskId:number}>(req,"params");
    const {workNotes}=getValidatedRequestPart<{workNotes:string|null}>(req,"body");
    res.json({success:true,data:await service.saveWorkNotes(actor(req),subtaskId,workNotes,Array.isArray(req.files)?req.files:[])});
  });
const workNoteParams=generalSubtaskIdSchema.extend({noteId:z.coerce.number().int().positive()});
const workNoteEditBody=z.object({workNotes:z.string().trim().min(1).max(4000),editVersion:z.number().int().min(0)}).strict();
const workNoteDeleteBody=z.object({editVersion:z.number().int().min(0)}).strict();
generalTaskAssignmentsRouter.put('/subtask/:subtaskId/work-notes/:noteId',
  validateRequest({params:workNoteParams,body:workNoteEditBody}),async(req,res)=>{
    const {subtaskId,noteId}=getValidatedRequestPart<z.infer<typeof workNoteParams>>(req,'params');
    const {workNotes,editVersion}=getValidatedRequestPart<z.infer<typeof workNoteEditBody>>(req,'body');
    res.json({success:true,data:await service.reviseWorkNote(actor(req),subtaskId,noteId,editVersion,'EDIT',workNotes)});
  });
generalTaskAssignmentsRouter.delete('/subtask/:subtaskId/work-notes/:noteId',
  validateRequest({params:workNoteParams,body:workNoteDeleteBody}),async(req,res)=>{
    const {subtaskId,noteId}=getValidatedRequestPart<z.infer<typeof workNoteParams>>(req,'params');
    const {editVersion}=getValidatedRequestPart<z.infer<typeof workNoteDeleteBody>>(req,'body');
    res.json({success:true,data:await service.reviseWorkNote(actor(req),subtaskId,noteId,editVersion,'DELETE',null)});
  });
// Old clients must not silently replace a previous employee's shared summary.
generalTaskAssignmentsRouter.patch("/task/:taskId/completion-summary",
  validateRequest({params:generalTaskIdSchema,body:completionSummaryBodySchema}),async(_req,_res)=>{
    throw new AppError({statusCode:409,code:"COMPLETION_SUMMARY_UPGRADE_REQUIRED",
      message:"Completion Summaries are now author-attributed entries. Refresh TaskHub to add a new summary."});
  });
generalTaskAssignmentsRouter.post("/task/:taskId/completion-summary",
  uploadWorkUpdate, validateRequest({params:generalTaskIdSchema,body:completionSummaryBodySchema}),async(req,res)=>{
    const {taskId}=getValidatedRequestPart<{taskId:number}>(req,"params");
    const {completionSummary}=getValidatedRequestPart<{completionSummary:string|null}>(req,"body");
    res.json({success:true,data:await service.saveCompletionSummary(actor(req),taskId,completionSummary,Array.isArray(req.files)?req.files:[])});
  });

const completionSummaryParams=generalTaskIdSchema.extend({entryId:z.coerce.number().int().positive()});
const completionSummaryEditBody=z.object({completionSummary:z.string().trim().min(1).max(10000),editVersion:z.number().int().min(0)}).strict();
const completionSummaryDeleteBody=z.object({editVersion:z.number().int().min(0)}).strict();
generalTaskAssignmentsRouter.put('/task/:taskId/completion-summary/:entryId',
  validateRequest({params:completionSummaryParams,body:completionSummaryEditBody}),async(req,res)=>{
    const {taskId,entryId}=getValidatedRequestPart<z.infer<typeof completionSummaryParams>>(req,'params');
    const {completionSummary,editVersion}=getValidatedRequestPart<z.infer<typeof completionSummaryEditBody>>(req,'body');
    res.json({success:true,data:await service.reviseCompletionSummary(actor(req),taskId,entryId,editVersion,'EDIT',completionSummary)});
  });
generalTaskAssignmentsRouter.delete('/task/:taskId/completion-summary/:entryId',
  validateRequest({params:completionSummaryParams,body:completionSummaryDeleteBody}),async(req,res)=>{
    const {taskId,entryId}=getValidatedRequestPart<z.infer<typeof completionSummaryParams>>(req,'params');
    const {editVersion}=getValidatedRequestPart<z.infer<typeof completionSummaryDeleteBody>>(req,'body');
    res.json({success:true,data:await service.reviseCompletionSummary(actor(req),taskId,entryId,editVersion,'DELETE',null)});
  });

// Actor-scoped lookup: do not expose all Portal accounts without active TaskHub access.
import { TASK_STATUSES, TASK_PRIORITIES } from "../tasks/tasks.constants.js";
const searchSchema=z.object({search:z.string().trim().max(100).default(""),
  page:z.coerce.number().int().min(1).default(1),
  pageSize:z.coerce.number().int().min(1).max(50).default(20)});
generalTaskAssignmentsRouter.get("/eligible-users",validateRequest({query:searchSchema}),async(req,res)=>{
  const query=getValidatedRequestPart<{search:string;page:number;pageSize:number}>(req,"query");
  res.json({success:true,data:await listGeneralEligibleUsers(actor(req),query.search,query.page,query.pageSize)});
});
const assignedSearchSchema=searchSchema.extend({
  status:z.enum(TASK_STATUSES).optional(),priority:z.enum(TASK_PRIORITIES).optional(),
  taskType:z.enum(["ALL","TEAM","SINGLE","PERSONAL"]).default("ALL"),
  tagIds:z.string().regex(/^\d+(,\d+)*$/).max(240).optional(),
  tagMatch:z.enum(["ANY","ALL","UNTAGGED"]).default("ANY"),
  due:z.enum(["ALL","OVERDUE","TODAY","UPCOMING","NO_DATE"]).default("ALL"),
  sortBy:z.enum(["assignedAt","dueDate","priority","title","status"]).default("assignedAt"),
  sortDirection:z.enum(["asc","desc"]).default("desc"),
});
generalTaskAssignmentsRouter.get("/assigned",validateRequest({query:assignedSearchSchema}),async(req,res)=>{
  const query=getValidatedRequestPart<z.infer<typeof assignedSearchSchema>>(req,"query");
  res.json({success:true,data:await listGeneralAssignments(actor(req),query.page,query.pageSize,query.search,{
    ...(query.status !== undefined ? {status:query.status} : {}),
    ...(query.priority !== undefined ? {priority:query.priority} : {}),
    due:query.due,sortBy:query.sortBy,sortDirection:query.sortDirection,taskType:query.taskType,
    ...(query.tagIds !== undefined ? {tagIds:query.tagIds} : {}),tagMatch:query.tagMatch,
  })});
});

generalTaskAssignmentsRouter.get('/eligible-users/:userId',
  validateRequest({params:z.object({userId:z.coerce.number().int().positive()})}),async(req,res)=>{
    const {userId}=getValidatedRequestPart<{userId:number}>(req,'params');
    const user=await findEligibleGeneralTaskUser(userId);
    if(!user) throw new AppError({statusCode:404,code:'TASK_ASSIGNEE_INVALID',message:'Assignee not found.'});
    res.json({success:true,data:user});
  });





