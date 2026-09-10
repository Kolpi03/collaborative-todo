import { Queue, type JobsOptions } from 'bullmq';
import { redisConnection } from '../lib/redis';
import { logger } from '../lib/logger';

export const REMINDER_QUEUE_NAME = 'reminders';

export interface ReminderJobData {
  reminderId: string;
  taskId: string;
  userId: string;
}

/**
 * Jobs are kept in Redis with `removeOnComplete` bounded rather than `true`, so
 * a recent history is visible for debugging without the list growing forever.
 *
 * Redis is configured with AOF persistence in docker-compose, so scheduled jobs
 * survive a restart of the API, the worker, and Redis itself.
 */
const defaultJobOptions: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: { count: 200, age: 24 * 60 * 60 },
  removeOnFail: { count: 500 },
};

/**
 * BullMQ namespaces its Redis keys with `:`, so a custom job id may not contain
 * one. The reminder's own id is prefixed with a hyphen instead.
 */
export function reminderJobId(reminderId: string): string {
  return `reminder-${reminderId}`;
}

export const reminderQueue = new Queue<ReminderJobData>(REMINDER_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions,
});

/**
 * Schedules a reminder. BullMQ caps delays at the job level, so a reminder in
 * the past fires immediately instead of being dropped.
 */
export async function scheduleReminderJob(
  data: ReminderJobData,
  reminderTime: Date,
): Promise<string> {
  const delay = Math.max(0, reminderTime.getTime() - Date.now());

  const job = await reminderQueue.add('send-reminder', data, {
    delay,
    // Deriving the job id from the reminder id makes scheduling idempotent and
    // lets cancellation find the job without storing a second identifier.
    jobId: reminderJobId(data.reminderId),
  });

  logger.debug(`Scheduled reminder ${data.reminderId} in ${Math.round(delay / 1000)}s`);

  return job.id ?? reminderJobId(data.reminderId);
}

export async function cancelReminderJob(reminderId: string): Promise<void> {
  const job = await reminderQueue.getJob(reminderJobId(reminderId));
  if (job) {
    await job.remove().catch(() => undefined);
  }
}

export async function closeReminderQueue(): Promise<void> {
  await reminderQueue.close().catch(() => undefined);
}
