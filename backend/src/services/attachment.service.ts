import fs from 'fs/promises';
import path from 'path';
import { ActivityAction, type OrgRole } from '../generated/prisma/enums';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { SOCKET_EVENTS, emitToOrganization } from '../sockets';
import { ApiError } from '../utils/ApiError';
import { recordActivity } from './activity.service';
import { publicUserSelect } from './auth.service';
import { roleHasPermission } from '../middleware/authorize';

export const attachmentInclude = { uploadedBy: { select: publicUserSelect } } as const;

export async function listAttachments(taskId: string) {
  return prisma.attachment.findMany({
    where: { taskId },
    orderBy: { createdAt: 'desc' },
    include: attachmentInclude,
  });
}

export async function createAttachment(
  taskId: string,
  actor: { id: string; name: string },
  file: Express.Multer.File,
) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, organizationId: true },
  });

  if (!task) {
    // The file already landed on disk, so clean it up before rejecting.
    await fs.unlink(file.path).catch(() => undefined);
    throw ApiError.notFound('Task not found');
  }

  const attachment = await prisma.attachment.create({
    data: {
      taskId,
      uploadedById: actor.id,
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      // Only the stored name is persisted as the path so the record stays valid
      // if the upload directory is remounted somewhere else.
      path: file.filename,
    },
    include: attachmentInclude,
  });

  await recordActivity({
    organizationId: task.organizationId,
    taskId,
    userId: actor.id,
    action: ActivityAction.ATTACHMENT_UPLOADED,
    message: `attached "${file.originalname}"`,
    metadata: { attachmentId: attachment.id, size: file.size },
  });

  emitToOrganization(task.organizationId, SOCKET_EVENTS.ATTACHMENT_ADDED, attachment);

  return attachment;
}

/** Resolves the absolute path and refuses anything that escapes the upload dir. */
export function resolveAttachmentPath(storedName: string): string {
  const absolute = path.resolve(env.uploadDir, storedName);
  const root = path.resolve(env.uploadDir);

  if (!absolute.startsWith(root + path.sep)) {
    throw ApiError.badRequest('Invalid attachment path');
  }

  return absolute;
}

export async function getAttachmentForUser(attachmentId: string, userId: string) {
  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: {
      ...attachmentInclude,
      task: { select: { id: true, organizationId: true } },
    },
  });

  if (!attachment) {
    throw ApiError.notFound('Attachment not found');
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: { organizationId: attachment.task.organizationId, userId },
    },
    select: { role: true },
  });

  if (!membership) {
    throw ApiError.notFound('Attachment not found');
  }

  return { attachment, role: membership.role as OrgRole };
}

export async function deleteAttachment(attachmentId: string, actor: { id: string }): Promise<void> {
  const { attachment, role } = await getAttachmentForUser(attachmentId, actor.id);

  const isUploader = attachment.uploadedById === actor.id;
  if (!isUploader && !roleHasPermission(role, 'attachment:delete-any')) {
    throw ApiError.forbidden('You can only delete files you uploaded');
  }

  await prisma.attachment.delete({ where: { id: attachmentId } });

  // The database row is the source of truth. A leftover file is harmless, an
  // orphaned row is not, so the unlink failure is logged rather than thrown.
  try {
    await fs.unlink(resolveAttachmentPath(attachment.storedName));
  } catch (error) {
    logger.warn(`Could not remove file ${attachment.storedName} from disk`, error);
  }

  await recordActivity({
    organizationId: attachment.task.organizationId,
    taskId: attachment.taskId,
    userId: actor.id,
    action: ActivityAction.ATTACHMENT_DELETED,
    message: `removed "${attachment.originalName}"`,
    metadata: { attachmentId },
  });

  emitToOrganization(attachment.task.organizationId, SOCKET_EVENTS.ATTACHMENT_DELETED, {
    id: attachmentId,
    taskId: attachment.taskId,
  });
}
