import type {
  MeetingActionItemCapabilities,
  MeetingActionItemContext,
} from "../meeting-action-items/meeting-action-items.types.js";
import type { PersonalTask } from "../tasks/tasks.types.js";

export interface SubtaskRecord {
  id: number | string;
  taskId: number | string;
  title: string;
  description: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  assigneeUserId?: number | null;
  workNotes?: string | null;
  isCompleted: boolean;
  dueDate: Date | null;
  displayOrder: number;
  createdAtUtc: Date;
  updatedAtUtc: Date | null;
  completedAtUtc: Date | null;
}

export interface AttachmentRecord {
  completionSummaryEntryId?: number | string | null;
  subtaskWorkNoteEntryId?: number | string | null;
  id: string;
  taskId: number | string | null;
  subtaskId: number | string | null;
  originalFileName: string;
  storageKey: string;
  mimeType: string;
  fileExtension: string;
  sizeBytes: number | string;
  uploadedByUserId: number;
  uploadedByName: string;
  uploadedAtUtc: Date;
}

export interface ActivityRecord {
  id: number | string;
  actorUserId: number;
  actorName: string;
  actorUserCode: string | null;
  actorEmail: string | null;
  activityType: string;
  eventDataJson: string | null;
  createdAtUtc: Date;
}

export interface SubtaskWorkNoteEntry {
  id: number
  subtaskId: number
  authorUserId: number
  authorName: string
  content: string
  createdAtUtc: string
  editedAtUtc: string | null
  editVersion: number
}

export interface Subtask {
  id: number;
  taskId: number;
  title: string;
  description: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  assigneeUserId?: number | null;
  workNotes?: string | null
  workNoteEntries?: SubtaskWorkNoteEntry[];
  isCompleted: boolean;
  dueDate: string | null;
  displayOrder: number;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  completedAtUtc: string | null;
}

export interface Attachment {
  completionSummaryEntryId?: number;
  subtaskWorkNoteEntryId?: number;
  id: string;
  taskId: number | null;
  subtaskId: number | null;
  originalFileName: string;
  mimeType: string;
  fileExtension: string;
  sizeBytes: number;
  uploadedByUserId: number;
  uploadedByName: string;
  uploadedAtUtc: string;
}

export interface TaskActivity {
  id: number;
  actorUserId: number;
  actorName: string;
  actorUserCode: string | null;
  actorEmail: string | null;
  activityType: string;
  eventData: Record<string, unknown> | null;
  createdAtUtc: string;
}

export interface TaskCompletionSummaryEntry {
  id: number;
  editVersion: number;
  editedAtUtc: string | null;
  authorUserId: number;
  authorName: string;
  content: string;
  createdAtUtc: string;
}

export interface TaskDetails {
  completionSummaryEntries: TaskCompletionSummaryEntry[];
  createdBy?: {userId:number;userName:string;userCode:string|null}|null;
  collaborationActive?: boolean;
  sharedPermission?: "VIEW" | "EDIT";
  oversightPermission?: "READ_ONLY" | "EDIT";
  oversightOwnerUserId?: number;
  task: PersonalTask;
  actionItem: MeetingActionItemContext | null;
  generalAssignment?: import("../general-task-assignments/general-task-assignments.repository.js").GeneralAssignmentContext | null;
  taskProxies?: import("../general-task-assignments/task-proxies.repository.js").TaskProxyGrant[];
  proxyGrant?: import("../general-task-assignments/task-proxies.repository.js").TaskProxyGrant | null;
  capabilities: MeetingActionItemCapabilities;
  subtasks: Subtask[];
  attachments: Attachment[];
  activity: TaskActivity[];
  progress: { completed: number; total: number; percentage: number };
}








