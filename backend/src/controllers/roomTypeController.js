const { query } = require('../config/db');
const { AppError } = require('../utils/errors');

async function listRoomTypes(_req, res, next) {
  try {
    const rows = await query(
      `SELECT
         rt.type_id,
         rt.type_name,
         rt.capacity,
         rt.base_price,
         rt.description,
         COUNT(r.room_id) AS room_count,
         SUM(CASE WHEN r.is_active = TRUE THEN 1 ELSE 0 END) AS active_room_count
       FROM room_types rt
       LEFT JOIN rooms r ON r.type_id = rt.type_id
       GROUP BY rt.type_id, rt.type_name, rt.capacity, rt.base_price, rt.description
       ORDER BY rt.base_price ASC`
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
}

async function createRoomType(req, res, next) {
  try {
    const { type_name, capacity, base_price, description } = req.body;
    const result = await query(
      `INSERT INTO room_types (type_name, capacity, base_price, description)
       VALUES (?, ?, ?, ?)`,
      [type_name.trim(), capacity, base_price, description ? description.trim() : null]
    );
    const created = await query(
      'SELECT type_id, type_name, capacity, base_price, description FROM room_types WHERE type_id = ?',
      [result.insertId]
    );
    return res.status(201).json({ success: true, data: created[0] });
  } catch (err) {
    return next(err);
  }
}

async function updateRoomType(req, res, next) {
  try {
    const { id } = req.params;
    const { type_name, capacity, base_price, description } = req.body;

    const existing = await query('SELECT type_id FROM room_types WHERE type_id = ?', [id]);
    if (!existing.length) {
      return next(new AppError(404, 'Room category not found.', 'NOT_FOUND'));
    }

    await query(
      `UPDATE room_types
       SET type_name = ?, capacity = ?, base_price = ?, description = ?
       WHERE type_id = ?`,
      [type_name.trim(), capacity, base_price, description ? description.trim() : null, id]
    );

    const updated = await query(
      'SELECT type_id, type_name, capacity, base_price, description FROM room_types WHERE type_id = ?',
      [id]
    );
    return res.json({ success: true, data: updated[0] });
  } catch (err) {
    return next(err);
  }
}

async function deleteRoomType(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await query('SELECT type_id FROM room_types WHERE type_id = ?', [id]);
    if (!existing.length) {
      return next(new AppError(404, 'Room category not found.', 'NOT_FOUND'));
    }
    await query('DELETE FROM room_types WHERE type_id = ?', [id]);
    return res.json({ success: true, message: 'Room category deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listRoomTypes, createRoomType, updateRoomType, deleteRoomType };
