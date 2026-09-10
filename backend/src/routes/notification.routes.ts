import { Router } from 'express';
import * as controller from '../controllers/notification.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { idParam } from '../validators/common.validator';
import { listNotificationsQuerySchema } from '../validators/notification.validator';

const router = Router();

router.use(requireAuth);

// `unread-count` is declared before `/:id` so it is not captured as an id.
router.get('/unread-count', controller.getUnread);
router.patch('/read-all', controller.patchReadAll);
router.get('/', validate({ query: listNotificationsQuerySchema }), controller.getNotifications);
router.patch('/:id/read', validate({ params: idParam }), controller.patchRead);

export default router;
