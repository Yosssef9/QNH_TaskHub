import { getDatabasePool, sql } from '../../database/sql.js';
import type { DatabaseTransaction } from '../../database/types.js';
import { withTransaction } from '../../database/transaction.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { OversightPermission } from './oversight.policy.js';

export interface OversightMember { userId: number; permission: OversightPermission }
export interface OversightGroupInput { name: string; members: OversightMember[] }
interface GroupRow { id: number; name: string; version: number }
interface MemberRow extends OversightMember { groupId: number; userName: string; userCode: string; active: boolean }
interface Group extends GroupRow { members: MemberRow[] }

/** A single predicate for both discovery and ID-based authorization. Legacy
 * assignment rows must not restore access after conversion to collaboration. */
export const assignedEmployeePredicate = `
 t.deleted_at_utc IS NULL AND t.list_id IS NOT NULL AND t.kpi_instance_id IS NULL
 AND NOT EXISTS (SELECT 1 FROM dbo.TM_meeting_action_items ma WHERE ma.task_id=t.id)
 AND (
   EXISTS (SELECT 1 FROM dbo.TM_collaboration_assignments ca
     JOIN dbo.TM_collaboration_tasks ct ON ct.task_id=ca.task_id
     WHERE ca.task_id=t.id AND ca.is_active=1 AND ca.assignee_user_id<>t.owner_user_id
       AND (ca.subtask_id IS NULL OR EXISTS (SELECT 1 FROM dbo.TM_subtasks s
         WHERE s.id=ca.subtask_id AND s.task_id=t.id AND s.deleted_at_utc IS NULL)))
   OR (NOT EXISTS (SELECT 1 FROM dbo.TM_collaboration_tasks ct WHERE ct.task_id=t.id)
     AND (EXISTS (SELECT 1 FROM dbo.TM_general_task_assignments g
       WHERE g.task_id=t.id AND g.assignee_user_id<>t.owner_user_id)
       OR EXISTS (SELECT 1 FROM dbo.TM_subtasks s WHERE s.task_id=t.id
         AND s.deleted_at_utc IS NULL AND s.assignee_user_id<>t.owner_user_id)))
 )`;

const activeMember = (alias: string) => `EXISTS (SELECT 1 FROM dbo.TM_user_access a
 JOIN dbo.users u ON u.USER_ID=a.portal_user_id AND u.IS_ACTIVE=1
 WHERE a.portal_user_id=${alias}.user_id AND a.is_active=1)`;

export function oversightScopeSql(locked: boolean, includeOwn = false, selectedGroup = false) {
  const hint = locked ? ' WITH (HOLDLOCK)' : '';
  return `SELECT MAX(CASE WHEN viewer.permission_code='EDIT' THEN 2 ELSE 1 END) AS level
    FROM dbo.TM_oversight_members viewer${hint}
    JOIN dbo.TM_oversight_members ownerMember${hint} ON ownerMember.group_id=viewer.group_id
      AND ownerMember.user_id=t.owner_user_id
    WHERE viewer.user_id=@actor AND ${includeOwn?'1=1':'viewer.user_id<>ownerMember.user_id'}
      AND ${activeMember('viewer')} AND ${activeMember('ownerMember')}
      ${selectedGroup ? 'AND (@groupId IS NULL OR viewer.group_id=@groupId)' : ''}`;
}

const conflict = () => new AppError({statusCode:409,code:'OVERSIGHT_GROUP_CONFLICT',message:'The group changed. Reload and try again.'});
const invalidMember = () => new AppError({statusCode:400,code:'OVERSIGHT_MEMBER_INVALID',message:'New members must have active TaskHub access.'});

async function groupRows(tx?: DatabaseTransaction, id?: number): Promise<Group[]> {
  const connection = tx ?? await getDatabasePool();
  const groups = await connection.request().input('id',sql.Int,id??null).query<GroupRow>(
    'SELECT id,name,version FROM dbo.TM_oversight_groups WHERE @id IS NULL OR id=@id ORDER BY name,id;');
  const members = await connection.request().input('id',sql.Int,id??null).query<MemberRow>(`
    SELECT m.group_id AS groupId,m.user_id AS userId,m.permission_code AS permission,
      COALESCE(u.USER_NAME,u.USER_CODE) AS userName,u.USER_CODE AS userCode,
      CAST(CASE WHEN a.is_active=1 AND u.IS_ACTIVE=1 THEN 1 ELSE 0 END AS bit) AS active
    FROM dbo.TM_oversight_members m JOIN dbo.users u ON u.USER_ID=m.user_id
    JOIN dbo.TM_user_access a ON a.portal_user_id=m.user_id
    WHERE @id IS NULL OR m.group_id=@id ORDER BY u.USER_NAME,m.user_id;`);
  return groups.recordset.map(g=>({...g,members:members.recordset.filter(m=>m.groupId===g.id)}));
}

export interface OversightFilters { groupId?: number; ownerId?: number; ownerScope?: 'ALL'|'MINE'|'OTHERS'; ownAllowed?: boolean }
export const oversightRepository = {
  async scopeData(actor: number, ownAllowed: boolean) {
    const pool = await getDatabasePool();
    const result = await pool.request().input('actor',sql.Int,actor).query<{
      id:number;name:string;permission:OversightPermission;userId:number;userName:string;userCode:string
    }>(`
      SELECT g.id,g.name,v.permission_code AS permission,m.user_id AS userId,
        COALESCE(u.USER_NAME,u.USER_CODE) AS userName,u.USER_CODE AS userCode
      FROM dbo.TM_oversight_members v
      JOIN dbo.TM_oversight_groups g ON g.id=v.group_id
      JOIN dbo.TM_oversight_members m ON m.group_id=v.group_id
      JOIN dbo.users u ON u.USER_ID=m.user_id
      WHERE v.user_id=@actor AND ${activeMember('v')} AND ${activeMember('m')}
      ORDER BY g.name,g.id,u.USER_NAME,m.user_id;`);
    const groups = new Map<number,{id:number;name:string;permission:OversightPermission;members:{userId:number;userName:string;userCode:string}[]}>();
    for (const row of result.recordset) {
      let group=groups.get(row.id);
      if(!group) {group={id:row.id,name:row.name,permission:row.permission,members:[]};groups.set(row.id,group);}
      group.members.push({userId:row.userId,userName:row.userName,userCode:row.userCode});
    }
    return {groups:[...groups.values()],ownAllowed,canManage:ownAllowed||groups.size>0};
  },
  async grant(taskId: number, actor: number, tx?: DatabaseTransaction): Promise<{ownerUserId:number;permission:OversightPermission}|null> {
    const connection = tx ?? await getDatabasePool();
    const result = await connection.request().input('taskId',sql.BigInt,taskId).input('actor',sql.Int,actor)
      .query<{ownerUserId:number;level:number}>(`
        SELECT t.owner_user_id AS ownerUserId,scope.level FROM dbo.TM_tasks t
        CROSS APPLY (${oversightScopeSql(Boolean(tx))}) scope
        WHERE t.id=@taskId AND scope.level IS NOT NULL AND ${assignedEmployeePredicate};`);
    const row = result.recordset[0];
    return row ? {ownerUserId:row.ownerUserId,permission:row.level===2?'EDIT':'READ_ONLY'} : null;
  },
  async tasks(actor: number, page: number, search: string, status: string, filters: OversightFilters = {}) {
    const pool = await getDatabasePool();
    const metadata = await oversightRepository.scopeData(actor, Boolean(filters.ownAllowed));
    if (!metadata.canManage || (filters.groupId !== undefined && !metadata.groups.some(g=>g.id===filters.groupId))) {
      return {...metadata,items:[],total:0,page};
    }
    const result = await pool.request().input('actor',sql.Int,actor)
      .input('groupId',sql.Int,filters.groupId??null).input('ownerId',sql.Int,filters.ownerId??null)
      .input('ownerScope',sql.VarChar(6),filters.ownerScope??'ALL').input('ownAllowed',sql.Bit,Boolean(filters.ownAllowed))
      .input('offset',sql.Int,(page-1)*20).input('search',sql.NVarChar(100),search)
      .input('status',sql.VarChar(12),status).query<{
        id:number;title:string;ownerUserId:number;ownerName:string;assignedByNames:string|null;status:string;priority:string;dueDate:string|null;
        updatedAtUtc:Date;level:number;total:number;assigneeNames:string|null
      }>(`
      SELECT t.id,t.title,t.owner_user_id AS ownerUserId,COALESCE(u.USER_NAME,u.USER_CODE) AS ownerName,t.status,t.priority,
        CONVERT(VARCHAR(10),t.due_date,23) AS dueDate,
        COALESCE(t.updated_at_utc,t.created_at_utc) AS updatedAtUtc,
        CASE WHEN t.owner_user_id=@actor THEN 2 ELSE scope.level END AS level,
        roster.assigneeNames,assignmentActors.assignedByNames,
        COUNT(*) OVER() AS total
      FROM dbo.TM_tasks t JOIN dbo.users u ON u.USER_ID=t.owner_user_id
      CROSS APPLY (${oversightScopeSql(false,true)}) scope
      CROSS APPLY (${oversightScopeSql(false,true,true)}) selectedScope
      OUTER APPLY (
        SELECT STRING_AGG(CONVERT(NVARCHAR(MAX),COALESCE(person.USER_NAME,person.USER_CODE)),N' · ') AS assigneeNames
        FROM dbo.users person WHERE person.USER_ID IN (
          SELECT a.assignee_user_id FROM dbo.TM_collaboration_assignments a
          WHERE a.task_id=t.id AND a.is_active=1 AND (a.subtask_id IS NULL OR EXISTS (
            SELECT 1 FROM dbo.TM_subtasks s WHERE s.id=a.subtask_id AND s.deleted_at_utc IS NULL))
          UNION SELECT g.assignee_user_id FROM dbo.TM_general_task_assignments g WHERE g.task_id=t.id
            AND NOT EXISTS (SELECT 1 FROM dbo.TM_collaboration_tasks c WHERE c.task_id=t.id)
          UNION SELECT s.assignee_user_id FROM dbo.TM_subtasks s WHERE s.task_id=t.id AND s.deleted_at_utc IS NULL
            AND NOT EXISTS (SELECT 1 FROM dbo.TM_collaboration_tasks c WHERE c.task_id=t.id)
        ) AND person.USER_ID<>t.owner_user_id
      ) roster
      OUTER APPLY (
        SELECT STRING_AGG(CONVERT(NVARCHAR(MAX),COALESCE(person.USER_NAME,person.USER_CODE)),N' · ') AS assignedByNames
        FROM dbo.users person WHERE person.USER_ID IN (
          SELECT a.assigned_by_user_id FROM dbo.TM_collaboration_assignments a
          WHERE a.task_id=t.id AND a.is_active=1 AND a.assignee_user_id<>t.owner_user_id
            AND (a.subtask_id IS NULL OR EXISTS (SELECT 1 FROM dbo.TM_subtasks s WHERE s.id=a.subtask_id AND s.deleted_at_utc IS NULL))
          UNION SELECT g.assigned_by_user_id FROM dbo.TM_general_task_assignments g
          WHERE g.task_id=t.id AND g.assignee_user_id<>t.owner_user_id
            AND NOT EXISTS (SELECT 1 FROM dbo.TM_collaboration_tasks c WHERE c.task_id=t.id)
        )
      ) assignmentActors
      WHERE (selectedScope.level IS NOT NULL OR (@groupId IS NULL AND @ownAllowed=1 AND t.owner_user_id=@actor))
        AND ${assignedEmployeePredicate}
        AND (@ownerId IS NULL OR t.owner_user_id=@ownerId)
        AND (@ownerScope='ALL' OR (@ownerScope='MINE' AND t.owner_user_id=@actor) OR (@ownerScope='OTHERS' AND t.owner_user_id<>@actor))
        AND (@search=N'' OR CHARINDEX(@search,t.title)>0 OR CHARINDEX(@search,u.USER_NAME)>0)
        AND (@status='ALL' OR (@status='ACTIVE' AND t.status IN ('TODO','IN_PROGRESS')) OR t.status=@status)
      ORDER BY COALESCE(t.updated_at_utc,t.created_at_utc) DESC,t.id DESC
      OFFSET @offset ROWS FETCH NEXT 20 ROWS ONLY;`);
    return { ...metadata,items:result.recordset.map(({total:_total,level,...row})=>({
      ...row,id:Number(row.id),permission:level===2?'EDIT' as const:'READ_ONLY' as const,
    })),total:result.recordset[0]?.total??0,page };
  },
  async adminData() {
    const pool = await getDatabasePool();
    const users = await pool.request().query<{userId:number;userName:string;userCode:string}>(`
      SELECT u.USER_ID AS userId,COALESCE(u.USER_NAME,u.USER_CODE) AS userName,u.USER_CODE AS userCode
      FROM dbo.users u JOIN dbo.TM_user_access a ON a.portal_user_id=u.USER_ID
      WHERE u.IS_ACTIVE=1 AND a.is_active=1 ORDER BY u.USER_NAME,u.USER_ID;`);
    return {groups:await groupRows(),users:users.recordset};
  },
  async save(actor: number, input: OversightGroupInput, id?:number, version?:number) {
    return withTransaction(async tx=>{
      let groupId = id;
      let before: Group | undefined;
      if (id !== undefined) {
        const lock = await tx.request().input('id',sql.Int,id).query<GroupRow>(
          'SELECT id,name,version FROM dbo.TM_oversight_groups WITH (UPDLOCK,HOLDLOCK) WHERE id=@id;');
        if (lock.recordset[0]?.version!==version) throw conflict();
        before=(await groupRows(tx,id))[0];
      }
      const duplicate=await tx.request().input('name',sql.NVarChar(150),input.name).input('id',sql.Int,id??null)
        .query('SELECT id FROM dbo.TM_oversight_groups WITH (UPDLOCK,HOLDLOCK) WHERE name=@name AND (@id IS NULL OR id<>@id);');
      if (duplicate.recordset.length) throw new AppError({statusCode:409,code:'OVERSIGHT_GROUP_NAME_EXISTS',message:'A group with this name already exists.'});
      for (const member of input.members) {
        if (before?.members.some(m=>m.userId===member.userId && m.permission===member.permission)) continue;
        const active=await tx.request().input('userId',sql.Int,member.userId).query(`
          SELECT a.portal_user_id FROM dbo.TM_user_access a WITH (HOLDLOCK)
          JOIN dbo.users u ON u.USER_ID=a.portal_user_id AND u.IS_ACTIVE=1
          WHERE a.portal_user_id=@userId AND a.is_active=1;`);
        if (!active.recordset.length) throw invalidMember();
      }
      if (groupId===undefined) {
        const inserted=await tx.request().input('name',sql.NVarChar(150),input.name).input('actor',sql.Int,actor)
          .query<{id:number}>(`INSERT dbo.TM_oversight_groups(name,created_by_user_id,updated_by_user_id)
            OUTPUT INSERTED.id VALUES(@name,@actor,@actor);`);
        groupId=inserted.recordset[0]!.id;
      } else {
        await tx.request().input('id',sql.Int,groupId).input('name',sql.NVarChar(150),input.name).input('actor',sql.Int,actor)
          .query(`UPDATE dbo.TM_oversight_groups SET name=@name,version=version+1,
            updated_by_user_id=@actor,updated_at_utc=SYSUTCDATETIME() WHERE id=@id;`);
        await tx.request().input('id',sql.Int,groupId).query('DELETE dbo.TM_oversight_members WHERE group_id=@id;');
      }
      for (const member of input.members) await tx.request().input('id',sql.Int,groupId)
        .input('user',sql.Int,member.userId).input('permission',sql.VarChar(12),member.permission)
        .query('INSERT dbo.TM_oversight_members(group_id,user_id,permission_code) VALUES(@id,@user,@permission);');
      const after=(await groupRows(tx,groupId))[0]!;
      await audit(tx,actor,groupId,id===undefined?'CREATE':'UPDATE',before,after);
      return after;
    });
  },
  async remove(actor:number,id:number,version:number) {
    return withTransaction(async tx=>{
      const lock=await tx.request().input('id',sql.Int,id).query<GroupRow>(
        'SELECT id,name,version FROM dbo.TM_oversight_groups WITH (UPDLOCK,HOLDLOCK) WHERE id=@id;');
      if(lock.recordset[0]?.version!==version) throw conflict();
      const before=(await groupRows(tx,id))[0];
      await tx.request().input('id',sql.Int,id).query('DELETE dbo.TM_oversight_members WHERE group_id=@id; DELETE dbo.TM_oversight_groups WHERE id=@id;');
      await audit(tx,actor,id,'DELETE',before,undefined);
      return {id};
    });
  },
};

async function audit(tx:DatabaseTransaction,actor:number,id:number,action:string,before:Group|undefined,after:Group|undefined) {
  await tx.request().input('actor',sql.Int,actor).input('id',sql.Int,id).input('action',sql.VarChar(12),action)
    .input('before',sql.NVarChar(sql.MAX),before?JSON.stringify(before):null)
    .input('after',sql.NVarChar(sql.MAX),after?JSON.stringify(after):null)
    .query('INSERT dbo.TM_oversight_group_activity(group_id,actor_user_id,action_code,before_json,after_json) VALUES(@id,@actor,@action,@before,@after);');
}
