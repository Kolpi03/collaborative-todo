import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { connectDatabase, disconnectDatabase } from './lib/prisma';
import { closeRedis } from './lib/redis';
import { closeReminderQueue } from './queues/reminder.queue';
import { closeSocketServer, initSocketServer } from './sockets';

/** A stuck dependency must not keep a container alive forever. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main(): Promise<void> {
  await connectDatabase();
  logger.info('Connected to PostgreSQL');

  const app = createApp();
  const server = http.createServer(app);

  initSocketServer(server);
  logger.info('Socket.IO ready');

  server.listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT}`);
    logger.info(`API docs at http://localhost:${env.PORT}/api/docs`);
  });

  let shuttingDown = false;

  async function shutdown(signal: string): Promise<void> {
    // A second Ctrl-C should not start a parallel teardown.
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info(`${signal} received, shutting down`);

    // Force the exit if any dependency refuses to close in time.
    const guard = setTimeout(() => {
      logger.error('Shutdown timed out, exiting anyway');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    guard.unref();

    try {
      // `closeSocketServer` closes the HTTP server too, so it is not closed
      // separately here. Draining connections first means no request is cut off
      // mid-transaction by the database disconnect below.
      await closeSocketServer();
      await closeReminderQueue();
      await closeRedis();
      await disconnectDatabase();
      logger.info('Shutdown complete');
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown', error);
      process.exit(1);
    }
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((error) => {
  logger.error('Failed to start the API', error);
  process.exit(1);
});
