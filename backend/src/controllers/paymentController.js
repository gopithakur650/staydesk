const { query, withTransaction } = require('../config/db');
const { AppError } = require('../utils/errors');

async function listPayments(req, res, next) {
  try {
    const { payment_method, date_from, date_to, search } = req.query;
    const conditions = [];
    const params = [];

    if (payment_method && ['Cash', 'Card', 'UPI', 'Bank Transfer'].includes(payment_method)) {
      conditions.push('p.payment_method = ?');
      params.push(payment_method);
    }
    if (date_from) {
      conditions.push('p.payment_date >= ?');
      params.push(`${date_from} 00:00:00`);
    }
    if (date_to) {
      conditions.push("p.payment_date < DATE_ADD(?, INTERVAL 1 DAY)");
      params.push(`${date_to} 00:00:00`);
    }
    if (search && String(search).trim()) {
      const raw = String(search).trim();
      const term = `%${raw}%`;
      if (/^\d+$/.test(raw)) {
        conditions.push('(p.booking_id = ? OR p.payment_id = ? OR g.full_name LIKE ?)');
        params.push(Number(raw), Number(raw), term);
      } else {
        conditions.push('(g.full_name LIKE ? OR r.room_number LIKE ? OR p.reference_note LIKE ?)');
        params.push(term, term, term);
      }
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(
      `SELECT
         p.payment_id,
         p.booking_id,
         g.full_name AS guest_name,
         r.room_number,
         rt.type_name AS room_type,
         p.amount,
         p.payment_method,
         p.reference_note,
         p.payment_date,
         u.full_name AS recorded_by_name,
         b.booking_status,
         i.invoice_id,
         i.invoice_number
       FROM payments p
       INNER JOIN bookings b ON p.booking_id = b.booking_id
       INNER JOIN guests g ON b.guest_id = g.guest_id
       INNER JOIN rooms r ON b.room_id = r.room_id
       INNER JOIN room_types rt ON r.type_id = rt.type_id
       INNER JOIN users u ON p.recorded_by = u.user_id
       LEFT JOIN invoices i ON i.booking_id = b.booking_id
       ${whereClause}
       ORDER BY p.payment_date DESC, p.payment_id DESC`,
      params
    );

    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
}

async function listBookingPayments(req, res, next) {
  try {
    const { id } = req.params;
    const summaryRows = await query(
      'SELECT * FROM v_booking_payment_summary WHERE booking_id = ?',
      [id]
    );
    if (!summaryRows.length) {
      return next(new AppError(404, 'Booking not found.', 'NOT_FOUND'));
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

    return res.json({
      success: true,
      data: {
        summary: summaryRows[0],
        payments,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Records a payment inside a transaction while locking the booking row
 * with SELECT ... FOR UPDATE to prevent concurrent overpayment.
 */
async function createPayment(req, res, next) {
  const { booking_id, amount, payment_method, reference_note } = req.body;

  if (!amount || amount <= 0) {
    return next(new AppError(400, 'Payment amount must be greater than zero.', 'INVALID_AMOUNT'));
  }

  try {
    const result = await withTransaction(async (conn) => {
      const bookingRows = await conn.query(
        `SELECT booking_id, booking_status, check_in, check_out, nightly_rate,
                ROUND(DATEDIFF(check_out, check_in) * nightly_rate, 2) AS total_charge
         FROM bookings
         WHERE booking_id = ?
         FOR UPDATE`,
        [booking_id]
      );
      if (!bookingRows.length) {
        throw new AppError(404, 'Referenced booking does not exist.', 'NOT_FOUND');
      }

      const booking = bookingRows[0];
      if (booking.booking_status === 'Cancelled') {
        throw new AppError(409, 'Cannot record payment for a cancelled reservation.', 'BOOKING_CANCELLED');
      }

      const paidRows = await conn.query(
        'SELECT COALESCE(SUM(amount), 0.00) AS amount_paid FROM payments WHERE booking_id = ?',
        [booking_id]
      );
      const alreadyPaid = Number(paidRows[0].amount_paid || 0);
      const remaining = Number((booking.total_charge - alreadyPaid).toFixed(2));

      if (remaining <= 0) {
        throw new AppError(409, 'This reservation is already paid in full.', 'ALREADY_PAID');
      }

      if (Number(amount) > remaining + 0.001) {
        throw new AppError(
          409,
          `Payment amount exceeds the remaining balance of ₹${remaining.toFixed(2)}.`,
          'OVERPAYMENT'
        );
      }

      const insertRes = await conn.query(
        `INSERT INTO payments (booking_id, recorded_by, amount, payment_method, reference_note)
         VALUES (?, ?, ?, ?, ?)`,
        [booking_id, req.user.user_id, Number(amount).toFixed(2), payment_method, reference_note ? reference_note.trim() : null]
      );

      const created = await conn.query(
        `SELECT p.payment_id, p.booking_id, p.amount, p.payment_method, p.reference_note,
                p.payment_date, u.full_name AS recorded_by_name
         FROM payments p
         INNER JOIN users u ON p.recorded_by = u.user_id
         WHERE p.payment_id = ?`,
        [insertRes.insertId]
      );

      const updatedSummary = await conn.query(
        'SELECT * FROM v_booking_payment_summary WHERE booking_id = ?',
        [booking_id]
      );

      return {
        payment: created[0],
        summary: updatedSummary[0],
      };
    });

    return res.status(201).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listPayments, listBookingPayments, createPayment };
