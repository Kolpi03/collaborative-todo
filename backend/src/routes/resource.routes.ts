import { Router } from 'express';
import * as commentController from '../controllers/comment.controller';
import * as attachmentController from '../controllers/attachment.controller';
import * as reminderController from '../controllers/reminder.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/authorize';
import { requireAttachmentAccess, requireCommentAccess } from '../middleware/resolveContext';
import { validate } from '../middleware/validate';
import {
  attachmentIdParam,
  commentIdParam,
  reminderIdParam,
} from '../validators/common.validator';
import { updateCommentSchema } from '../validators/comment.validator';

/**
 * Top-level routes for resources that are edited by their own id. Ownership
 * checks live in the services, because "author or moderator" cannot be
 * expressed by a role check alone.
 */
export const commentRouter = Router();

commentRouter.use('/:commentId', requireAuth, validate({ params: commentIdParam }), requireCommentAccess);
commentRouter.patch(
  '/:commentId',
  requirePermission('comment:create'),
  validate({ body: updateCommentSchema }),
  commentController.patchComment,
);
commentRouter.delete('/:commentId', requirePermission('task:view'), commentController.removeComment);

export const attachmentRouter = Router();

attachmentRouter.use(
  '/:attachmentId',
  requireAuth,
  validate({ params: attachmentIdParam }),
  requireAttachmentAccess,
);
attachmentRouter.get(
  '/:attachmentId/download',
  requirePermission('task:view'),
  attachmentController.downloadAttachment,
);
attachmentRouter.delete(
  '/:attachmentId',
  requirePermission('task:view'),
  attachmentController.removeAttachment,
);

export const reminderRouter = Router();

// Reminders are personal, so the service checks ownership directly instead of
// resolving an organization role.
reminderRouter.delete(
  '/:reminderId',
  requireAuth,
  validate({ params: reminderIdParam }),
  reminderController.removeReminder,
);
