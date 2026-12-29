import { getDatabasePool, sql } from '../../database/sql.js';
import { assignedEmployeePredicate, oversightScopeSql } from './oversight.repository.js';

export const managementMetrics = ['ALL','UPDATED','OVERDUE','TODAY','IN_PROGRESS','COMPLETED','TODO','DONE','CANCELLED'] as const;
export type ManagementMetric = typeof managementMetrics[number];
export const managementSorts = ['UPDATED','DEADLINE','TITLE','DEPARTMENT','OWNER','ASSIGNEE','STATUS','PRIORITY','PROGRESS','ACTION','PERMISSION'] as const;
export const managementPriorities = ['ALL','LOW','MEDIUM','HIGH'] as const;
export const managementDeadlines = ['ALL','OVERDUE','TODAY','UPCOMING','NO_DATE','CUSTOM'] as const;
export const managementProgress = ['ALL','NOT_STARTED','PARTIAL','COMPLETE','UNTRACKED'] as const;
export const managementTaskTypes = ['ALL','LEGACY','COLLABORATIVE'] as const;
export const managementPermissions = ['ALL','READ_ONLY','EDIT'] as const;
export const managementActivityTypes = ['ALL','CREATED','ASSIGNED','REMOVED','STATUS','COMPLETED','REOPENED','SUBTASK','DATES','WORK','FILES','OTHER'] as const;
export interface ManagementFilters {
  feedSearch?:string | undefined; feedType?:typeof managementActivityTypes[number] | undefined;
  groupId?: number | undefined; ownerId?: number | undefined; ownerScope: 'ALL'|'MINE'|'OTHERS';
  departmentId?: number | undefined; employeeId?: number | undefined;
  listId?: number | undefined; taskGroupId?: number | undefined; // 0 = ungrouped
  date: string; metric: ManagementMetric; search: string; sort: typeof managementSorts[number]; sortDirection?: 'asc'|'desc' | undefined; sortLanguage?: 'ar'|'en' | undefined;
  priority?: typeof managementPriorities[number] | undefined;
  deadline?: typeof managementDeadlines[number] | undefined;
  dueFrom?: string | undefined; dueTo?: string | undefined;
  progress?: typeof managementProgress[number] | undefined;
  updatedFrom?: string | undefined; updatedTo?: string | undefined;
  taskType?: typeof managementTaskTypes[number] | undefined;
  permission?: typeof managementPermissions[number] | undefined;
  attention: 'OVERDUE'|'TODAY'|'UPCOMING'; feedPage: number; attentionPage: number; page: number;
}
export interface StatusCounts { total:number; todo:number; inProgress:number; done:number; cancelled:number; overdue:number }
interface Summary extends StatusCounts { updated:number; today:number; upcoming:number; completed:number }
interface Department {id:number;nameAr:string|null;nameEn:string|null}
interface Employee {id:number;name:string;code:string}
interface TaskRow {
  id:number; title:string; ownerUserId:number;ownerName:string; status:string;priority:string;
  dueDate:string|null;updatedAtUtc:Date;level:number;latestAction:string|null;latestAssignee:string|null;
  completedCount:number;subtaskCount:number;eventCount:number;dayLatest:Date|null;
  dayHighlightsJson?:string;assigneesJson:string;departmentsJson:string;assigners:string|null;listId:number;taskGroupId:number|null;
}
interface Breakdown extends StatusCounts {overdueTodo:number;overdueInProgress:number;id:number;nameAr:string|null;nameEn:string|null}
interface TaskListLocation {id:number;name:string;ownerName:string}
interface TaskGroupLocation {id:number;listId:number;parentId:number|null;name:string;color:string|null}
interface Counts {tableTotal:number;feedTotal:number;attentionTotal:number}
const emptySummary: Summary={total:0,todo:0,inProgress:0,done:0,cancelled:0,overdue:0,updated:0,today:0,upcoming:0,completed:0};

const countSql = `COUNT(*) AS total,
  COUNT(CASE WHEN status='TODO' THEN 1 END) AS todo,
  COUNT(CASE WHEN status='IN_PROGRESS' THEN 1 END) AS inProgress,
  COUNT(CASE WHEN status='DONE' THEN 1 END) AS done,
  COUNT(CASE WHEN status='CANCELLED' THEN 1 END) AS cancelled,
  COUNT(CASE WHEN attention='OVERDUE' THEN 1 END) AS overdue`;

// Keep the original workflow counts intact. Only the breakdown bars partition
// active overdue tasks into a separate, mutually exclusive visual segment.
const breakdownCountSql = `${countSql},
  COUNT(CASE WHEN attention='OVERDUE' AND status='TODO' THEN 1 END) AS overdueTodo,
  COUNT(CASE WHEN attention='OVERDUE' AND status='IN_PROGRESS' THEN 1 END) AS overdueInProgress`;

/** All result sets derive from the same authorized, deduplicated task scope.
 * Report day is Riyadh UTC+03; deadlines and status are current, not historical snapshots.
 * Department and employee filters must match the SAME assignment. Zero = missing department.
 */
export const managementDashboardSql = `
SET NOCOUNT ON;
DROP TABLE IF EXISTS #display,#visiblePage,#monitor,#filtered,#base,#department,#placement,#employee,#assignment,#managed,#hierarchy,#dailyActivity,#feed;
DECLARE @dayStart datetime2=DATEADD(hour,-3,CONVERT(datetime2,@date));
DECLARE @dayEnd datetime2=DATEADD(day,1,@dayStart);
DECLARE @today date=CONVERT(date,DATEADD(hour,3,SYSUTCDATETIME()));
SELECT t.id,t.title,t.owner_user_id AS ownerUserId,COALESCE(u.USER_NAME,u.USER_CODE) AS ownerName,
 t.list_id AS listId,t.group_id AS taskGroupId,t.status,t.priority,t.due_date,t.created_at_utc,t.updated_at_utc,t.completed_at_utc,
 CASE WHEN t.owner_user_id=@actor THEN 2 ELSE effectivePermission.level END AS level,
 CASE WHEN EXISTS(SELECT 1 FROM dbo.TM_collaboration_tasks c WHERE c.task_id=t.id) THEN 'COLLABORATIVE' ELSE 'LEGACY' END AS taskType
INTO #managed FROM dbo.TM_tasks t JOIN dbo.users u ON u.USER_ID=t.owner_user_id
CROSS APPLY (${oversightScopeSql(false,true,true)}) permission
CROSS APPLY (${oversightScopeSql(false,true)}) effectivePermission
WHERE (permission.level IS NOT NULL OR (@groupId IS NULL AND @ownAllowed=1 AND t.owner_user_id=@actor))
 AND ${assignedEmployeePredicate}
 AND (@ownerId IS NULL OR t.owner_user_id=@ownerId)
 AND (@ownerScope='ALL' OR (@ownerScope='MINE' AND t.owner_user_id=@actor) OR (@ownerScope='OTHERS' AND t.owner_user_id<>@actor));
CREATE UNIQUE CLUSTERED INDEX IX_managed ON #managed(id);

SELECT DISTINCT taskId,employeeId,assignerId INTO #assignment FROM (
 SELECT m.id AS taskId,a.assignee_user_id AS employeeId,a.assigned_by_user_id AS assignerId
 FROM #managed m JOIN dbo.TM_collaboration_tasks c ON c.task_id=m.id
 JOIN dbo.TM_collaboration_assignments a ON a.task_id=m.id AND a.is_active=1
 WHERE a.assignee_user_id<>m.ownerUserId AND (a.subtask_id IS NULL OR EXISTS(
   SELECT 1 FROM dbo.TM_subtasks s WHERE s.task_id=m.id AND s.id=a.subtask_id AND s.deleted_at_utc IS NULL))
 UNION ALL
 SELECT m.id,g.assignee_user_id,g.assigned_by_user_id FROM #managed m
 JOIN dbo.TM_general_task_assignments g ON g.task_id=m.id
 WHERE g.assignee_user_id<>m.ownerUserId AND NOT EXISTS(SELECT 1 FROM dbo.TM_collaboration_tasks c WHERE c.task_id=m.id)
 UNION ALL
 SELECT m.id,s.assignee_user_id,NULL FROM #managed m JOIN dbo.TM_subtasks s ON s.task_id=m.id
 WHERE s.deleted_at_utc IS NULL AND s.assignee_user_id<>m.ownerUserId
 AND NOT EXISTS(SELECT 1 FROM dbo.TM_collaboration_tasks c WHERE c.task_id=m.id)
) a;
SELECT DISTINCT taskId,employeeId INTO #employee FROM #assignment;
CREATE UNIQUE CLUSTERED INDEX IX_employee ON #employee(taskId,employeeId);
SELECT DISTINCT e.taskId,e.employeeId,COALESCE(d.STRUCTURE_NO,0) AS departmentId
INTO #placement FROM #employee e LEFT JOIN (
 SELECT DISTINCT st.USER_ID,cs.STRUCTURE_NO FROM dbo.STRUCTURE_TITLES st
 JOIN dbo.COMPANY_STRUCTURES cs ON cs.STRUCTURE_NO=st.STRUCTURE_NO WHERE st.STATUS=N'1'
) d ON d.USER_ID=e.employeeId;
SELECT id, MAX(nameAr) AS nameAr,MAX(nameEn) AS nameEn INTO #department FROM (
 SELECT STRUCTURE_NO AS id,STRUCTURE_NAME AS nameAr,STRUCTURE_NAME_S AS nameEn FROM dbo.COMPANY_STRUCTURES
 UNION ALL SELECT 0,NULL,NULL
) d GROUP BY id;

SELECT m.*,CONVERT(varchar(10),m.due_date,23) AS dueDate,
 lastEvent.activity_type AS latestAction,lastEvent.assigneeName AS latestAssignee,
 CASE WHEN lastEvent.created_at_utc>COALESCE(m.updated_at_utc,m.created_at_utc) THEN lastEvent.created_at_utc
 ELSE COALESCE(m.updated_at_utc,m.created_at_utc) END AS updatedAtUtc,
 dayEvents.eventCount,dayEvents.dayLatest,
 CASE WHEN dayEvents.completed>0 OR (m.completed_at_utc>=@dayStart AND m.completed_at_utc<@dayEnd) THEN 1 ELSE 0 END AS completedOnDay,
 progress.completedCount,progress.subtaskCount,
 CASE WHEN progress.subtaskCount>0 THEN 100.0*progress.completedCount/NULLIF(progress.subtaskCount,0)
 WHEN m.status='DONE' THEN 100 END AS progressPercent,
 CASE WHEN m.status IN ('TODO','IN_PROGRESS') THEN
   CASE WHEN m.due_date<@today THEN 'OVERDUE' WHEN m.due_date=@today THEN 'TODAY'
   WHEN m.due_date<=DATEADD(day,7,@today) THEN 'UPCOMING' END END AS attention
INTO #base FROM #managed m
OUTER APPLY(SELECT TOP(1) a.activity_type,a.created_at_utc,JSON_VALUE(CASE WHEN ISJSON(a.event_data_json)=1 THEN a.event_data_json END,'$.assigneeName') AS assigneeName FROM dbo.TM_task_activity a
 WHERE a.task_id=m.id AND a.owner_user_id=m.ownerUserId ORDER BY a.created_at_utc DESC,a.id DESC) lastEvent
CROSS APPLY(SELECT COUNT(*) AS eventCount,MAX(a.created_at_utc) AS dayLatest,
 COUNT(CASE WHEN a.activity_type IN ('STATUS_CHANGED','COLLAB_PARENT_STATUS_CHANGED') AND JSON_VALUE(CASE WHEN ISJSON(a.event_data_json)=1 THEN a.event_data_json END,'$.to')='DONE' THEN 1 END) AS completed
 FROM dbo.TM_task_activity a WHERE a.task_id=m.id AND a.owner_user_id=m.ownerUserId
 AND a.created_at_utc>=@dayStart AND a.created_at_utc<@dayEnd) dayEvents
CROSS APPLY(SELECT COUNT(*) AS subtaskCount,COUNT(CASE WHEN s.is_completed=1 THEN 1 END) AS completedCount
 FROM dbo.TM_subtasks s WHERE s.task_id=m.id AND s.deleted_at_utc IS NULL) progress
WHERE EXISTS(SELECT 1 FROM #placement p WHERE p.taskId=m.id);
CREATE UNIQUE CLUSTERED INDEX IX_base ON #base(id);
SELECT b.* INTO #filtered FROM #base b WHERE EXISTS(SELECT 1 FROM #placement p WHERE p.taskId=b.id
 AND (@employeeId IS NULL OR p.employeeId=@employeeId) AND (@departmentId IS NULL OR p.departmentId=@departmentId));
CREATE UNIQUE CLUSTERED INDEX IX_filtered ON #filtered(id);

-- Walk only ancestors of eligible assigned tasks. Composite owner/list joins prevent
-- cross-list paths, and the visited path prevents malformed legacy cycles.
;WITH ancestors AS (
 SELECT f.id AS taskId,g.id,g.list_id,g.owner_user_id,g.parent_group_id,g.name,g.color,
 CAST(N'/' + CONVERT(nvarchar(20),g.id) + N'/' AS nvarchar(max)) AS visited
 FROM #base f JOIN dbo.TM_task_groups g ON g.id=f.taskGroupId AND g.list_id=f.listId AND g.owner_user_id=f.ownerUserId
 UNION ALL
 SELECT a.taskId,g.id,g.list_id,g.owner_user_id,g.parent_group_id,g.name,g.color,
 CAST(a.visited + CONVERT(nvarchar(20),g.id) + N'/' AS nvarchar(max))
 FROM ancestors a JOIN dbo.TM_task_groups g ON g.id=a.parent_group_id AND g.list_id=a.list_id AND g.owner_user_id=a.owner_user_id
 WHERE CHARINDEX(N'/' + CONVERT(nvarchar(20),g.id) + N'/',a.visited)=0
)
SELECT taskId,id,list_id,parent_group_id,name,color INTO #hierarchy FROM ancestors OPTION(MAXRECURSION 0);
CREATE INDEX IX_hierarchy_task ON #hierarchy(taskId,id);


SELECT ${countSql},COUNT(CASE WHEN eventCount>0 THEN 1 END) AS updated,
 COUNT(CASE WHEN attention='TODAY' THEN 1 END) AS today,COUNT(CASE WHEN attention='UPCOMING' THEN 1 END) AS upcoming,
 COUNT(CASE WHEN completedOnDay=1 THEN 1 END) AS completed FROM #filtered;
SELECT d.id,d.nameAr,d.nameEn FROM #department d WHERE EXISTS(SELECT 1 FROM #placement p WHERE p.departmentId=d.id)
 ORDER BY d.nameEn,d.id;
SELECT u.USER_ID AS id,COALESCE(u.USER_NAME,u.USER_CODE) AS name,u.USER_CODE AS code FROM dbo.users u
 WHERE EXISTS(SELECT 1 FROM #employee e WHERE e.employeeId=u.USER_ID) ORDER BY name,id;
SELECT d.id,d.nameAr,d.nameEn,${breakdownCountSql}
 FROM #base f JOIN (SELECT DISTINCT taskId,departmentId FROM #placement
 WHERE (@employeeId IS NULL OR employeeId=@employeeId)) p ON p.taskId=f.id
 JOIN #department d ON d.id=p.departmentId GROUP BY d.id,d.nameAr,d.nameEn ORDER BY total DESC,d.id;
SELECT u.USER_ID AS id,COALESCE(u.USER_NAME,u.USER_CODE) AS nameAr,COALESCE(u.USER_NAME,u.USER_CODE) AS nameEn,${breakdownCountSql}
 FROM #base f JOIN (SELECT DISTINCT taskId,employeeId FROM #placement
 WHERE (@departmentId IS NULL OR departmentId=@departmentId)) p ON p.taskId=f.id
 JOIN dbo.users u ON u.USER_ID=p.employeeId GROUP BY u.USER_ID,u.USER_NAME,u.USER_CODE ORDER BY total DESC,u.USER_ID;

SELECT f.id, ROW_NUMBER() OVER (ORDER BY
 CASE WHEN @sort='DEADLINE' AND f.due_date IS NULL OR @sort='PROGRESS' AND f.progressPercent IS NULL THEN 1 ELSE 0 END,
 CASE WHEN @sortDirection='asc' THEN CASE @sort WHEN 'TITLE' THEN f.title WHEN 'OWNER' THEN f.ownerName WHEN 'DEPARTMENT' THEN names.departmentName WHEN 'ASSIGNEE' THEN names.employeeName WHEN 'ACTION' THEN f.latestAction END END ASC,
 CASE WHEN @sortDirection='desc' THEN CASE @sort WHEN 'TITLE' THEN f.title WHEN 'OWNER' THEN f.ownerName WHEN 'DEPARTMENT' THEN names.departmentName WHEN 'ASSIGNEE' THEN names.employeeName WHEN 'ACTION' THEN f.latestAction END END DESC,
 CASE WHEN @sortDirection='asc' THEN CASE @sort WHEN 'DEADLINE' THEN CONVERT(datetime2,f.due_date) WHEN 'UPDATED' THEN f.updatedAtUtc END END ASC,
 CASE WHEN @sortDirection='desc' THEN CASE @sort WHEN 'DEADLINE' THEN CONVERT(datetime2,f.due_date) WHEN 'UPDATED' THEN f.updatedAtUtc END END DESC,
 CASE WHEN @sortDirection='asc' THEN CASE @sort WHEN 'STATUS' THEN CASE f.status WHEN 'TODO' THEN 1 WHEN 'IN_PROGRESS' THEN 2 WHEN 'DONE' THEN 3 ELSE 4 END WHEN 'PRIORITY' THEN CASE f.priority WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END WHEN 'PROGRESS' THEN f.progressPercent WHEN 'PERMISSION' THEN f.level END END ASC,
 CASE WHEN @sortDirection='desc' THEN CASE @sort WHEN 'STATUS' THEN CASE f.status WHEN 'TODO' THEN 1 WHEN 'IN_PROGRESS' THEN 2 WHEN 'DONE' THEN 3 ELSE 4 END WHEN 'PRIORITY' THEN CASE f.priority WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END WHEN 'PROGRESS' THEN f.progressPercent WHEN 'PERMISSION' THEN f.level END END DESC,
 f.updatedAtUtc DESC,f.id DESC) AS sortRank
 INTO #monitor FROM #filtered f
 OUTER APPLY(SELECT MIN(CASE WHEN @sortLanguage='ar' THEN COALESCE(d.nameAr,d.nameEn) ELSE COALESCE(d.nameEn,d.nameAr) END) AS departmentName,MIN(COALESCE(u.USER_NAME,u.USER_CODE)) AS employeeName
 FROM #placement p JOIN #department d ON d.id=p.departmentId JOIN dbo.users u ON u.USER_ID=p.employeeId WHERE p.taskId=f.id) names
 WHERE
 (@metric='ALL' OR (@metric='UPDATED' AND eventCount>0) OR (@metric='COMPLETED' AND completedOnDay=1)
 OR (@metric IN ('OVERDUE','TODAY') AND attention=@metric) OR status=@metric)
 AND (@priority='ALL' OR priority=@priority)
 AND (@deadline='ALL' OR attention=@deadline OR (@deadline='NO_DATE' AND due_date IS NULL)
   OR (@deadline='CUSTOM' AND due_date IS NOT NULL
       AND (@dueFrom IS NULL OR due_date>=CONVERT(date,@dueFrom)) AND (@dueTo IS NULL OR due_date<=CONVERT(date,@dueTo))))
 AND (@progress='ALL' OR (@progress='UNTRACKED' AND progressPercent IS NULL)
   OR (@progress='NOT_STARTED' AND subtaskCount>0 AND completedCount=0)
   OR (@progress='PARTIAL' AND subtaskCount>0 AND completedCount>0 AND completedCount<subtaskCount)
   OR (@progress='COMPLETE' AND ((subtaskCount>0 AND completedCount=subtaskCount) OR (subtaskCount=0 AND status='DONE'))))
 AND (@updatedFrom IS NULL OR updatedAtUtc>=DATEADD(hour,-3,CONVERT(datetime2,@updatedFrom)))
 AND (@updatedTo IS NULL OR updatedAtUtc<DATEADD(day,1,DATEADD(hour,-3,CONVERT(datetime2,@updatedTo))))
 AND (@taskType='ALL' OR taskType=@taskType)
 AND (@permission='ALL' OR (@permission='EDIT' AND level=2) OR (@permission='READ_ONLY' AND level=1))
 AND (@listId IS NULL OR f.listId=@listId)
 AND (@taskGroupId IS NULL OR (@taskGroupId=0 AND f.taskGroupId IS NULL)
      OR EXISTS(SELECT 1 FROM #hierarchy h WHERE h.taskId=f.id AND h.id=@taskGroupId))
 AND (@search=N'' OR EXISTS(SELECT 1 FROM dbo.TM_lists l WHERE l.id=f.listId AND l.owner_user_id=f.ownerUserId AND CHARINDEX(@search,l.name)>0)
 OR EXISTS(SELECT 1 FROM #hierarchy h WHERE h.taskId=f.id AND CHARINDEX(@search,h.name)>0)
 OR CHARINDEX(@search,title)>0 OR CHARINDEX(@search,ownerName)>0 OR EXISTS(
 SELECT 1 FROM #placement p JOIN dbo.users u ON u.USER_ID=p.employeeId JOIN #department d ON d.id=p.departmentId
 WHERE p.taskId=f.id AND (CHARINDEX(@search,u.USER_NAME)>0 OR LTRIM(RTRIM(u.USER_CODE))=@search
 OR CHARINDEX(@search,d.nameAr)>0 OR CHARINDEX(@search,d.nameEn)>0)));
-- Only the authorized management scope contributes activity highlights. No note
-- bodies, internal storage keys or raw payloads are returned in the feed.
SELECT f.id AS taskId,a.activity_type AS code,a.created_at_utc,
 CASE
  WHEN a.activity_type IN ('CREATED','MEETING_ACTION_ITEM_CREATED') THEN 'CREATED'
  WHEN a.activity_type IN ('COLLAB_ASSIGNED','GENERAL_TASK_ASSIGNED','GENERAL_SUBTASK_ASSIGNED','MEETING_ACTION_ITEM_REASSIGNED','TASK_PROXY_ASSIGNED') THEN 'ASSIGNED'
  WHEN a.activity_type IN ('COLLAB_REMOVED','TASK_PROXY_REMOVED') THEN 'REMOVED'
  WHEN a.activity_type IN ('STATUS_CHANGED','COLLAB_PARENT_STATUS_CHANGED') THEN CASE WHEN JSON_VALUE(CASE WHEN ISJSON(a.event_data_json)=1 THEN a.event_data_json END,'$.to')='DONE' THEN 'COMPLETED' WHEN JSON_VALUE(CASE WHEN ISJSON(a.event_data_json)=1 THEN a.event_data_json END,'$.from')='DONE' THEN 'REOPENED' ELSE 'STATUS' END
  WHEN a.activity_type IN ('COLLAB_COMPLETED','GENERAL_TASK_COMPLETED','SUBTASK_COMPLETED','COLLAB_SUBTASK_COMPLETED') THEN 'COMPLETED'
  WHEN a.activity_type IN ('COLLAB_REOPENED','GENERAL_TASK_REOPENED','SUBTASK_REOPENED','COLLAB_SUBTASK_REOPENED') THEN 'REOPENED'
  WHEN a.activity_type IN ('SUBTASK_CREATED','SUBTASK_UPDATED','SUBTASK_DELETED','SUBTASKS_REORDERED','COLLAB_TEAM_MODE_CHANGED') THEN 'SUBTASK'
  WHEN a.activity_type IN ('EXPECTED_FINISH_CHANGED','GENERAL_SUBTASK_DUE_CHANGED') OR EXISTS(SELECT 1 FROM OPENJSON(CASE WHEN ISJSON(a.event_data_json)=1 THEN a.event_data_json ELSE N'{}' END,'$.changes') WITH (field nvarchar(50)) c WHERE c.field IN ('dueDate','startDate','expectedFinishDate')) THEN 'DATES'
  WHEN a.activity_type IN ('COLLAB_NOTE_ADDED','COLLAB_NOTE_EDITED','COLLAB_NOTE_DELETED','SUBTASK_WORK_NOTES_UPDATED','SUBTASK_WORK_NOTE_EDITED','SUBTASK_WORK_NOTE_DELETED','COMPLETION_SUMMARY_UPDATED','COMPLETION_SUMMARY_EDITED','COMPLETION_SUMMARY_DELETED') THEN 'WORK'
  WHEN a.activity_type IN ('ATTACHMENT_ADDED','ATTACHMENT_REMOVED','COLLAB_FILE_ADDED','COLLAB_FILE_REMOVED') THEN 'FILES'
  ELSE 'OTHER' END AS category,
 COALESCE(u.USER_NAME,u.USER_CODE) AS actorName
INTO #dailyActivity FROM #filtered f JOIN dbo.TM_task_activity a ON a.task_id=f.id AND a.owner_user_id=f.ownerUserId
LEFT JOIN dbo.users u ON u.USER_ID=a.actor_user_id
WHERE a.created_at_utc>=@dayStart AND a.created_at_utc<@dayEnd;
CREATE INDEX IX_dailyActivity ON #dailyActivity(taskId,category);
SELECT f.id,f.dayLatest INTO #feed FROM #filtered f
WHERE EXISTS(SELECT 1 FROM #dailyActivity a WHERE a.taskId=f.id AND (@feedType='ALL' OR a.category=@feedType)
 AND (@feedSearch=N'' OR CHARINDEX(@feedSearch,f.title)>0 OR CHARINDEX(@feedSearch,f.ownerName)>0 OR CHARINDEX(@feedSearch,a.actorName)>0
 OR EXISTS(SELECT 1 FROM #placement p JOIN dbo.users u ON u.USER_ID=p.employeeId JOIN #department d ON d.id=p.departmentId
 WHERE p.taskId=f.id AND (CHARINDEX(@feedSearch,u.USER_NAME)>0 OR LTRIM(RTRIM(u.USER_CODE))=@feedSearch OR CHARINDEX(@feedSearch,d.nameAr)>0 OR CHARINDEX(@feedSearch,d.nameEn)>0))));
SELECT (SELECT COUNT(*) FROM #monitor) AS tableTotal,
 (SELECT COUNT(*) FROM #feed) AS feedTotal,
 (SELECT COUNT(*) FROM #filtered WHERE attention=@attention) AS attentionTotal;
SELECT id,CAST('feed' AS varchar(12)) AS panel INTO #visiblePage FROM #feed
 ORDER BY dayLatest DESC,id DESC OFFSET @feedOffset ROWS FETCH NEXT 15 ROWS ONLY;
INSERT #visiblePage(id,panel) SELECT id,'attention' FROM #filtered WHERE attention=@attention
 ORDER BY due_date,id OFFSET @attentionOffset ROWS FETCH NEXT 15 ROWS ONLY;
INSERT #visiblePage(id,panel) SELECT f.id,'monitor' FROM #filtered f JOIN #monitor m ON m.id=f.id
 ORDER BY m.sortRank OFFSET @offset ROWS FETCH NEXT 20 ROWS ONLY;
SELECT f.*, roster.assigneesJson, departments.departmentsJson, assigners.assigners INTO #display
FROM #filtered f
JOIN (SELECT DISTINCT id FROM #visiblePage) v ON v.id=f.id
CROSS APPLY(SELECT (SELECT u.USER_ID AS id,COALESCE(u.USER_NAME,u.USER_CODE) AS name,u.USER_CODE AS code
 FROM #employee e JOIN dbo.users u ON u.USER_ID=e.employeeId WHERE e.taskId=f.id ORDER BY name,id FOR JSON PATH) AS assigneesJson) roster
CROSS APPLY(SELECT (SELECT d.id,d.nameAr,d.nameEn FROM #department d WHERE EXISTS(SELECT 1 FROM #placement p
 WHERE p.taskId=f.id AND p.departmentId=d.id) ORDER BY CASE WHEN @sortLanguage='ar' THEN COALESCE(d.nameAr,d.nameEn) ELSE COALESCE(d.nameEn,d.nameAr) END,d.id FOR JSON PATH, INCLUDE_NULL_VALUES) AS departmentsJson) departments
OUTER APPLY(SELECT STRING_AGG(CONVERT(nvarchar(max),COALESCE(u.USER_NAME,u.USER_CODE)),N' · ') AS assigners
 FROM dbo.users u WHERE EXISTS(SELECT 1 FROM #assignment a WHERE a.taskId=f.id AND a.assignerId=u.USER_ID)) assigners;
SELECT d.*, (SELECT a.category,COUNT(*) AS count FROM #dailyActivity a WHERE a.taskId=d.id
 GROUP BY a.category ORDER BY MIN(a.created_at_utc),a.category FOR JSON PATH) AS dayHighlightsJson
 FROM #display d JOIN #visiblePage p ON p.id=d.id AND p.panel='feed' ORDER BY dayLatest DESC,d.id DESC;
SELECT d.* FROM #display d JOIN #visiblePage p ON p.id=d.id AND p.panel='attention' ORDER BY due_date,d.id;
SELECT d.* FROM #display d JOIN #visiblePage p ON p.id=d.id AND p.panel='monitor'
 JOIN #monitor m ON m.id=d.id ORDER BY m.sortRank;
SELECT DISTINCT l.id,l.name,b.ownerName FROM #base b
 JOIN dbo.TM_lists l ON l.id=b.listId AND l.owner_user_id=b.ownerUserId ORDER BY l.name,l.id;
SELECT DISTINCT id,list_id AS listId,parent_group_id AS parentId,name,color FROM #hierarchy ORDER BY listId,name,id;
DROP TABLE #display,#visiblePage,#monitor,#filtered,#base,#department,#placement,#employee,#assignment,#managed,#hierarchy,#dailyActivity,#feed;
`;

function mapRow(row:TaskRow) {
  return {id:Number(row.id),title:row.title,ownerUserId:row.ownerUserId,ownerName:row.ownerName,
    status:row.status,priority:row.priority,dueDate:row.dueDate,updatedAtUtc:row.updatedAtUtc,
    permission:row.level===2?'EDIT':'READ_ONLY',latestAction:row.latestAction,latestAssignee:row.latestAssignee,
    completedCount:row.completedCount,subtaskCount:row.subtaskCount,eventCount:row.eventCount,dayLatest:row.dayLatest,
    assignees:JSON.parse(row.assigneesJson||'[]') as Employee[],departments:JSON.parse(row.departmentsJson||'[]') as Department[],
    dayHighlights:JSON.parse(row.dayHighlightsJson||'[]') as {category:typeof managementActivityTypes[number];count:number}[],
    assignedByNames:row.assigners,listId:Number(row.listId),taskGroupId:row.taskGroupId==null?null:Number(row.taskGroupId)};
}
export async function getManagementDashboard(actor:number,ownAllowed:boolean,f:ManagementFilters) {
  const pool=await getDatabasePool();
  const result=await pool.request().input('actor',sql.Int,actor).input('ownAllowed',sql.Bit,ownAllowed)
    .input('groupId',sql.Int,f.groupId??null).input('ownerId',sql.Int,f.ownerId??null)
    .input('ownerScope',sql.VarChar(6),f.ownerScope).input('departmentId',sql.Int,f.departmentId??null)
    .input('listId',sql.BigInt,f.listId??null).input('taskGroupId',sql.BigInt,f.taskGroupId??null)
    .input('employeeId',sql.Int,f.employeeId??null).input('date',sql.VarChar(10),f.date)
    .input('metric',sql.VarChar(12),f.metric).input('search',sql.NVarChar(100),f.search)
    .input('sort',sql.VarChar(10),f.sort).input('sortDirection',sql.VarChar(4),f.sortDirection??(f.sort==='UPDATED'?'desc':'asc'))
    .input('sortLanguage',sql.VarChar(2),f.sortLanguage??'en').input('priority',sql.VarChar(8),f.priority??'ALL').input('deadline',sql.VarChar(10),f.deadline??'ALL')
    .input('dueFrom',sql.VarChar(10),f.dueFrom??null).input('dueTo',sql.VarChar(10),f.dueTo??null)
    .input('progress',sql.VarChar(12),f.progress??'ALL')
    .input('updatedFrom',sql.VarChar(10),f.updatedFrom??null).input('updatedTo',sql.VarChar(10),f.updatedTo??null)
    .input('taskType',sql.VarChar(15),f.taskType??'ALL').input('permission',sql.VarChar(10),f.permission??'ALL').input('attention',sql.VarChar(10),f.attention)
    .input('feedType',sql.VarChar(12),f.feedType??'ALL').input('feedSearch',sql.NVarChar(100),f.feedSearch??'')
    .input('feedOffset',sql.Int,(f.feedPage-1)*15).input('attentionOffset',sql.Int,(f.attentionPage-1)*15)
    .input('offset',sql.Int,(f.page-1)*20).query(managementDashboardSql);
  const [summary,departments,employees,byDepartment,byEmployee,counts,feed,attention,items,lists,taskGroups]=result.recordsets as unknown as
    [Summary[],Department[],Employee[],Breakdown[],Breakdown[],Counts[],TaskRow[],TaskRow[],TaskRow[],TaskListLocation[],TaskGroupLocation[]];
  return {summary:summary[0]??emptySummary,departments,employees,byDepartment,byEmployee,
    lists:lists.map(l=>({...l,id:Number(l.id)})),taskGroups:taskGroups.map(g=>({...g,id:Number(g.id),listId:Number(g.listId),parentId:g.parentId==null?null:Number(g.parentId)})),
    counts:counts[0]??{tableTotal:0,feedTotal:0,attentionTotal:0},
    feed:feed.map(mapRow),attention:attention.map(mapRow),items:items.map(mapRow)};
}
