/**
 * Global Error Handler Middleware
 * 
 * Catches all errors thrown in route handlers and services.
 * Distinguishes between operational errors (AppError) and programming bugs.
 * Returns consistent error response structure.
 */

const logger = require('../utils/logger');
const { sendError } = require('../utils/response');
const env = require('../config/env');

/**
 * Express error handling middleware (4 args).
 */
function errorHandler(err, req, res, next) {
  // Default values
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors || null;
  const requestPath = req.originalUrl.split('?')[0];

  if (err.type === 'entity.parse.failed') {
    return sendError(res, 'Invalid JSON in request body', 400);
  }
  if (err.type === 'entity.too.large') {
    return sendError(res, 'Request is too large', 413);
  }

  // Log the error
  if (statusCode >= 500) {
    logger.error(`[${req.method}] ${requestPath} — ${message}`, {
      stack: err.stack,
      userId: req.user?.id,
    });
  } else {
    logger.warn(`[${req.method}] ${requestPath} — ${statusCode} ${message}`);
  }

  // In production, don't leak internal error details
  if (env.isProd && !err.isOperational) {
    message = 'Internal server error';
    errors = null;
  }

  // Multer file size error
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 413;
    message = `File too large. Maximum size is ${env.maxFileSizeMB}MB`;
  }

  return sendError(res, message, statusCode, errors);
}

module.exports = errorHandler;
