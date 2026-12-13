import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details || {},
      },
    });
  }

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the 100 KB limit',
        details: {},
      },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
        details: {},
      },
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: 'A resource with this unique identifier already exists',
        details: {},
      },
    });
  }

  if (err?.name === 'ValidationError') {
    const details = {};
    for (const [field, fieldErr] of Object.entries(err.errors || {})) {
      details[field] = fieldErr.message;
    }
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Database validation failed',
        details,
      },
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      error: {
        code: 'INVALID_ID',
        message: 'Invalid identifier format',
        details: {},
      },
    });
  }

  const requestId = req.id || 'unknown';
  logger.error({ err: { message: err?.message, name: err?.name }, requestId }, 'Unhandled error');

  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal server error occurred',
      details: { requestId },
    },
  });
}
