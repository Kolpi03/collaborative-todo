import { Router } from 'express';
import { OrgRole } from '../generated/prisma/enums';
import * as organizationController from '../controllers/organization.controller';
import * as teamController from '../controllers/team.controller';
import * as taskController from '../controllers/task.controller';
import { requireAuth } from '../middleware/auth';
import { requireMinimumRole, requireOrgMember, requirePermission } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import { organizationIdParam, paginationSchema } from '../validators/common.validator';
import {
  createOrganizationSchema,
  inviteMemberSchema,
  updateMemberRoleSchema,
  updateOrganizationSchema,
} from '../validators/organization.validator';
import { createTeamSchema } from '../validators/team.validator';
import { createTaskSchema, listTasksQuerySchema } from '../validators/task.validator';

const router = Router();

router.use(requireAuth);

// ---------------------------------------------------------------------------
// Collection routes (no organization context yet)
// ---------------------------------------------------------------------------
router.get('/', organizationController.getMyOrganizations);
router.post('/', validate({ body: createOrganizationSchema }), organizationController.postOrganization);

/**
 * Everything below is scoped to one organization. `requireOrgMember` resolves
 * the caller's role once, and each route then declares the permission it needs.
 */
const scoped = Router({ mergeParams: true });
router.use('/:organizationId', validate({ params: organizationIdParam }), requireOrgMember(), scoped);

scoped.get('/', requirePermission('org:view'), organizationController.getOrganizationById);
scoped.patch(
  '/',
  requirePermission('org:update'),
  validate({ body: updateOrganizationSchema }),
  organizationController.patchOrganization,
);
// Deleting an organization is destructive and stays with the owner alone.
scoped.delete('/', requireMinimumRole(OrgRole.OWNER), organizationController.removeOrganization);

scoped.get('/dashboard', requirePermission('org:view'), organizationController.getOrganizationDashboard);
scoped.get(
  '/activity',
  requirePermission('org:view'),
  validate({ query: paginationSchema }),
  organizationController.getActivity,
);

// --- Members ---------------------------------------------------------------
scoped.get('/members', requirePermission('member:view'), organizationController.getMembers);
scoped.post(
  '/members/invite',
  requirePermission('member:invite'),
  validate({ body: inviteMemberSchema }),
  organizationController.postInvite,
);
scoped.patch(
  '/members/:memberId',
  requirePermission('member:change-role'),
  validate({ body: updateMemberRoleSchema }),
  organizationController.patchMemberRole,
);
scoped.delete(
  '/members/:memberId',
  requirePermission('member:remove'),
  organizationController.deleteMember,
);

// --- Teams -----------------------------------------------------------------
scoped.get('/teams', requirePermission('team:view'), teamController.getTeams);
scoped.post(
  '/teams',
  requirePermission('team:create'),
  validate({ body: createTeamSchema }),
  teamController.postTeam,
);

// --- Tasks -----------------------------------------------------------------
scoped.get(
  '/tasks',
  requirePermission('task:view'),
  validate({ query: listTasksQuerySchema }),
  taskController.getTasks,
);
scoped.post(
  '/tasks',
  requirePermission('task:create'),
  validate({ body: createTaskSchema }),
  taskController.postTask,
);

export default router;
