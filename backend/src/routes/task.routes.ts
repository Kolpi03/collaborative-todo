import { Router } from 'express';
import * as taskController from '../controllers/task.controller';
import * as commentController from '../controllers/comment.controller';
import * as attachmentController from '../controllers/attachment.controller';
import * as reminderController from '../controllers/reminder.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/authorize';
import { requireTaskAccess } from '../middleware/resolveContext';
import { uploadSingleFile } from '../middleware/upload';
import { validate } from '../middleware/validate';
import { taskIdParam } from '../validators/common.validator';
import { updateTaskSchema } from '../validators/task.validator';
import { createCommentSchema } from '../validators/comment.validator';
import { createReminderSchema } from '../validators/reminder.validator';

const router = Router();

router.use('/:taskId', requireAuth, validate({ params: taskIdParam }), requireTaskAccess);

router.get('/:taskId', requirePermission('task:view'), taskController.getTaskById);
router.patch(
  '/:taskId',
  requirePermission('task:update'),
  validate({ body: updateTaskSchema }),
  taskController.patchTask,
);
router.delete('/:taskId', requirePermission('task:update'), taskController.removeTask);
router.get('/:taskId/activity', requirePermission('task:view'), taskController.getTaskActivity);

// --- Comments --------------------------------------------------------------
router.get('/:taskId/comments', requirePermission('task:view'), commentController.getComments);
router.post(
  '/:taskId/comments',
  requirePermission('comment:create'),
  validate({ body: createCommentSchema }),
  commentController.postComment,
);

// --- Attachments -----------------------------------------------------------
router.get('/:taskId/attachments', requirePermission('task:view'), attachmentController.getAttachments);
router.post(
  '/:taskId/attachments',
  requirePermission('attachment:upload'),
  // Multer runs after the permission check so a viewer's upload is rejected
  // before any bytes are written to disk.
  uploadSingleFile,
  attachmentController.postAttachment,
);

// --- Reminders -------------------------------------------------------------
router.get('/:taskId/reminders', requirePermission('task:view'), reminderController.getReminders);
router.post(
  '/:taskId/reminders',
  requirePermission('reminder:create'),
  validate({ body: createReminderSchema }),
  reminderController.postReminder,
);

export default router;
