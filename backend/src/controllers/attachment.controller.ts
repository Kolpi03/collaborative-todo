import fs from 'fs';
import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import {
  createAttachment,
  deleteAttachment,
  getAttachmentForUser,
  listAttachments,
  resolveAttachmentPath,
} from '../services/attachment.service';

export const getAttachments = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await listAttachments(req.params.taskId));
});

export const postAttachment = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw ApiError.badRequest('No file was uploaded. Send the file under the "file" field.');
  }
  const user = currentUser(req);
  const attachment = await createAttachment(req.params.taskId, { id: user.id, name: user.name }, req.file);
  sendSuccess(res, attachment, 'File uploaded', 201);
});

export const downloadAttachment = asyncHandler(async (req: Request, res: Response) => {
  const { attachment } = await getAttachmentForUser(req.params.attachmentId, currentUser(req).id);
  const absolutePath = resolveAttachmentPath(attachment.storedName);

  if (!fs.existsSync(absolutePath)) {
    throw ApiError.notFound('The stored file is missing from the server');
  }

  res.setHeader('Content-Type', attachment.mimeType);
  // The download always uses the original filename, never the stored one.
  res.download(absolutePath, attachment.originalName);
});

export const removeAttachment = asyncHandler(async (req: Request, res: Response) => {
  await deleteAttachment(req.params.attachmentId, { id: currentUser(req).id });
  sendSuccess(res, null, 'Attachment deleted');
});
