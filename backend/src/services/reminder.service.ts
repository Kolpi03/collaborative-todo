import { ActivityAction, ReminderStatus } from '../generated/prisma/enums';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import { cancelReminderJob, reminderJobId, scheduleReminderJob } from '../queues/reminder.queue';
import { recordActivity } from './activity.service';
import { publicUserSelect } from './auth.service';
import type { CreateReminderInput } from '../validators/reminder.validator';

export const reminderInclude = { user: { select: publicUserSelect } } as const;

export async function listReminders(taskId: string, userId: string) {
  return prisma.reminder.findMany({
    where: { taskId, userId },
    orderBy: { reminderTime: 'asc' },
    include: reminderInclude,
  });
}

/**
 * Creates a reminder for the calling user.
 *
 * The flow is: persist the row, then enqueue a delayed BullMQ job keyed by the
 * row id. If the enqueue fails the row is rolled back, so the database never
 * advertises a reminder that will not fire.
 */
export async function createReminder(
  taskId: string,
  userId: string,
  input: CreateReminderInput,
) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, organizationId: true, title: true, dueDate: true },
  });

  if (!task) {
    throw ApiError.notFound('Task not found');
  }

  let reminderTime: Date;

  if (input.reminderTime) {
    reminderTime = new Date(input.reminderTime);
  } else {
    if (!task.dueDate) {
      throw ApiError.badRequest(
        'This task has no due date, so pick a specific reminder time instead',
        [{ field: 'offsetMinutes', message: 'Task has no due date to offset from' }],
      );
    }
    reminderTime = new Date(task.dueDate.getTime() - input.offsetMinutes! * 60 * 1000);
  }

  if (reminderTime.getTime() <= Date.now()) {
    throw ApiError.badRequest('Reminder time must be in the future', [
      { field: 'reminderTime', message: 'Choose a time later than now' },
    ]);
  }

  const reminder = await prisma.reminder.create({
    data: {
      taskId,
      userId,
      reminderTime,
      note: input.note ?? null,
      status: ReminderStatus.PENDING,
    },
    include: reminderInclude,
  });

  try {
    const jobId = await scheduleReminderJob(
      { reminderId: reminder.id, taskId, userId },
      reminderTime,
    );
    await prisma.reminder.update({ where: { id: reminder.id }, data: { jobId } });
  } catch (error) {
    // Roll the row back so the database never advertises a reminder that will
    // not fire, and surface the cause instead of swallowing it.
    await prisma.reminder.delete({ where: { id: reminder.id } }).catch(() => undefined);
    logger.error('Failed to enqueue reminder job', error);
    throw ApiError.internal('Could not schedule the reminder, please try again');
  }

  await recordActivity({
    organizationId: task.organizationId,
    taskId,
    userId,
    action: ActivityAction.REMINDER_CREATED,
    message: `set a reminder for ${reminderTime.toUTCString()}`,
    metadata: { reminderId: reminder.id },
  });

  return { ...reminder, jobId: reminderJobId(reminder.id) };
}

export async function deleteReminder(reminderId: string, userId: string): Promise<void> {
  const reminder = await prisma.reminder.findUnique({
    where: { id: reminderId },
    select: {
      id: true,
      userId: true,
      taskId: true,
      task: { select: { organizationId: true } },
    },
  });

  if (!reminder) {
    throw ApiError.notFound('Reminder not found');
  }
  // Reminders are personal: even an owner cannot delete someone else's.
  if (reminder.userId !== userId) {
    throw ApiError.forbidden('You can only remove your own reminders');
  }

  await cancelReminderJob(reminderId);
  await prisma.reminder.delete({ where: { id: reminderId } });

  await recordActivity({
    organizationId: reminder.task.organizationId,
    taskId: reminder.taskId,
    userId,
    action: ActivityAction.REMINDER_DELETED,
    message: 'removed a reminder',
    metadata: { reminderId },
  });
}

/**
 * Re-queues every pending reminder that is still in the future.
 *
 * Called on worker boot. Redis persistence normally keeps delayed jobs, but this
 * makes the system self-healing if the Redis volume is ever lost: the database
 * remains the source of truth. Reminders whose time passed while the system was
 * down fire immediately.
 */
export async function rehydratePendingReminders(): Promise<number> {
  const pending = await prisma.reminder.findMany({
    where: { status: ReminderStatus.PENDING },
    select: { id: true, taskId: true, userId: true, reminderTime: true },
  });

  let scheduled = 0;
  for (const reminder of pending) {
    try {
      await scheduleReminderJob(
        { reminderId: reminder.id, taskId: reminder.taskId, userId: reminder.userId },
        reminder.reminderTime,
      );
      scheduled += 1;
    } catch {
      // A duplicate job id means it is already queued, which is the good case.
    }
  }

  return scheduled;
}
