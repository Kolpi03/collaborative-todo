import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const sharedOptions = {
  standardHeaders: true,
  legacyHeaders: false,
  // Rate limiting would make the test suite flaky and tells us nothing there.
  skip: () => env.isTest,
};

/** Broad limiter applied to the whole API surface. */
export const generalLimiter = rateLimit({
  ...sharedOptions,
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  message: {
    success: false,
    message: 'Too many requests, please try again later',
    errors: [],
  },
});

/** Tighter limiter for credential endpoints to slow down brute-force attempts. */
export const authLimiter = rateLimit({
  ...sharedOptions,
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later',
    errors: [],
  },
});
