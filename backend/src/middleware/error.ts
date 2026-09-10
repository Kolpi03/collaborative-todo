import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { PrismaClientKnownRequestError, PrismaClientValidationError } from '../generated/prisma/internal/prismaNamespace';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { ApiError, type FieldError } from '../utils/ApiError';
import { toFieldErrors } from './validate';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} does not exist`));
}

interface NormalizedError {
  statusCode: number;
  message: string;
  errors: FieldError[];
}

/** Maps every known failure mode onto a status code and a safe message. */
function normalize(error: unknown): NormalizedError {
  if (error instanceof ApiError) {
    return { statusCode: error.statusCode, message: error.message, errors: error.errors };
  }

  if (error instanceof ZodError) {
    return { statusCode: 422, message: 'Validation failed', errors: toFieldErrors(error) };
  }

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return {
        statusCode: 413,
        message: `File is larger than the ${Math.round(env.MAX_FILE_SIZE / 1024 / 1024)}MB limit`,
        errors: [],
      };
    }
    return { statusCode: 400, message: `File upload failed: ${error.message}`, errors: [] };
  }

  if (error instanceof PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002': {
        const target = (error.meta?.target as string[] | undefined)?.join(', ') ?? 'field';
        return {
          statusCode: 409,
          message: `A record with this ${target} already exists`,
          errors: [],
        };
      }
      case 'P2003':
        return {
          statusCode: 400,
          message: 'The referenced record does not exist',
          errors: [],
        };
      case 'P2025':
        return { statusCode: 404, message: 'Resource not found', errors: [] };
      default:
        return { statusCode: 400, message: 'Database request could not be completed', errors: [] };
    }
  }

  if (error instanceof PrismaClientValidationError) {
    return { statusCode: 400, message: 'Invalid database query', errors: [] };
  }

  if (error instanceof SyntaxError && 'body' in error) {
    return { statusCode: 400, message: 'Request body is not valid JSON', errors: [] };
  }

  return { statusCode: 500, message: 'Something went wrong', errors: [] };
}

/**
 * Centralized error handler. Stack traces are logged server side but never sent
 * to the client in production.
 */
export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const { statusCode, message, errors } = normalize(error);

  if (statusCode >= 500) {
    logger.error(`Unhandled error on ${req.method} ${req.originalUrl}`, error);
  } else {
    logger.debug(`${statusCode} on ${req.method} ${req.originalUrl}: ${message}`);
  }

  const body: Record<string, unknown> = { success: false, message, errors };

  if (!env.isProduction && statusCode >= 500 && error instanceof Error) {
    body.stack = error.stack;
  }

  res.status(statusCode).json(body);
}
