const { query } = require('../config/db');
const { AppError } = require('../utils/errors');

async function listInvoices(_req, res, next) {
  try {
    const rows = await query(
      `SELECT
         i.invoice_id,
         i.invoice_number,
         i.booking_id,
         i.finalized_amount,
         i.generated_at,
         u.full_name AS generated_by_name,
         g.full_name AS guest_name,
         g.phone AS guest_phone,
         r.room_number,
         rt.type_name AS room_type,
         b.check_in,
         b.check_out,
         DATEDIFF(b.check_out, b.check_in) AS nights,
         ps.amount_paid,
         ps.balance_due,
         ps.payment_status
       FROM invoices i
       INNER JOIN bookings b ON i.booking_id = b.booking_id
       INNER JOIN guests g ON b.guest_id = g.guest_id
       INNER JOIN rooms r ON b.room_id = r.room_id
       INNER JOIN room_types rt ON r.type_id = rt.type_id
       INNER JOIN users u ON i.generated_by = u.user_id
       INNER JOIN v_booking_payment_summary ps ON ps.booking_id = b.booking_id
       ORDER BY i.generated_at DESC`
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
}

async function getInvoice(req, res, next) {
  try {
    const { id } = req.params;
    const rows = await query(
      `SELECT
         i.invoice_id,
         i.invoice_number,
         i.booking_id,
         i.finalized_amount,
         i.generated_at,
         u.full_name AS generated_by_name,
         g.guest_id,
         g.full_name AS guest_name,
         g.phone AS guest_phone,
         g.email AS guest_email,
         g.address AS guest_address,
         r.room_number,
         r.floor,
         rt.type_name AS room_type,
         b.check_in,
         b.check_out,
         b.actual_check_in,
         b.actual_check_out,
         b.guest_count,
         b.nightly_rate,
         b.booking_status,
         DATEDIFF(b.check_out, b.check_in) AS nights,
         ps.amount_paid,
         ps.balance_due,
         ps.payment_status
       FROM invoices i
       INNER JOIN bookings b ON i.booking_id = b.booking_id
       INNER JOIN guests g ON b.guest_id = g.guest_id
       INNER JOIN rooms r ON b.room_id = r.room_id
       INNER JOIN room_types rt ON r.type_id = rt.type_id
       INNER JOIN users u ON i.generated_by = u.user_id
       INNER JOIN v_booking_payment_summary ps ON ps.booking_id = b.booking_id
       WHERE i.invoice_id = ?`,
      [id]
    );

    if (!rows.length) {
      return next(new AppError(404, 'Invoice not found.', 'NOT_FOUND'));
    }

    const payments = await query(
      `SELECT p.payment_id, p.amount, p.payment_method, p.reference_note,
              p.payment_date, u.full_name AS recorded_by_name
       FROM payments p
       INNER JOIN users u ON p.recorded_by = u.user_id
       WHERE p.booking_id = ?
       ORDER BY p.payment_date ASC, p.payment_id ASC`,
      [rows[0].booking_id]
    );

    return res.json({
      success: true,
      data: {
        ...rows[0],
        payments,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listInvoices, getInvoice };
