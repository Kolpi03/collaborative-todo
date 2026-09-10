import { env } from './config/env';
import { logger } from './lib/logger';
import { connectDatabase, disconnectDatabase } from './lib/prisma';
import { startReminderWorker } from './workers/reminder.worker';

/**
 * Entry point for the reminder worker. It runs as its own process (and its own
 * container in docker-compose) so a burst of due reminders cannot slow down API
 * requests.
 */
async function main(): Promise<void> {
  await connectDatabase();
  logger.info('Worker connected to PostgreSQL');

  const worker = await startReminderWorker();
  logger.info(`Reminder worker listening on Redis at ${env.REDIS_URL}`);

  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`${signal} received, stopping worker`);
    // `close()` waits for jobs currently being processed to finish.
    await worker.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((error) => {
  logger.error('Failed to start the reminder worker', error);
  process.exit(1);
});
