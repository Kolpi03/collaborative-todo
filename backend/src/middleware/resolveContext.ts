import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { currentUser } from './auth';
import { getMembership } from './authorize';

/**
 * Several routes are addressed by a child resource (`/api/tasks/:taskId`) rather
 * than by organization. These helpers walk back up to the owning organization
 * and populate `req.organizationId` / `req.orgRole`, so the same
 * `requirePermission` guards work everywhere.
 *
 * A caller who is not a member gets 404 rather than 403: the API should not
 * confirm that an id exists in an organization they cannot see.
 */
async function attachOrgContext(req: Request, organizationId: string): Promise<void> {
  const user = currentUser(req);
  const membership = await getMembership(organizationId, user.id);

  if (!membership) {
    throw ApiError.notFound('Resource not found');
  }

  req.organizationId = organizationId;
  req.orgRole = membership.role;
}

export const requireTaskAccess = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const task = await prisma.task.findUnique({
      where: { id: req.params.taskId },
      select: { organizationId: true },
    });

    if (!task) {
      throw ApiError.notFound('Task not found');
    }

    await attachOrgContext(req, task.organizationId);
    next();
  },
);

export const requireTeamAccess = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const team = await prisma.team.findUnique({
      where: { id: req.params.teamId },
      select: { organizationId: true },
    });

    if (!team) {
      throw ApiError.notFound('Team not found');
    }

    await attachOrgContext(req, team.organizationId);
    next();
  },
);

export const requireCommentAccess = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const comment = await prisma.comment.findUnique({
      where: { id: req.params.commentId },
      select: { task: { select: { organizationId: true } } },
    });

    if (!comment) {
      throw ApiError.notFound('Comment not found');
    }

    await attachOrgContext(req, comment.task.organizationId);
    next();
  },
);

export const requireAttachmentAccess = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const attachment = await prisma.attachment.findUnique({
      where: { id: req.params.attachmentId },
      select: { task: { select: { organizationId: true } } },
    });

    if (!attachment) {
      throw ApiError.notFound('Attachment not found');
    }

    await attachOrgContext(req, attachment.task.organizationId);
    next();
  },
);
