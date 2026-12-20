const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { query } = require('../config/db');
const { AppError } = require('../utils/errors');

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const rows = await query(
      `SELECT user_id, full_name, email, password_hash, role, is_active, created_at
       FROM users
       WHERE email = ?`,
      [email]
    );

    if (!rows.length) {
      return next(new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS'));
    }

    const user = rows[0];
    if (!user.is_active) {
      return next(new AppError(403, 'This staff account has been deactivated.', 'ACCOUNT_DISABLED'));
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return next(new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS'));
    }

    const token = jwt.sign(
      { userId: user.user_id, role: user.role },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    return res.json({
      success: true,
      data: {
        token,
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          role: user.role,
          created_at: user.created_at,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(_req, res) {
  // Stateless JWT logout; client removes token. Endpoint provided for explicit session flow.
  return res.json({ success: true, message: 'Signed out successfully.' });
}

async function me(req, res, next) {
  try {
    const rows = await query(
      `SELECT user_id, full_name, email, role, is_active, created_at
       FROM users
       WHERE user_id = ?`,
      [req.user.user_id]
    );
    if (!rows.length) {
      return next(new AppError(404, 'User not found.', 'NOT_FOUND'));
    }
    return res.json({ success: true, data: rows[0] });
  } catch (err) {
    return next(err);
  }
}

module.exports = { login, logout, me };
