import {
  ActivityAction,
  NotificationType,
  TaskStatus,
  type OrgRole,
  type TaskPriority,
} from '../generated/prisma/enums';
import type { Prisma } from '../generated/prisma/client';
import { prisma } from '../lib/prisma';
import { SOCKET_EVENTS, emitToOrganization, emitToTeam, emitToUser } from '../sockets';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/response';
import { recordActivity } from './activity.service';
import { publicUserSelect } from './auth.service';
import { createNotification } from './notification.service';
import type { CreateTaskInput, ListTasksQuery, UpdateTaskInput } from '../validators/task.validator';

export const taskListSelect = {
  id: true,
  organizationId: true,
  teamId: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  dueDate: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  creator: { select: publicUserSelect },
  assignee: { select: publicUserSelect },
  team: { select: { id: true, name: true } },
  _count: { select: { comments: true, attachments: true, reminders: true } },
} as const;

export const taskDetailInclude = {
  creator: { select: publicUserSelect },
  assignee: { select: publicUserSelect },
  team: { select: { id: true, name: true } },
  organization: { select: { id: true, name: true } },
  comments: {
    orderBy: { createdAt: 'asc' },
    include: { user: { select: publicUserSelect } },
  },
  attachments: {
    orderBy: { createdAt: 'desc' },
    include: { uploadedBy: { select: publicUserSelect } },
  },
  reminders: {
    orderBy: { reminderTime: 'asc' },
    include: { user: { select: publicUserSelect } },
  },
} as const;

/**
 * Loads a task and the caller's role in its organization in one step. Returns
 * `null` when the task does not exist *or* the caller is not a member, so the
 * API cannot be used to probe for task ids in other organizations.
 */
export async function loadTaskForUser(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      organizationId: true,
      teamId: true,
      title: true,
      creatorId: true,
      assigneeId: true,
      status: true,
      priority: true,
      dueDate: true,
    },
  });

  if (!task) return null;

  const membership = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: task.organizationId, userId } },
    select: { role: true },
  });

  if (!membership) return null;

  return { task, role: membership.role as OrgRole };
}

/** Assignees must be members of the organization, and of the team when one is set. */
async function assertAssignable(
  organizationId: string,
  assigneeId: string,
  teamId: string | null,
): Promise<void> {
  const membership = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId: assigneeId } },
    select: { id: true },
  });

  if (!membership) {
    throw ApiError.badRequest('The assignee must be a member of this organization', [
      { field: 'assigneeId', message: 'User is not an organization member' },
    ]);
  }

  if (teamId) {
    const teamMembership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: assigneeId } },
      select: { id: true },
    });
    if (!teamMembership) {
      throw ApiError.badRequest('The assignee must belong to the selected team', [
        { field: 'assigneeId', message: 'User is not a member of that team' },
      ]);
    }
  }
}

async function assertTeamBelongsToOrg(organizationId: string, teamId: string): Promise<void> {
  const team = await prisma.team.findFirst({
    where: { id: teamId, organizationId },
    select: { id: true },
  });
  if (!team) {
    throw ApiError.badRequest('The selected team does not belong to this organization', [
      { field: 'teamId', message: 'Unknown team for this organization' },
    ]);
  }
}

/**
 * Translates the validated query string into a Prisma `where` clause. All
 * filtering, searching, sorting and pagination happen in Postgres — the client
 * never receives rows it did not ask for.
 */
export function buildTaskWhere(
  organizationId: string,
  query: ListTasksQuery,
): Prisma.TaskWhereInput {
  const where: Prisma.TaskWhereInput = { organizationId };

  if (query.status?.length) where.status = { in: query.status as TaskStatus[] };
  if (query.priority?.length) where.priority = { in: query.priority as TaskPriority[] };

  // "unassigned" and "none" are sentinel values the UI sends for null columns.
  if (query.assigneeId) {
    where.assigneeId = query.assigneeId === 'unassigned' ? null : query.assigneeId;
  }
  if (query.teamId) {
    where.teamId = query.teamId === 'none' ? null : query.teamId;
  }
  if (query.creatorId) where.creatorId = query.creatorId;

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const dueDate: Prisma.DateTimeNullableFilter = {};
  if (query.dueBefore) dueDate.lte = new Date(query.dueBefore);
  if (query.dueAfter) dueDate.gte = new Date(query.dueAfter);
  if (Object.keys(dueDate).length > 0) where.dueDate = dueDate;

  if (query.overdue === true) {
    where.dueDate = { ...(where.dueDate as object), lt: new Date() };
    where.status = { notIn: [TaskStatus.COMPLETED, TaskStatus.CANCELLED] };
  }

  return where;
}

function buildTaskOrderBy(query: ListTasksQuery): Prisma.TaskOrderByWithRelationInput[] {
  const direction = query.sortOrder;

  // Postgres orders enum columns by their declaration order, so the schema
  // declares LOW..URGENT and TODO..CANCELLED in workflow order. Sorting
  // priority "desc" therefore yields URGENT first, which is what users expect.
  if (query.sortBy === 'dueDate') {
    // Tasks without a due date always sort last regardless of direction.
    return [{ dueDate: { sort: direction, nulls: 'last' } }, { createdAt: 'desc' }];
  }

  return [{ [query.sortBy]: direction } as Prisma.TaskOrderByWithRelationInput, { id: 'asc' }];
}

export async function listTasks(organizationId: string, query: ListTasksQuery) {
  const where = buildTaskWhere(organizationId, query);

  const [items, total] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: buildTaskOrderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      select: taskListSelect,
    }),
    prisma.task.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
}

export async function getTaskDetail(taskId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: taskDetailInclude,
  });

  if (!task) {
    throw ApiError.notFound('Task not found');
  }

  return task;
}

export async function createTask(
  organizationId: string,
  creator: { id: string; name: string },
  input: CreateTaskInput,
) {
  const teamId = input.teamId ?? null;
  const assigneeId = input.assigneeId ?? null;

  if (teamId) await assertTeamBelongsToOrg(organizationId, teamId);
  if (assigneeId) await assertAssignable(organizationId, assigneeId, teamId);

  const isCompleted = input.status === TaskStatus.COMPLETED;

  const task = await prisma.task.create({
    data: {
      organizationId,
      teamId,
      assigneeId,
      creatorId: creator.id,
      title: input.title,
      description: input.description ?? null,
      status: input.status,
      priority: input.priority,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      completedAt: isCompleted ? new Date() : null,
    },
    select: taskListSelect,
  });

  await recordActivity({
    organizationId,
    taskId: task.id,
    userId: creator.id,
    action: ActivityAction.TASK_CREATED,
    message: `created this task`,
    metadata: { title: task.title },
  });

  emitToOrganization(organizationId, SOCKET_EVENTS.TASK_CREATED, task);
  if (teamId) emitToTeam(teamId, SOCKET_EVENTS.TASK_CREATED, task);

  if (assigneeId && assigneeId !== creator.id) {
    await createNotification({
      userId: assigneeId,
      type: NotificationType.TASK_ASSIGNED,
      title: 'New task assigned to you',
      message: `${creator.name} assigned you "${task.title}".`,
      link: `/tasks/${task.id}`,
      entityId: task.id,
    });
    await recordActivity({
      organizationId,
      taskId: task.id,
      userId: creator.id,
      action: ActivityAction.TASK_ASSIGNED,
      message: `assigned this task to ${task.assignee?.name ?? 'a member'}`,
      metadata: { assigneeId },
    });
    emitToUser(assigneeId, SOCKET_EVENTS.TASK_ASSIGNED, task);
  }

  return task;
}

/**
 * Applies a partial update, writing one activity entry per field that actually
 * changed so the task timeline reads like a history rather than a list of
 * "updated task" lines.
 */
export async function updateTask(
  taskId: string,
  actor: { id: string; name: string },
  input: UpdateTaskInput,
) {
  const existing = await prisma.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      organizationId: true,
      teamId: true,
      title: true,
      status: true,
      priority: true,
      dueDate: true,
      assigneeId: true,
      creatorId: true,
    },
  });

  if (!existing) {
    throw ApiError.notFound('Task not found');
  }

  const nextTeamId = input.teamId === undefined ? existing.teamId : input.teamId;
  if (input.teamId) await assertTeamBelongsToOrg(existing.organizationId, input.teamId);
  if (input.assigneeId) {
    await assertAssignable(existing.organizationId, input.assigneeId, nextTeamId);
  }

  const data: Prisma.TaskUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.dueDate !== undefined) data.dueDate = input.dueDate ? new Date(input.dueDate) : null;
  if (input.teamId !== undefined) {
    data.team = input.teamId ? { connect: { id: input.teamId } } : { disconnect: true };
  }
  if (input.assigneeId !== undefined) {
    data.assignee = input.assigneeId ? { connect: { id: input.assigneeId } } : { disconnect: true };
  }
  if (input.status !== undefined) {
    data.status = input.status;
    // `completedAt` is derived from status rather than trusted from the client.
    if (input.status === TaskStatus.COMPLETED && existing.status !== TaskStatus.COMPLETED) {
      data.completedAt = new Date();
    } else if (input.status !== TaskStatus.COMPLETED) {
      data.completedAt = null;
    }
  }

  const task = await prisma.task.update({
    where: { id: taskId },
    data,
    select: taskListSelect,
  });

  const activities: Array<{ action: ActivityAction; message: string; metadata?: Record<string, unknown> }> = [];

  if (input.status !== undefined && input.status !== existing.status) {
    activities.push({
      action:
        input.status === TaskStatus.COMPLETED
          ? ActivityAction.TASK_COMPLETED
          : ActivityAction.TASK_STATUS_CHANGED,
      message: `moved this task from ${existing.status.replace(/_/g, ' ').toLowerCase()} to ${input.status
        .replace(/_/g, ' ')
        .toLowerCase()}`,
      metadata: { from: existing.status, to: input.status },
    });
  }
  if (input.priority !== undefined && input.priority !== existing.priority) {
    activities.push({
      action: ActivityAction.TASK_PRIORITY_CHANGED,
      message: `changed priority from ${existing.priority.toLowerCase()} to ${input.priority.toLowerCase()}`,
      metadata: { from: existing.priority, to: input.priority },
    });
  }
  if (input.dueDate !== undefined) {
    const before = existing.dueDate ? existing.dueDate.toISOString() : null;
    const after = input.dueDate ? new Date(input.dueDate).toISOString() : null;
    if (before !== after) {
      activities.push({
        action: ActivityAction.TASK_DUE_DATE_CHANGED,
        message: after ? `set the due date to ${new Date(after).toDateString()}` : 'removed the due date',
        metadata: { from: before, to: after },
      });
    }
  }
  if (input.assigneeId !== undefined && input.assigneeId !== existing.assigneeId) {
    activities.push(
      input.assigneeId
        ? {
            action: ActivityAction.TASK_ASSIGNED,
            message: `assigned this task to ${task.assignee?.name ?? 'a member'}`,
            metadata: { assigneeId: input.assigneeId },
          }
        : { action: ActivityAction.TASK_UNASSIGNED, message: 'removed the assignee' },
    );
  }
  if (activities.length === 0) {
    activities.push({ action: ActivityAction.TASK_UPDATED, message: 'updated this task' });
  }

  for (const entry of activities) {
    await recordActivity({
      organizationId: existing.organizationId,
      taskId,
      userId: actor.id,
      action: entry.action,
      message: entry.message,
      metadata: entry.metadata ?? null,
    });
  }

  emitToOrganization(existing.organizationId, SOCKET_EVENTS.TASK_UPDATED, task);
  if (task.teamId) emitToTeam(task.teamId, SOCKET_EVENTS.TASK_UPDATED, task);

  // Notify the new assignee about the handover.
  if (input.assigneeId && input.assigneeId !== existing.assigneeId && input.assigneeId !== actor.id) {
    await createNotification({
      userId: input.assigneeId,
      type: NotificationType.TASK_ASSIGNED,
      title: 'New task assigned to you',
      message: `${actor.name} assigned you "${task.title}".`,
      link: `/tasks/${task.id}`,
      entityId: task.id,
    });
    emitToUser(input.assigneeId, SOCKET_EVENTS.TASK_ASSIGNED, task);
  }

  // Keep the people who care about the task in the loop.
  const watchers = [existing.creatorId, existing.assigneeId].filter(
    (id): id is string => Boolean(id) && id !== actor.id,
  );

  if (input.status !== undefined && input.status !== existing.status) {
    const completed = input.status === TaskStatus.COMPLETED;
    await Promise.all(
      [...new Set(watchers)].map((userId) =>
        createNotification({
          userId,
          type: completed ? NotificationType.TASK_COMPLETED : NotificationType.TASK_UPDATED,
          title: completed ? 'Task completed' : 'Task status changed',
          message: `${actor.name} moved "${task.title}" to ${input.status!.replace(/_/g, ' ').toLowerCase()}.`,
          link: `/tasks/${task.id}`,
          entityId: task.id,
        }),
      ),
    );
    if (completed) {
      emitToOrganization(existing.organizationId, SOCKET_EVENTS.TASK_COMPLETED, task);
    }
  }

  return task;
}

export async function deleteTask(taskId: string, actor: { id: string; name: string }): Promise<void> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, organizationId: true, teamId: true, title: true },
  });

  if (!task) {
    throw ApiError.notFound('Task not found');
  }

  // The activity row is written first: `ActivityLog.taskId` cascades on delete,
  // so recording afterwards would immediately orphan the entry.
  await recordActivity({
    organizationId: task.organizationId,
    userId: actor.id,
    action: ActivityAction.TASK_DELETED,
    message: `deleted the task "${task.title}"`,
    metadata: { taskId },
  });

  await prisma.task.delete({ where: { id: taskId } });

  emitToOrganization(task.organizationId, SOCKET_EVENTS.TASK_DELETED, {
    id: taskId,
    organizationId: task.organizationId,
  });
  if (task.teamId) emitToTeam(task.teamId, SOCKET_EVENTS.TASK_DELETED, { id: taskId });
}

/**
 * MEMBERs may only edit tasks they created or are assigned to. ADMIN and OWNER
 * may edit anything in the organization.
 */
export function canModifyTask(
  role: OrgRole,
  task: { creatorId: string; assigneeId: string | null },
  userId: string,
): boolean {
  if (role === 'OWNER' || role === 'ADMIN') return true;
  if (role === 'VIEWER') return false;
  return task.creatorId === userId || task.assigneeId === userId;
}
