import { Router } from 'express';
import * as controller from '../controllers/team.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/authorize';
import { requireTeamAccess } from '../middleware/resolveContext';
import { validate } from '../middleware/validate';
import { teamIdParam } from '../validators/common.validator';
import { addTeamMemberSchema, updateTeamSchema } from '../validators/team.validator';
import { listTasksQuerySchema } from '../validators/task.validator';

const router = Router();

// `requireTeamAccess` walks from the team up to its organization and loads the
// caller's role, so the permission guards below behave exactly as they do on
// the organization-scoped routes.
router.use('/:teamId', requireAuth, validate({ params: teamIdParam }), requireTeamAccess);

router.get('/:teamId', requirePermission('team:view'), controller.getTeamById);
router.patch(
  '/:teamId',
  requirePermission('team:update'),
  validate({ body: updateTeamSchema }),
  controller.patchTeam,
);
router.delete('/:teamId', requirePermission('team:delete'), controller.removeTeam);

router.get(
  '/:teamId/tasks',
  requirePermission('task:view'),
  validate({ query: listTasksQuerySchema.partial() }),
  controller.getTeamTasks,
);

router.get('/:teamId/members', requirePermission('team:view'), controller.getTeamById);
router.post(
  '/:teamId/members',
  requirePermission('team:manage-members'),
  validate({ body: addTeamMemberSchema }),
  controller.postTeamMember,
);
router.delete(
  '/:teamId/members/:userId',
  requirePermission('team:manage-members'),
  controller.deleteTeamMember,
);

export default router;
