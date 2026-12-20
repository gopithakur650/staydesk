const { query } = require('../config/db');
const { toISODate, addDays } = require('../utils/date');

async function getDashboard(_req, res, next) {
  try {
    const today = toISODate();
    const upcomingLimit = addDays(today, 7);

    const [
      roomStatsRows,
      todayMovementsRows,
      monthRevenueRows,
      monthlyTrendRows,
      occupancyTrendRows,
      upcomingArrivals,
      upcomingDepartures,
      recentReservations,
    ] = await Promise.all([
      query(
        `SELECT
           COUNT(*) AS total_rooms,
           SUM(CASE WHEN occupancy_status = 'Occupied' THEN 1 ELSE 0 END) AS occupied_rooms,
           SUM(CASE WHEN operational_status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenance_rooms,
           SUM(CASE WHEN operational_status = 'Dirty' AND occupancy_status = 'Vacant' THEN 1 ELSE 0 END) AS dirty_rooms,
           SUM(CASE WHEN operational_status = 'Clean' AND occupancy_status = 'Vacant' THEN 1 ELSE 0 END) AS available_rooms,
           COALESCE(
             ROUND(
               SUM(CASE WHEN occupancy_status = 'Occupied' THEN 1 ELSE 0 END) * 100.0 /
               NULLIF(SUM(CASE WHEN operational_status <> 'Maintenance' THEN 1 ELSE 0 END), 0),
               1
             ),
             0.0
           ) AS occupancy_percentage
         FROM v_room_status_overview
         WHERE is_active = TRUE`
      ),

      query(
        `SELECT
           SUM(CASE WHEN check_in = ? AND booking_status = 'Reserved' THEN 1 ELSE 0 END) AS todays_arrivals,
           SUM(CASE WHEN check_out = ? AND booking_status = 'Checked In' THEN 1 ELSE 0 END) AS todays_departures
         FROM bookings`,
        [today, today]
      ),

      query(
        `SELECT COALESCE(ROUND(SUM(amount), 2), 0.00) AS month_revenue
         FROM payments
         WHERE payment_date >= DATE_FORMAT(?, '%Y-%m-01 00:00:00')
           AND payment_date < DATE_FORMAT(DATE_ADD(?, INTERVAL 1 MONTH), '%Y-%m-01 00:00:00')`,
        [today, today]
      ),

      query(
        `SELECT
           DATE_FORMAT(p.payment_date, '%Y-%m') AS month_key,
           DATE_FORMAT(MIN(p.payment_date), '%b %y') AS month_label,
           ROUND(SUM(p.amount), 2) AS revenue,
           COUNT(p.payment_id) AS payment_count
         FROM payments p
         WHERE p.payment_date >= DATE_FORMAT(DATE_SUB(?, INTERVAL 5 MONTH), '%Y-%m-01')
         GROUP BY DATE_FORMAT(p.payment_date, '%Y-%m')
         ORDER BY month_key ASC`,
        [today]
      ),

      // 14-day occupancy snapshot computed from active bookings vs operational rooms
      query(
        `WITH RECURSIVE days AS (
           SELECT DATE_SUB(?, INTERVAL 13 DAY) AS dt
           UNION ALL
           SELECT DATE_ADD(dt, INTERVAL 1 DAY) FROM days WHERE dt < ?
         )
         SELECT
           d.dt AS date,
           DATE_FORMAT(d.dt, '%d %b') AS label,
           COUNT(DISTINCT CASE
             WHEN b.booking_id IS NOT NULL
              AND b.booking_status IN ('Reserved', 'Checked In', 'Checked Out')
              AND b.check_in <= d.dt
              AND b.check_out > d.dt
             THEN b.room_id
           END) AS occupied_count,
           (SELECT COUNT(*) FROM rooms WHERE is_active = TRUE AND operational_status <> 'Maintenance') AS operational_rooms
         FROM days d
         LEFT JOIN bookings b
           ON b.check_in <= d.dt
          AND b.check_out > d.dt
          AND b.booking_status IN ('Reserved', 'Checked In', 'Checked Out')
         GROUP BY d.dt
         ORDER BY d.dt ASC`,
        [today, today]
      ),

      query(
        `SELECT
           v.booking_id, v.guest_name, v.room_number, v.room_type,
           v.check_in, v.check_out, v.booking_status, v.room_operational_status
         FROM v_booking_details v
         WHERE v.booking_status = 'Reserved'
           AND v.check_in BETWEEN ? AND ?
         ORDER BY v.check_in ASC, v.room_number ASC
         LIMIT 6`,
        [today, upcomingLimit]
      ),

      query(
        `SELECT
           v.booking_id, v.guest_name, v.room_number, v.room_type,
           v.check_in, v.check_out, v.booking_status, ps.balance_due
         FROM v_booking_details v
         INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
         WHERE v.booking_status = 'Checked In'
           AND v.check_out BETWEEN ? AND ?
         ORDER BY v.check_out ASC, v.room_number ASC
         LIMIT 6`,
        [today, upcomingLimit]
      ),

      query(
        `SELECT
           v.booking_id, v.guest_name, v.room_number, v.room_type,
           v.check_in, v.check_out, v.total_charge, v.booking_status,
           ps.payment_status, v.created_at
         FROM v_booking_details v
         INNER JOIN v_booking_payment_summary ps ON ps.booking_id = v.booking_id
         ORDER BY v.created_at DESC, v.booking_id DESC
         LIMIT 8`
      ),
    ]);

    const roomStats = roomStatsRows[0] || {
      total_rooms: 0,
      occupied_rooms: 0,
      maintenance_rooms: 0,
      dirty_rooms: 0,
      available_rooms: 0,
      occupancy_percentage: 0,
    };

    const occupancyTrend = occupancyTrendRows.map((row) => ({
      date: row.date,
      label: row.label,
      occupied: Number(row.occupied_count || 0),
      occupancy_pct:
        row.operational_rooms > 0
          ? Number(((Number(row.occupied_count || 0) * 100) / Number(row.operational_rooms)).toFixed(1))
          : 0,
    }));

    return res.json({
      success: true,
      data: {
        summary: {
          total_rooms: Number(roomStats.total_rooms || 0),
          available_rooms: Number(roomStats.available_rooms || 0),
          occupied_rooms: Number(roomStats.occupied_rooms || 0),
          maintenance_rooms: Number(roomStats.maintenance_rooms || 0),
          dirty_rooms: Number(roomStats.dirty_rooms || 0),
          occupancy_percentage: Number(roomStats.occupancy_percentage || 0),
          todays_arrivals: Number((todayMovementsRows[0] && todayMovementsRows[0].todays_arrivals) || 0),
          todays_departures: Number((todayMovementsRows[0] && todayMovementsRows[0].todays_departures) || 0),
          month_revenue: Number((monthRevenueRows[0] && monthRevenueRows[0].month_revenue) || 0),
        },
        monthly_revenue: monthlyTrendRows,
        occupancy_trend: occupancyTrend,
        upcoming_arrivals: upcomingArrivals,
        upcoming_departures: upcomingDepartures,
        recent_reservations: recentReservations,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getDashboard };
