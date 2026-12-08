import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { safeAttachmentPreviewMime } from '../../src/shared/utils/attachment-preview-mime.js';
import { collaborationPreviewMime } from '../../src/modules/collaboration/collaboration-preview.js';
import { downloadAttachment, previewAttachment } from '../../src/modules/task-details/task-details.controller.js';
import { taskDetailsService } from '../../src/modules/task-details/task-details.service.js';
import { FILE, OWNER, attachmentRecord } from '../fixtures/meeting-action-items.fixture.js';
import { mapAttachment } from '../../src/modules/task-details/task-details.mapper.js';

function response() {
  const headers = new Map<string, string>();
  const res = { setHeader: vi.fn((key: string, value: string) => headers.set(key, value)), status: vi.fn().mockReturnThis(), send: vi.fn() };
  return { headers, res, request: { authContext: { user: { userId: OWNER } }, validated: { params: { attachmentId: FILE } } } as unknown as Request };
}

describe('Task attachment preview safety', () => {
  it('uses the same signature policy for task and collaborative previews', () => {
    const pdf = Buffer.from('%PDF-1.7\n');
    expect(safeAttachmentPreviewMime('report.pdf', pdf)).toBe('application/pdf');
    expect(collaborationPreviewMime('report.pdf', pdf)).toBe('application/pdf');
    expect(safeAttachmentPreviewMime('notes.txt', Buffer.from('<script>text</script>'))).toBe('text/plain; charset=utf-8');
    expect(() => safeAttachmentPreviewMime('report.pdf', Buffer.from('<html>'))).toThrow();
    expect(() => safeAttachmentPreviewMime('unsafe.svg', pdf)).toThrow();
  });
  it('forces an inert text preview rather than trusting uploaded HTML MIME', async () => {
    const buffer = Buffer.from('<script>text</script>');
    vi.spyOn(taskDetailsService, 'download').mockResolvedValue({ attachment: mapAttachment(attachmentRecord({ originalFileName: 'notes.txt', fileExtension: '.txt', mimeType: 'text/html' })), buffer });
    const { headers, res, request } = response();
    await previewAttachment(request, res as unknown as Response, vi.fn());
    expect(headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Cache-Control')).toBe('private, no-store');
    expect(res.send).toHaveBeenCalledWith(buffer);
  });
  it('rejects spoofed PDF data before setting an inline response', async () => {
    vi.spyOn(taskDetailsService, 'download').mockResolvedValue({ attachment: mapAttachment(attachmentRecord({ originalFileName: 'fake.pdf', mimeType: 'text/html' })), buffer: Buffer.from('<html>') });
    const { res, request } = response();
    await expect(previewAttachment(request, res as unknown as Response, vi.fn())).rejects.toMatchObject({ statusCode: 415 });
    expect(res.send).not.toHaveBeenCalled();
  });
  it('downloads unsupported previews as private attachment bytes, not inline HTML', async () => {
    const buffer = Buffer.from('<html>');
    vi.spyOn(taskDetailsService, 'download').mockResolvedValue({ attachment: mapAttachment(attachmentRecord({ mimeType: 'text/html' })), buffer });
    const { headers, res, request } = response();
    await downloadAttachment(request, res as unknown as Response, vi.fn());
    expect(headers.get('Content-Type')).toBe('application/octet-stream');
    expect(headers.get('Cache-Control')).toBe('private, no-store');
    expect(headers.get('Content-Disposition')).toMatch(/^attachment;/);
    expect(res.send).toHaveBeenCalledWith(buffer);
  });
});
