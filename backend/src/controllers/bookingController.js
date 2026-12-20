const config = require('../config/env');
const { query, withTransaction, getPool } = require('../config/db');
const { AppError } = require('../utils/errors');
const { toISODate, diffDays } = require('../utils/date');

async function getAvailability(req, res, next) {
  try {
    const { check_in, check_out, guest_count = 1, type_id, exclude_booking_id } = req.query;

    if (check_out <= check_in) {
      return next(new AppError(400, 'Check-out date must be later than check-in date.', 'INVALID_DATE_RANGE'));
    }

    const params = [guest_count];
    let extraFilters = '';

    if (type_id) {
      extraFilters += ' AND r.type_id = ?';
      params.push(type_id);
    }

    let excludeClause = '';
    if (exclude_booking_id) {
      excludeClause = ' AND b.booking_id <> ?';
      params.push(exclude_booking_id);
    }

    params.push(check_out, check_in);

    const rows = await query(
      `SELECT
         r.room_id,
         r.room_number,
         r.floor,
         r.type_id,
         rt.type_name,
         rt.capacity,
         rt.base_price,
         rt.description,
         r.operational_status
       FROM rooms r
       INNER JOIN room_types rt ON r.type_id = rt.type_id
       WHERE r.is_active = TRUE
         AND r.operational_status <> 'Maintenance'
         AND rt.capacity >= ?
         ${extraFilters}
         AND NOT EXISTS (
           SELECT 1
           FROM bookings b
           WHERE b.room_id = r.room_id
             AND b.booking_status IN ('Reserved', 'Checked In')
             ${excludeClause}
             AND b.check_in < ?
             AND b.check_out > ?
         )
       ORDER BY rt.base_price ASC, r.floor ASC, r.room_number ASC`,
      params
    );

    const nights = diffDays(check_in, check_out);
    const enriched = rows.map((room) => ({
      ...room,
      nights,
      estimated_total: Number((room.base_price * nights).toFixed(2)),
    }));

    return res.json({
      success: true,
      data: {
        check_in,
        check_out,
        nights,
        guest_count: Number(guest_count),
        rooms: enriched,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function listBookings(req, res, next) {
  try {
    const { status, search, date_from, date_to, scope } = req.query;
    const conditions = [];
    const params = [];
    const today = toISODate();

    if (status && ['Reserved', 'Checked In', 'Checked Out', 'Cancelled'].includes(status)) {
      conditions.push('v.booking_status = ?');
      params.push(status);
    }
    if (date_from) {
      conditions.push('v.check_out >= ?');
      params.push(date_from);
    }
    if (date_to) {
      conditions.push('v.check_in <= ?');
      params.push(date_to);
    }
    if (search && String(search).trim()) {
      const raw = String(search).trim();
      const term = `%${raw}%`;
      if (/^\d+$/.test(raw)) {
        conditions.push('(v.booking_id = ? OR v.guest_name LIKE ? OR v.room_number LIKE ?)');
        params.push(Number(raw), term, term);
      } else {
        conditions.push('(v.guest_name LIKE ? OR v.room_number LIKE ? OR v.guest_phone LIKE ? OR v.invoice_number LIKE ?)');
        params.push(term, term, term, term);
      }
    }

    if (scope === 'arrivals_today') {
      conditions.push("v.check_in = ? AND v.booking_status = 'Reserved'");
      params.push(today);
    } else if (scope === 'departures_today') {
      conditions.push("v.check_out = ? AND v.booking_status = 'Checked In'");
      params.push(today);
    } else if (scope === 'in_house') {
      conditions.push("v.booking_status = 'Checked In'");
    } else if (scope === 'upcoming') {
      conditions.push("v.check_in >= ? AND v.booking_status = 'Reserved'");
      params.push(today);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(
      `SELECT
         v.booking_id,
         v.guest_id,
         v.guest_name,
         v.guest_phone,
         v.guest_email,
         v.room_id,
         v.room_number,
         v.floor,
         v.room_operational_status,
         v.room_type,
         v.room_capacity,
         v.created_by_name,
         v.check_in,
         v.check_out,
         v.nights,
         v.guest_count,
         v.nightly_rate,
         v.total_charge,
         v.booking_status,
         v.notes,
         v.actual_check_in,
         v.actual_check_out,
         v.invoice_id,
         v.invoice_number,
         v.finalized_amount,
         v.created_at,
         ps.amount_paid,
         ps.balance_due,
         ps.payment_status
       FROM v_booking_details v
       INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
       ${whereClause}
       ORDER BY v.created_at DESC, v.booking_id DESC`,
      params
    );

    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
}

async function getBooking(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await query(
      `SELECT
         v.*,
         ps.amount_paid,
         ps.balance_due,
         ps.payment_count,
         ps.payment_status
       FROM v_booking_details v
       INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
       WHERE v.booking_id = ?`,
      [id]
    );
    if (!rows.length) {
      return next(new AppError(404, 'Reservation not found.', 'NOT_FOUND'));
    }

    const payments = await query(
      `SELECT p.payment_id, p.booking_id, p.amount, p.payment_method, p.reference_note,
              p.payment_date, u.full_name AS recorded_by_name
       FROM payments p
       INNER JOIN users u ON p.recorded_by = u.user_id
       WHERE p.booking_id = ?
       ORDER BY p.payment_date DESC, p.payment_id DESC`,
      [id]
    );

    const audit = await query(
      `SELECT audit_id, action_type, old_status, new_status, old_room_id, new_room_id,
              old_check_in, new_check_in, old_check_out, new_check_out, changed_at
       FROM booking_audit
       WHERE booking_id = ?
       ORDER BY changed_at DESC, audit_id DESC`,
      [id]
    );

    return res.json({
      success: true,
      data: {
        ...rows[0],
        payments,
        audit_log: audit,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Calls the MariaDB stored procedure sp_create_reservation which performs
 * SELECT ... FOR UPDATE on the target room row inside an atomic transaction.
 */
async function createBooking(req, res, next) {
  const { guest_id, room_id, check_in, check_out, guest_count, notes } = req.body;

  if (check_out <= check_in) {
    return next(new AppError(400, 'Check-out date must be later than check-in date.', 'INVALID_DATE_RANGE'));
  }

  let conn;
  try {
    conn = await getPool().getConnection();
    await conn.query(
      'CALL sp_create_reservation(?, ?, ?, ?, ?, ?, ?, @new_booking_id)',
      [guest_id, room_id, req.user.user_id, check_in, check_out, guest_count, notes || null]
    );
    const outRows = await conn.query('SELECT @new_booking_id AS booking_id');
    const bookingId = outRows[0] ? outRows[0].booking_id : null;

    if (!bookingId) {
      return next(new AppError(500, 'Reservation could not be created.', 'BOOKING_CREATE_FAILED'));
    }

    const detailRows = await conn.query(
      `SELECT v.*, ps.amount_paid, ps.balance_due, ps.payment_status
       FROM v_booking_details v
       INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
       WHERE v.booking_id = ?`,
      [bookingId]
    );

    return res.status(201).json({ success: true, data: detailRows[0] });
  } catch (err) {
    return next(err);
  } finally {
    if (conn) conn.release();
  }
}

/**
 * Updates eligible Reserved bookings (date changes, room reassignment, guest count, notes).
 * Uses SELECT ... FOR UPDATE ordered by room_id to prevent deadlocks and double bookings.
 */
async function updateBooking(req, res, next) {
  const { id } = req.params;

  try {
    const updated = await withTransaction(async (conn) => {
      const existingRows = await conn.query(
        `SELECT booking_id, guest_id, room_id, check_in, check_out, guest_count,
                nightly_rate, booking_status, notes
         FROM bookings
         WHERE booking_id = ?
         FOR UPDATE`,
        [id]
      );
      if (!existingRows.length) {
        throw new AppError(404, 'Reservation not found.', 'NOT_FOUND');
      }
      const existing = existingRows[0];

      if (existing.booking_status === 'Cancelled' || existing.booking_status === 'Checked Out') {
        throw new AppError(
          409,
          `Reservations with status "${existing.booking_status}" cannot be modified.`,
          'INVALID_STATUS_TRANSITION'
        );
      }

      const nextRoomId = req.body.room_id !== undefined ? req.body.room_id : existing.room_id;
      const nextCheckIn = req.body.check_in !== undefined ? req.body.check_in : existing.check_in;
      const nextCheckOut = req.body.check_out !== undefined ? req.body.check_out : existing.check_out;
      const nextGuestCount = req.body.guest_count !== undefined ? req.body.guest_count : existing.guest_count;
      const nextNotes = req.body.notes !== undefined
        ? (req.body.notes ? req.body.notes.trim() : null)
        : existing.notes;

      if (existing.booking_status === 'Checked In' && nextCheckIn !== existing.check_in) {
        throw new AppError(409, 'Cannot change check-in date after the guest has already checked in.', 'INVALID_MODIFICATION');
      }

      if (nextCheckOut <= nextCheckIn) {
        throw new AppError(400, 'Check-out date must be later than check-in date.', 'INVALID_DATE_RANGE');
      }

      // Lock involved room rows in deterministic order to avoid deadlocks
      const roomIdsToLock = Array.from(new Set([existing.room_id, nextRoomId])).sort((a, b) => a - b);
      let targetRoom = null;
      for (const rid of roomIdsToLock) {
        const roomRows = await conn.query(
          `SELECT r.room_id, r.operational_status, r.is_active, rt.capacity, rt.base_price
           FROM rooms r
           INNER JOIN room_types rt ON r.type_id = rt.type_id
           WHERE r.room_id = ?
           FOR UPDATE`,
          [rid]
        );
        if (rid === nextRoomId && roomRows.length) {
          targetRoom = roomRows[0];
        }
      }

      if (!targetRoom) {
        throw new AppError(404, 'Selected room does not exist.', 'ROOM_NOT_FOUND');
      }
      if (!targetRoom.is_active) {
        throw new AppError(409, 'Selected room is inactive and cannot be assigned.', 'ROOM_INACTIVE');
      }
      if (targetRoom.operational_status === 'Maintenance') {
        throw new AppError(409, 'Selected room is currently under maintenance.', 'ROOM_MAINTENANCE');
      }
      if (existing.booking_status === 'Checked In' && nextRoomId !== existing.room_id && targetRoom.operational_status !== 'Clean') {
        throw new AppError(
          409,
          `Cannot move a checked-in guest into a room marked "${targetRoom.operational_status}". Please mark it Clean first.`,
          'ROOM_NOT_READY'
        );
      }
      if (nextGuestCount > targetRoom.capacity) {
        throw new AppError(409, `Guest count exceeds room capacity (${targetRoom.capacity}).`, 'CAPACITY_EXCEEDED');
      }

      // Check overlapping bookings excluding the current booking itself
      const conflicts = await conn.query(
        `SELECT booking_id
         FROM bookings
         WHERE room_id = ?
           AND booking_id <> ?
           AND booking_status IN ('Reserved', 'Checked In')
           AND check_in < ?
           AND check_out > ?
         LIMIT 1`,
        [nextRoomId, id, nextCheckOut, nextCheckIn]
      );
      if (conflicts.length) {
        throw new AppError(
          409,
          'Room is already reserved for overlapping dates.',
          'BOOKING_CONFLICT'
        );
      }

      // Preserve agreed rate unless reassigned to a different room
      const nextRate = nextRoomId !== existing.room_id ? targetRoom.base_price : existing.nightly_rate;

      // Ensure already-paid amount will not exceed the new total charge
      const paidRows = await conn.query(
        'SELECT COALESCE(SUM(amount), 0.00) AS amount_paid FROM payments WHERE booking_id = ?',
        [id]
      );
      const newTotal = Number((diffDays(nextCheckIn, nextCheckOut) * nextRate).toFixed(2));
      if (paidRows[0].amount_paid > newTotal) {
        throw new AppError(
          409,
          'New booking total cannot be lower than payments already recorded.',
          'TOTAL_BELOW_PAID'
        );
      }

      await conn.query(
        `UPDATE bookings
         SET room_id = ?, check_in = ?, check_out = ?, guest_count = ?, nightly_rate = ?, notes = ?
         WHERE booking_id = ?`,
        [nextRoomId, nextCheckIn, nextCheckOut, nextGuestCount, nextRate, nextNotes, id]
      );

      const rows = await conn.query(
        `SELECT v.*, ps.amount_paid, ps.balance_due, ps.payment_status
         FROM v_booking_details v
         INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
         WHERE v.booking_id = ?`,
        [id]
      );
      return rows[0];
    });

    return res.json({ success: true, data: updated });
  } catch (err) {
    return next(err);
  }
}

async function cancelBooking(req, res, next) {
  const { id } = req.params;
  try {
    const result = await withTransaction(async (conn) => {
      const rows = await conn.query(
        'SELECT booking_id, booking_status FROM bookings WHERE booking_id = ? FOR UPDATE',
        [id]
      );
      if (!rows.length) {
        throw new AppError(404, 'Reservation not found.', 'NOT_FOUND');
      }
      if (rows[0].booking_status !== 'Reserved') {
        throw new AppError(
          409,
          `Only Reserved bookings can be cancelled. Current status: ${rows[0].booking_status}.`,
          'INVALID_STATUS_TRANSITION'
        );
      }

      await conn.query(
        "UPDATE bookings SET booking_status = 'Cancelled' WHERE booking_id = ?",
        [id]
      );

      const detail = await conn.query(
        `SELECT v.*, ps.amount_paid, ps.balance_due, ps.payment_status
         FROM v_booking_details v
         INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
         WHERE v.booking_id = ?`,
        [id]
      );
      return detail[0];
    });

    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function checkInBooking(req, res, next) {
  const { id } = req.params;
  const today = toISODate();

  try {
    const result = await withTransaction(async (conn) => {
      const rows = await conn.query(
        `SELECT booking_id, room_id, check_in, check_out, booking_status
         FROM bookings
         WHERE booking_id = ?
         FOR UPDATE`,
        [id]
      );
      if (!rows.length) {
        throw new AppError(404, 'Reservation not found.', 'NOT_FOUND');
      }
      const booking = rows[0];

      if (booking.booking_status !== 'Reserved') {
        throw new AppError(
          409,
          `Only Reserved bookings can be checked in. Current status: ${booking.booking_status}.`,
          'INVALID_STATUS_TRANSITION'
        );
      }

      if (today < booking.check_in) {
        throw new AppError(
          409,
          `Early check-in is not permitted before the scheduled date (${booking.check_in}).`,
          'CHECK_IN_TOO_EARLY'
        );
      }

      if (today >= booking.check_out) {
        throw new AppError(
          409,
          `Check-in date window has passed for this reservation (check-out: ${booking.check_out}).`,
          'CHECK_IN_EXPIRED'
        );
      }

      const roomRows = await conn.query(
        'SELECT room_id, room_number, operational_status, is_active FROM rooms WHERE room_id = ? FOR UPDATE',
        [booking.room_id]
      );
      const room = roomRows[0];
      if (!room || !room.is_active) {
        throw new AppError(409, 'Assigned room is inactive.', 'ROOM_INACTIVE');
      }
      if (room.operational_status !== 'Clean') {
        throw new AppError(
          409,
          `Room ${room.room_number} is currently marked "${room.operational_status}". Please mark it Clean before check-in.`,
          'ROOM_NOT_READY'
        );
      }

      const occupiedRows = await conn.query(
        `SELECT booking_id FROM bookings
         WHERE room_id = ? AND booking_status = 'Checked In' AND booking_id <> ?
         LIMIT 1`,
        [booking.room_id, id]
      );
      if (occupiedRows.length) {
        throw new AppError(
          409,
          `Room ${room.room_number} is still occupied by booking #${occupiedRows[0].booking_id}.`,
          'ROOM_OCCUPIED'
        );
      }

      await conn.query(
        "UPDATE bookings SET booking_status = 'Checked In', actual_check_in = NOW() WHERE booking_id = ?",
        [id]
      );

      const detail = await conn.query(
        `SELECT v.*, ps.amount_paid, ps.balance_due, ps.payment_status
         FROM v_booking_details v
         INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
         WHERE v.booking_id = ?`,
        [id]
      );
      return detail[0];
    });

    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

/**
 * Atomic checkout + invoice generation + room dirty status transition via sp_checkout_booking.
 */
async function checkOutBooking(req, res, next) {
  const { id } = req.params;
  let conn;
  try {
    conn = await getPool().getConnection();
    await conn.query(
      'CALL sp_checkout_booking(?, ?, ?, @inv_id, @inv_number, @final_amt)',
      [id, req.user.user_id, config.requireFullPaymentAtCheckout ? 1 : 0]
    );
    const outRows = await conn.query(
      'SELECT @inv_id AS invoice_id, @inv_number AS invoice_number, @final_amt AS finalized_amount'
    );

    const detail = await conn.query(
      `SELECT v.*, ps.amount_paid, ps.balance_due, ps.payment_status
       FROM v_booking_details v
       INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
       WHERE v.booking_id = ?`,
      [id]
    );

    return res.json({
      success: true,
      data: {
        booking: detail[0],
        invoice: outRows[0],
      },
    });
  } catch (err) {
    return next(err);
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  getAvailability,
  listBookings,
  getBooking,
  createBooking,
  updateBooking,
  cancelBooking,
  checkInBooking,
  checkOutBooking,
};
