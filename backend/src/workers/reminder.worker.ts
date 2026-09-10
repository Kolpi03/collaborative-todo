import { Worker, type Job } from 'bullmq';
import { NotificationType, ReminderStatus } from '../generated/prisma/enums';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { createRedisConnection } from '../lib/redis';
import { REMINDER_QUEUE_NAME, type ReminderJobData } from '../queues/reminder.queue';
import { SOCKET_EVENTS, emitToUser } from '../sockets';
import { renderReminderEmail, sendMail } from '../services/email.service';
import { rehydratePendingReminders } from '../services/reminder.service';

/**
 * Handles one due reminder:
 *   1. re-read the reminder (it may have been deleted since it was scheduled)
 *   2. write a durable Notification row
 *   3. push it to the user over Socket.IO via the Redis emitter
 *   4. send an email when SMTP is configured
 *   5. mark the reminder as SENT
 *
 * The notification is persisted before it is broadcast, so a socket outage
 * delays the toast but never loses the notification.
 */
export async function processReminder(job: Job<ReminderJobData>): Promise<void> {
  const { reminderId } = job.data;

  const reminder = await prisma.reminder.findUnique({
    where: { id: reminderId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      task: {
        select: { id: true, title: true, dueDate: true, organizationId: true, status: true },
      },
    },
  });

  if (!reminder) {
    logger.debug(`Reminder ${reminderId} no longer exists, skipping`);
    return;
  }
  if (reminder.status !== ReminderStatus.PENDING) {
    logger.debug(`Reminder ${reminderId} already ${reminder.status}, skipping`);
    return;
  }

  const { task, user } = reminder;

  const notification = await prisma.notification.create({
    data: {
      userId: user.id,
      type: NotificationType.REMINDER,
      title: 'Task reminder',
      message: reminder.note
        ? `${reminder.note} — "${task.title}"`
        : `Reminder for "${task.title}".`,
      link: `/tasks/${task.id}`,
      entityId: task.id,
    },
  });

  const unreadCount = await prisma.notification.count({
    where: { userId: user.id, isRead: false },
  });

  emitToUser(user.id, SOCKET_EVENTS.NOTIFICATION_CREATED, { notification, unreadCount });

  if (env.emailEnabled) {
    const message = renderReminderEmail({
      userName: user.name,
      taskTitle: task.title,
      dueDate: task.dueDate,
      taskUrl: `${env.allowedOrigins[0]}/tasks/${task.id}`,
    });
    await sendMail({ ...message, to: user.email });
  }

  await prisma.reminder.update({
    where: { id: reminderId },
    data: { status: ReminderStatus.SENT, sentAt: new Date() },
  });

  logger.info(`Reminder ${reminderId} delivered to ${user.email}`);
}

export function createReminderWorker(): Worker<ReminderJobData> {
  const worker = new Worker<ReminderJobData>(REMINDER_QUEUE_NAME, processReminder, {
    connection: createRedisConnection('reminder-worker'),
    concurrency: 5,
  });

  worker.on('completed', (job) => {
    logger.debug(`Reminder job ${job.id} completed`);
  });

  worker.on('failed', async (job, error) => {
    logger.error(`Reminder job ${job?.id} failed: ${error.message}`);

    // Only mark the reminder failed once BullMQ has exhausted its retries.
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await prisma.reminder
        .update({ where: { id: job.data.reminderId }, data: { status: ReminderStatus.FAILED } })
        .catch(() => undefined);
    }
  });

  return worker;
}

export async function startReminderWorker(): Promise<Worker<ReminderJobData>> {
  // Redis persists delayed jobs, but the database is the source of truth. If the
  // Redis volume is ever lost, pending reminders are re-queued from Postgres.
  const restored = await rehydratePendingReminders();
  if (restored > 0) {
    logger.info(`Re-queued ${restored} pending reminder(s) from the database`);
  }
  return createReminderWorker();
}
