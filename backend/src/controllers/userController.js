const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { AppError } = require('../utils/errors');

async function listUsers(_req, res, next) {
  try {
    const rows = await query(
      `SELECT user_id, full_name, email, role, is_active, created_at
       FROM users
       ORDER BY role ASC, created_at ASC`
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const { full_name, email, password, role } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, TRUE)`,
      [full_name.trim(), email, passwordHash, role]
    );
    const created = await query(
      'SELECT user_id, full_name, email, role, is_active, created_at FROM users WHERE user_id = ?',
      [result.insertId]
    );
    return res.status(201).json({ success: true, data: created[0] });
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await query(
      'SELECT user_id, full_name, email, role, is_active FROM users WHERE user_id = ?',
      [id]
    );
    if (!rows.length) {
      return next(new AppError(404, 'Staff account not found.', 'NOT_FOUND'));
    }
    const existing = rows[0];

    // Prevent admin from locking themselves out
    if (Number(id) === req.user.user_id && req.body.is_active === false) {
      return next(new AppError(400, 'You cannot deactivate your own active session account.', 'SELF_DISABLE'));
    }

    const nextName = req.body.full_name !== undefined ? req.body.full_name.trim() : existing.full_name;
    const nextRole = req.body.role !== undefined ? req.body.role : existing.role;
    const nextActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

    if (req.body.password) {
      const hash = await bcrypt.hash(req.body.password, 10);
      await query(
        `UPDATE users SET full_name = ?, role = ?, is_active = ?, password_hash = ? WHERE user_id = ?`,
        [nextName, nextRole, nextActive, hash, id]
      );
    } else {
      await query(
        `UPDATE users SET full_name = ?, role = ?, is_active = ? WHERE user_id = ?`,
        [nextName, nextRole, nextActive, id]
      );
    }

    const updated = await query(
      'SELECT user_id, full_name, email, role, is_active, created_at FROM users WHERE user_id = ?',
      [id]
    );
    return res.json({ success: true, data: updated[0] });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listUsers, createUser, updateUser };
