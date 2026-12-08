import { beforeEach, describe, expect, it, vi } from 'vitest';
import { open, unlink } from 'node:fs/promises';
import { storeAttachment } from '../../src/modules/task-details/attachment-storage.js';

const io = vi.hoisted(() => ({ writeFile: vi.fn(), close: vi.fn() }));
vi.mock('node:fs/promises', () => ({ mkdir: vi.fn(), open: vi.fn(), unlink: vi.fn(), readFile: vi.fn() }));
vi.mock('../../src/config/env.js', () => ({ env: { ATTACHMENT_STORAGE_PATH: 'test-storage' } }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(open).mockResolvedValue(io as unknown as Awaited<ReturnType<typeof open>>);
  io.writeFile.mockResolvedValue(undefined);
  io.close.mockResolvedValue(undefined);
  vi.mocked(unlink).mockResolvedValue(undefined);
});

describe('Exclusive attachment storage failure handling', () => {
  it('closes a successful write and returns its key', async () => {
    const key = await storeAttachment(Buffer.from('evidence'), '.txt');
    expect(key).toMatch(/\.txt$/);
    expect(io.close).toHaveBeenCalledTimes(1);
    expect(unlink).not.toHaveBeenCalled();
  });
  it('closes and removes a partial file after the write fails', async () => {
    io.writeFile.mockRejectedValue(new Error('disk full'));
    await expect(storeAttachment(Buffer.from('evidence'), '.txt')).rejects.toThrow('disk full');
    expect(io.close).toHaveBeenCalledTimes(1);
    expect(unlink).toHaveBeenCalledWith(vi.mocked(open).mock.calls[0]?.[0]);
  });
  it('never removes a file when exclusive creation fails', async () => {
    vi.mocked(open).mockRejectedValue(new Error('already exists'));
    await expect(storeAttachment(Buffer.from('evidence'), '.txt')).rejects.toThrow('already exists');
    expect(unlink).not.toHaveBeenCalled();
  });
  it('removes its own incomplete path if close fails', async () => {
    io.close.mockRejectedValue(new Error('close failed'));
    await expect(storeAttachment(Buffer.from('evidence'), '.txt')).rejects.toThrow('close failed');
    expect(unlink).toHaveBeenCalledWith(vi.mocked(open).mock.calls[0]?.[0]);
  });
});
