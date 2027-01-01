import env from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || undefined;

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'identifier'} format.`;
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const fieldLabel = fields.length ? fields.join(', ') : 'value';
    message = `A record with that ${fieldLabel} already exists.`;
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    const errors = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    message = errors[0]?.message || 'Validation failed.';
    details = errors;
  }

  // Multer upload errors
  if (err.name === 'MulterError') {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `File exceeds the maximum allowed size (${env.maxFileSizeMb} MB).`;
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Unexpected upload field.';
    } else {
      message = err.message || 'File upload failed.';
    }
  }

  // CORS rejection
  if (err.message && err.message.includes('not allowed by CORS')) {
    statusCode = 403;
  }

  if (statusCode >= 500 && !env.isTest) {
    console.error('[Error]', err);
  }

  const payload = {
    success: false,
    message: env.isProd && statusCode >= 500 ? 'Internal server error' : message,
  };
  if (details) payload.errors = details;
  if (!env.isProd && statusCode >= 500 && !env.isTest) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}
