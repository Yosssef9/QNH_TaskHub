import path from "node:path";

import multer from "multer";
import type { RequestHandler } from "express";

import { AppError } from "../../shared/errors/app-error.js";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const allowedExtensions = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".txt",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
]);

export const MAX_WORK_UPDATE_FILES = 5;
export const isAllowedAttachmentExtension = (extension: string): boolean => allowedExtensions.has(extension);
const uploadOptions: multer.Options = {
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: MAX_ATTACHMENT_BYTES },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (isAllowedAttachmentExtension(extension)) {
      callback(null, true);
      return;
    }
    callback(
      new AppError({
        statusCode: 400,
        code: "ATTACHMENT_TYPE_NOT_ALLOWED",
        message: "This attachment type is not allowed.",
      }),
    );
  },
};
const upload = multer(uploadOptions).single("file");
const uploadWork = multer({ ...uploadOptions, limits: { files: MAX_WORK_UPDATE_FILES, fileSize: MAX_ATTACHMENT_BYTES, fields: 1, fieldSize: 64 * 1024, parts: MAX_WORK_UPDATE_FILES + 2 } }).array("files", MAX_WORK_UPDATE_FILES);

function handleUpload(handler: RequestHandler): RequestHandler {
  return (req, res, next) => handler(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      next(
        new AppError({
          statusCode: error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
          code:
            error.code === "LIMIT_FILE_SIZE" ? "ATTACHMENT_TOO_LARGE" : "ATTACHMENT_UPLOAD_INVALID",
          message:
            error.code === "LIMIT_FILE_SIZE"
              ? "Attachment must not exceed 10 MB."
              : "Invalid attachment upload.",
        }),
      );
      return;
    }
    next(error);
  });
}
export const uploadSingleAttachment: RequestHandler = handleUpload(upload);
const multipartWorkUpload = handleUpload(uploadWork);
/** Existing JSON callers remain supported. Multipart callers use the same body validation. */
export const uploadWorkUpdate: RequestHandler = (req, res, next) => {
  if (req.is("multipart/form-data")) return multipartWorkUpload(req, res, next);
  next();
};


