const { query } = require('../config/db');
const { toISODate, addDays } = require('../utils/date');

function resolveDateRange(reqQuery) {
  const today = toISODate();
  const endDate = reqQuery.end_date && /^\d{4}-\d{2}-\d{2}$/.test(reqQuery.end_date)
    ? reqQuery.end_date
    : today;
  const startDate = reqQuery.start_date && /^\d{4}-\d{2}-\d{2}$/.test(reqQuery.start_date)
    ? reqQuery.start_date
    : addDays(endDate, -90);
  return { startDate, endDate };
}

async function getRevenueReport(req, res, next) {
  try {
    const { startDate, endDate } = resolveDateRange(req.query);

    const [daily, monthly, byMethod, byCategory, totals, outstanding] = await Promise.all([
      query(
        `SELECT
           DATE(p.payment_date) AS date,
           DATE_FORMAT(p.payment_date, '%d %b') AS label,
           COUNT(p.payment_id) AS payment_count,
           ROUND(SUM(p.amount), 2) AS collected_revenue
         FROM payments p
         WHERE p.payment_date >= CONCAT(?, ' 00:00:00')
           AND p.payment_date < CONCAT(DATE_ADD(?, INTERVAL 1 DAY), ' 00:00:00')
         GROUP BY DATE(p.payment_date), DATE_FORMAT(p.payment_date, '%d %b')
         ORDER BY date ASC`,
        [startDate, endDate]
      ),

      query('CALL sp_monthly_revenue_report(?, ?)', [startDate, endDate]),

      query(
        `SELECT
           p.payment_method,
           COUNT(p.payment_id) AS transaction_count,
           ROUND(SUM(p.amount), 2) AS total_amount
         FROM payments p
         WHERE p.payment_date >= CONCAT(?, ' 00:00:00')
           AND p.payment_date < CONCAT(DATE_ADD(?, INTERVAL 1 DAY), ' 00:00:00')
         GROUP BY p.payment_method
         ORDER BY total_amount DESC`,
        [startDate, endDate]
      ),

      query(
        `SELECT
           rt.type_name,
           COUNT(DISTINCT b.booking_id) AS booking_count,
           ROUND(COALESCE(SUM(CASE WHEN b.booking_status <> 'Cancelled'
                                   THEN DATEDIFF(b.check_out, b.check_in) * b.nightly_rate
                                   ELSE 0 END), 0.00), 2) AS booked_revenue,
           ROUND(COALESCE(SUM(pay.paid_amount), 0.00), 2) AS collected_revenue
         FROM room_types rt
         LEFT JOIN rooms r ON r.type_id = rt.type_id
         LEFT JOIN bookings b
           ON b.room_id = r.room_id
          AND b.check_in BETWEEN ? AND ?
         LEFT JOIN (
           SELECT booking_id, SUM(amount) AS paid_amount
           FROM payments
           GROUP BY booking_id
         ) pay ON pay.booking_id = b.booking_id
         GROUP BY rt.type_id, rt.type_name
         ORDER BY collected_revenue DESC, rt.type_name ASC`,
        [startDate, endDate]
      ),

      query(
        `SELECT
           (SELECT COALESCE(ROUND(SUM(amount), 2), 0.00)
            FROM payments
            WHERE payment_date >= CONCAT(?, ' 00:00:00')
              AND payment_date < CONCAT(DATE_ADD(?, INTERVAL 1 DAY), ' 00:00:00')) AS collected_revenue,
           (SELECT COALESCE(ROUND(SUM(DATEDIFF(check_out, check_in) * nightly_rate), 2), 0.00)
            FROM bookings WHERE booking_status <> 'Cancelled' AND check_in BETWEEN ? AND ?) AS booked_revenue,
           (SELECT COALESCE(ROUND(SUM(finalized_amount), 2), 0.00)
            FROM invoices
            WHERE generated_at >= CONCAT(?, ' 00:00:00')
              AND generated_at < CONCAT(DATE_ADD(?, INTERVAL 1 DAY), ' 00:00:00')) AS invoiced_total`,
        [startDate, endDate, startDate, endDate, startDate, endDate]
      ),

      query(
        `SELECT
           s.booking_id,
           g.full_name AS guest_name,
           r.room_number,
           rt.type_name,
           s.booking_status,
           s.total_charge,
           s.amount_paid,
           s.balance_due,
           b.check_in,
           b.check_out
         FROM v_booking_payment_summary s
         INNER JOIN bookings b ON s.booking_id = b.booking_id
         INNER JOIN guests g ON s.guest_id = g.guest_id
         INNER JOIN rooms r ON s.room_id = r.room_id
         INNER JOIN room_types rt ON r.type_id = rt.type_id
         WHERE s.balance_due > 0
           AND s.booking_status <> 'Cancelled'
         ORDER BY s.balance_due DESC, s.booking_id ASC`
      ),
    ]);

    const monthlyRows = Array.isArray(monthly) && Array.isArray(monthly[0]) ? monthly[0] : monthly;

    return res.json({
      success: true,
      data: {
        range: { start_date: startDate, end_date: endDate },
        totals: totals[0] || { collected_revenue: 0, booked_revenue: 0, invoiced_total: 0 },
        daily_revenue: daily,
        monthly_revenue: monthlyRows,
        payment_methods: byMethod,
        by_category: byCategory,
        outstanding_balances: outstanding,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getOccupancyReport(req, res, next) {
  try {
    const { startDate, endDate } = resolveDateRange(req.query);

    const [summaryRows, categoryOccupancy] = await Promise.all([
      query(
        `SELECT
           COUNT(*) AS total_active_rooms,
           SUM(CASE WHEN operational_status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenance_rooms,
           SUM(CASE WHEN operational_status <> 'Maintenance' THEN 1 ELSE 0 END) AS operational_rooms,
           SUM(CASE WHEN occupancy_status = 'Occupied' THEN 1 ELSE 0 END) AS currently_occupied,
           COALESCE(
             ROUND(
               SUM(CASE WHEN occupancy_status = 'Occupied' THEN 1 ELSE 0 END) * 100.0 /
               NULLIF(SUM(CASE WHEN operational_status <> 'Maintenance' THEN 1 ELSE 0 END), 0),
               1
             ),
             0.0
           ) AS current_occupancy_pct
         FROM v_room_status_overview
         WHERE is_active = TRUE`
      ),

      query(
        `SELECT
           rt.type_name,
           COUNT(DISTINCT r.room_id) AS room_count,
           COUNT(DISTINCT CASE WHEN b.booking_id IS NOT NULL THEN b.booking_id END) AS bookings_in_range,
           COALESCE(SUM(CASE WHEN b.booking_id IS NOT NULL
                             THEN GREATEST(DATEDIFF(LEAST(b.check_out, DATE_ADD(?, INTERVAL 1 DAY)), GREATEST(b.check_in, ?)), 0)
                             ELSE 0 END), 0) AS room_nights_sold,
           GREATEST(DATEDIFF(?, ?) + 1, 1) *
             COUNT(DISTINCT CASE WHEN r.is_active = TRUE AND r.operational_status <> 'Maintenance' THEN r.room_id END) AS available_room_nights
         FROM room_types rt
         LEFT JOIN rooms r ON r.type_id = rt.type_id AND r.is_active = TRUE
         LEFT JOIN bookings b
           ON b.room_id = r.room_id
          AND b.booking_status IN ('Reserved', 'Checked In', 'Checked Out')
          AND b.check_in <= ?
          AND b.check_out > ?
         GROUP BY rt.type_id, rt.type_name
         ORDER BY room_nights_sold DESC`,
        [endDate, startDate, endDate, startDate, endDate, startDate]
      ),
    ]);

    const categories = categoryOccupancy.map((row) => ({
      ...row,
      occupancy_pct:
        row.available_room_nights > 0
          ? Number(((Number(row.room_nights_sold) * 100) / Number(row.available_room_nights)).toFixed(1))
          : 0,
    }));

    return res.json({
      success: true,
      data: {
        range: { start_date: startDate, end_date: endDate },
        summary: summaryRows[0],
        by_category: categories,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getBookingsReport(req, res, next) {
  try {
    const { startDate, endDate } = resolveDateRange(req.query);

    const [byStatus, monthlyBookings, topCategories, repeatGuests] = await Promise.all([
      query(
        `SELECT booking_status, COUNT(*) AS count
         FROM bookings
         WHERE check_in BETWEEN ? AND ?
         GROUP BY booking_status
         ORDER BY count DESC`,
        [startDate, endDate]
      ),

      query(
        `SELECT
           DATE_FORMAT(check_in, '%Y-%m') AS month_key,
           DATE_FORMAT(MIN(check_in), '%b %y') AS month_label,
           COUNT(*) AS total_bookings,
           SUM(CASE WHEN booking_status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_bookings,
           SUM(CASE WHEN booking_status <> 'Cancelled' THEN 1 ELSE 0 END) AS active_bookings
         FROM bookings
         WHERE check_in BETWEEN ? AND ?
         GROUP BY DATE_FORMAT(check_in, '%Y-%m')
         ORDER BY month_key ASC`,
        [startDate, endDate]
      ),

      query(
        `SELECT
           rt.type_name,
           COUNT(b.booking_id) AS booking_count,
           ROUND(COALESCE(AVG(DATEDIFF(b.check_out, b.check_in)), 0), 1) AS avg_nights,
           ROUND(COALESCE(AVG(b.nightly_rate), 0), 2) AS avg_rate
         FROM room_types rt
         LEFT JOIN rooms r ON r.type_id = rt.type_id
         LEFT JOIN bookings b
           ON b.room_id = r.room_id
          AND b.booking_status <> 'Cancelled'
          AND b.check_in BETWEEN ? AND ?
         GROUP BY rt.type_id, rt.type_name
         ORDER BY booking_count DESC`,
        [startDate, endDate]
      ),

      query(
        `SELECT
           g.guest_id,
           g.full_name,
           g.phone,
           g.email,
           COUNT(b.booking_id) AS total_bookings,
           SUM(CASE WHEN b.booking_status = 'Checked Out' THEN 1 ELSE 0 END) AS completed_stays,
           ROUND(COALESCE(SUM(pay.paid), 0.00), 2) AS total_spent
         FROM guests g
         INNER JOIN bookings b ON g.guest_id = b.guest_id
         LEFT JOIN (
           SELECT booking_id, SUM(amount) AS paid
           FROM payments
           GROUP BY booking_id
         ) pay ON pay.booking_id = b.booking_id
         WHERE b.booking_status <> 'Cancelled'
         GROUP BY g.guest_id, g.full_name, g.phone, g.email
         HAVING COUNT(b.booking_id) >= 2
         ORDER BY total_bookings DESC, total_spent DESC
         LIMIT 15`
      ),
    ]);

    return res.json({
      success: true,
      data: {
        range: { start_date: startDate, end_date: endDate },
        by_status: byStatus,
        monthly_bookings: monthlyBookings,
        top_categories: topCategories,
        repeat_guests: repeatGuests,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getRevenueReport, getOccupancyReport, getBookingsReport };
