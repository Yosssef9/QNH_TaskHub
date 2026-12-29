import type { MeetingActionItemCapabilities } from '../meeting-action-items/meeting-action-items.types.js';

export type OversightPermission = 'READ_ONLY' | 'EDIT';

export function oversightCapabilities(permission: OversightPermission,
  existing?: MeetingActionItemCapabilities): MeetingActionItemCapabilities {
  const edit = permission === 'EDIT';
  return {
    role: existing?.role ?? 'VIEWER',
    canEditDetails: edit || Boolean(existing?.canEditDetails),
    canManageSubtasks: edit || Boolean(existing?.canManageSubtasks),
    // Group membership never confers individual execution or evidence ownership.
    canCompleteSubtasks: Boolean(existing?.canCompleteSubtasks),
    canUploadAttachments: Boolean(existing?.canUploadAttachments),
    canDeleteAnyAttachment: Boolean(existing?.canDeleteAnyAttachment),
    canCompleteTask: Boolean(existing?.canCompleteTask),
    canChangeNonCompletionStatus: edit || Boolean(existing?.canChangeNonCompletionStatus),
    canDeleteRestoreTask: Boolean(existing?.canDeleteRestoreTask),
  };
}
