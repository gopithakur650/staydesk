const { query } = require('../config/db');
const { AppError } = require('../utils/errors');

async function listGuests(req, res, next) {
  try {
    const { search } = req.query;
    const conditions = [];
    const params = [];

    if (search && String(search).trim()) {
      const term = `%${String(search).trim()}%`;
      conditions.push('(g.full_name LIKE ? OR g.email LIKE ? OR g.phone LIKE ?)');
      params.push(term, term, term);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(
      `SELECT
         g.guest_id,
         g.full_name,
         g.phone,
         g.email,
         g.address,
         g.created_at,
         COUNT(b.booking_id) AS total_bookings,
         SUM(CASE WHEN b.booking_status = 'Checked Out' THEN 1 ELSE 0 END) AS completed_stays,
         MAX(b.check_in) AS last_stay_date,
         COALESCE(pay.total_spent, 0.00) AS total_spent
       FROM guests g
       LEFT JOIN bookings b ON b.guest_id = g.guest_id
       LEFT JOIN (
         SELECT b2.guest_id, SUM(p.amount) AS total_spent
         FROM payments p
         INNER JOIN bookings b2 ON p.booking_id = b2.booking_id
         GROUP BY b2.guest_id
       ) pay ON pay.guest_id = g.guest_id
       ${whereClause}
       GROUP BY g.guest_id, g.full_name, g.phone, g.email, g.address, g.created_at, pay.total_spent
       ORDER BY g.created_at DESC, g.guest_id DESC`,
      params
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
}

async function getGuest(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await query(
      `SELECT
         g.guest_id,
         g.full_name,
         g.phone,
         g.email,
         g.address,
         g.created_at,
         COUNT(b.booking_id) AS total_bookings,
         SUM(CASE WHEN b.booking_status = 'Checked Out' THEN 1 ELSE 0 END) AS completed_stays
       FROM guests g
       LEFT JOIN bookings b ON b.guest_id = g.guest_id
       WHERE g.guest_id = ?
       GROUP BY g.guest_id, g.full_name, g.phone, g.email, g.address, g.created_at`,
      [id]
    );

    if (!rows.length) {
      return next(new AppError(404, 'Guest not found.', 'NOT_FOUND'));
    }

    const bookings = await query(
      `SELECT
         v.booking_id,
         v.room_number,
         v.room_type,
         v.check_in,
         v.check_out,
         v.nights,
         v.nightly_rate,
         v.total_charge,
         v.booking_status,
         v.invoice_number,
         ps.amount_paid,
         ps.balance_due,
         ps.payment_status
       FROM v_booking_details v
       INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
       WHERE v.guest_id = ?
       ORDER BY v.check_in DESC`,
      [id]
    );

    return res.json({
      success: true,
      data: {
        ...rows[0],
        booking_history: bookings,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function createGuest(req, res, next) {
  try {
    const { full_name, phone, email, address } = req.body;
    const result = await query(
      `INSERT INTO guests (full_name, phone, email, address)
       VALUES (?, ?, ?, ?)`,
      [
        full_name.trim(),
        phone.trim(),
        email && email.trim() ? email.trim().toLowerCase() : null,
        address && address.trim() ? address.trim() : null,
      ]
    );

    const created = await query(
      'SELECT guest_id, full_name, phone, email, address, created_at FROM guests WHERE guest_id = ?',
      [result.insertId]
    );
    return res.status(201).json({ success: true, data: created[0] });
  } catch (err) {
    return next(err);
  }
}

async function updateGuest(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await query('SELECT guest_id FROM guests WHERE guest_id = ?', [id]);
    if (!existing.length) {
      return next(new AppError(404, 'Guest not found.', 'NOT_FOUND'));
    }

    const { full_name, phone, email, address } = req.body;
    await query(
      `UPDATE guests
       SET full_name = ?, phone = ?, email = ?, address = ?
       WHERE guest_id = ?`,
      [
        full_name.trim(),
        phone.trim(),
        email && email.trim() ? email.trim().toLowerCase() : null,
        address && address.trim() ? address.trim() : null,
        id,
      ]
    );

    const updated = await query(
      'SELECT guest_id, full_name, phone, email, address, created_at FROM guests WHERE guest_id = ?',
      [id]
    );
    return res.json({ success: true, data: updated[0] });
  } catch (err) {
    return next(err);
  }
}

async function deleteGuest(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await query('SELECT guest_id FROM guests WHERE guest_id = ?', [id]);
    if (!existing.length) {
      return next(new AppError(404, 'Guest not found.', 'NOT_FOUND'));
    }

    const linked = await query('SELECT COUNT(*) AS cnt FROM bookings WHERE guest_id = ?', [id]);
    if (linked[0].cnt > 0) {
      return next(
        new AppError(
          409,
          'This guest has linked booking history and cannot be deleted.',
          'GUEST_HAS_HISTORY'
        )
      );
    }

    await query('DELETE FROM guests WHERE guest_id = ?', [id]);
    return res.json({ success: true, message: 'Guest record deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listGuests, getGuest, createGuest, updateGuest, deleteGuest };
