import { getDatabasePool, sql } from "../../database/sql.js";
import type { DatabaseTransaction } from "../../database/types.js";
import type { ActivityRecord, AttachmentRecord, SubtaskRecord } from "./task-details.types.js";

interface IdRecord {
  id: number;
}

export const taskDetailsRepository = {
  async findCreator(ownerUserId:number,taskId:number) {
    const pool=await getDatabasePool();
    const found=await pool.request().input('owner',sql.Int,ownerUserId).input('taskId',sql.BigInt,taskId)
      .query<{userId:number;userName:string;userCode:string|null}>(`
        SELECT TOP (1) COALESCE(creator.USER_ID,taskOwner.USER_ID) userId,
          COALESCE(NULLIF(LTRIM(RTRIM(creator.USER_NAME)),N''),creator.USER_CODE,
            NULLIF(LTRIM(RTRIM(taskOwner.USER_NAME)),N''),taskOwner.USER_CODE) userName,
          COALESCE(creator.USER_CODE,taskOwner.USER_CODE) userCode
        FROM dbo.TM_tasks t
        OUTER APPLY (SELECT TOP (1) a.actor_user_id AS userId
          FROM dbo.TM_task_activity a
          WHERE a.task_id=t.id AND a.owner_user_id=t.owner_user_id AND a.activity_type='CREATED'
          ORDER BY a.created_at_utc ASC,a.id ASC) creation
        LEFT JOIN dbo.users creator ON creator.USER_ID=creation.userId
        JOIN dbo.users taskOwner ON taskOwner.USER_ID=t.owner_user_id
        WHERE t.id=@taskId AND t.owner_user_id=@owner;
      `);
    return found.recordset[0]??null;
  },
  async listSubtasks(ownerUserId: number, taskId: number, transaction?: DatabaseTransaction) {
    const request = transaction ? transaction.request() : (await getDatabasePool()).request();
    const result = await request
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("taskId", sql.BigInt, taskId)
      .query<SubtaskRecord>(`SELECT id, task_id AS taskId, title, description, priority, work_notes AS workNotes, assignee_user_id AS assigneeUserId, is_completed AS isCompleted,
        due_date AS dueDate, display_order AS displayOrder, created_at_utc AS createdAtUtc,
        updated_at_utc AS updatedAtUtc, completed_at_utc AS completedAtUtc
        FROM dbo.TM_subtasks WHERE owner_user_id=@ownerUserId AND task_id=@taskId
        AND deleted_at_utc IS NULL ORDER BY display_order, id;`);
    return result.recordset;
  },

  async listAttachments(ownerUserId: number, taskId: number) {
    const pool = await getDatabasePool();
    const result = await pool
      .request()
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("taskId", sql.BigInt, taskId)
      .query<AttachmentRecord>(`SELECT attachment.id, attachment.task_id AS taskId,
        attachment.subtask_id AS subtaskId, attachment.completion_summary_entry_id AS completionSummaryEntryId,
        attachment.subtask_work_note_entry_id AS subtaskWorkNoteEntryId, attachment.original_file_name AS originalFileName,
        attachment.storage_key AS storageKey, attachment.mime_type AS mimeType,
        attachment.file_extension AS fileExtension, attachment.size_bytes AS sizeBytes,
        attachment.uploaded_by_user_id AS uploadedByUserId,
        COALESCE(uploader.USER_NAME,uploader.USER_CODE) AS uploadedByName,
        attachment.uploaded_at_utc AS uploadedAtUtc FROM dbo.TM_attachments AS attachment
        INNER JOIN dbo.users AS uploader ON uploader.USER_ID=attachment.uploaded_by_user_id
        LEFT JOIN dbo.TM_subtasks AS subtask ON subtask.id=attachment.subtask_id
          AND subtask.owner_user_id=attachment.owner_user_id
        WHERE attachment.owner_user_id=@ownerUserId AND attachment.deleted_at_utc IS NULL
          AND (attachment.task_id=@taskId OR (subtask.task_id=@taskId AND subtask.deleted_at_utc IS NULL))
        ORDER BY attachment.uploaded_at_utc DESC;`);
    return result.recordset;
  },

  async listActivity(ownerUserId: number, taskId: number) {
    const pool = await getDatabasePool();
    const result = await pool
      .request()
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("taskId", sql.BigInt, taskId)
      .query<ActivityRecord>(`SELECT activity.id, activity.actor_user_id AS actorUserId,
        COALESCE(portal.USER_NAME,portal.USER_CODE) AS actorName, portal.USER_CODE AS actorUserCode, portal.email AS actorEmail, activity.activity_type AS activityType,
        activity.event_data_json AS eventDataJson, activity.created_at_utc AS createdAtUtc
        FROM dbo.TM_task_activity AS activity
        INNER JOIN dbo.users AS portal ON portal.USER_ID=activity.actor_user_id
        WHERE activity.owner_user_id=@ownerUserId AND activity.task_id=@taskId
        ORDER BY activity.created_at_utc DESC, activity.id DESC;`);
    return result.recordset;
  },

  async findSubtask(ownerUserId: number, subtaskId: number, transaction?: DatabaseTransaction) {
    const request = transaction ? transaction.request() : (await getDatabasePool()).request();
    const result = await request
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("subtaskId", sql.BigInt, subtaskId)
      .query<SubtaskRecord>(`SELECT TOP(1) subtask.id, subtask.task_id AS taskId, subtask.title,
        subtask.description, subtask.priority,
        subtask.work_notes AS workNotes, subtask.assignee_user_id AS assigneeUserId,
        subtask.is_completed AS isCompleted, subtask.due_date AS dueDate,
        subtask.display_order AS displayOrder, subtask.created_at_utc AS createdAtUtc,
        subtask.updated_at_utc AS updatedAtUtc, subtask.completed_at_utc AS completedAtUtc
        FROM dbo.TM_subtasks AS subtask ${transaction ? "WITH (UPDLOCK, HOLDLOCK)" : ""}
        INNER JOIN dbo.TM_tasks AS task ON task.id=subtask.task_id AND task.owner_user_id=subtask.owner_user_id
        WHERE subtask.id=@subtaskId AND subtask.owner_user_id=@ownerUserId
          AND subtask.deleted_at_utc IS NULL AND task.deleted_at_utc IS NULL;`);
    return result.recordset[0] ?? null;
  },

  async findSubtaskAccess(subtaskId: number) {
    const pool = await getDatabasePool();
    const result = await pool.request().input("subtaskId", sql.BigInt, subtaskId).query<{ taskId:number|string; ownerUserId:number }>(`
      SELECT TOP(1) subtask.task_id AS taskId, subtask.owner_user_id AS ownerUserId
      FROM dbo.TM_subtasks AS subtask
      INNER JOIN dbo.TM_tasks AS task ON task.id=subtask.task_id AND task.owner_user_id=subtask.owner_user_id
      WHERE subtask.id=@subtaskId AND subtask.deleted_at_utc IS NULL AND task.deleted_at_utc IS NULL;`);
    const row=result.recordset[0];
    return row ? { taskId:Number(row.taskId), ownerUserId:Number(row.ownerUserId) } : null;
  },

  async findAttachmentAccess(id: string) {
    const pool=await getDatabasePool();
    const result=await pool.request().input("id",sql.UniqueIdentifier,id).query<{ownerUserId:number;taskId:number|string|null;subtaskId:number|string|null;uploadedByUserId:number;completionSummaryEntryId?:number|string|null}>(`
      SELECT TOP(1) attachment.owner_user_id AS ownerUserId,
        COALESCE(attachment.task_id,subtask.task_id) AS taskId,
        attachment.subtask_id AS subtaskId, attachment.completion_summary_entry_id AS completionSummaryEntryId, attachment.uploaded_by_user_id AS uploadedByUserId
      FROM dbo.TM_attachments attachment
      LEFT JOIN dbo.TM_subtasks subtask ON subtask.id=attachment.subtask_id AND subtask.owner_user_id=attachment.owner_user_id
      WHERE attachment.id=@id AND attachment.deleted_at_utc IS NULL;`);
    const row=result.recordset[0];
    return row && row.taskId!==null ? {ownerUserId:Number(row.ownerUserId),taskId:Number(row.taskId),subtaskId:row.subtaskId===null?null:Number(row.subtaskId),uploadedByUserId:Number(row.uploadedByUserId),...(row.completionSummaryEntryId!=null?{completionSummaryEntryId:Number(row.completionSummaryEntryId)}:{})} : null;
  },

  async createSubtask(
    transaction: DatabaseTransaction,
    ownerUserId: number,
    taskId: number,
    title: string,
    dueDate: string | null,
    description: string | null,
    priority: "LOW" | "MEDIUM" | "HIGH",
  ) {
    const result = await transaction
      .request()
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("taskId", sql.BigInt, taskId)
      .input("title", sql.NVarChar(1000), title)
      .input("dueDate", sql.Date, dueDate)
      .input("description", sql.NVarChar(4000), description)
      .input("priority", sql.VarChar(10), priority)
      .query<IdRecord>(`INSERT dbo.TM_subtasks(task_id,owner_user_id,title,due_date,description,priority,display_order)
        OUTPUT inserted.id SELECT @taskId,@ownerUserId,@title,@dueDate,@description,@priority,ISNULL(MAX(display_order),0)+1
        FROM dbo.TM_subtasks WHERE owner_user_id=@ownerUserId AND task_id=@taskId AND deleted_at_utc IS NULL;`);
    return result.recordset[0]?.id ?? null;
  },

  async updateSubtask(
    transaction: DatabaseTransaction,
    ownerUserId: number,
    subtaskId: number,
    title: string,
    dueDate: string | null,
    description: string | null,
    priority: "LOW" | "MEDIUM" | "HIGH",
  ) {
    await transaction
      .request()
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("subtaskId", sql.BigInt, subtaskId)
      .input("title", sql.NVarChar(1000), title)
      .input("dueDate", sql.Date, dueDate)
      .input("description", sql.NVarChar(4000), description)
      .input("priority", sql.VarChar(10), priority).query(`UPDATE dbo.TM_subtasks
        SET title=@title,due_date=@dueDate,description=@description,priority=@priority,updated_at_utc=SYSUTCDATETIME()
        WHERE id=@subtaskId AND owner_user_id=@ownerUserId AND deleted_at_utc IS NULL;`);
  },

  async completeSubtask(
    transaction: DatabaseTransaction,
    ownerUserId: number,
    subtaskId: number,
    completed: boolean,
  ) {
    await transaction
      .request()
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("subtaskId", sql.BigInt, subtaskId)
      .input("completed", sql.Bit, completed)
      .query(`UPDATE dbo.TM_subtasks SET is_completed=@completed,
        completed_at_utc=CASE WHEN @completed=1 THEN SYSUTCDATETIME() ELSE NULL END,
        updated_at_utc=SYSUTCDATETIME() WHERE id=@subtaskId AND owner_user_id=@ownerUserId AND deleted_at_utc IS NULL;`);
  },

  async deleteSubtask(transaction: DatabaseTransaction, ownerUserId: number, subtaskId: number) {
    await transaction
      .request()
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("subtaskId", sql.BigInt, subtaskId)
      .query(`UPDATE dbo.TM_subtasks SET deleted_at_utc=SYSUTCDATETIME(),updated_at_utc=SYSUTCDATETIME()
        WHERE id=@subtaskId AND owner_user_id=@ownerUserId AND deleted_at_utc IS NULL;`);
  },

  async reorderSubtasks(
    transaction: DatabaseTransaction,
    ownerUserId: number,
    taskId: number,
    ids: number[],
  ) {
    for (const [index, id] of ids.entries()) {
      await transaction
        .request()
        .input("ownerUserId", sql.Int, ownerUserId)
        .input("taskId", sql.BigInt, taskId)
        .input("subtaskId", sql.BigInt, id)
        .input("displayOrder", sql.Int, index + 1)
        .query(`UPDATE dbo.TM_subtasks SET display_order=@displayOrder,updated_at_utc=SYSUTCDATETIME()
          WHERE id=@subtaskId AND task_id=@taskId AND owner_user_id=@ownerUserId AND deleted_at_utc IS NULL;`);
    }
  },

  async createAttachment(
    transaction: DatabaseTransaction,
    values: {
      ownerUserId: number;
      uploadedByUserId: number;
      taskId: number | null;
      subtaskId: number | null;
      name: string;
      key: string;
      mime: string;
      extension: string;
      size: number;
      completionSummaryEntryId?: number;
      subtaskWorkNoteEntryId?: number;
    },
  ) {
    const result = await transaction
      .request()
      .input("ownerUserId", sql.Int, values.ownerUserId)
      .input("uploadedByUserId", sql.Int, values.uploadedByUserId)
      .input("taskId", sql.BigInt, values.taskId)
      .input("subtaskId", sql.BigInt, values.subtaskId)
      .input("name", sql.NVarChar(260), values.name)
      .input("key", sql.VarChar(500), values.key)
      .input("mime", sql.VarChar(255), values.mime)
      .input("extension", sql.VarChar(20), values.extension)
      .input("size", sql.BigInt, values.size)
      .input("summaryEntryId",sql.BigInt,values.completionSummaryEntryId??null)
      .input("subtaskNoteId",sql.BigInt,values.subtaskWorkNoteEntryId??null).query<AttachmentRecord>(`INSERT dbo.TM_attachments
        (owner_user_id,uploaded_by_user_id,task_id,subtask_id,original_file_name,storage_key,mime_type,file_extension,size_bytes,completion_summary_entry_id,subtask_work_note_entry_id)
        OUTPUT inserted.id,inserted.task_id AS taskId,inserted.subtask_id AS subtaskId,
        inserted.original_file_name AS originalFileName,inserted.storage_key AS storageKey,
        inserted.mime_type AS mimeType,inserted.file_extension AS fileExtension, inserted.size_bytes AS sizeBytes,
        inserted.uploaded_by_user_id AS uploadedByUserId,
        CONVERT(NVARCHAR(20), @uploadedByUserId) AS uploadedByName,
        inserted.uploaded_at_utc AS uploadedAtUtc,inserted.completion_summary_entry_id AS completionSummaryEntryId,
        inserted.subtask_work_note_entry_id AS subtaskWorkNoteEntryId
        VALUES(@ownerUserId,@uploadedByUserId,@taskId,@subtaskId,@name,@key,@mime,@extension,@size,@summaryEntryId,@subtaskNoteId);`);
    return result.recordset[0] ?? null;
  },

  async findAttachment(ownerUserId: number, id: string, transaction?: DatabaseTransaction) {
    const request = transaction ? transaction.request() : (await getDatabasePool()).request();
    const result = await request
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("id", sql.UniqueIdentifier, id)
      .query<AttachmentRecord>(`SELECT TOP(1) attachment.id,attachment.task_id AS taskId,
        attachment.subtask_id AS subtaskId,attachment.completion_summary_entry_id AS completionSummaryEntryId,
        attachment.subtask_work_note_entry_id AS subtaskWorkNoteEntryId,attachment.original_file_name AS originalFileName,
        attachment.storage_key AS storageKey,attachment.mime_type AS mimeType,
        attachment.file_extension AS fileExtension,attachment.size_bytes AS sizeBytes,
        attachment.uploaded_by_user_id AS uploadedByUserId,
        COALESCE(uploader.USER_NAME,uploader.USER_CODE) AS uploadedByName,
        attachment.uploaded_at_utc AS uploadedAtUtc FROM dbo.TM_attachments AS attachment
        INNER JOIN dbo.users AS uploader ON uploader.USER_ID=attachment.uploaded_by_user_id
        LEFT JOIN dbo.TM_tasks AS directTask ON directTask.id=attachment.task_id AND directTask.owner_user_id=attachment.owner_user_id
        LEFT JOIN dbo.TM_subtasks AS subtask ON subtask.id=attachment.subtask_id AND subtask.owner_user_id=attachment.owner_user_id
        LEFT JOIN dbo.TM_tasks AS subtaskTask ON subtaskTask.id=subtask.task_id AND subtaskTask.owner_user_id=subtask.owner_user_id
        WHERE attachment.id=@id AND attachment.owner_user_id=@ownerUserId AND attachment.deleted_at_utc IS NULL
          AND ((directTask.id IS NOT NULL AND directTask.deleted_at_utc IS NULL) OR
            (subtask.id IS NOT NULL AND subtaskTask.id IS NOT NULL AND subtask.deleted_at_utc IS NULL
              AND subtaskTask.deleted_at_utc IS NULL));`);
    return result.recordset[0] ?? null;
  },

  async deleteAttachment(transaction: DatabaseTransaction, ownerUserId: number, id: string) {
    await transaction
      .request()
      .input("ownerUserId", sql.Int, ownerUserId)
      .input("id", sql.UniqueIdentifier, id)
      .query(`UPDATE dbo.TM_attachments SET deleted_at_utc=SYSUTCDATETIME()
        WHERE id=@id AND owner_user_id=@ownerUserId AND deleted_at_utc IS NULL;`);
  },
};






