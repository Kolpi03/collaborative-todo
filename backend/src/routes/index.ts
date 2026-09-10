import { Router } from 'express';
import authRoutes from './auth.routes';
import organizationRoutes from './organization.routes';
import teamRoutes from './team.routes';
import taskRoutes from './task.routes';
import notificationRoutes from './notification.routes';
import { attachmentRouter, commentRouter, reminderRouter } from './resource.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, message: 'API is healthy', data: { uptime: process.uptime() } });
});

router.use('/auth', authRoutes);
router.use('/organizations', organizationRoutes);
router.use('/teams', teamRoutes);
router.use('/tasks', taskRoutes);
router.use('/comments', commentRouter);
router.use('/attachments', attachmentRouter);
router.use('/reminders', reminderRouter);
router.use('/notifications', notificationRoutes);

export default router;
