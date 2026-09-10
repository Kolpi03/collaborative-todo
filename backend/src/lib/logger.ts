import { env } from '../config/env';

type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const MIN_LEVEL: Level = env.isTest ? 'error' : env.isProduction ? 'info' : 'debug';

function write(level: Level, message: string, meta?: unknown): void {
  if (LEVEL_ORDER[level] < LEVEL_ORDER[MIN_LEVEL]) return;
  const stamp = new Date().toISOString();
  const prefix = `${stamp} ${level.toUpperCase().padEnd(5)}`;
  if (meta === undefined) {
    console[level === 'debug' ? 'log' : level](`${prefix} ${message}`);
  } else {
    console[level === 'debug' ? 'log' : level](`${prefix} ${message}`, meta);
  }
}

export const logger = {
  debug: (message: string, meta?: unknown) => write('debug', message, meta),
  info: (message: string, meta?: unknown) => write('info', message, meta),
  warn: (message: string, meta?: unknown) => write('warn', message, meta),
  error: (message: string, meta?: unknown) => write('error', message, meta),
};
