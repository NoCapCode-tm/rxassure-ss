import multer from 'multer';
import { AppError } from '../utils/errors.js';

/**
 * Fallback 404 handler for unmatched API routes.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Global JSON error handler normalizing Mongoose, Multer, JWT, CORS, and AppError failures.
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        message: 'Uploaded image exceeds the maximum 5 MB file size limit.',
      });
    }
    return res.status(400).json({
      message: `File upload error: ${err.message}`,
    });
  }

  if (err?.name === 'ValidationError') {
    const details = Object.entries(err.errors || {}).map(([field, issue]) => ({
      field,
      message: issue.message,
    }));
    const firstMessage = details[0]?.message || 'Validation failed.';
    return res.status(400).json({
      message: firstMessage,
      details,
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      message: `Invalid ${err.path || 'identifier'} value.`,
    });
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const label = fields.length > 0 ? fields.join(', ') : 'record';
    return res.status(409).json({
      message: `Duplicate value for ${label}. A matching record already exists.`,
    });
  }

  if (
    err?.name === 'JsonWebTokenError' ||
    err?.name === 'TokenExpiredError' ||
    err?.name === 'NotBeforeError'
  ) {
    return res.status(401).json({
      message:
        err.name === 'TokenExpiredError'
          ? 'Session expired. Please sign in again.'
          : 'Invalid authentication token.',
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      message: 'Malformed JSON request body.',
    });
  }

  if (err?.message?.startsWith('CORS policy:')) {
    return res.status(403).json({
      message: err.message,
    });
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    console.error('[error]', err);
  } else {
    console.error('[error]', err?.message || err);
  }

  return res.status(err?.statusCode || 500).json({
    message: isProd
      ? 'Internal server error.'
      : err?.message || 'Internal server error.',
  });
}
