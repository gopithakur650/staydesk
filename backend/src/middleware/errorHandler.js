const { AppError, translateDatabaseError } = require('../utils/errors');

function notFoundHandler(req, _res, next) {
  next(new AppError(404, `API endpoint not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  // Invalid JSON body from express.json()
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'Malformed JSON request body.' },
    });
  }

  const mappedDbError = translateDatabaseError(err);
  const resolved = mappedDbError || (err instanceof AppError ? err : null);

  if (resolved) {
    const body = {
      success: false,
      error: {
        code: resolved.code,
        message: resolved.message,
      },
    };
    if (resolved.details) body.error.details = resolved.details;
    return res.status(resolved.statusCode).json(body);
  }

  // Unexpected internal error: log server-side, never leak internals to client
  console.error('[StayDesk Unhandled Error]', err && err.stack ? err.stack : err);
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred. Please try again later.',
    },
  });
}

module.exports = { notFoundHandler, errorHandler };
