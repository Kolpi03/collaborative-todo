import IORedis, { type RedisOptions } from 'ioredis';
import { env } from '../config/env';
import { logger } from './logger';

/**
 * BullMQ requires `maxRetriesPerRequest: null` on the connections it blocks on,
 * so every connection created here uses the same options for consistency.
 */
const baseOptions: RedisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: false,
};

/**
 * Every connection is tracked so shutdown can close all of them. The Socket.IO
 * adapter and emitter each open their own, and an unclosed one keeps the Node
 * event loop alive after the server has stopped.
 */
const connections = new Set<IORedis>();

export function createRedisConnection(name: string): IORedis {
  const connection = new IORedis(env.REDIS_URL, baseOptions);
  connection.on('error', (error) => logger.error(`Redis connection "${name}" error`, error.message));
  connection.on('connect', () => logger.debug(`Redis connection "${name}" established`));
  connections.add(connection);
  return connection;
}

/** Shared connection used by the queue producer inside the API process. */
export const redisConnection = createRedisConnection('app');

export async function closeRedis(): Promise<void> {
  await Promise.all(
    [...connections].map((connection) => connection.quit().catch(() => undefined)),
  );
  connections.clear();
}
