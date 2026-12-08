import { parsePositiveIntegerId } from "../../shared/utils/id.utils.js";
import { recoverAttachmentFileName } from "../../shared/utils/attachment-filename.js";

import type {
  ActivityRecord,
  Attachment,
  AttachmentRecord,
  Subtask,
  SubtaskRecord,
  TaskActivity,
} from "./task-details.types.js";

export function mapSubtask(record: SubtaskRecord): Subtask {
  return {
    ...record,
    assigneeUserId: record.assigneeUserId ?? null,
    workNotes: record.workNotes ?? null,
    id: parsePositiveIntegerId(record.id, "subtask id"),
    taskId: parsePositiveIntegerId(record.taskId, "task id"),
    dueDate: record.dueDate?.toISOString().slice(0, 10) ?? null,
    createdAtUtc: record.createdAtUtc.toISOString(),
    updatedAtUtc: record.updatedAtUtc?.toISOString() ?? null,
    completedAtUtc: record.completedAtUtc?.toISOString() ?? null,
  };
}

export function mapAttachment(record: AttachmentRecord): Attachment {
  return {
    id: record.id,
    ...(record.completionSummaryEntryId!=null ? {completionSummaryEntryId:Number(record.completionSummaryEntryId)} : {}),
    ...(record.subtaskWorkNoteEntryId!=null ? {subtaskWorkNoteEntryId:Number(record.subtaskWorkNoteEntryId)} : {}),
    taskId:
      record.taskId === null ? null : parsePositiveIntegerId(record.taskId, "task id"),
    subtaskId:
      record.subtaskId === null
        ? null
        : parsePositiveIntegerId(record.subtaskId, "subtask id"),
    originalFileName: recoverAttachmentFileName(record.originalFileName),
    mimeType: record.mimeType,
    fileExtension: record.fileExtension,
    sizeBytes: Number(record.sizeBytes),
    uploadedByUserId: Number(record.uploadedByUserId),
    uploadedByName: record.uploadedByName,
    uploadedAtUtc: record.uploadedAtUtc.toISOString(),
  };
}

export function mapActivity(record: ActivityRecord): TaskActivity {
  let eventData: Record<string, unknown> | null = null;
  if (record.eventDataJson) {
    const parsed: unknown = JSON.parse(record.eventDataJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      eventData = parsed as Record<string, unknown>;
    }
  }
  return {
    id: parsePositiveIntegerId(record.id, "activity id"),
    actorUserId: Number(record.actorUserId),
    actorName: record.actorName,
    actorUserCode: record.actorUserCode,
    actorEmail: record.actorEmail,
    activityType: record.activityType,
    eventData,
    createdAtUtc: record.createdAtUtc.toISOString(),
  };
}

