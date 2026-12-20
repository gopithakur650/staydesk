const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { query } = require('../config/db');
const { AppError } = require('../utils/errors');

/**
 * Verifies Bearer JWT token and confirms the staff user is still active in MariaDB.
 */
async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new AppError(401, 'Authentication required. Please sign in.', 'UNAUTHORIZED'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError(401, 'Authentication token missing.', 'UNAUTHORIZED'));
    }

    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch (_err) {
      return next(new AppError(401, 'Invalid or expired session. Please sign in again.', 'INVALID_TOKEN'));
    }

    const rows = await query(
      'SELECT user_id, full_name, email, role, is_active FROM users WHERE user_id = ?',
      [payload.userId]
    );

    if (!rows.length || !rows[0].is_active) {
      return next(new AppError(401, 'Account is inactive or no longer exists.', 'UNAUTHORIZED'));
    }

    req.user = {
      user_id: rows[0].user_id,
      full_name: rows[0].full_name,
      email: rows[0].email,
      role: rows[0].role,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Enforces role-based authorization on the backend.
 */
function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, 'You do not have permission to perform this action.', 'FORBIDDEN')
      );
    }
    return next();
  };
}

module.exports = { authenticate, requireRole };
