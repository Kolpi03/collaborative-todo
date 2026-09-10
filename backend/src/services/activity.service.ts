import type { ActivityAction } from '../generated/prisma/enums';
import { prisma } from '../lib/prisma';
import { SOCKET_EVENTS, emitToOrganization } from '../sockets';
import { buildPaginationMeta } from '../utils/response';

export interface RecordActivityInput {
  organizationId: string;
  userId: string;
  action: ActivityAction;
  message: string;
  taskId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export const activityUserSelect = {
  id: true,
  name: true,
  email: true,
  avatarColor: true,
} as const;

/** Writes an audit entry and broadcasts it to the organization room. */
export async function recordActivity(input: RecordActivityInput) {
  const activity = await prisma.activityLog.create({
    data: {
      organizationId: input.organizationId,
      userId: input.userId,
      action: input.action,
      message: input.message,
      taskId: input.taskId ?? null,
      metadata: (input.metadata ?? undefined) as never,
    },
    include: { user: { select: activityUserSelect } },
  });

  emitToOrganization(input.organizationId, SOCKET_EVENTS.ACTIVITY_CREATED, activity);

  return activity;
}

export async function listTaskActivity(taskId: string, limit = 50) {
  return prisma.activityLog.findMany({
    where: { taskId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { user: { select: activityUserSelect } },
  });
}

export async function listOrganizationActivity(
  organizationId: string,
  options: { page: number; limit: number },
) {
  const where = { organizationId };
  const [items, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (options.page - 1) * options.limit,
      take: options.limit,
      include: { user: { select: activityUserSelect } },
    }),
    prisma.activityLog.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(options.page, options.limit, total) };
}
