-- Additive. Existing files remain general attachments. No historical associations are guessed.
-- Select the TaskHub development/test database in SSMS before executing.
SET XACT_ABORT ON;
BEGIN TRY
  BEGIN TRANSACTION;
  IF COL_LENGTH('dbo.TM_attachments','completion_summary_entry_id') IS NULL
    ALTER TABLE dbo.TM_attachments ADD completion_summary_entry_id BIGINT NULL;
  IF COL_LENGTH('dbo.TM_attachments','subtask_work_note_entry_id') IS NULL
    ALTER TABLE dbo.TM_attachments ADD subtask_work_note_entry_id BIGINT NULL;
  IF COL_LENGTH('dbo.TM_collaboration_files','work_entry_id') IS NULL
    ALTER TABLE dbo.TM_collaboration_files ADD work_entry_id BIGINT NULL;
  -- Dynamic DDL avoids same-batch compilation against newly added columns.
  -- Match the note identity, scope and author, not merely its numeric ID.
  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.TM_task_completion_summary_entries') AND name='UX_TM_summary_entry_attachment_scope')
    EXEC(N'CREATE UNIQUE INDEX UX_TM_summary_entry_attachment_scope ON dbo.TM_task_completion_summary_entries(id,task_id,owner_user_id,author_user_id)');
  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.TM_subtask_work_note_entries') AND name='UX_TM_work_note_attachment_scope')
    EXEC(N'CREATE UNIQUE INDEX UX_TM_work_note_attachment_scope ON dbo.TM_subtask_work_note_entries(id,subtask_id,owner_user_id,author_user_id)');
  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.TM_collaboration_work_entries') AND name='UX_TM_collab_entry_attachment_scope')
    EXEC(N'CREATE UNIQUE INDEX UX_TM_collab_entry_attachment_scope ON dbo.TM_collaboration_work_entries(id,assignment_id,author_user_id)');
  IF OBJECT_ID('dbo.FK_TM_attachments_summary_entry','F') IS NULL
    EXEC(N'ALTER TABLE dbo.TM_attachments WITH CHECK ADD CONSTRAINT FK_TM_attachments_summary_entry FOREIGN KEY (completion_summary_entry_id,task_id,owner_user_id,uploaded_by_user_id) REFERENCES dbo.TM_task_completion_summary_entries(id,task_id,owner_user_id,author_user_id)');
  IF OBJECT_ID('dbo.FK_TM_attachments_subtask_note','F') IS NULL
    EXEC(N'ALTER TABLE dbo.TM_attachments WITH CHECK ADD CONSTRAINT FK_TM_attachments_subtask_note FOREIGN KEY (subtask_work_note_entry_id,subtask_id,owner_user_id,uploaded_by_user_id) REFERENCES dbo.TM_subtask_work_note_entries(id,subtask_id,owner_user_id,author_user_id)');
  IF OBJECT_ID('dbo.FK_TM_collaboration_files_work_entry','F') IS NULL
    EXEC(N'ALTER TABLE dbo.TM_collaboration_files WITH CHECK ADD CONSTRAINT FK_TM_collaboration_files_work_entry FOREIGN KEY (work_entry_id,assignment_id,uploaded_by_user_id) REFERENCES dbo.TM_collaboration_work_entries(id,assignment_id,author_user_id)');
  IF OBJECT_ID('dbo.CK_TM_attachments_work_entry_parent','C') IS NULL
    EXEC(N'ALTER TABLE dbo.TM_attachments WITH CHECK ADD CONSTRAINT CK_TM_attachments_work_entry_parent CHECK ((completion_summary_entry_id IS NULL OR (task_id IS NOT NULL AND subtask_work_note_entry_id IS NULL)) AND (subtask_work_note_entry_id IS NULL OR (subtask_id IS NOT NULL AND completion_summary_entry_id IS NULL)))');
  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.TM_attachments') AND name='IX_TM_attachments_summary_entry')
    EXEC(N'CREATE INDEX IX_TM_attachments_summary_entry ON dbo.TM_attachments(completion_summary_entry_id) WHERE completion_summary_entry_id IS NOT NULL');
  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.TM_attachments') AND name='IX_TM_attachments_subtask_note')
    EXEC(N'CREATE INDEX IX_TM_attachments_subtask_note ON dbo.TM_attachments(subtask_work_note_entry_id) WHERE subtask_work_note_entry_id IS NOT NULL');
  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.TM_collaboration_files') AND name='IX_TM_collaboration_files_work_entry')
    EXEC(N'CREATE INDEX IX_TM_collaboration_files_work_entry ON dbo.TM_collaboration_files(work_entry_id) WHERE work_entry_id IS NOT NULL');
  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
