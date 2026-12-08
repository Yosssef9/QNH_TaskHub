import path from 'node:path';
import { withTransaction } from '../../database/transaction.js';
import type { DatabaseTransaction } from '../../database/types.js';
import { AppError } from '../../shared/errors/app-error.js';
import { cleanUploadedAttachmentFileName } from '../../shared/utils/attachment-filename.js';
import { storeAttachment, removeStoredAttachment } from './attachment-storage.js';
import { MAX_ATTACHMENT_BYTES, MAX_WORK_UPDATE_FILES, isAllowedAttachmentExtension } from './attachment-upload.middleware.js';

export interface WorkUpdateFile { name:string; key:string; mime:string; extension:string; size:number }
/** Files are written only after existing service authorization. Insert note and file rows in
 * one SQL transaction. If the operation fails, discard staged bytes. If COMMIT itself fails,
 * retain bytes rather than risk deleting a successfully committed file. */
export async function withWorkUpdateFiles<T>(files: readonly Express.Multer.File[],
  operation:(transaction:DatabaseTransaction, stage:()=>Promise<WorkUpdateFile[]>)=>Promise<T>):Promise<T> {
  if (files.length > MAX_WORK_UPDATE_FILES || files.some(f=>f.size<1 || f.size>MAX_ATTACHMENT_BYTES || f.buffer.length!==f.size))
    throw new AppError({statusCode:400,code:'WORK_UPDATE_FILES_INVALID',message:'Choose up to five non-empty files, each at most 10 MB.'});
  const stored:WorkUpdateFile[]=[];
  let operationCompleted=false;
  let staged=false;
  try {
    return await withTransaction(async transaction=>{
      const result=await operation(transaction,async()=>{
        if(staged) throw new Error('Work update files already staged');
        staged=true;
        for(const file of files){
          const name=cleanUploadedAttachmentFileName(file.originalname,255);
          const extension=path.extname(name).toLowerCase();
          if(!name || !isAllowedAttachmentExtension(extension))
            throw new AppError({statusCode:400,code:'ATTACHMENT_TYPE_NOT_ALLOWED',message:'Invalid attachment name or type.'});
          const key=await storeAttachment(file.buffer,extension);
          stored.push({name,key,extension,mime:(file.mimetype || 'application/octet-stream').slice(0,150),size:file.size});
        }
        return stored;
      });
      operationCompleted=true;
      return result;
    });
  } catch(error){
    if(!operationCompleted) await Promise.all(stored.map(file=>removeStoredAttachment(file.key)));
    throw error;
  }
}
