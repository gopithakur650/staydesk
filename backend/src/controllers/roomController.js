const { query } = require('../config/db');
const { AppError } = require('../utils/errors');

async function listRooms(req, res, next) {
  try {
    const { search, type_id, operational_status, occupancy_status, include_inactive } = req.query;
    const conditions = [];
    const params = [];

    if (String(include_inactive) !== 'true') {
      conditions.push('v.is_active = TRUE');
    }
    if (search && String(search).trim()) {
      conditions.push('(v.room_number LIKE ? OR v.type_name LIKE ?)');
      const term = `%${String(search).trim()}%`;
      params.push(term, term);
    }
    if (type_id && Number(type_id) > 0) {
      conditions.push('v.type_id = ?');
      params.push(Number(type_id));
    }
    if (operational_status && ['Clean', 'Dirty', 'Maintenance'].includes(operational_status)) {
      conditions.push('v.operational_status = ?');
      params.push(operational_status);
    }
    if (occupancy_status && ['Occupied', 'Vacant'].includes(occupancy_status)) {
      conditions.push('v.occupancy_status = ?');
      params.push(occupancy_status);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(
      `SELECT
         v.room_id,
         v.room_number,
         v.floor,
         v.type_id,
         v.type_name,
         v.capacity,
         v.base_price,
         v.type_description,
         v.operational_status,
         v.is_active,
         v.occupancy_status,
         v.current_booking_id,
         v.current_guest_name,
         v.current_check_out,
         COALESCE(bc.booking_count, 0) AS booking_count
       FROM v_room_status_overview v
       LEFT JOIN (
         SELECT room_id, COUNT(*) AS booking_count
         FROM bookings
         GROUP BY room_id
       ) bc ON bc.room_id = v.room_id
       ${whereClause}
       ORDER BY v.floor ASC, v.room_number ASC`,
      params
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
}

async function getRoom(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await query(
      `SELECT
         room_id, room_number, floor, type_id, type_name, capacity, base_price,
         type_description, operational_status, is_active, occupancy_status,
         current_booking_id, current_guest_name, current_check_out
       FROM v_room_status_overview
       WHERE room_id = ?`,
      [id]
    );
    if (!rows.length) {
      return next(new AppError(404, 'Room not found.', 'NOT_FOUND'));
    }

    const bookings = await query(
      `SELECT
         b.booking_id,
         g.full_name AS guest_name,
         b.check_in,
         b.check_out,
         b.nightly_rate,
         b.guest_count,
         b.booking_status,
         b.created_at
       FROM bookings b
       INNER JOIN guests g ON b.guest_id = g.guest_id
       WHERE b.room_id = ?
       ORDER BY b.check_in DESC
       LIMIT 15`,
      [id]
    );

    return res.json({
      success: true,
      data: {
        ...rows[0],
        recent_bookings: bookings,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function createRoom(req, res, next) {
  try {
    const { room_number, type_id, floor = 1, operational_status = 'Clean', is_active = true } = req.body;
    const typeRows = await query('SELECT type_id FROM room_types WHERE type_id = ?', [type_id]);
    if (!typeRows.length) {
      return next(new AppError(400, 'Selected room category does not exist.', 'INVALID_ROOM_TYPE'));
    }

    const result = await query(
      `INSERT INTO rooms (room_number, type_id, floor, operational_status, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [room_number.trim().toUpperCase(), type_id, floor, operational_status, is_active ? 1 : 0]
    );

    const created = await query(
      `SELECT room_id, room_number, floor, type_id, type_name, capacity, base_price,
              operational_status, is_active, occupancy_status
       FROM v_room_status_overview
       WHERE room_id = ?`,
      [result.insertId]
    );
    return res.status(201).json({ success: true, data: created[0] });
  } catch (err) {
    return next(err);
  }
}

async function updateRoom(req, res, next) {
  try {
    const { id } = req.params;
    const existingRows = await query(
      'SELECT room_id, room_number, type_id, floor, operational_status, is_active FROM rooms WHERE room_id = ?',
      [id]
    );
    if (!existingRows.length) {
      return next(new AppError(404, 'Room not found.', 'NOT_FOUND'));
    }
    const existing = existingRows[0];

    const isAdmin = req.user.role === 'ADMIN';
    // Receptionists may only update operational housekeeping status (Clean / Dirty / Maintenance)
    if (!isAdmin) {
      const allowedOnlyStatus =
        req.body.room_number === undefined &&
        req.body.type_id === undefined &&
        req.body.floor === undefined &&
        req.body.is_active === undefined &&
        req.body.operational_status !== undefined;
      if (!allowedOnlyStatus) {
        return next(
          new AppError(403, 'Only administrators can modify room configuration or archival status.', 'FORBIDDEN')
        );
      }
    }

    const nextRoomNumber = req.body.room_number !== undefined
      ? req.body.room_number.trim().toUpperCase()
      : existing.room_number;
    const nextTypeId = req.body.type_id !== undefined ? req.body.type_id : existing.type_id;
    const nextFloor = req.body.floor !== undefined ? req.body.floor : existing.floor;
    const nextStatus = req.body.operational_status !== undefined
      ? req.body.operational_status
      : existing.operational_status;
    const nextActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

    // Prevent putting an actively occupied room into Maintenance
    if (nextStatus === 'Maintenance' || nextActive === 0) {
      const activeStay = await query(
        `SELECT booking_id FROM bookings WHERE room_id = ? AND booking_status = 'Checked In' LIMIT 1`,
        [id]
      );
      if (activeStay.length) {
        return next(
          new AppError(
            409,
            'Cannot mark an occupied room as maintenance or inactive while a guest is checked in.',
            'ROOM_OCCUPIED'
          )
        );
      }
    }

    await query(
      `UPDATE rooms
       SET room_number = ?, type_id = ?, floor = ?, operational_status = ?, is_active = ?
       WHERE room_id = ?`,
      [nextRoomNumber, nextTypeId, nextFloor, nextStatus, nextActive, id]
    );

    const updated = await query(
      `SELECT room_id, room_number, floor, type_id, type_name, capacity, base_price,
              operational_status, is_active, occupancy_status,
              current_booking_id, current_guest_name, current_check_out
       FROM v_room_status_overview
       WHERE room_id = ?`,
      [id]
    );
    return res.json({ success: true, data: updated[0] });
  } catch (err) {
    return next(err);
  }
}

async function deleteRoom(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await query('SELECT room_id FROM rooms WHERE room_id = ?', [id]);
    if (!existing.length) {
      return next(new AppError(404, 'Room not found.', 'NOT_FOUND'));
    }

    const linkedBookings = await query(
      'SELECT COUNT(*) AS cnt FROM bookings WHERE room_id = ?',
      [id]
    );
    if (linkedBookings[0].cnt > 0) {
      return next(
        new AppError(
          409,
          'This room has existing booking history and cannot be deleted. You can deactivate it instead.',
          'ROOM_HAS_HISTORY'
        )
      );
    }

    await query('DELETE FROM rooms WHERE room_id = ?', [id]);
    return res.json({ success: true, message: 'Room deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listRooms, getRoom, createRoom, updateRoom, deleteRoom };
