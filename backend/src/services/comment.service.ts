import { ActivityAction, NotificationType, type OrgRole } from '../generated/prisma/enums';
import { prisma } from '../lib/prisma';
import { SOCKET_EVENTS, emitToOrganization } from '../sockets';
import { ApiError } from '../utils/ApiError';
import { recordActivity } from './activity.service';
import { publicUserSelect } from './auth.service';
import { createNotification } from './notification.service';
import { roleHasPermission } from '../middleware/authorize';

export const commentInclude = { user: { select: publicUserSelect } } as const;

export async function listComments(taskId: string) {
  return prisma.comment.findMany({
    where: { taskId },
    orderBy: { createdAt: 'asc' },
    include: commentInclude,
  });
}

export async function addComment(
  taskId: string,
  actor: { id: string; name: string },
  content: string,
) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, organizationId: true, title: true, creatorId: true, assigneeId: true },
  });

  if (!task) {
    throw ApiError.notFound('Task not found');
  }

  const comment = await prisma.comment.create({
    data: { taskId, userId: actor.id, content },
    include: commentInclude,
  });

  await recordActivity({
    organizationId: task.organizationId,
    taskId,
    userId: actor.id,
    action: ActivityAction.COMMENT_ADDED,
    message: 'commented on this task',
    metadata: { commentId: comment.id },
  });

  emitToOrganization(task.organizationId, SOCKET_EVENTS.COMMENT_ADDED, comment);

  const recipients = [task.creatorId, task.assigneeId].filter(
    (id): id is string => Boolean(id) && id !== actor.id,
  );

  await Promise.all(
    [...new Set(recipients)].map((userId) =>
      createNotification({
        userId,
        type: NotificationType.TASK_COMMENTED,
        title: 'New comment',
        message: `${actor.name} commented on "${task.title}".`,
        link: `/tasks/${taskId}`,
        entityId: taskId,
      }),
    ),
  );

  return comment;
}

/** Only the author may edit a comment; editing is never delegated to admins. */
export async function updateComment(commentId: string, userId: string, content: string) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { id: true, userId: true, task: { select: { organizationId: true } } },
  });

  if (!comment) {
    throw ApiError.notFound('Comment not found');
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: { organizationId: comment.task.organizationId, userId },
    },
    select: { id: true },
  });
  if (!membership) {
    throw ApiError.notFound('Comment not found');
  }
  if (comment.userId !== userId) {
    throw ApiError.forbidden('You can only edit your own comments');
  }

  const updated = await prisma.comment.update({
    where: { id: commentId },
    data: { content },
    include: commentInclude,
  });

  emitToOrganization(comment.task.organizationId, SOCKET_EVENTS.COMMENT_UPDATED, updated);

  return updated;
}

/**
 * Authors delete their own comments. Admins and owners hold the
 * `comment:moderate` permission and may delete anyone's.
 */
export async function deleteComment(commentId: string, actor: { id: string }): Promise<void> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: {
      id: true,
      userId: true,
      taskId: true,
      task: { select: { organizationId: true } },
    },
  });

  if (!comment) {
    throw ApiError.notFound('Comment not found');
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: { organizationId: comment.task.organizationId, userId: actor.id },
    },
    select: { role: true },
  });

  if (!membership) {
    throw ApiError.notFound('Comment not found');
  }

  const isAuthor = comment.userId === actor.id;
  const canModerate = roleHasPermission(membership.role as OrgRole, 'comment:moderate');

  if (!isAuthor && !canModerate) {
    throw ApiError.forbidden('You can only delete your own comments');
  }

  await prisma.comment.delete({ where: { id: commentId } });

  await recordActivity({
    organizationId: comment.task.organizationId,
    taskId: comment.taskId,
    userId: actor.id,
    action: ActivityAction.COMMENT_DELETED,
    message: isAuthor ? 'deleted their comment' : 'removed a comment',
    metadata: { commentId },
  });

  emitToOrganization(comment.task.organizationId, SOCKET_EVENTS.COMMENT_DELETED, {
    id: commentId,
    taskId: comment.taskId,
  });
}
