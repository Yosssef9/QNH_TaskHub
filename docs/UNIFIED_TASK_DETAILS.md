# Unified Task Details — Work History Stabilization, Stage 03

## Scope

Stage 03 is a frontend presentation and interaction refactor built on the Stage 01 and Stage 02 source. It does not change database schema, authorization, API contracts, or data storage. Stage 02 migration 075 remains required. Do not deploy until the complete stabilization release passes validation.

## UX

- General, meeting and KPI tasks continue to use their existing capabilities and mutation paths. The normal and collaborative task overview uses one shared responsive column layout, with the description in the header, work history first, inline subtasks, general attachments, and task information/activity in the sidebar (stacked on narrow screens).
- Both modes use the familiar Completion Summary / ملخص الإنجاز and Work Notes / ملاحظات التنفيذ names, shared WorkHistoryList, chronological identity-preserving history, and WorkUpdateComposer with Stage 02 file picker. Legacy unstructured text remains read-only, and original entries shown after collaborative conversion are read-only. Existing author-only edit/delete checks and server-side guards remain intact. Ordinary summary input still has a 10,000-character limit; subtask and collaborative updates still have a 4,000-character limit.
- Overview and Discussions remain distinct navigation choices. Team Progress is a creator-only collaborative view; it keeps per-assignment review, removed members, individual completion/reopen and team management. No extra Subtasks or Activity tabs are needed. An assignee without visible subtasks sees no empty subtask card. The owner retains creation and management controls. Focused-subtask links open and scroll to the relevant item, while discussion links retain their existing destination.
- Linked files stay under their specific visible update. General files (including files whose original update is no longer displayed, as in Stage 02) are presented separately, once per scope. Old files are not relinked or inferred from dates. The normal and collaborative file actions retain their existing separate API calls and checks. Creator-owned original attachments and collaborative personal attachments are grouped visually but retain their original upload routes.
- The shared composer clears text/files only when its existing mutation reports success; pending saves disable text, file selection, and submit. Switching between overview and discussions (or collaborative team review) preserves overview drafts in the mounted hidden overview, scoped to that task. Closing the drawer, changing tasks, or collapsing an expanded subtask still discards its unsaved draft; there is no durable draft store.
- Proxy controls remain available and compact. Each active assignment executable by the signed-in actor gets its own explicitly identified composer and completion control. The rare own-plus-proxy case no longer silently selects only the first assignment. This is presentation of server-authorized membership, not a new delegation rule. The creator's per-member Team Progress uses exact-assignment history; the scope overview uses only the API-returned members of that scope.
- The task header is not sticky, to avoid long descriptions occupying a large part of the viewport; the sidebar is not sticky either, so long activity/information sections remain scrollable. Uses existing application theme, cards, buttons, translation and responsive styles.

## Validation and acceptance

1. Run `pnpm build` and `pnpm test` in client and server; apply 075 in the development DB if not already applied. No additional migration in Stage 03.
2. Test normal, collaborative, meeting action item, KPI and shared task modes. Confirm status changes, team management, expected finish, reorder, permission-specific controls, activity, discussion routing and file preview/download still work.
3. For an assignee, check main/subtask history, add an update with two small non-confidential files, confirm both appear only under that update, refresh, verify files persist and preview/download; add a text-only update and a general file. Test failure/retry and ensure unsaved text/files are retained when an API mutation fails. Do not blindly retry a lost response; check whether saved first (Stage 02 limitation).
4. Check task 40 (six historical subtask notes, five original subtask attachments, one historical discussion message) and task 42 (three historical summaries, one historical discussion message), using an authorized copy of the affected data and the correct test identities. Verify the creator and original authors can see appropriate history, unrelated assignees cannot, and direct preview/download also reject unauthorized users. Production counts identify records, not authorization to expose all records to every assignee.
5. Switch language, resize to mobile, check light/dark modes, verify focused-subtask navigation, overview draft retention and proxy controls. Test a user with both own and proxy assignments; each submitted update must use the selected principal's assignment ID. Test removed/reassigned history and owner review separately.
6. Do not commit/push/deploy until all stages and user acceptance have passed.

## Checks performed for this patch

- Exact source baseline compared with Stage 02 payload (all included client/server source files match after normalizing trailing line endings).
- All 16 added/modified TypeScript/TSX files parsed without syntax diagnostics using the locally available TypeScript 5.8.3 compiler parser (not a full typecheck).
- Fifteen cases from work-history, workspace/proxy policy and work-update-files test modules executed successfully in an isolated Node assertion adapter; this is not a full Vitest execution.
- Added nine jsdom component test cases (six collaborative overview tests and three shared composer tests), plus two pure policy/history cases already included in the fifteen checks. Full Vitest, dependency-resolved TypeScript build, browser/RTL visual tests, database integration and production acceptance remain pending. No application dependencies were installed in the patch environment.


## Task workspace refinement 02.6

This presentation update supersedes earlier layout descriptions where applicable. Normal and collaborative task workspaces use compact headers, separate overview/activity navigation, expandable subtask rows and consistent attachment controls. Existing permission and mutation checks continue to govern each operation. Overview and expanded subtask drafts stay mounted when switching tabs or collapsing a row; drafts are still in-memory and are not retained after closing or changing the task.

Selected files can be previewed locally (supported safe image/PDF/text types) and downloaded before submission. Unsupported formats remain downloadable; they are not rendered inline. Visible saved image thumbnails use the existing authenticated preview route. Deleting a saved file requires explicit confirmation; removing an unsaved selection does not delete a server record. Pending or failed requests must not be shown as successful.

Acceptance: exercise normal, collaborative, shared, meeting and KPI tasks; compare read-only and editable permissions; check activity filtering, Arabic/English and narrow screens; select and preview an image before saving, download an unsupported document, cancel and confirm saved deletion, and verify history and attached files after refresh. No new migration, dependency or server change.
