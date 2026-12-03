/* QNH TaskHub: nullable group color override. NULL inherits the parent. */
SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRY
  BEGIN TRANSACTION;
  IF OBJECT_ID(N'dbo.TM_task_groups', N'U') IS NULL
    THROW 57401, 'Task Groups migration 056 is required.', 1;
  IF COL_LENGTH(N'dbo.TM_task_groups', N'color') IS NULL
    ALTER TABLE dbo.TM_task_groups ADD color VARCHAR(7) NULL;
  IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.TM_task_groups') AND name=N'CK_TM_task_groups_color')
    EXEC sys.sp_executesql N'ALTER TABLE dbo.TM_task_groups WITH CHECK ADD CONSTRAINT CK_TM_task_groups_color CHECK (color IS NULL OR (DATALENGTH(color)=7 AND LEFT(color,1)=''#'' AND SUBSTRING(color,2,6) COLLATE Latin1_General_100_BIN2 NOT LIKE ''%[^0-9A-Fa-f]%''))';
  COMMIT TRANSACTION;
  PRINT 'Migration 074 complete: group color overrides available.';
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
