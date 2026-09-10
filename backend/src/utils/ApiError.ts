export interface FieldError {
  field: string;
  message: string;
}

/**
 * Application level error. Anything thrown that is an `ApiError` is considered
 * an expected, user-facing failure and is rendered by the error middleware with
 * its own status code. Everything else becomes a generic 500.
 */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly errors: FieldError[];
  public readonly isOperational = true;

  constructor(statusCode: number, message: string, errors: FieldError[] = []) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, ApiError.prototype);
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message = 'Bad request', errors: FieldError[] = []): ApiError {
    return new ApiError(400, message, errors);
  }

  static unauthorized(message = 'Authentication required'): ApiError {
    return new ApiError(401, message);
  }

  static forbidden(message = 'You do not have permission to perform this action'): ApiError {
    return new ApiError(403, message);
  }

  static notFound(message = 'Resource not found'): ApiError {
    return new ApiError(404, message);
  }

  static conflict(message = 'Resource already exists'): ApiError {
    return new ApiError(409, message);
  }

  static payloadTooLarge(message = 'Uploaded file is too large'): ApiError {
    return new ApiError(413, message);
  }

  static unprocessable(message = 'Validation failed', errors: FieldError[] = []): ApiError {
    return new ApiError(422, message, errors);
  }

  static tooManyRequests(message = 'Too many requests, please try again later'): ApiError {
    return new ApiError(429, message);
  }

  static internal(message = 'Something went wrong'): ApiError {
    return new ApiError(500, message);
  }
}
