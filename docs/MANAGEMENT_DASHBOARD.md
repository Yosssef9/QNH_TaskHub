# Management dashboard (oversight ZIP 02)

Management is available to users with assign-others access or active oversight group membership. Personal remains unchanged. All dashboard queries are constrained by the existing externally-assigned ordinary task predicate and active group membership; neither lookups nor aggregates grant access to private employee tasks, KPI tasks or meeting action items. EDIT / READ_ONLY come from the existing authorization; opening the task uses the existing drawer and server checks.

## Data and definitions

- Department relationships are current: `dbo.STRUCTURE_TITLES.USER_ID = dbo.users.USER_ID`, `STRUCTURE_TITLES.STRUCTURE_NO = COMPANY_STRUCTURES.STRUCTURE_NO`, `STRUCTURE_TITLES.STATUS = N'1'`. Arabic name `STRUCTURE_NAME`, English name `STRUCTURE_NAME_S`; direct department rather than inferred parent rollup. Missing department uses ID 0. No new schema.
- Assignees are current external main/subtask assignment principals, not proxies. Converted tasks use active collaborative assignments, not stale legacy rows. Deleted subtasks and private tasks are excluded. Duplicate relationships do not inflate counts. Department and employee filters must match a single assignment. Per-department and per-employee totals may overlap for multi-assignee tasks; overall totals are distinct tasks.
- Responsible manager = task owner; actual assigner additionally shown when recorded. A subtask-only legacy assignment may have no recorded assigner.
- Report date uses Saudi local time (UTC+03). Updated = distinct tasks with recorded task audit entries on that date (including creation). Completed = distinct tasks with a recorded transition to DONE on that date or a current completion timestamp on that date. Reopened tasks may count as completed that day; current status distribution is not a past snapshot.
- Overdue, due today, next seven days and in progress reflect current state; DONE/CANCELLED excluded from deadline attention. Progress = completed non-deleted subtasks / all non-deleted subtasks; without subtasks, DONE is 100%, otherwise no measurable percentage.
- Daily activity detail calls the existing authorized detail/assignment APIs. Audit entries reflect recorded events; current note text is labelled current rather than reconstructed historical versions. File names are shown only via authorized details; actual file access remains in the task drawer.
- All panels stay on the page. Feed and attention use 15 task pages; monitor uses 20, each independently navigated. Charts show all scoped departments and employees in scrollable areas. KPI and status selection filter the monitoring list, not the executive totals. Global scope, manager, department and employee filter all panels.
- Sorting/search and pagination are parameterized server-side. Only rows on the three requested pages have their roster JSON assembled. No new dependencies.

## Validation before production

1. Apply after oversight ZIP 01 + 01.1 and migration 076. Confirm the three existing portal tables and expected columns are present in the LOCAL QNHDB. Do not apply new migrations for ZIP 02.
2. Create ordinary assigned-out tasks with two different members, including a subtask-only assignment and a collaborative assignment. Add work notes/files and change statuses. Use a department-mapped employee and (if available) an employee without a department.
3. Check manager A own, colleague and all scopes, then manager B; compare READ_ONLY and EDIT against the existing drawer. Log in as a nonmember employee; ensure Management isn't shown and direct dashboard requests do not return unauthorized tasks. An administrator without group membership must not see other owners' tasks.
4. Confirm date-specific audit count, completed count, today/overdue/upcoming, no duplicate task counts, department + employee AND relation, pagination, Arabic/English & dark mode, long names on mobile, and task drawer.
5. If using production, build both server and client successfully before deployment. Restart only TaskHub backend, deploy frontend from freshly generated dist. Never run a build interrupted with Ctrl+C then deploy stale dist.

## ZIP 02.1 — interaction and monitoring corrections

- The single oversight group is informational; multiple groups are selectable. Management access, effective admin assign-others capability, and EDIT/READ_ONLY checks are unchanged. Administrators without an oversight relationship still cannot browse other owners' assigned-out work.
- The report day uses the existing shared DatePicker, with previous/next/today navigation and a Riyadh-local future-date guard. The activity panel shows recorded actor, time, field changes, work-note content and uploaded file names only through authorized APIs. Unknown historical activity codes use a translated generic label; no previous work-note text is reconstructed.
- Department and employee charts are *facets*: each ignores its own active facet while respecting the other one. Executive totals, daily feed and deadline attention respect both filters, matching the same assignment relationship. Clicking a selected KPI/status/department/employee removes that filter. Active chips can be removed independently; clearing restores the current scope defaults.
- The monitoring search, status/metric, priority, deadline (including custom range), progress, last-update date range, task type, and permission are combined on the server before pagination. Standard assignment means an eligible ordinary task without a collaborative-task row. Deadline quick filters refer to current active tasks; custom range and no-date filters match actual task deadlines regardless of status. Progress distinguishes exact zero, partial, complete and untracked. Last-update ranges use inclusive Riyadh-local dates. The additional monitoring filters do not alter executive totals.
- SortableHeader sorts the complete scoped monitoring result (not the current page), both directions, with stable task-ID tie-breaking. Department/employee sort uses the first alphabetical current name, department names follow selected UI language, status/priority use semantic order, latest action groups by recorded event code, and missing dates/untracked progress are last.
- Shared animated tabs, select/popover styles, searchable option icons, and task-surface click guards are reused by the management dashboard and existing task/admin views. Native task-title buttons/links and existing keyboard-operable card surfaces remain available. Nested controls, text selection, and dialog portal events do not open the parent task.
- Tables keep a sticky header and task identity, in-panel scrolling and pagination. Empty-state messaging explains whether the panel has no activity, no attention items, no matching filters, or no assigned tasks. No pagination appears for zero rows.
- No migration, data modifications, permission changes, dependency changes or connection changes.

### Additional local acceptance checks

1. In Access Management, search for an exact employee code (e.g. 2101); ensure partial code matches are excluded, open and close the results and add/remove a user without a sudden layout jump.
2. Compare an oversight editor and read-only member. Confirm full-row clicks, title keyboard activation, and separate checkbox, expand and action-menu interactions. Check personal, grouped, tree, assigned and shared tasks.
3. Choose a department, then choose a different department directly from the chart; clear it via its chip and verify the total, table and daily feed. Repeat for employee and combine the two. If a task belongs to several employees/departments, compare distinct overall totals and overlapping facet totals.
4. Create enough assigned-out tasks for multiple monitoring pages. Sort title, deadline, priority and last update ascending/descending; switch pages and verify the full filtered order, not merely the visible rows. Filter by a custom deadline, update range, task type and permission.
5. Change the report date. Verify real activity entries and work records on that date, and that current deadlines remain current. Confirm the next-day button disables on today.
6. Verify English/Arabic, dark/light theme, long names, empty states and narrow screens using real local task data. Test on the local SQL Server instance before any production deployment.

## ZIP 02.2 — compact interaction refinements and task location

- The monitoring table and mobile cards show the task's list and nested group path. The List and Group / nested group filters work together; selecting a parent includes its descendants, and Ungrouped matches tasks with no group. Search includes list and ancestor names. These monitoring-only options are applied before sorting and paging. Lookup options come from authorized assigned-out tasks and their ancestors, not a colleague's complete private lists.
- A report's original date remains visible while a new report loads. Previous results are retained only within the same actor and authorization/owner scope; changing scope does not reuse the previous report. Feed and attention sections scroll in compact fixed regions, while monitoring result heights and expandable filters transition. Selected filters remain removable from the chip bar.
- Shared tab sizing, task-row hover, expandable filter regions, loading transitions and delegated-employee/estimated-finish controls are refined without changing mutation permissions. Reduced-motion preferences are respected by the new transitions.
- Requires the existing group schema (056, 074) and oversight schema (076), already required by the earlier releases. No new migration, database connection change, status authorization change or data update.

### Local checks for this ZIP

1. Create a list with a parent, child and grandchild group and assigned-out tasks in each plus an ungrouped task. Check full path, ancestor filtering, ungrouped, search, sorting and pagination. Confirm group options do not expose private unassigned tasks or unrelated owners.
2. Switch dates, select and clear chart filters, expand/collapse the filter bar, then switch between own and colleague tabs while throttling network requests. Confirm report labels remain truthful and no previous owner's rows are displayed during a scope switch.
3. Test long Arabic and English titles, narrow screens, dark mode, reduced motion, empty results and row hover. Open a task from a non-title cell and separately operate its nested controls. Check delegation and estimate controls with both authorized and read-only accounts.
4. Run client/server builds and targeted tests; then test against local SQL Server before production deployment. SQL query tests in the isolated development environment use a mocked database driver and do not replace this step.


## Release 02.3: executive summary and interaction refinements

- Daily executive summary uses authorized task activity from the selected Riyadh calendar day. The compact task card shows current status, responsible owner, department, due date, latest time and activity categories derived from the recorded events. Expanding the card and opening task details are distinct actions; expanded details use existing permission-checked task and collaboration APIs. Adjacent same-operation, same-actor records may be grouped; individual names, timestamps and records remain represented. Work note bodies shown are current content, not historical snapshots. Unknown legacy event types use a generic localized label.
- Activity search and type filters are applied on the server before feed paging. The other dashboard panels retain their existing scope and filters. No new activity storage or database migration is required.
- Monitoring column order is saved locally in the browser by authenticated user ID; drag the grip or use the column settings arrows. Reset requires confirmation and leaves filters and sorting untouched. Preferences are not synced across devices.
- Shared employee avatars, compact click-only roster, smaller You badge, expected-date row alignment, content-height animation, reduced-motion support and tab exit/entry transitions in the updated dashboard, task, meetings, settings and administration surfaces.

### Local acceptance checklist

1. Under the correct oversight group, open the daily report, change the date and search/type; verify the existing report is labelled while fetching and the new report matches recorded activities, including a day with no events. Test several pages and Arabic/English.
2. Expand a task from its header, then collapse it; neither action should open the drawer. Use the separate task-details action. Verify real notes, before/after changes, actor names and files against existing work history. Verify read-only and edit permissions and test unrelated users.
3. Drag columns into a new order, sort and filter, reload, switch user, then reset with Cancel and Confirm. Verify the original row remains clickable and child controls do not open it.
4. With multiple employees, inspect the compact roster and search exact employee code. Verify date estimates remain editable only by authorized users.
5. In both themes and RTL/LTR, inspect tab switching, filtering, collapsible sections, chart bottoms and empty tables with few results. Check reduced-motion preference and long names.
6. Verify the SQL query on a representative local SQL Server QNHDB database before production deployment; automated tests mock the database driver.

## Release 02.4: executive summary and breakdown refinement

- Department and employee breakdown bars include overdue work inline in red. SQL counts overdue To Do and In Progress separately; these counts are subtracted from their ordinary status segments so each task contributes once to its breakdown bar. Existing status totals and scope filters remain unchanged. Older API responses without the new counts fall back to ordinary status segments only; deploy the updated backend first.
- The daily report uses compact task rows, a short plain-text description of the recorded activity, and a separate task-details button. Expanding a row shows the current deadline and chronological activity groups with actor and time range; repeated assignment records use the existing compact employee roster with recorded historical names. Tag and subtask-order changes remain available in a secondary expandable section. The report retains its selected date, permissions, search, paging and existing details APIs.
- No new migrations, connection settings or permission changes.

### Local acceptance checks

1. Use known overdue To Do and In Progress tasks in both breakdowns. Compare the bar totals with task counts; verify red is within the bar and not counted twice, and completed/cancelled tasks do not appear overdue.
2. Record several updates on a task, including several assignments, a status change and a work note. Verify the daily report shows the useful categories, actor, timestamps, historical roster and recorded details. Expand/collapse without opening the drawer, then open it using the separate button.
3. Check Arabic/English, dark/light theme, long task titles, empty reports, reduced motion and narrow screens. Run against local SQL Server before production; automated query tests use a mock driver.

## Workspace and dashboard layout refinement 02.6

The dashboard uses independent height-fitting column stacks rather than stretching shorter panels to match adjacent content. The task feed retains its existing data and scope, presents compact task metadata and categorized activity, and keeps expand/collapse separate from opening the task. Authorized list/group names from the dashboard may be shown in the drawer; the drawer does not fetch private list metadata for unrelated viewers. Verify long nested groups, empty/filtered content, scroll behavior, and read-only versus editable oversight memberships locally. No new SQL migration or backend update is included.

## Daily Executive Summary refinement 02.7 (UX-42 / UX-43)

Each task is a separate bordered, compact container with a distinct expanded surface, status, department/owner metadata and an independent open-task button. Expansion continues to use the existing height/opacity transition and respects reduced motion. Work updates appear before recorded changes, with employee avatars, isolated mixed-direction text, separate timestamps and explicit labels for completion summaries/subtask notes. Notes retain their current-content caveat, and are sorted by the applicable timestamp (newest first). Files uploaded on the selected report date appear beneath the matching visible note when an explicit link exists; other files remain in the report-date files section. The existing authorized detail/download APIs, filters, counts, report dates, and permissions are unchanged.

Acceptance: expand a long task with several updates, then expand the next task; verify clear boundaries, collapse behavior and independent navigation. Check mixed Arabic/English names, long multiline notes, and filenames in both themes at narrow and wide widths. Confirm linked and unlinked files appear once, downloads work, and a file from another date does not appear. No backend change, migration or dependency update.

## Home workspace and task creation

- On a fresh browser-tab session, active oversight group members land on Management by default, including READ_ONLY members. One group is selected automatically; multiple groups use All my groups. Assignment-only managers and ordinary users default to Personal. A valid explicit workspace URL takes precedence, and an explicit tab switch is remembered for the current browser-tab session only. Membership resolution is shown as loading before choosing the default; missing/failed scope or removed access cannot grant Management access.
- Management exposes the existing New Task dialog when the user has authority to assign tasks to others (`ownAllowed`). The dialog still creates work in the actor's own list, with existing assignment and validation rules. Group membership or EDIT permission does not grant assignment authority. A task created without an external assignee remains personal; the dashboard refreshes but does not show tasks outside its normal scope.
- Department and employee bars use zero-basis proportional flex segments, keeping the original audit/status counts and overdue partition. Empty rows have no colored fill. Chart search uses a short debounce to keep rapid typing and filter transitions stable.
- Manual verification: open the root URL in a new tab/session as a group member, a READ_ONLY group member without assignment access, an assignment-only manager and an ordinary user. Switch tabs, return Home, test a direct group URL and remove membership. Create an externally assigned task from Management, confirm the existing list/group and assignee selection and refresh, and confirm personal-only work remains private. Check bars with one task, multiple statuses and overdue in both Arabic and English.
