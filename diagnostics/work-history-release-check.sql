-- Stage 04, read-only diagnostics. Select the intended TaskHub database first.
-- Does not execute migrations or change any business data.
SELECT DB_NAME() AS DatabaseName;
SELECT N'TM_attachments.completion_summary_entry_id' AS RequiredColumn,
       CASE WHEN COL_LENGTH('dbo.TM_attachments','completion_summary_entry_id') IS NOT NULL THEN 'PRESENT' ELSE 'MISSING' END AS Result
UNION ALL SELECT N'TM_attachments.subtask_work_note_entry_id', CASE WHEN COL_LENGTH('dbo.TM_attachments','subtask_work_note_entry_id') IS NOT NULL THEN 'PRESENT' ELSE 'MISSING' END
UNION ALL SELECT N'TM_collaboration_files.work_entry_id', CASE WHEN COL_LENGTH('dbo.TM_collaboration_files','work_entry_id') IS NOT NULL THEN 'PRESENT' ELSE 'MISSING' END;

SELECT required.name AS RequiredForeignKey,
       CASE WHEN fk.object_id IS NULL THEN 'MISSING' WHEN fk.is_disabled=1 OR fk.is_not_trusted=1 THEN 'UNSAFE' ELSE 'OK' END AS Result
FROM (VALUES ('FK_TM_attachments_summary_entry',OBJECT_ID('dbo.TM_attachments')),('FK_TM_attachments_subtask_note',OBJECT_ID('dbo.TM_attachments')),('FK_TM_collaboration_files_work_entry',OBJECT_ID('dbo.TM_collaboration_files'))) required(name,parent_id)
LEFT JOIN sys.foreign_keys fk ON fk.name=required.name AND fk.parent_object_id=required.parent_id;
SELECT 'CK_TM_attachments_work_entry_parent' AS RequiredCheck,
       CASE WHEN ck.object_id IS NULL THEN 'MISSING' WHEN ck.is_disabled=1 OR ck.is_not_trusted=1 THEN 'UNSAFE' ELSE 'OK' END AS Result
FROM (VALUES (1)) v(n)
LEFT JOIN sys.check_constraints ck ON ck.name='CK_TM_attachments_work_entry_parent' AND ck.parent_object_id=OBJECT_ID('dbo.TM_attachments');

-- Count only: avoid exposing historical comments, filenames or personal information.
IF COL_LENGTH('dbo.TM_attachments','completion_summary_entry_id') IS NOT NULL
AND COL_LENGTH('dbo.TM_attachments','subtask_work_note_entry_id') IS NOT NULL
AND COL_LENGTH('dbo.TM_collaboration_files','work_entry_id') IS NOT NULL
BEGIN
  EXEC(N'SELECT ''Original files with invalid summary link'' AS CheckName, COUNT_BIG(*) AS InvalidRows
    FROM dbo.TM_attachments f LEFT JOIN dbo.TM_task_completion_summary_entries n
    ON n.id=f.completion_summary_entry_id AND n.task_id=f.task_id AND n.owner_user_id=f.owner_user_id AND n.author_user_id=f.uploaded_by_user_id
    WHERE f.completion_summary_entry_id IS NOT NULL AND (n.id IS NULL OR f.subtask_id IS NOT NULL OR f.subtask_work_note_entry_id IS NOT NULL)
    UNION ALL SELECT ''Original files with invalid subtask note link'', COUNT_BIG(*) FROM dbo.TM_attachments f
    LEFT JOIN dbo.TM_subtask_work_note_entries n ON n.id=f.subtask_work_note_entry_id AND n.subtask_id=f.subtask_id AND n.owner_user_id=f.owner_user_id AND n.author_user_id=f.uploaded_by_user_id
    WHERE f.subtask_work_note_entry_id IS NOT NULL AND (n.id IS NULL OR f.task_id IS NOT NULL OR f.completion_summary_entry_id IS NOT NULL)
    UNION ALL SELECT ''Collaborative files with invalid work entry link'', COUNT_BIG(*) FROM dbo.TM_collaboration_files f
    LEFT JOIN dbo.TM_collaboration_work_entries n ON n.id=f.work_entry_id AND n.assignment_id=f.assignment_id AND n.author_user_id=f.uploaded_by_user_id
    WHERE f.work_entry_id IS NOT NULL AND n.id IS NULL;');
END;
ELSE PRINT 'Migration 075 columns missing. Skipping link integrity checks.';

-- Expected results in the original protected production audit copy: task 40 has 6 notes, 5 files, 1 discussion;
-- task 42 has 3 summaries, 1 discussion. Counts may grow if test submissions have been added.
SELECT t.id AS TaskId,
 (SELECT COUNT_BIG(*) FROM dbo.TM_subtask_work_note_entries n WHERE n.task_id=t.id AND n.deleted_at_utc IS NULL AND n.created_at_utc<c.activated_at_utc) AS HistoricalSubtaskNotes,
 (SELECT COUNT_BIG(*) FROM dbo.TM_task_completion_summary_entries n WHERE n.task_id=t.id AND n.deleted_at_utc IS NULL AND n.created_at_utc<c.activated_at_utc) AS HistoricalSummaries,
 (SELECT COUNT_BIG(*) FROM dbo.TM_attachments f JOIN dbo.TM_subtasks s ON s.id=f.subtask_id WHERE s.task_id=t.id AND f.deleted_at_utc IS NULL AND f.uploaded_at_utc<c.activated_at_utc) AS HistoricalSubtaskFiles,
 (SELECT COUNT_BIG(*) FROM dbo.TM_task_discussion_messages m WHERE m.task_id=t.id AND m.deleted_at_utc IS NULL AND m.created_at_utc<c.activated_at_utc) AS HistoricalDiscussions
FROM dbo.TM_tasks t JOIN dbo.TM_collaboration_tasks c ON c.task_id=t.id
WHERE t.id IN (40,42) ORDER BY t.id;
