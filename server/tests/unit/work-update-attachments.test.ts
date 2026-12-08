import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withTransaction } from '../../src/database/transaction.js';
import type { DatabaseTransaction } from '../../src/database/types.js';
import { storeAttachment, removeStoredAttachment } from '../../src/modules/task-details/attachment-storage.js';
import { withWorkUpdateFiles } from '../../src/modules/task-details/work-update-attachments.js';

vi.mock('../../src/database/transaction.js', () => ({ withTransaction: vi.fn() }));
vi.mock('../../src/modules/task-details/attachment-storage.js', () => ({ storeAttachment: vi.fn(), removeStoredAttachment: vi.fn() }));
const tx = {} as DatabaseTransaction;
const file = (name='evidence.pdf', buffer=Buffer.from('test')) => ({
  originalname:name, buffer, size:buffer.length, mimetype:'application/pdf',
}) as Express.Multer.File;

beforeEach(()=>{
  vi.resetAllMocks();
  vi.mocked(withTransaction).mockImplementation(async operation=>operation(tx));
  vi.mocked(storeAttachment).mockResolvedValue('file-key.pdf');
  vi.mocked(removeStoredAttachment).mockResolvedValue(undefined);
});

describe('Atomic work update attachments',()=>{
  it('keeps text-only updates working without storage writes',async()=>{
    expect(await withWorkUpdateFiles([],async(transaction,stage)=>{
      expect(transaction).toBe(tx);
      expect(await stage()).toEqual([]);
      return 12;
    })).toBe(12);
    expect(storeAttachment).not.toHaveBeenCalled();
  });
  it('stages multiple files for insertion inside the same transaction',async()=>{
    vi.mocked(storeAttachment).mockResolvedValueOnce('first.pdf').mockResolvedValueOnce('second.pdf');
    const result=await withWorkUpdateFiles([file('first.pdf'),file('second.pdf')],async(transaction,stage)=>{
      expect(transaction).toBe(tx);
      return (await stage()).map(item=>item.key);
    });
    expect(result).toEqual(['first.pdf','second.pdf']);
    expect(removeStoredAttachment).not.toHaveBeenCalled();
  });
  it('does not write bytes if service authorization rejects before staging',async()=>{
    await expect(withWorkUpdateFiles([file()],async()=>{throw new Error('denied')})).rejects.toThrow('denied');
    expect(storeAttachment).not.toHaveBeenCalled();
  });
  it('discards staged bytes when a subsequent database operation fails',async()=>{
    await expect(withWorkUpdateFiles([file()],async(_transaction,stage)=>{
      await stage(); throw new Error('insert failed');
    })).rejects.toThrow('insert failed');
    expect(removeStoredAttachment).toHaveBeenCalledWith('file-key.pdf');
  });
  it('discards the first file when the second write fails',async()=>{
    vi.mocked(storeAttachment).mockResolvedValueOnce('first.pdf').mockRejectedValueOnce(new Error('disk failure'));
    await expect(withWorkUpdateFiles([file(),file()],async(_transaction,stage)=>stage())).rejects.toThrow('disk failure');
    expect(removeStoredAttachment).toHaveBeenCalledWith('first.pdf');
  });
  it('retains bytes if the final commit result is ambiguous',async()=>{
    vi.mocked(withTransaction).mockImplementation(async operation=>{await operation(tx);throw new Error('commit response lost')});
    await expect(withWorkUpdateFiles([file()],async(_transaction,stage)=>stage())).rejects.toThrow('commit response lost');
    expect(removeStoredAttachment).not.toHaveBeenCalled();
  });
  it('rejects too many, empty, oversized, and unsupported files',async()=>{
    const operation=async(_transaction:DatabaseTransaction,stage:()=>Promise<unknown>)=>stage();
    await expect(withWorkUpdateFiles(Array.from({length:6},()=>file()),operation)).rejects.toMatchObject({code:'WORK_UPDATE_FILES_INVALID'});
    await expect(withWorkUpdateFiles([file('empty.pdf',Buffer.alloc(0))],operation)).rejects.toMatchObject({code:'WORK_UPDATE_FILES_INVALID'});
    await expect(withWorkUpdateFiles([file('large.pdf',Buffer.alloc(10*1024*1024+1))],operation)).rejects.toMatchObject({code:'WORK_UPDATE_FILES_INVALID'});
    await expect(withWorkUpdateFiles([file('bad.exe')],operation)).rejects.toMatchObject({code:'ATTACHMENT_TYPE_NOT_ALLOWED'});
    expect(storeAttachment).not.toHaveBeenCalled();
  });
});
