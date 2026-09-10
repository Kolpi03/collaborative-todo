import type { NextFunction, Request, Response } from 'express';
import { OrgRole } from '../generated/prisma/enums';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { currentUser } from './auth';

/**
 * Roles are ranked so a check can ask for "ADMIN or above" instead of listing
 * every acceptable role at each call site.
 */
export const ROLE_RANK: Record<OrgRole, number> = {
  VIEWER: 0,
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
};

export type Permission =
  | 'org:view'
  | 'org:update'
  | 'org:delete'
  | 'member:view'
  | 'member:invite'
  | 'member:remove'
  | 'member:change-role'
  | 'team:view'
  | 'team:create'
  | 'team:update'
  | 'team:delete'
  | 'team:manage-members'
  | 'task:view'
  | 'task:create'
  | 'task:update'
  | 'task:delete'
  | 'task:assign'
  | 'comment:create'
  | 'comment:moderate'
  | 'attachment:upload'
  | 'attachment:delete-any'
  | 'reminder:create';

/**
 * The single source of truth for what each organization role may do. Route
 * handlers reference permissions, never role names, so the policy can change in
 * one place.
 */
const PERMISSIONS: Record<OrgRole, Permission[]> = {
  VIEWER: ['org:view', 'member:view', 'team:view', 'task:view'],
  MEMBER: [
    'org:view',
    'member:view',
    'team:view',
    'task:view',
    'task:create',
    'task:update',
    'comment:create',
    'attachment:upload',
    'reminder:create',
  ],
  ADMIN: [
    'org:view',
    'org:update',
    'member:view',
    'member:invite',
    'member:remove',
    'member:change-role',
    'team:view',
    'team:create',
    'team:update',
    'team:delete',
    'team:manage-members',
    'task:view',
    'task:create',
    'task:update',
    'task:delete',
    'task:assign',
    'comment:create',
    'comment:moderate',
    'attachment:upload',
    'attachment:delete-any',
    'reminder:create',
  ],
  OWNER: [
    'org:view',
    'org:update',
    'org:delete',
    'member:view',
    'member:invite',
    'member:remove',
    'member:change-role',
    'team:view',
    'team:create',
    'team:update',
    'team:delete',
    'team:manage-members',
    'task:view',
    'task:create',
    'task:update',
    'task:delete',
    'task:assign',
    'comment:create',
    'comment:moderate',
    'attachment:upload',
    'attachment:delete-any',
    'reminder:create',
  ],
};

export function roleHasPermission(role: OrgRole, permission: Permission): boolean {
  return PERMISSIONS[role].includes(permission);
}

export function permissionsForRole(role: OrgRole): Permission[] {
  return [...PERMISSIONS[role]];
}

/** Throws unless the role grants the permission. Used by services and sockets. */
export function assertPermission(role: OrgRole, permission: Permission): void {
  if (!roleHasPermission(role, permission)) {
    throw ApiError.forbidden(`Your role (${role}) cannot perform this action`);
  }
}

/**
 * Looks up the caller's membership and rejects the request when they do not
 * belong to the organization. A non-member gets 404 rather than 403 so the API
 * does not confirm that an organization ID exists.
 */
export async function getMembership(organizationId: string, userId: string) {
  return prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { id: true, role: true, organizationId: true, userId: true },
  });
}

/**
 * Resolves the organization from `req.params` (`:organizationId` or `:id`) and
 * attaches `req.organizationId` / `req.orgRole`.
 */
export function requireOrgMember(paramName = 'organizationId') {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const user = currentUser(req);
    const organizationId = req.params[paramName];
    if (!organizationId) {
      throw ApiError.badRequest('Organization id is missing from the request');
    }

    const membership = await getMembership(organizationId, user.id);
    if (!membership) {
      throw ApiError.notFound('Organization not found');
    }

    req.organizationId = organizationId;
    req.orgRole = membership.role;
    next();
  });
}

/** Requires a specific permission. Must run after `requireOrgMember`. */
export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.orgRole) {
      next(ApiError.forbidden('Organization membership has not been resolved'));
      return;
    }
    if (!roleHasPermission(req.orgRole, permission)) {
      next(ApiError.forbidden(`Your role (${req.orgRole}) cannot perform this action`));
      return;
    }
    next();
  };
}

/** Requires a minimum role rank, used for owner-only operations. */
export function requireMinimumRole(minimum: OrgRole) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.orgRole || ROLE_RANK[req.orgRole] < ROLE_RANK[minimum]) {
      next(ApiError.forbidden(`This action requires the ${minimum} role`));
      return;
    }
    next();
  };
}
