import type { Request, Response } from 'express';
import { OrgRole } from '../generated/prisma/enums';
import { currentUser } from '../middleware/auth';
import { permissionsForRole } from '../middleware/authorize';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import {
  createOrganization,
  deleteOrganization,
  getOrganization,
  inviteMember,
  listMembers,
  listPendingInvitations,
  listUserOrganizations,
  removeMember,
  updateMemberRole,
  updateOrganization,
} from '../services/organization.service';
import { listOrganizationActivity } from '../services/activity.service';
import { getDashboard } from '../services/dashboard.service';

export const getMyOrganizations = asyncHandler(async (req: Request, res: Response) => {
  const organizations = await listUserOrganizations(currentUser(req).id);
  sendSuccess(res, organizations);
});

export const postOrganization = asyncHandler(async (req: Request, res: Response) => {
  const organization = await createOrganization(currentUser(req).id, req.body);
  sendSuccess(res, { ...organization, role: OrgRole.OWNER }, 'Organization created', 201);
});

export const getOrganizationById = asyncHandler(async (req: Request, res: Response) => {
  const organization = await getOrganization(req.organizationId!, req.orgRole!);
  sendSuccess(res, { ...organization, permissions: permissionsForRole(req.orgRole!) });
});

export const patchOrganization = asyncHandler(async (req: Request, res: Response) => {
  const organization = await updateOrganization(req.organizationId!, currentUser(req).id, req.body);
  sendSuccess(res, organization, 'Organization updated');
});

export const removeOrganization = asyncHandler(async (req: Request, res: Response) => {
  await deleteOrganization(req.organizationId!);
  sendSuccess(res, null, 'Organization deleted');
});

export const getMembers = asyncHandler(async (req: Request, res: Response) => {
  const [members, invitations] = await Promise.all([
    listMembers(req.organizationId!),
    listPendingInvitations(req.organizationId!),
  ]);
  sendSuccess(res, { members, invitations });
});

export const postInvite = asyncHandler(async (req: Request, res: Response) => {
  const result = await inviteMember(req.organizationId!, currentUser(req).id, req.body);
  const message =
    result.type === 'member'
      ? 'Member added to the organization'
      : 'Invitation created for an unregistered email';
  sendSuccess(res, result, message, 201);
});

export const patchMemberRole = asyncHandler(async (req: Request, res: Response) => {
  const member = await updateMemberRole(
    req.organizationId!,
    { id: currentUser(req).id, role: req.orgRole! },
    req.params.memberId,
    req.body.role,
  );
  sendSuccess(res, member, 'Member role updated');
});

export const deleteMember = asyncHandler(async (req: Request, res: Response) => {
  await removeMember(
    req.organizationId!,
    { id: currentUser(req).id, role: req.orgRole! },
    req.params.memberId,
  );
  sendSuccess(res, null, 'Member removed');
});

export const getActivity = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  const { items, meta } = await listOrganizationActivity(req.organizationId!, { page, limit });
  sendSuccess(res, items, 'OK', 200, meta);
});

export const getOrganizationDashboard = asyncHandler(async (req: Request, res: Response) => {
  const dashboard = await getDashboard(req.organizationId!, currentUser(req).id);
  sendSuccess(res, dashboard);
});
