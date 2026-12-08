import { safeAttachmentPreviewMime } from '../../shared/utils/attachment-preview-mime.js';

export function collaborationPreviewMime(name: string, buffer: Buffer): string {
  return safeAttachmentPreviewMime(name, buffer, 'COLLABORATION_PREVIEW');
}
