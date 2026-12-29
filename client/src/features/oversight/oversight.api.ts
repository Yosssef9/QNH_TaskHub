import { apiClient } from '@/lib/api-client'
import type { ApiSuccessResponse } from '@/types/api.types'
import type { TaskPriority, TaskStatus } from '@/features/tasks/types/task.types'

export type OversightPermission = 'READ_ONLY' | 'EDIT'
export interface OversightUser { userId:number; userName:string; userCode:string }
export interface OversightMember extends OversightUser { permission:OversightPermission; active:boolean }
export interface OversightGroup { id:number; name:string; version:number; members:OversightMember[] }
export interface GroupInput { name:string; members:{userId:number;permission:OversightPermission}[] }
export interface OversightTask {
  id:number; title:string; ownerUserId:number; ownerName:string; assignedByNames:string|null; assigneeNames:string|null; status:TaskStatus;
  priority:TaskPriority; dueDate:string|null; updatedAtUtc:string; permission:OversightPermission
}
export interface OversightScope {
  groups:{id:number;name:string;permission:OversightPermission;members:OversightUser[]}[];ownAllowed:boolean;canManage:boolean
}
export interface OversightTasks extends OversightScope {
  items:OversightTask[]; total:number; page:number
}
export async function getOversightAdminData() {
  return (await apiClient.get<ApiSuccessResponse<{groups:OversightGroup[];users:OversightUser[]}>>('/admin/oversight')).data.data
}
export async function saveOversightGroup(input:GroupInput, group?:OversightGroup) {
  return (group
    ? await apiClient.put<ApiSuccessResponse<OversightGroup>>(`/admin/oversight/${group.id}`,{...input,version:group.version})
    : await apiClient.post<ApiSuccessResponse<OversightGroup>>('/admin/oversight',input)).data.data
}
export async function deleteOversightGroup(group:OversightGroup) {
  await apiClient.delete(`/admin/oversight/${group.id}`,{params:{version:group.version}})
}
export type OwnerScope = 'ALL'|'MINE'|'OTHERS'
export async function getOversightScope() {
  return (await apiClient.get<ApiSuccessResponse<OversightScope>>('/oversight/scope')).data.data
}
export async function getOversightTasks(page:number,search:string,status:string,groupId:number|null,ownerScope:OwnerScope,ownerId:number|null) {
  return (await apiClient.get<ApiSuccessResponse<OversightTasks>>('/oversight/tasks',{params:{page,search,status,groupId:groupId??undefined,ownerScope,ownerId:ownerId??undefined}})).data.data
}

export type ManagementMetric = 'ALL'|'UPDATED'|'OVERDUE'|'TODAY'|'IN_PROGRESS'|'COMPLETED'|'TODO'|'DONE'|'CANCELLED'
export type Attention = 'OVERDUE'|'TODAY'|'UPCOMING'
export type ManagementSort = 'UPDATED'|'DEADLINE'|'TITLE'|'DEPARTMENT'|'OWNER'|'ASSIGNEE'|'STATUS'|'PRIORITY'|'PROGRESS'|'ACTION'|'PERMISSION'
export type ActivityCategory = 'CREATED'|'ASSIGNED'|'REMOVED'|'STATUS'|'COMPLETED'|'REOPENED'|'SUBTASK'|'DATES'|'WORK'|'FILES'|'OTHER'
export interface ManagementFilters {
  feedSearch?:string;feedType?:ActivityCategory|'ALL';
  groupId?:number;ownerId?:number;ownerScope:OwnerScope;departmentId?:number;employeeId?:number;
  listId?:number;taskGroupId?:number;
  date:string;metric:ManagementMetric;search:string;sort:ManagementSort;sortDirection?:'asc'|'desc';sortLanguage?:'ar'|'en';
  priority?:'ALL'|TaskPriority;deadline?:'ALL'|'OVERDUE'|'TODAY'|'UPCOMING'|'NO_DATE'|'CUSTOM';
  dueFrom?:string;dueTo?:string;progress?:'ALL'|'NOT_STARTED'|'PARTIAL'|'COMPLETE'|'UNTRACKED';
  updatedFrom?:string;updatedTo?:string;taskType?:'ALL'|'LEGACY'|'COLLABORATIVE';permission?:'ALL'|OversightPermission;
  attention:Attention;feedPage:number;attentionPage:number;page:number
}
export interface ManagementDepartment {id:number;nameAr:string|null;nameEn:string|null}
export interface ManagementEmployee {id:number;name:string;code:string}
export interface ManagementCounts {total:number;todo:number;inProgress:number;done:number;cancelled:number;overdue:number}
export interface ManagementBreakdown extends ManagementDepartment, ManagementCounts {overdueTodo:number;overdueInProgress:number}
export interface ManagementList {id:number;name:string;ownerName:string}
export interface ManagementGroup {id:number;listId:number;parentId:number|null;name:string;color:string|null}
export interface ManagementTask extends Omit<OversightTask,'assigneeNames'> {
  latestAction:string|null;latestAssignee?:string|null;completedCount:number;subtaskCount:number;eventCount:number;dayLatest:string|null;
  dayHighlights?:{category:ActivityCategory;count:number}[];assignees:ManagementEmployee[];departments:ManagementDepartment[];listId:number;taskGroupId:number|null
}
export interface ManagementDashboard {
  summary:ManagementCounts&{updated:number;today:number;upcoming:number;completed:number};
  departments:ManagementDepartment[];employees:ManagementEmployee[];lists:ManagementList[];taskGroups:ManagementGroup[];
  byDepartment:ManagementBreakdown[];byEmployee:ManagementBreakdown[];
  counts:{tableTotal:number;feedTotal:number;attentionTotal:number};
  feed:ManagementTask[];attention:ManagementTask[];items:ManagementTask[]
}
export async function getManagementDashboard(filters:ManagementFilters) {
  return (await apiClient.get<ApiSuccessResponse<ManagementDashboard>>('/oversight/dashboard',{params:filters})).data.data
}
