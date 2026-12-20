-- ============================================================================
-- StayDesk Hotel Management System - SQL Verification Script
-- Run ONLY against a dedicated test database (e.g., staydesk_test).
-- Tests schema constraints, views, triggers, stored procedures, and queries.
-- ============================================================================

SELECT DATABASE() AS current_test_database;

-- 1. Verify all 8 core tables exist
SELECT table_name, engine, table_rows
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_type = 'BASE TABLE'
ORDER BY table_name;

-- 2. Verify all 3 views exist
SELECT table_name
FROM information_schema.views
WHERE table_schema = DATABASE()
ORDER BY table_name;

-- 3. Verify triggers exist
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers
WHERE trigger_schema = DATABASE()
ORDER BY trigger_name;

-- 4. Verify stored procedures exist
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_schema = DATABASE()
ORDER BY routine_name;

-- 5. Verify no overlapping active bookings exist in seeded data
SELECT
    b1.booking_id AS booking_a,
    b2.booking_id AS booking_b,
    b1.room_id,
    b1.check_in AS a_in,
    b1.check_out AS a_out,
    b2.check_in AS b_in,
    b2.check_out AS b_out
FROM bookings b1
INNER JOIN bookings b2
    ON b1.room_id = b2.room_id
   AND b1.booking_id < b2.booking_id
WHERE b1.booking_status IN ('Reserved', 'Checked In')
  AND b2.booking_status IN ('Reserved', 'Checked In')
  AND b1.check_in < b2.check_out
  AND b1.check_out > b2.check_in;

-- 6. Verify no payment sum exceeds its booking total charge
SELECT
    s.booking_id,
    s.total_charge,
    s.amount_paid
FROM v_booking_payment_summary s
WHERE s.amount_paid > s.total_charge;

-- 7. Verify no room has more than one simultaneous Checked In booking
SELECT room_id, COUNT(*) AS active_checkins
FROM bookings
WHERE booking_status = 'Checked In'
GROUP BY room_id
HAVING COUNT(*) > 1;

-- 8. Verify EXPLAIN plans for critical queries
EXPLAIN
SELECT booking_id
FROM bookings
WHERE room_id = 1
  AND booking_status IN ('Reserved', 'Checked In')
  AND check_in < DATE_ADD(CURDATE(), INTERVAL 4 DAY)
  AND check_out > DATE_ADD(CURDATE(), INTERVAL 1 DAY);

EXPLAIN
SELECT b.booking_id, g.full_name, r.room_number
FROM bookings b
INNER JOIN guests g ON b.guest_id = g.guest_id
INNER JOIN rooms r ON b.room_id = r.room_id
WHERE b.booking_status = 'Reserved'
  AND b.check_in = CURDATE();

EXPLAIN
SELECT payment_id, amount, payment_method, payment_date
FROM payments
WHERE booking_id = 1;
