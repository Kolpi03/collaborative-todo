import type { NotificationType } from '../generated/prisma/enums';
import { prisma } from '../lib/prisma';
import { SOCKET_EVENTS, emitToUser } from '../sockets';
import { buildPaginationMeta } from '../utils/response';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  entityId?: string | null;
}

/**
 * Persists a notification and pushes it to the recipient's personal socket room
 * so the bell badge updates without polling.
 */
export async function createNotification(input: CreateNotificationInput) {
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
      entityId: input.entityId ?? null,
    },
  });

  const unreadCount = await prisma.notification.count({
    where: { userId: input.userId, isRead: false },
  });

  emitToUser(input.userId, SOCKET_EVENTS.NOTIFICATION_CREATED, { notification, unreadCount });

  return notification;
}

/** Fan-out helper that skips the actor so people are not notified of their own actions. */
export async function notifyMany(
  userIds: string[],
  build: (userId: string) => CreateNotificationInput,
  exclude: string[] = [],
): Promise<void> {
  const recipients = [...new Set(userIds)].filter((id) => !exclude.includes(id));
  await Promise.all(recipients.map((userId) => createNotification(build(userId))));
}

export async function listNotifications(
  userId: string,
  options: { page: number; limit: number; isRead?: boolean; type?: NotificationType },
) {
  const where = {
    userId,
    ...(options.isRead === undefined ? {} : { isRead: options.isRead }),
    ...(options.type ? { type: options.type } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (options.page - 1) * options.limit,
      take: options.limit,
    }),
    prisma.notification.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(options.page, options.limit, total) };
}

export async function getUnreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, isRead: false } });
}

export async function markAsRead(userId: string, notificationId: string) {
  // `updateMany` scopes the write to the owner, so one user cannot mark
  // another user's notification as read by guessing an id.
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return result.count;
}

export async function markAllAsRead(userId: string): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return result.count;
}
