-- ============================================================================
-- StayDesk Hotel Management System - SQL Query Showcase (CO3 Rubric)
-- Demonstrates 22 meaningful, valid MariaDB queries plus EXPLAIN optimization
-- ============================================================================

-- 1. INSERT: Register a new fictional guest
INSERT INTO guests (full_name, phone, email, address)
VALUES ('Meera Kulkarni', '+91 98201 44510', 'meera.kulkarni@example.com', 'Baner, Pune, Maharashtra');

-- 2. SELECT: Retrieve active rooms with category details (no SELECT *)
SELECT
    r.room_id,
    r.room_number,
    r.floor,
    rt.type_name,
    rt.capacity,
    rt.base_price,
    r.operational_status
FROM rooms r
INNER JOIN room_types rt ON r.type_id = rt.type_id
WHERE r.is_active = TRUE
ORDER BY r.floor ASC, r.room_number ASC;

-- 3. UPDATE: Mark a room as clean after housekeeping
UPDATE rooms
SET operational_status = 'Clean'
WHERE room_number = '101' AND operational_status = 'Dirty';

-- 4. DELETE: Remove an unused guest record safely (no linked booking history)
DELETE FROM guests
WHERE email = 'meera.kulkarni@example.com'
  AND NOT EXISTS (
      SELECT 1 FROM bookings b WHERE b.guest_id = guests.guest_id
  );

-- 5. INNER JOIN: Active in-house guests with their room and category
SELECT
    b.booking_id,
    g.full_name AS guest_name,
    g.phone,
    r.room_number,
    rt.type_name,
    b.check_in,
    b.check_out,
    b.nightly_rate
FROM bookings b
INNER JOIN guests g ON b.guest_id = g.guest_id
INNER JOIN rooms r ON b.room_id = r.room_id
INNER JOIN room_types rt ON r.type_id = rt.type_id
WHERE b.booking_status = 'Checked In'
ORDER BY b.check_out ASC;

-- 6. LEFT JOIN: Every room alongside any current Checked In guest
SELECT
    r.room_number,
    rt.type_name,
    r.operational_status,
    CASE WHEN b.booking_id IS NULL THEN 'Vacant' ELSE 'Occupied' END AS occupancy,
    g.full_name AS current_guest
FROM rooms r
INNER JOIN room_types rt ON r.type_id = rt.type_id
LEFT JOIN bookings b
    ON b.room_id = r.room_id
   AND b.booking_status = 'Checked In'
LEFT JOIN guests g ON b.guest_id = g.guest_id
WHERE r.is_active = TRUE
ORDER BY r.room_number ASC;

-- 7. Multiple-table JOIN: Complete booking ledger with payments and invoice status
SELECT
    b.booking_id,
    g.full_name AS guest_name,
    r.room_number,
    rt.type_name,
    u.full_name AS created_by,
    DATEDIFF(b.check_out, b.check_in) AS nights,
    ROUND(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate, 2) AS total_charge,
    COALESCE(SUM(p.amount), 0.00) AS total_paid,
    i.invoice_number,
    b.booking_status
FROM bookings b
INNER JOIN guests g ON b.guest_id = g.guest_id
INNER JOIN rooms r ON b.room_id = r.room_id
INNER JOIN room_types rt ON r.type_id = rt.type_id
INNER JOIN users u ON b.created_by = u.user_id
LEFT JOIN payments p ON p.booking_id = b.booking_id
LEFT JOIN invoices i ON i.booking_id = b.booking_id
GROUP BY
    b.booking_id, g.full_name, r.room_number, rt.type_name,
    u.full_name, b.check_in, b.check_out, b.nightly_rate,
    i.invoice_number, b.booking_status
ORDER BY b.created_at DESC
LIMIT 20;

-- 8. Correlated subquery: Guests whose total spending exceeds the average guest spending
SELECT
    g.guest_id,
    g.full_name,
    g.email,
    (
        SELECT ROUND(COALESCE(SUM(p.amount), 0.00), 2)
        FROM payments p
        INNER JOIN bookings b2 ON p.booking_id = b2.booking_id
        WHERE b2.guest_id = g.guest_id
    ) AS total_spent
FROM guests g
WHERE (
    SELECT COALESCE(SUM(p.amount), 0.00)
    FROM payments p
    INNER JOIN bookings b2 ON p.booking_id = b2.booking_id
    WHERE b2.guest_id = g.guest_id
) > (
    SELECT COALESCE(AVG(guest_totals.spent), 0.00)
    FROM (
        SELECT SUM(p2.amount) AS spent
        FROM payments p2
        INNER JOIN bookings b3 ON p2.booking_id = b3.booking_id
        GROUP BY b3.guest_id
    ) guest_totals
)
ORDER BY total_spent DESC;

-- 9. Non-correlated subquery: Rooms priced above the average room category base price
SELECT
    r.room_number,
    rt.type_name,
    rt.base_price
FROM rooms r
INNER JOIN room_types rt ON r.type_id = rt.type_id
WHERE rt.base_price > (
    SELECT AVG(base_price) FROM room_types
)
ORDER BY rt.base_price DESC, r.room_number ASC;

-- 10. NOT EXISTS for room availability (critical double-booking logic)
-- Finds all active, non-maintenance rooms fitting 2 guests for [today+1, today+4)
SELECT
    r.room_id,
    r.room_number,
    r.floor,
    rt.type_name,
    rt.capacity,
    rt.base_price,
    r.operational_status
FROM rooms r
INNER JOIN room_types rt ON r.type_id = rt.type_id
WHERE r.is_active = TRUE
  AND r.operational_status <> 'Maintenance'
  AND rt.capacity >= 2
  AND NOT EXISTS (
      SELECT 1
      FROM bookings b
      WHERE b.room_id = r.room_id
        AND b.booking_status IN ('Reserved', 'Checked In')
        AND b.check_in < DATE_ADD(CURDATE(), INTERVAL 4 DAY)
        AND b.check_out > DATE_ADD(CURDATE(), INTERVAL 1 DAY)
  )
ORDER BY rt.base_price ASC, r.room_number ASC;

-- 11. COUNT: Booking distribution by status
SELECT
    booking_status,
    COUNT(*) AS booking_count
FROM bookings
GROUP BY booking_status
ORDER BY booking_count DESC;

-- 12. SUM: Collected revenue by payment method
SELECT
    payment_method,
    COUNT(*) AS transaction_count,
    ROUND(SUM(amount), 2) AS total_collected
FROM payments
GROUP BY payment_method
ORDER BY total_collected DESC;

-- 13. AVG: Average nightly rate and average length of stay per room category
SELECT
    rt.type_name,
    COUNT(b.booking_id) AS bookings_count,
    ROUND(AVG(b.nightly_rate), 2) AS avg_nightly_rate,
    ROUND(AVG(DATEDIFF(b.check_out, b.check_in)), 2) AS avg_nights
FROM room_types rt
LEFT JOIN rooms r ON r.type_id = rt.type_id
LEFT JOIN bookings b
    ON b.room_id = r.room_id
   AND b.booking_status <> 'Cancelled'
GROUP BY rt.type_id, rt.type_name
ORDER BY avg_nightly_rate DESC;

-- 14. MIN and MAX: Lowest, highest, and average booking charge per category
SELECT
    rt.type_name,
    MIN(ROUND(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate, 2)) AS min_booking_value,
    MAX(ROUND(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate, 2)) AS max_booking_value,
    ROUND(AVG(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate), 2) AS avg_booking_value
FROM bookings b
INNER JOIN rooms r ON b.room_id = r.room_id
INNER JOIN room_types rt ON r.type_id = rt.type_id
WHERE b.booking_status <> 'Cancelled'
GROUP BY rt.type_id, rt.type_name;

-- 15. GROUP BY: Revenue and booking count by room category
SELECT
    rt.type_name,
    COUNT(DISTINCT b.booking_id) AS total_bookings,
    ROUND(COALESCE(SUM(p.amount), 0.00), 2) AS collected_revenue,
    ROUND(SUM(CASE WHEN b.booking_status <> 'Cancelled'
                   THEN DATEDIFF(b.check_out, b.check_in) * b.nightly_rate
                   ELSE 0 END), 2) AS booked_revenue
FROM room_types rt
LEFT JOIN rooms r ON r.type_id = rt.type_id
LEFT JOIN bookings b ON b.room_id = r.room_id
LEFT JOIN payments p ON p.booking_id = b.booking_id
GROUP BY rt.type_id, rt.type_name
ORDER BY collected_revenue DESC;

-- 16. HAVING: Repeat guests with 2 or more non-cancelled reservations
SELECT
    g.guest_id,
    g.full_name,
    g.phone,
    g.email,
    COUNT(b.booking_id) AS total_stays,
    SUM(CASE WHEN b.booking_status = 'Checked Out' THEN 1 ELSE 0 END) AS completed_stays
FROM guests g
INNER JOIN bookings b ON g.guest_id = b.guest_id
WHERE b.booking_status <> 'Cancelled'
GROUP BY g.guest_id, g.full_name, g.phone, g.email
HAVING COUNT(b.booking_id) >= 2
ORDER BY total_stays DESC, g.full_name ASC;

-- 17. ORDER BY: Outstanding balances sorted from highest to lowest
SELECT
    s.booking_id,
    g.full_name AS guest_name,
    r.room_number,
    s.booking_status,
    s.total_charge,
    s.amount_paid,
    s.balance_due
FROM v_booking_payment_summary s
INNER JOIN guests g ON s.guest_id = g.guest_id
INNER JOIN rooms r ON s.room_id = r.room_id
WHERE s.balance_due > 0
  AND s.booking_status <> 'Cancelled'
ORDER BY s.balance_due DESC, s.booking_id ASC;

-- 18. Date-based query: Today's arrivals and departures
SELECT
    'Arrival' AS movement_type,
    b.booking_id,
    g.full_name AS guest_name,
    r.room_number,
    b.check_in,
    b.check_out,
    b.booking_status
FROM bookings b
INNER JOIN guests g ON b.guest_id = g.guest_id
INNER JOIN rooms r ON b.room_id = r.room_id
WHERE b.check_in = CURDATE()
  AND b.booking_status = 'Reserved'
UNION ALL
SELECT
    'Departure' AS movement_type,
    b.booking_id,
    g.full_name AS guest_name,
    r.room_number,
    b.check_in,
    b.check_out,
    b.booking_status
FROM bookings b
INNER JOIN guests g ON b.guest_id = g.guest_id
INNER JOIN rooms r ON b.room_id = r.room_id
WHERE b.check_out = CURDATE()
  AND b.booking_status = 'Checked In'
ORDER BY movement_type ASC, room_number ASC;

-- 19. Index-assisted query: Monthly collected revenue over the last 6 months
SELECT
    DATE_FORMAT(p.payment_date, '%Y-%m') AS month_key,
    COUNT(p.payment_id) AS payments_count,
    ROUND(SUM(p.amount), 2) AS collected_revenue
FROM payments p
WHERE p.payment_date >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), '%Y-%m-01')
GROUP BY DATE_FORMAT(p.payment_date, '%Y-%m')
ORDER BY month_key ASC;

-- 20. Transaction operation: Safe room check-in workflow
START TRANSACTION;
SELECT room_id, booking_status
FROM bookings
WHERE booking_id = 1
FOR UPDATE;
-- (Application verifies booking_status = 'Reserved' and room is Clean before updating)
-- UPDATE bookings SET booking_status = 'Checked In', actual_check_in = NOW() WHERE booking_id = 1;
ROLLBACK;

-- 21. Edge-case safe occupancy percentage (handles zero operational rooms via NULLIF)
SELECT
    COUNT(*) AS total_active_rooms,
    SUM(CASE WHEN r.operational_status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenance_rooms,
    COUNT(DISTINCT CASE WHEN b.booking_status = 'Checked In' THEN r.room_id END) AS occupied_rooms,
    COALESCE(
        ROUND(
            COUNT(DISTINCT CASE WHEN b.booking_status = 'Checked In' THEN r.room_id END) * 100.0 /
            NULLIF(SUM(CASE WHEN r.operational_status <> 'Maintenance' THEN 1 ELSE 0 END), 0),
            1
        ),
        0.0
    ) AS occupancy_percentage
FROM rooms r
LEFT JOIN bookings b
    ON b.room_id = r.room_id
   AND b.booking_status = 'Checked In'
WHERE r.is_active = TRUE;

-- 22. Consecutive-day boundary check (back-to-back checkout/check-in allowed)
SELECT
    b.booking_id,
    b.room_id,
    b.check_in,
    b.check_out,
    b.booking_status
FROM bookings b
WHERE b.room_id = 1
  AND b.booking_status IN ('Reserved', 'Checked In')
  AND b.check_in < '2026-12-25'
  AND b.check_out > '2026-12-22';

-- ============================================================================
-- EXPLAIN QUERY OPTIMIZATION CHECKS (CO3)
-- ============================================================================

-- Plan 1: Overlap conflict lookup uses idx_bookings_room_dates
EXPLAIN
SELECT booking_id
FROM bookings
WHERE room_id = 1
  AND booking_status IN ('Reserved', 'Checked In')
  AND check_in < DATE_ADD(CURDATE(), INTERVAL 4 DAY)
  AND check_out > DATE_ADD(CURDATE(), INTERVAL 1 DAY);

-- Plan 2: Front-desk arrivals lookup uses idx_bookings_status_dates
EXPLAIN
SELECT b.booking_id, g.full_name, r.room_number
FROM bookings b
INNER JOIN guests g ON b.guest_id = g.guest_id
INNER JOIN rooms r ON b.room_id = r.room_id
WHERE b.booking_status = 'Reserved'
  AND b.check_in = CURDATE();

-- Plan 3: Payment history lookup by booking uses idx_payments_booking
EXPLAIN
SELECT payment_id, amount, payment_method, payment_date
FROM payments
WHERE booking_id = 1
ORDER BY payment_date DESC;
