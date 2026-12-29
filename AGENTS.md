# AGENTS.md — QNH TaskHub

> Persistent project context for Codex. Project context last aligned: 2026-09-11.

## 1. Mission

**QNH TaskHub** is an Arabic-first productivity application for QNH Portal users.

The core product lets each user organize private personal work in a permanent **My Tasks** list, create additional private lists, create independently configured KPIs with their own KPI tasks, and use an optional **Procurement** domain containing private Contracts plus shared Procurement master data. The approved **Meetings** module is the deliberate shared-domain exception: it introduces controlled Organizer/Coordinator/attendee relationships without changing the private ownership semantics of Tasks, Lists, KPIs, Work Cycles, or Contracts. The explicitly approved General Task Assignment Phase 1 now adds limited relationship-scoped sharing of normal tasks, without making personal lists, KPIs, Contracts or other tasks globally visible. Do not infer broader collaboration or hierarchy requirements.

Detailed product behavior is maintained in [`docs/product-requirements.md`](docs/product-requirements.md).

## 2. Codex working rules

- Read this file and the relevant project documentation before making changes.
- Inspect existing code before inventing patterns.
- Obtain the user's explicit approval before modifying code, documentation, dependencies, or database artifacts. Read-only inspection is allowed when needed to answer a request.
- Never execute database scripts or change a database without separate explicit approval.
- Make the smallest coherent change that satisfies the approved request.
- Do not add future features merely because the schema or architecture could support them.
- Do not silently change ownership, privacy, KPI calculation, workflow, or authentication rules.
- If ambiguity affects security, data ownership, calculations, or schema, surface it rather than guessing.
- Reuse existing helpers and components; avoid duplicate implementations and unrelated refactors.
- Keep TypeScript strict and do not use `any` as a shortcut.
- Add or update tests when business, calculation, or authorization behavior changes.
- Run relevant lint, typecheck, tests, and build checks before finishing implementation work.
- Report what changed, what was validated, and any unresolved assumptions.

## 3. Product invariants

- Every user's lists, tasks, subtasks, attachments, KPIs, measurements, Contracts, Contract settings, Contract history, and future Price Quotes are private to that user. Procurement Items, Suppliers, and imported purchase transactions are intentionally shared among Procurement-enabled users.
- An `ADMIN` does not automatically gain access to another user's private work.
- The only application role codes are `USER` and `ADMIN`. Procurement feature access is stored in `TM_access_permissions` as separate `ACCESS` grants for Contracts, Items, Suppliers, and Price Quotes; it is not a role and `ADMIN` does not imply Procurement business access.
- Every user has one permanent default **My Tasks** list and may create additional personal lists with a name, icon, and color.
- A normal task belongs to exactly one normal list.
- KPI work is separate from normal lists. A KPI is a reusable private template; a KPI task belongs to exactly one KPI instance inside exactly one private Work Cycle and does not appear in My Tasks or a custom list.
- Moving a task between a normal list and a KPI is outside the current scope.
- Normal-list tasks and KPI tasks should reuse shared implementation where practical without weakening their domain separation.
- A KPI uses one controlled calculation method. Do not add a user-authored formula language in the MVP.
- KPI task progress and KPI performance are separate concepts.

## 4. Authentication and access

TaskHub must reuse existing **QNH Portal JWT authentication**.

Do not implement:

- A separate TaskHub login or password
- Password storage or reset flows
- Separate token issuance

Expected flow:

1. The frontend obtains and forwards the Portal token.
2. The backend validates `Authorization: Bearer <portal-token>` using the established QNH Portal contract.
3. The Portal token's `USER_CODE` identifies the Portal user.
4. The backend resolves the authoritative Portal `USER_ID` and active TaskHub access server-side.
5. TaskHub role and ownership checks determine authorization.

Important invariants:

- Portal authentication proves identity; active TaskHub access determines whether the user may enter the application.
- Never trust client-supplied user IDs, roles, ownership, or Portal administration claims.
- Do not automatically map a Portal administrator flag to TaskHub `ADMIN`.
- Store the authoritative numeric Portal `USER_ID` as the internal owner reference. Do not copy Portal passwords or password hashes.

## 5. Roles and privacy

Stable MVP role codes:

- `USER` — manages only their own private work and preferences.
- `ADMIN` — manages TaskHub access, application administration, and the Saudi holiday calendar.

Role codes are technical identifiers. Display labels may be localized and must not drive authorization logic.

All private-resource queries and mutations must enforce `owner_user_id = authenticated Portal USER_ID` on the backend. This applies to direct detail endpoints, lists, search, counts, KPI results, attachments, and future exports. Frontend guards are UX only.


## 6. Procurement and Contracts domain

Procurement is an optional first-class domain gated per destination by `TM_access_permissions`. Its approved navigation is **Procurement → Contracts / Items / Suppliers / Price Quotes**. Phase 1 establishes the Procurement foundation and shared Suppliers. Phase 2 adds the shared Item master, private Saved Views foundation, and Procurement source synchronization foundation. Phase 3 adds the read-only purchase-transaction time-series and Item/Supplier price analytics engine. Phase 4 presents that engine through the Items price-intelligence UX and fully connects Saved Views to live analytics. Phase 5 adds Supplier Intelligence: Supplier-level purchasing statistics, one row per Item with Supplier history/current-market comparison, and drill-down back to the Item time series while keeping My Contracts private. Price Quotes remain Phase 6.

- `ADMIN` does not imply Procurement business access. Backend routes enforce the relevant Procurement entity `ACCESS` permission on every request.
- Contracts remain owner-scoped by default. The approved exception is explicit Contract-owner delegation in `TM_access_permissions`: `VIEW` permits read-only access to one owner's Contracts, and `MANAGE_ATTACHMENTS` additionally permits upload/removal of files on active Contracts. Delegation never permits Contract field edits, archive/restore, settings changes, or access to unrelated private domains. Archived Contracts remain fully read-only.
- Suppliers and Items are shared Procurement master data. All Procurement-enabled users see and may edit the same master records; source identity and visible Supplier/Item Codes are immutable through the UI/API.
- Production Procurement sources are `QNHDB.dbo.TM_APS_SUPPLIERS_IMPORT`, `QNHDB.dbo.TM_INV_Items_Import`, and `QNHDB.dbo.TM_Purchase_Invoice_Details_Import`; synchronization procedures are `QNHDB.dbo.SP_Import_APS_SUPPLIERS`, `QNHDB.dbo.SP_Import_INV_Items_All`, and `QNHDB.dbo.SP_Import_Purchase_Invoices_All`. Keep these physical names centralized in Procurement config. Migration `030_validate_procurement_production_sources.sql` is the go-live source/schema preflight and preserves IDs from any earlier placeholder Supplier/Item tables.
- Procurement users may create manual Suppliers and Items. TaskHub generates protected `USR-SUP-...` / `USR-ITEM-...` codes with reserved manual identities so TaskHub-created records remain distinguishable from Oracle/CarWare imports.
- Shared Supplier and Item changes are recorded in immutable `TM_procurement_activity` rows with the acting Portal user.
- Saved Views are private owner-scoped UI/filter configurations. They store selected Item/Supplier IDs and view configuration only, never calculated prices. Every open/refetch recalculates current Item/Supplier statistics from the shared Transaction source.
- A user may create, edit, rename, duplicate, delete, and set one default Saved View. The Items page can open that default view while still allowing return to All Items.
- Procurement source synchronization is owned by a backend background worker, not by browser/application-session startup. The worker executes Supplier → Item → Transaction sequentially on a configurable interval, optionally runs on backend startup, and uses a SQL Server application lock so only one TaskHub backend instance can run the import chain at a time.
- Procurement synchronization history is persisted in `dbo.TM_procurement_sync_runs`. User-facing freshness is based only on the most recent fully `COMPLETED` run; a partial/failed attempt must not be presented as fresh data. Sync failures preserve the existing SQL Server source tables and must not block the rest of TaskHub.
- Procurement-enabled users may read synchronization freshness. Manual refresh is an administrator action and starts the same background synchronization path without keeping the HTTP request open for the duration of the Stored Procedures.
- Phase 3 treats each Item + Supplier as a historical time series: repeated Transactions remain separate even on the same date. `DELIVERY_NOTE_DATE` is the primary timeline date and `UNIT_COST` is the only actual purchase price used in analytics.
- Item analytics expose latest/previous/lowest/highest/average actual Unit Cost, change amount/percent, Supplier count, Transaction count, and last purchase date. Supplier comparison exposes the same statistics per Supplier.
- Currency/UOM compatibility is enforced by a comparison scope. When no explicit scope filter is supplied, the latest eligible Transaction determines the default currency + UOM scope; previous/min/max/average and Supplier comparisons are calculated only inside that scope.
- TaskHub-owned Price Quotes are SAR-only. Do not expose a Quote Currency input or trust a client-supplied Quote currency; the server writes `SAR` and SQL Server enforces it. Quote UOM is selected from the Item's historical SAR transaction UOMs plus Item master Unit/Piece Unit fallbacks, defaults to the latest matching Item+Supplier UOM when available, and is validated server-side. Quoted Unit Cost uses the shared grouped-money input and preserves up to six decimal places.
- Procurement Excel Quote Import treats a workbook as a private Quote matrix plus Saved View membership: Item rows resolve by exact normalized `ITEM_CODE`, Supplier columns resolve by exact normalized `SUPPLIER_CODE`, and non-empty positive price cells are candidate SAR Price Quotes. Never fuzzy-match names or create missing master Items/Suppliers from an import.
- Excel Quote Import validation is server-authoritative. Quote Date defaults to the current `APP_TIME_ZONE` date, UOM must exactly match one of the Item's approved SAR-history/master UOM options after trim/case normalization, and same Item + Supplier + UOM + price + same-day Quote is classified as a duplicate rather than a new Quote. Same price on an older date and changed prices remain new historical Quote candidates.
- Excel Import Preview is read-only: uploading/parsing/matching/validation and duplicate classification must not mutate Saved Views, Price Quotes, Items, Suppliers, or Actual Transactions. Final Apply re-parses/revalidates the uploaded workbook server-side, merges/creates the private Saved View, creates only valid non-duplicate private Quotes, and commits those changes transactionally. Import batches preserve file/hash/sheet/View/result audit metadata; imported Quotes link to the batch while manual Quotes keep a null import-batch link.
- Actual purchase Transaction APIs are read-only. Server-side filtering, sorting, pagination, and SQL window functions handle history; no browser-side loading of the global transaction table is allowed.
- Server-driven large pickers must distinguish Loading, Empty, and Error states. They must not present a failed paginated/API request as “No results”; show a retryable load error, keep existing selected values visible, and preserve first-page + infinite-scroll behavior.
- Phase 4 Items UX stays scalable: the landing table is one Item-level summary row (Latest/Low/High/Change/Supplier Count/Last Purchase), not an all-Items × all-Suppliers matrix. Item Details provides summary cards, a vertical Supplier comparison, a focused 2–5 Supplier matrix only when explicitly selected, a shared lightweight price-history SVG chart, and exact read-only Transaction drill-down. The Price History chart is reused in Item Details and Item+Supplier drill-downs and must use theme-aware distinguishable Supplier colors together with marker shapes/line styles, adaptive non-negative price axes, useful date ticks, direct latest labels where practical, Supplier focus controls, and pointer/keyboard point inspection; do not rely on color alone or introduce a chart dependency without a separate architectural reason.
- The Items landing summary table must preserve the compact one-row-per-Item model while using the established hierarchy: sticky compact Item identity, grouped Price Intelligence / Purchase Activity headers, predictable widths, centered numeric cells with internal LTR formatting, semantic change pills, compact Supplier counts, subtle zebra/hover rows, and an explicit no-purchase-history state.
- Item Details master information must use the established responsive information-tile treatment: subtle bordered/muted tiles, stronger value hierarchy, extra width for long descriptive fields, the existing Source badge, compact boolean status pills, and numeric/code values whose LTR content direction does not break RTL/LTR visual alignment.
- Item-list price summaries and overview cards are computed server-side in one paginated/aggregated query path rather than issuing one analytics request per visible Item. Saved View Supplier/period filters drive those live calculations immediately.
- Ordinary Item Details treats URL Supplier/period parameters as the current analysis scope, not a permanent reset baseline. Multiple Suppliers use repeated `supplier=` params; no Supplier param means All Suppliers. Reset returns ordinary Item Details to All Suppliers + 1Y and clears default scope params, while a Saved View Reset restores the Saved View's configured baseline. Supplier multiselects must keep selected Suppliers visibly pinned even when server-side option pagination has not loaded their normal page.
- Existing Contracts reference the shared Supplier master while preserving Contract owner privacy. Legacy `TM_contract_suppliers` data is retained during migration so legacy-only fields are not silently destroyed.
- Contract Number is optional text; Contract Title and Start Date are required. End Date may be omitted for open-ended Contracts, but automatic renewal requires an End Date, Renewal Term, and Notice Period.
- Contract value is either Fixed (requires amount) or Variable (does not store a fixed amount). SAR is the fixed Contract-value currency.
- Payment Frequency and Payment Timing are structured nullable values.
- My Contracts uses server-side search/filter/sort/pagination and summary counts; Contract detail uses Overview / Files / Activity and preserves existing reminder/file behavior.
- Contract edits use explicit Save, a review/confirmation diff, optimistic `ROWVERSION` concurrency, and one immutable audit event in the same SQL transaction. Archived Contracts are read-only until restored.
- Private Contract Files remain PDF/JPG/JPEG/PNG only, up to 10 active files per Contract and 10 MB per file, with protected owner-authorized storage.

## 7. Meetings domain

Meetings is TaskHub's first intentionally shared multi-user domain.

- Keep application roles `USER` and `ADMIN`.
- Store Meeting capabilities separately as combinable `MEETING_ORGANIZE` and `MEETING_COORDINATE` grants.
- A Coordinator has effective Organizer capability even when the explicit Organizer grant is off.
- `ADMIN` manages Meeting permission assignment and Meeting Room setup but does not automatically receive unrelated Meeting business content.
- Meeting authorization is relationship-aware and must not be implemented by weakening existing `owner_user_id` rules.
- Meeting Rooms are deactivated rather than physically deleted and use `ROWVERSION` for stale-edit protection.
- Meeting attendees may be selected from any active Portal user in `dbo.users` (`IS_ACTIVE = 1`) even when that user does not currently have TaskHub access. Attendee selection must not grant TaskHub access or Organizer/Coordinator permissions; TaskHub entry and TaskHub-specific notification/email delivery remain governed by their existing access/settings rules.
- Meeting ownership and attendance are independent. `TM_meetings.organizer_user_id` is the administrative Organizer; `TM_meeting_attendees` is the source of truth for people who physically attend. The Organizer has an attendee row only when they choose to attend. Room capacity, participant counts, Meeting-start reminders, and Agenda presenter eligibility must use actual attendee rows, while Organizer permissions/visibility remain intact even when the Organizer is not attending. Meeting Templates store reusable attendees and the Organizer-attendance choice as defaults. The Template owner is stored in `TM_meeting_template_attendees` only when the saved default is attending; API responses expose this separately as `organizerAttending`, exclude the owner from the normal `attendees` list, and Create Meeting applies the saved choice while still allowing the user to change it before saving.
- Phase 1 establishes Meetings, scheduling revisions, attendees, rooms, permissions, and immutable activity. Phase 2 adds the authoritative room scheduling engine: active-room checks, capacity enforcement, current-reservation overlap checks, per-room transaction application locks, advisory availability, and atomic pending-revision activation. Pending revisions still do not reserve rooms.
- Phase 3 connects Organizer requests and Coordinator decisions to that engine: Organizer requests are `PENDING_APPROVAL`; Coordinators may adjust only scheduling fields before approve/reject and may schedule direct Meetings without self-approval; relationship-aware server responses keep unrelated Meeting content masked for Organizers, while Coordinators receive full Meeting-detail visibility for coordination.
- Phase 4 adds the Meeting workspace lifecycle: full relationship-authorized details, revision-based Organizer reschedule requests, Organizer cancellation, protected Meeting attachments, and private personal Meeting Templates. Organizers may change the requested schedule while an initial Meeting remains `PENDING_APPROVAL`; after scheduling they may create one pending reschedule request, edit it, or cancel that pending request only while the approved Meeting start time is still in the future. Once the approved start time is reached, the Meeting can no longer be cancelled or rescheduled; pending reschedule proposals may still be withdrawn/rejected for cleanup, but must not be edited or approved into a new schedule. A pending reschedule never replaces the current approved reservation until Coordinator approval succeeds atomically; rejection or Organizer cancellation leaves the current reservation unchanged. Coordinators are the final scheduling authority before the approved start boundary: they may approve as requested, atomically adjust-and-approve an Organizer request, or directly reschedule any future scheduled Meeting regardless of who created it. Direct Coordinator schedule changes do not require Organizer re-approval, but always re-run room/capacity/conflict checks, create a revision, and write immutable activity. Meeting files are Organizer-managed, attendees may read scheduled/cancelled Meeting files, and Coordinators may read Meeting files across the Meetings domain while file mutation remains Organizer-owned. Templates remain private to their owner and never include files in the MVP.
- Meeting description/purpose and structured Agenda are separate. Agenda items are ordered Meeting-owned records: Topic is required; presenter/topic owner and planned duration are optional. A presenter must be an actual Meeting attendee; a non-attending Organizer is not eligible as presenter. Planned agenda time is UX guidance only and may exceed Meeting duration without blocking save or scheduling. Agenda, Meeting Notes, Decisions, and Action Items remain distinct concepts. Persisted Agenda item identity must survive ordinary edits/reordering so optional Follow-up relationships remain stable; intentionally deleting a topic clears its optional Decision/Action Item links instead of deleting the related Decision or Task.
- Meeting Follow-up Phase 1 reuses normal `TM_tasks` as the only Task engine and stores Meeting-specific source/assignee meaning in `TM_meeting_action_items`. The Meeting Organizer remains the Task owner/administrator and may see all Action Items from their Meeting; exactly one eligible attendee is the executor and sees only Action Items assigned to them. Other attendees and Coordinators do not inherit Task visibility from Meeting visibility. Organizer completion restrictions and assignee execution capabilities remain enforced server-side through the shared Task capability model.
- Meeting Follow-up Phase 2 adds Organizer-authored Decisions, one Organizer-controlled Meeting Notes document, permission-aware derived Follow-up summary counts, and optional Agenda links for Decisions/Action Items. Organizer write access begins only when the approved Meeting start time is reached; authorized Meeting viewers may read Decisions/Notes according to Meeting visibility. Action Item summary counts must use the same Organizer/assignee visibility as the Action Item list and must never reveal hidden-item counts.
- Meeting Follow-up Phase 3 adds an immutable `TM_meetings.follow_up_of_meeting_id` creation-time relationship, a permission-filtered full Related Meetings family, and **Schedule Follow-up Meeting** through the existing REQUEST/DIRECT Meeting creation flows. The relationship itself grants no visibility: every returned family member must independently pass the normal Meeting content policy and hidden Meeting counts/existence must never be exposed. Follow-up creation may prefill title/description/attendees/room/duration but starts with date/time unselected and never copies Agenda, Decisions, Notes, Action Items, files, or activity.
- Meeting Follow-up Phase 4 is a client-side workspace redesign over the existing Phase 1-3 domain/API behavior. The Follow-up tab stays inside Meeting Details and opens a dashboard-style overview with permission-aware KPI cards, quick actions, Action Item/Decision/Notes previews, and a compact Related Meetings timeline. Detailed Action Items, Decisions, Notes, and Related Meetings use focused drill-down states in the same Meeting Details route via `?tab=follow-up&section=...`, preserving browser back/refresh/deep-link behavior. The overview has one Schedule Follow-up Meeting action in its top quick actions; it does not duplicate that action in a separate Next Meeting card, Related Meetings uses the full available row, and empty preview cards stay compact instead of reserving large blank areas. Scheduling a follow-up Meeting opens the normal centered Meeting editor with the Phase 3 prefill rules; copied duration is only an editable initial value, while date/time remain unselected. Phase 4 must not change Meeting/Task authorization, visibility, ownership, or persistence rules.
- Phase 5 integrates Meetings into the existing TaskHub Calendar rather than creating a second calendar source of truth. Calendar sources are composable Personal Tasks, KPI Tasks, and Meetings. Meeting-enabled Calendar views add Month, Week TimeGrid, and Day TimeGrid with 30-minute visual slots and room filtering; date-only Tasks/KPI Tasks stay in the all-day/date area. Normal users receive only attended Meetings; Organizer scheduling views receive a limited title + Organizer + room/time preview for unrelated scheduled Meetings, while Coordinators receive full Meeting visibility. Clicking a Month date while Meetings are enabled opens that date's Day TimeGrid. Meeting drag-to-reschedule remains disabled; lifecycle changes continue through the explicit Meetings workflow.
- Time format is one persisted private user preference (`12H` or `24H`), not a Calendar-local toggle. Settings and Calendar controls edit the same preference. Use centralized time-format helpers for user-facing clock timestamps; the preference affects TaskHub UI and recipient-specific Meeting lifecycle email presentation but never rewrites stored UTC values or changes scheduling geometry/RTL chronology.
- Reuse TaskHub's existing modular-monolith, auth/access, validation, SQL Server, localization, and shared UI patterns.

## 8. Normal lists and tasks

- **My Tasks** is the permanent default list, not an aggregate view of KPI work.
- Users may create, rename, order, recolor, and choose icons for custom lists.
- A custom list is a private personal container.
- A normal task is created directly inside My Tasks or one custom list.
- Normal tasks have no KPI target, KPI score, or KPI measurement fields.
- General Task Assignment Phase 1 is an explicit narrow exception: one optional main assignee and one optional executor per child. The creator retains full task visibility; assignees see the parent and only their own subtasks. No CEO/HOD hierarchy or broad list/KPI visibility.

Task workflow statuses:

- `TODO`
- `IN_PROGRESS`
- `DONE`
- `CANCELLED`

Task priorities:

- `LOW`
- `MEDIUM`
- `HIGH`

`OVERDUE` is calculated when an unfinished, non-cancelled task has passed its due date; it is not stored as a workflow status.

### Task Oversight Groups (migration 076)

- Explicit administrator-managed group membership is the only additional oversight relationship. Each member has one inbound permission per group: `READ_ONLY` or `EDIT`. A member sees the normal, non-deleted tasks assigned to another employee by fellow active group members; self-only/unassigned work, KPI tasks and Meeting Action Items stay outside this scope. Membership is not transitive.
- Determine the effective permission from current shared-group membership (EDIT wins across multiple groups); group removal, membership removal or inactive TaskHub access removes that relationship. No automatic sharing of lists, task groups, private tags, discussions, KPIs, meetings, procurement or other modules.
- Preserve original task owner and executor identities. EDIT allows administrative task fields, non-completion workflow status, subtask management and assignment management subject to existing assignment permission, but never grants another person's completion, evidence authorship, task delete/restore, or delegation rights. Independent owner, assignment, proxy and explicit-share grants remain authoritative.
- Oversight list and direct task grants share a repository predicate. Collaborative and legacy work history/attachments are available for review, but private discussion scope authorization does not broaden. Group membership changes are audited atomically; no rows are seeded by migration.
- Home separates personal and management workspace tabs. Management is available to active group members and users with the existing assign-others capability; the latter see only their own externally assigned tasks without group membership. Group and owner filters are SQL-scoped before pagination. The task owner is the responsible manager; assignment actor is shown separately when known and different. No cross-group grant is created by selecting a filter. Department and daily update summaries remain follow-up work.
- Searchable selectors use literal matching rather than fuzzy internal IDs. Numeric employee-code input is exact, preserving leading zeros and normalizing Arabic/Persian digits; supplier/item/list codes retain their own semantics. Shared command/dropdown primitives handle visual consistency.

## 9. KPIs

A KPI is a reusable private template. Operational KPI tasks and results belong to one KPI instance inside one Work Cycle.

Each user creates and owns reusable KPI templates. A Work Cycle is a private concrete occurrence that selects templates into snapshot KPI instances; operational tasks, subtasks, measurements, and results belong to those instances. The same template may be reused by unlimited Work Cycles but only once within one Cycle. Supported MVP calculation methods:

- `ON_TIME_RATE`
- `TASK_COMPLETION_RATE`
- `SUBTASK_COMPLETION_RATE`
- `SUBTASK_ON_TIME_RATE`
- `MANUAL_RATIO`
- `MANUAL_NUMBER`

Supported reporting periods:

- `MONTHLY` — default
- `QUARTERLY`
- `YEARLY`

Each KPI may have an optional target and a direction of `HIGHER_IS_BETTER` or `LOWER_IS_BETTER` where applicable.

Core calculations:

- On-time rate = eligible tasks completed by their calculated deadline / eligible tasks × 100.
- Task completion rate = completed eligible tasks / non-cancelled eligible tasks × 100.
- Subtask completion rate = completed eligible subtasks / eligible subtasks × 100.
- Subtask on-time rate = eligible subtasks completed by their due date / eligible subtasks × 100.
- Manual ratio = user-entered achieved value / user-entered total value × 100.
- Manual number = a user-entered period value evaluated against its target and direction.
- For higher-is-better percentage KPIs, target achievement = actual / target × 100.
- For lower-is-better KPIs, target achievement may use target / actual × 100 only when mathematically meaningful. A zero target or actual must use an explicit met/not-met result rather than inventing a percentage.

Cancelled work is excluded from completion denominators. Future work whose deadline has not arrived is not counted as a failure in on-time calculations.

The KPI setup UI must show a localized plain-language calculation preview and a numeric example before saving.

Template changes affect future instances only and must never silently rewrite existing instance snapshots. Work Cycles may be open, closed, or archived. Closed Cycles are read-only across tasks, subtasks, attachments, and measurements; owners may explicitly reopen them.

## 10. Business days and time

- QNH operates in `Asia/Riyadh`.
- Saudi business days are Sunday through Thursday.
- Friday and Saturday are weekends.
- Administrator-managed official holidays are excluded from business-day calculations.
- On-time KPIs may calculate a deadline a configured number of business days `BEFORE` or `AFTER` a task's reference date.
- Centralize date parsing, formatting, deadline, and overdue behavior and test boundary cases.

## 11. Attachments

- Tasks and subtasks may have attachments.
- Store attachment metadata in SQL Server and file contents in protected server-managed storage.
- Never expose physical storage paths or make private files publicly addressable.
- Authorize every upload, download, and deletion using the authenticated owner.
- Generate storage names server-side and validate file size and type.
- Allow at most 10 attachments per task or subtask and at most 10 MB per file.
- Allow PDF, Office documents, common image formats, and plain-text files. Reject executables, scripts, and unsafe content; enforce the canonical allowlist in backend configuration.

## 12. In-app notifications

- Private Task/KPI/Contract notifications remain owner-scoped. Meeting notifications are the deliberate relationship-aware exception and may target the Organizer, active Coordinators, or attendees according to the approved Meeting lifecycle event.
- Notification generation must not trust client-supplied ownership, recipient, actor, or entity IDs. Meeting recipients are resolved from authenticated/server-side Meeting relationships.
- Existing triggers cover overdue/due-soon tasks, current Work Cycle end dates, below-target KPI results, and missing manual measurements near period end. Meetings Phase 6 additionally covers request submission, approval/rejection, invitation, reschedule request/decision, cancellation, and the personal 15-minute start reminder.
- Use persistent per-recipient deduplication keys so periodic polling and worker synchronization cannot create duplicate copies of the same event.
- The notification bell uses periodic TanStack Query refresh; do not add WebSockets unless a later collaboration requirement justifies them. The 15-minute Meeting reminder is in-app only, defaults on per user, and is generated only for actual attendees of a still-scheduled current revision. A non-attending Organizer does not receive an attendance reminder merely because they own the Meeting. Reschedule/cancellation or disabling the personal preference invalidates stale reminders.
- Meeting lifecycle email is asynchronous and independent from the in-app reminder; reuse the existing email outbox/worker and user email preferences.

## 13. Activity and deletion

- Keep a lightweight task activity history for creation, status, date, completion, reopen, cancellation, deletion, and restoration events.
- Use soft deletion for tasks, subtasks, and attachments.
- Use archiving for custom lists and KPIs.
- The permanent My Tasks list cannot be archived or deleted.
- Finalized KPI periods preserve their calculated result and target snapshot.

## 14. UI and UX

- Arabic is the preferred/default language and uses full RTL layout.
- English is supported with LTR layout.
- Support accessible light and dark themes.
- Desktop navigation uses a collapsible sidebar: icons and labels when expanded, icons with tooltips when collapsed.
- Mobile navigation uses a drawer.
- Directional UI icons must follow the active writing direction. In Arabic RTL, previous/back points right and next/forward points left; use shared direction-aware components instead of fixed arrows.
- Portal-based overlays such as toasts, dialogs, popovers, and tooltips must receive the active `dir`; Arabic content is right-aligned and its layout order must be verified in RTL.
- Keep screens simple, readable, responsive, and usable without training.
- In data tables, any displayed entity with a reliable ID and a dedicated TaskHub details route must use the shared `TableEntityLink` instead of plain text or ad-hoc link styling. The entity control uses a soft primary-blue rounded background with padding, icon, strong name, optional smaller code, no underline, and clear hover/focus states. Only the entity control navigates; do not make the whole row clickable when other cells/actions have their own behavior. If no reliable entity ID exists, render plain text rather than inventing a link.
- Large server-backed searchable pickers must be lazy and paginated: opening loads the first 50 options, scrolling near the end loads the next 50 while preserving prior options, and server-side search starts a new paginated result chain. Do not cap a large picker at its first page or preload the entire dataset. Small fixed-value selects are excluded.
- Normal date-only form fields must reuse the shared `DatePicker` component instead of introducing native `<input type="date">` controls unless a specific documented requirement needs native browser behavior.
- Use progressive disclosure in KPI setup so users see only fields relevant to the selected calculation method.
- The supplied Arabic dashboard image is visual inspiration only; do not copy its obsolete modules or workflows.
- Use React Hot Toast for short success/error feedback when notification UI is implemented.
- The approved Calendar through Meetings Phase 5 is one shared projection over existing Personal Tasks, KPI Tasks, and scheduled Meetings; it is not a separate event source of truth. Personal/KPI task sources are independently composable with Meetings. Month/Agenda remain available; when Meetings are enabled, Week and Day TimeGrid views are also available with 30-minute visual slots. Date-only Tasks/KPI Tasks remain all-day/date items and must never be assigned fake times. Clicking a Month date while Meetings are enabled opens the Day TimeGrid for that date; without Meetings enabled, the existing task day-panel behavior remains.
- Normal Task/KPI Calendar reads remain backend owner-scoped and range-bounded; Meeting schedule reads reuse the relationship-aware Meetings schedule API so unauthorized Meeting details are never sent to the client. Normal users see only attended Meetings; unrelated scheduling occupancy is returned only to Organizer/Coordinator users; Organizer responses are limited to title + Organizer + room/time while Coordinator responses may be full. Calendar-wide task search remains owner-scoped and bounded. The client never supplies an owner/user ID. Calendar styling must reuse existing TaskHub semantic tokens and RTL/LTR behavior.
- Calendar Month display defaults to showing adjacent-month dates, with an optional per-user preference for current-month-only display. Friday and Saturday use a subtle muted non-working-day treatment but remain fully interactive; do not disable weekend task creation or reuse task warning/error colors for weekend styling.
- Calendar task search is separate from normal visible-range event loading: it searches all owner-scoped tasks that have a Calendar date across whichever Personal/KPI task sources are enabled, respects their filters, and may match title, description, List, KPI, or Work Cycle context. Keep it bounded and debounced, and navigate/highlight the existing Calendar/task rather than creating a second details workflow. Meeting search is not added in Phase 5.
- Use Framer Motion as the standard animation layer for component enter/exit, layout, expand/collapse, and other UI transitions. Do not build new animations with handwritten CSS keyframes or Tailwind animation/transition utilities. Keep motion subtle, fast, accessible, and consistent; respect reduced-motion preferences and centralize reusable motion variants.

## 15. Email delivery

Email delivery is implemented in three controlled phases. Phase 1 established transport, outbox, worker, retry/idempotency, and the shared QNH TaskHub email design system. Phase 2 added private per-user destinations, verification, and event preferences. Phase 3 connects operational task, Work Cycle, and KPI events to that delivery system.

Current direction:

- A provider abstraction isolates business code from the delivery mechanism. Phase 1 uses Nodemailer with QNH SMTP configuration; a future Microsoft Graph transport may be added without changing the outbox or template APIs.
- Email is asynchronous through `TM_email_outbox`; normal TaskHub API operations must not wait on provider delivery.
- The modular-monolith worker claims outbox rows safely, retries transient failures with bounded backoff, records final delivery state, and uses stable deduplication keys. Do not introduce Redis or a separate microservice without demonstrated need.
- All system emails use one centrally maintained QNH TaskHub branded shell with the QNH logo, system colors, responsive HTML, Arabic RTL / English LTR behavior, and a plain-text fallback. Event content changes by template; users never author raw email markup.
- The authoritative Portal email is read from the existing `dbo.users` row resolved from the authenticated Portal user; TaskHub does not copy or edit the Portal address.
- A user may store one verified alternate email and may select exactly one active destination: `PORTAL` or `ALTERNATE`. Never use an unverified alternate address for operational email.
- Alternate-email ownership is proven with a short-lived 6-digit code generated using secure randomness. Store only an HMAC-protected representation using `EMAIL_VERIFICATION_SECRET`; never store or log the plaintext code.
- Verification codes expire after 10 minutes, are single-use, have a five-attempt limit, resend cooldown, and per-user hourly send limit. Verification-code delivery bypasses the outbox so the plaintext code is never persisted in outbox payload JSON.
- The email master switch and per-event preferences affect email only; in-app notifications remain independent.
- Operational email supports overdue tasks, tasks due today, high-priority tasks due tomorrow, current-Cycle ending/past-end events, below-target KPI results, and missing manual KPI measurements. Queueing checks the master switch, event preference, active destination, and current event state. The worker checks preferences/destination again immediately before delivery.
- Meetings Phase 6 reuses the same operational-email path for request/approval/rejection/invitation/reschedule/cancellation events. Meeting email preferences default on and are user-controlled; the worker revalidates the current Meeting/revision/recipient relationship immediately before SMTP delivery so stale invitations, superseded schedules, or no-longer-allowed events are canceled rather than sent. The 15-minute start reminder is deliberately excluded from email.
- `TASKHUB_PUBLIC_URL` is the canonical base for absolute email links. Secrets and SMTP credentials stay in server environment variables and must never be exposed to the client or logs.
- Email delivery remains disabled by default until migration/configuration is deliberately applied.

Phase 3 is active: operational notifications created after migration 011 are considered for email exactly once. Existing notification history is backfilled as already processed to prevent a historical email burst. Event-specific subjects, preheaders, content, metrics, and deep-link CTAs reuse the shared branded shell. Pending operational outbox rows may be marked `CANCELED` if the user disables email, disables that event, or no longer has a valid destination before delivery.

## 16. Current technology direction

Frontend:

- React 19, TypeScript, Vite
- React Router and TanStack Query
- React Hook Form and Zod
- Tailwind CSS and shadcn/ui-style primitives
- Lucide icons
- Axios API client

Backend:

- Node.js LTS, Express 5, TypeScript, Zod
- SQL Server through `mssql`
- Portal JWT authentication

Tooling:

- pnpm
- ESLint and Prettier
- Vitest and React Testing Library
- Playwright for a small set of critical E2E flows

Do not introduce PostgreSQL or Prisma while the application targets the existing QNH SQL Server and Portal environment.

## 17. Architecture rules

Build a modular monolith. Do not add microservices, Redis, WebSockets, queues, CQRS, event sourcing, GraphQL, or similar infrastructure without a demonstrated requirement.

Preferred backend flow:

`route -> authentication -> access -> validation -> controller -> service -> policy -> repository`

- Route: endpoint and middleware composition
- Controller: HTTP translation
- Service: use-case and calculation orchestration
- Policy: ownership and resource authorization
- Repository: parameterized SQL Server access
- Mapper: database/API transformation when useful
- Schema: request and query validation

No SQL in controllers or frontend code. Centralize ownership policy and KPI calculation logic rather than duplicating conditions across endpoints.

Use TanStack Query for server state and React state for local UI state. Do not add Redux or Zustand without a concrete need.

## 18. Budget System reuse policy

Reuse or adapt proven infrastructure patterns from QNH Budget System:

- Portal JWT verification and frontend token forwarding
- Authentication separated from application access
- SQL Server pool, repository, and transaction patterns
- Central API responses, errors, validation, and logging
- Generic date, ID, and error utilities
- Frontend authentication guards

Do not carry over Budget workspaces, financial years, category scopes, page locks, notification workers, or business modules. Reuse architecture patterns, not unrelated behavior.

## 19. Security invariants

- Validate the Portal JWT server-side.
- Resolve active TaskHub access and role server-side.
- Enforce private ownership server-side on every resource operation.
- Use parameterized SQL and validated request/query input.
- Prevent unauthorized information leakage through search, counts, KPI summaries, attachment endpoints, and error messages.
- Never log tokens, passwords, secrets, or sensitive attachment contents.
- Keep secrets and storage configuration in environment variables.
- Use opaque generated attachment storage names and safe response headers.

A feature that works in the UI but can be bypassed through the API is incomplete.

## 20. Testing priorities

Prioritize business, calculation, and security tests:

- A user can access only their own lists, tasks, subtasks, attachments, KPIs and measurements, **except** exact Task/child resources explicitly assigned through general task or existing Meeting Action Item relationships. Access does not extend to sibling child content.
- An admin cannot retrieve another user's private work through ordinary resource APIs.
- My Tasks is created once and cannot be deleted.
- A normal task has exactly one list and no KPI.
- A KPI task has exactly one KPI instance and no list; the instance belongs to exactly one Work Cycle and references exactly one KPI template.
- Normal tasks and KPI tasks cannot be moved between those domains in the MVP.
- Overdue calculation is deterministic.
- Saudi weekends and configured holidays are excluded correctly.
- Each KPI calculation method handles empty denominators and period boundaries correctly.
- Cancelled and future work is treated consistently.
- Attachment endpoints enforce ownership.
- Backend rejects forged owner IDs even if frontend controls are bypassed.

## 21. Explicitly outside the current MVP

- Multi-assignee tasks, department-wide sharing, hierarchy, or unrestricted collaboration outside the approved single-main-assignee/per-child general task relationships and Meetings domain
- Organizational hierarchy or shared work containers
- Admin visibility into private user work
- Moving tasks between normal lists and KPIs
- User-authored formulas or workflow engines
- Multiple assignees
- Nested subtasks beyond one level
- General-purpose comments, chat, mentions, reactions, or approvals outside explicitly approved domain workflows
- Recurring tasks until explicitly planned
- Kanban views, external calendar synchronization, recurring Meetings, resource-column Scheduler views, and drag-to-reschedule unless explicitly requested
- SMS, push, WhatsApp, or Teams notifications
- AI features and advanced report exports

## 22. Decision rule and source of truth

Optimize for:

1. Correct private ownership
2. Correct and explainable KPI calculations
3. Security
4. Simplicity for ordinary users
5. Maintainability and consistency
6. Fast MVP delivery
7. Minimal unnecessary complexity

Use this source order:

1. Explicit current user request
2. Current repository code and actual database schema
3. More-specific nested `AGENTS.md` files
4. Focused project documentation under `docs/`
5. This root `AGENTS.md`
6. General framework conventions

If documentation and implementation conflict on privacy, security, ownership, or KPI behavior, identify the mismatch instead of silently guessing.

## Procurement Phase 6 completion

- Procurement Price Quotes are private owner-scoped time-series records in `dbo.TM_price_quotes`; never collapse one owner + Item + Supplier to a single Quote.
- Quote analytics never change actual-purchase analytics. Actual price remains `UNIT_COST` only; Quote-vs-actual comparison requires compatible Currency and UOM.
- Quote mutations use `ROWVERSION` stale-write detection and immutable `TM_procurement_activity` history.
- Procurement UI is decision-first: keep the Items landing page compact, Item Details hierarchy focused on Latest/Change, Supplier landing purchasing-activity-first, and use existing TaskHub shared sorting/pagination/search patterns.
- Do not expose another user's Quotes through list, analytics, summary, Item/Supplier integration, Saved Views, or history.

## Procurement Supplier Comparison display modes

- Saved View Supplier Comparison keeps **Actual Purchases**, **My Quotes**, and **Compare** as explicit, separate price-source modes.
- The matrix metric is independently selectable as Latest / Previous / Lowest / Highest / Average and both selections are Saved View configuration.
- Actual values always remain shared `UNIT_COST` Transaction analytics; private Quotes never alter Actual rankings/statistics.
- Quote matrix values are owner-scoped to the authenticated user and must never expose another user's Quotes.
- Compare calculations require matching Currency and UOM and the UI must explicitly label Actual Purchase versus My Quote rather than relying on color alone.
- In **Compare** mode, Best Choice is based on an effective comparison price for the selected metric, not on the Quote-vs-Actual percentage gap. Use the compatible private Quote metric when available; otherwise use the Actual Purchase metric. If Actual history exists and the Quote Currency/UOM differs from the Actual scope, the Quote is not eligible and the Actual metric is the fallback. Never compare different Currency/UOM scopes. The lowest effective price wins; exact ties are valid co-winners. Quote-vs-Actual percentage remains informational only.







## General task assignment email notifications (migration 049)

General task and subtask notification emails reuse the existing notification/outbox worker, are independently preference-controlled, and recheck recipient assignment at queue/send time. Former assignees receive generic removal notices without task content. Intermediate subtask completion is in-app only. See `docs/GLOBAL_TASK_ASSIGNMENT_EMAILS.md`. Preserve existing meeting and private KPI boundaries.

