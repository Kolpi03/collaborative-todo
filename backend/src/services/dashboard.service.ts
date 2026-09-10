import { TaskStatus } from '../generated/prisma/enums';
import { prisma } from '../lib/prisma';
import { publicUserSelect } from './auth.service';

const OPEN_STATUSES = [TaskStatus.TODO, TaskStatus.IN_PROGRESS, TaskStatus.IN_REVIEW];

function startOfToday(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfToday(): Date {
  const date = new Date();
  date.setHours(23, 59, 59, 999);
  return date;
}

/**
 * Builds the dashboard payload for one organization.
 *
 * Every number is produced by a counting query in Postgres rather than by
 * loading tasks and reducing them in JavaScript, so the cost stays flat as the
 * organization grows.
 */
export async function getDashboard(organizationId: string, userId: string) {
  const now = new Date();
  const base = { organizationId };

  const [
    total,
    todo,
    inProgress,
    inReview,
    completed,
    cancelled,
    overdue,
    dueToday,
    highPriority,
    assignedToMe,
    recentTasks,
    upcomingDeadlines,
    recentActivity,
    unreadNotifications,
  ] = await Promise.all([
    prisma.task.count({ where: base }),
    prisma.task.count({ where: { ...base, status: TaskStatus.TODO } }),
    prisma.task.count({ where: { ...base, status: TaskStatus.IN_PROGRESS } }),
    prisma.task.count({ where: { ...base, status: TaskStatus.IN_REVIEW } }),
    prisma.task.count({ where: { ...base, status: TaskStatus.COMPLETED } }),
    prisma.task.count({ where: { ...base, status: TaskStatus.CANCELLED } }),
    prisma.task.count({
      where: { ...base, status: { in: OPEN_STATUSES }, dueDate: { lt: now } },
    }),
    prisma.task.count({
      where: {
        ...base,
        status: { in: OPEN_STATUSES },
        dueDate: { gte: startOfToday(), lte: endOfToday() },
      },
    }),
    prisma.task.count({
      where: { ...base, status: { in: OPEN_STATUSES }, priority: { in: ['HIGH', 'URGENT'] } },
    }),
    prisma.task.count({ where: { ...base, assigneeId: userId, status: { in: OPEN_STATUSES } } }),
    prisma.task.findMany({
      where: base,
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        dueDate: true,
        createdAt: true,
        assignee: { select: publicUserSelect },
      },
    }),
    prisma.task.findMany({
      where: { ...base, status: { in: OPEN_STATUSES }, dueDate: { gte: now } },
      orderBy: { dueDate: 'asc' },
      take: 6,
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        dueDate: true,
        assignee: { select: publicUserSelect },
      },
    }),
    prisma.activityLog.findMany({
      where: base,
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        user: { select: publicUserSelect },
        task: { select: { id: true, title: true } },
      },
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    stats: {
      total,
      todo,
      inProgress,
      inReview,
      completed,
      cancelled,
      overdue,
      dueToday,
      highPriority,
      assignedToMe,
      completionRate,
      unreadNotifications,
    },
    recentTasks,
    upcomingDeadlines,
    recentActivity,
  };
}
