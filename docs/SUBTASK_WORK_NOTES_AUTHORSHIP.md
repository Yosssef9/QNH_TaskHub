# Subtask Work Notes — Author Integrity Fix

## Background

Historically `TM_subtasks.work_notes` was a single mutable NVARCHAR field. The creator
could switch a child assignment to themselves, edit the field, then restore the
prior assignee, leaving misleading attribution. Earlier Work Notes have no
reliable author in their saved text; activity history records mutation actors
but not a version of the text for each mutation.

## Behavior

1. For non-collaborative **General Tasks** whose main assignee is another user,
   the creator may not explicitly assign any child back to themselves.
   The server checks both the `PUT /general-assignments/subtask/:id/assignee`
   and initial child creation paths. The picker excludes the owner too.
2. Reassigning the **main** task to someone else is blocked when a child is
   explicitly assigned to the creator. First set those children to *Inherit*
   or select an eligible different executor; then change the main assignee.
3. Existing `TM_subtasks.work_notes` is **preserved untouched** and displayed
   in the child as a read-only legacy note, marked **author unverified**. No
   guessing of historical authors.
4. New notes are author-attributed rows in `TM_subtask_work_note_entries`.
   Since migration **072**, the original author (while still an authorized executor)
   can edit or soft-delete their own entry with confirmation. The original text,
   revised text, actor and timestamp are retained in `TM_work_note_revisions`.
   The creator may read authorized notes but cannot edit a different author's entry. Legacy `TM_subtasks.work_notes` stays read-only.
5. Current authorized child executors add a note through
   `POST /api/general-assignments/subtask/:subtaskId/work-notes` with body
   `{ "workNotes": "..." }`. The old `PATCH` returns 409 to prevent stale clients
   from rewriting previous text; reload the frontend after deployment.
6. Reassignments do not remove notes or history. Former assignees lose ordinary
   task access through the existing task policy, not their attribution.
7. Meeting, KPI, and collaborative-assignment workflows retain their existing
   selection/assignment policies. Meeting and personal task subtask Work Notes
   use the same author-owned corrections. Collaborative assignment notes use
   their separate `TM_collaboration_work_entries` table, also amended by 072.
8. Existing task activity records include the actual actor. New note activity
   adds the corresponding `noteId`, and the existing task-activity email event
   continues to notify the task creator when another assignee adds notes.

## Deployment order

1. Back up QNHDB and review the migration. Ensure previous migrations,
   including **065**, were successfully applied.
2. Apply the ZIP patch through the TaskHub patch script and review the preview.
3. Run **server/database/migrations/066_immutable_subtask_work_notes.sql**
   manually in QNHDB, once (idempotent if already present).
4. Deploy and restart backend and frontend together; refresh the browser.
5. Test a new Work Note, verify its saved author; reassign a child and check
   that its old notes stay unchanged; verify an unassigned user cannot POST.
6. Attempt creator self-assignment via UI and API while another user owns the
   main task; verify HTTP 409. Confirm meeting/collaborative tasks still work.

The ZIP patch does **not** execute SQL. Do not deploy the backend before the
new table exists; Task Details now reads it. File uploads and other task
attachments are not altered by this change.

## Validation status

TypeScript/TSX parsing, structural source checks, ZIP manifest and archive
integrity checks are performed in the preparation environment. Project builds,
SQL Server execution, mail delivery, and browser/end-to-end tests require the
local project dependencies and QNHDB and are not claimed here.


## Amendment — 072

After backing up QNHDB, apply `server/database/migrations/072_work_note_edit_delete_audit.sql` before deploying the edited frontend and backend. Authored entries gain Edit/Delete with confirmation; only the author with current task access may mutate them. Deleted entries are hidden from ordinary views, with original content retained in `TM_work_note_revisions`. Task activity records edit/delete events without exposing private note text. Previous migrations and legacy content are unchanged.

## Collaborative conversion — historical visibility

Activating collaboration does not move or rewrite authored subtask notes. The task
owner can read the original history for each child. A current directly assigned
child executor can read their own authored historical notes for that child; a
new teammate, proxy for another author, share-only user, or meeting viewer does
not gain access to another person's historical notes. A revoked child assignment
does not retain access. Unattributed legacy text remains owner-only in collaborative
mode. Historical notes are displayed read-only in the collaborative child panel
using the same note renderer as ordinary tasks. The existing collaborative
composer and edit/delete endpoints are unchanged; the old note mutation endpoints
remain disabled in collaborative mode. No migration or data transfer is required.
