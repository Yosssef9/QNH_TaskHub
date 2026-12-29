import { Router, type Router as ExpressRouter, type Request } from 'express';
import { z } from 'zod';
import { verifyPortalJwt } from '../../middleware/verifyPortalJwt.middleware.js';
import { resolveTaskHubAccess } from '../../middleware/resolveTaskHubAccess.middleware.js';
import { requireRole } from '../../middleware/requireRole.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { getValidatedRequestPart } from '../../shared/http/validated-request.js';
import { hasModuleAccessPermission } from '../access-permissions/access-permissions.policy.js';
import { oversightRepository } from './oversight.repository.js';
import { getManagementDashboard, managementMetrics, managementSorts, managementPriorities, managementDeadlines, managementProgress, managementTaskTypes, managementPermissions, managementActivityTypes } from './management-dashboard.repository.js';

const id = z.coerce.number().int().positive().max(2147483647);
const params = z.object({id});
const body = z.object({
  name:z.string().trim().min(1).max(150),
  members:z.array(z.object({userId:id,permission:z.enum(['READ_ONLY','EDIT'])})).min(1).max(100)
    .refine(members=>new Set(members.map(m=>m.userId)).size===members.length,'Duplicate member'),
});
const update = body.extend({version:id});
const version = z.object({version:id});
const query = z.object({page:z.coerce.number().int().min(1).max(100000).default(1),
  search:z.string().trim().max(100).default(''),
  status:z.enum(['ALL','ACTIVE','TODO','IN_PROGRESS','DONE','CANCELLED']).default('ALL'),
  groupId:id.optional(),ownerId:id.optional(),ownerScope:z.enum(['ALL','MINE','OTHERS']).default('ALL')});

export const oversightAdminRouter: ExpressRouter=Router();
oversightAdminRouter.use(verifyPortalJwt,resolveTaskHubAccess,requireRole('ADMIN'));
oversightAdminRouter.use((_req,res,next)=>{res.setHeader('Cache-Control','private, no-store');next();});
oversightAdminRouter.get('/',async(_req,res)=>{
  res.json({success:true,data:await oversightRepository.adminData()});
});
oversightAdminRouter.post('/',validateRequest({body}),async(req,res)=>{
  const input=getValidatedRequestPart<z.infer<typeof body>>(req,'body');
  res.status(201).json({success:true,data:await oversightRepository.save(req.authContext!.user.userId,input)});
});
oversightAdminRouter.put('/:id',validateRequest({params,body:update}),async(req,res)=>{
  const {id:groupId}=getValidatedRequestPart<z.infer<typeof params>>(req,'params');
  const input=getValidatedRequestPart<z.infer<typeof update>>(req,'body');
  res.json({success:true,data:await oversightRepository.save(req.authContext!.user.userId,input,groupId,input.version)});
});
oversightAdminRouter.delete('/:id',validateRequest({params,query:version}),async(req,res)=>{
  const {id:groupId}=getValidatedRequestPart<z.infer<typeof params>>(req,'params');
  const input=getValidatedRequestPart<z.infer<typeof version>>(req,'query');
  res.json({success:true,data:await oversightRepository.remove(req.authContext!.user.userId,groupId,input.version)});
});
export const oversightRouter: ExpressRouter=Router();
oversightRouter.use(verifyPortalJwt,resolveTaskHubAccess);
oversightRouter.use((_req,res,next)=>{res.setHeader('Cache-Control','private, no-store');next();});
function ownAllowed(access: NonNullable<Request['authContext']>['access']) {
  return access.roleCode==='ADMIN'||hasModuleAccessPermission(access.permissions,'TASK_MANAGEMENT','TASK_ASSIGNMENTS','TASK_ASSIGN_OTHERS');
}
oversightRouter.get('/scope',async(req,res)=>{
  res.json({success:true,data:await oversightRepository.scopeData(req.authContext!.user.userId,ownAllowed(req.authContext!.access))});
});
oversightRouter.get('/tasks',validateRequest({query}),async(req,res)=>{
  const input=getValidatedRequestPart<z.infer<typeof query>>(req,'query');
  res.json({success:true,data:await oversightRepository.tasks(req.authContext!.user.userId,input.page,input.search,input.status,{...(input.groupId===undefined?{}:{groupId:input.groupId}),...(input.ownerId===undefined?{}:{ownerId:input.ownerId}),ownerScope:input.ownerScope,ownAllowed:ownAllowed(req.authContext!.access)})});
});

const rangeDate = z.iso.date().refine(value=>value>='1900-01-01'&&value<='9999-12-30','Date out of range');
const dashboardQuery = query.pick({groupId:true,ownerId:true,ownerScope:true,page:true,search:true}).extend({
  departmentId:z.coerce.number().int().min(0).max(2147483647).optional(),
  listId:z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  taskGroupId:z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  employeeId:id.optional(),date:rangeDate.refine(value=>value<=new Date(Date.now()+3*60*60*1000).toISOString().slice(0,10),'Report date cannot be in the future'),
  metric:z.enum(managementMetrics).default('ALL'),
  sort:z.enum(managementSorts).default('UPDATED'),sortDirection:z.enum(['asc','desc']).optional(),sortLanguage:z.enum(['ar','en']).default('en'),
  priority:z.enum(managementPriorities).default('ALL'),deadline:z.enum(managementDeadlines).default('ALL'),
  dueFrom:rangeDate.optional(),dueTo:rangeDate.optional(),progress:z.enum(managementProgress).default('ALL'),
  updatedFrom:rangeDate.optional(),updatedTo:rangeDate.optional(),
  taskType:z.enum(managementTaskTypes).default('ALL'),permission:z.enum(managementPermissions).default('ALL'),
  attention:z.enum(['OVERDUE','TODAY','UPCOMING']).default('OVERDUE'),
  feedType:z.enum(managementActivityTypes).default('ALL'),feedSearch:query.shape.search,
  feedPage:query.shape.page,attentionPage:query.shape.page,
}).refine(f=>!f.dueFrom||!f.dueTo||f.dueFrom<=f.dueTo,{message:'Invalid deadline range'})
  .refine(f=>!f.updatedFrom||!f.updatedTo||f.updatedFrom<=f.updatedTo,{message:'Invalid update range'});
oversightRouter.get('/dashboard',validateRequest({query:dashboardQuery}),async(req,res)=>{
  const actor=req.authContext!.user.userId;
  const allowed=ownAllowed(req.authContext!.access);
  const input=getValidatedRequestPart<z.infer<typeof dashboardQuery>>(req,'query');
  res.json({success:true,data:await getManagementDashboard(actor,allowed,input)});
});
