-- ============================================================================
-- StayDesk Hotel Management System - Database Views
-- ============================================================================

-- 1. Complete booking details (joins guest, room, category, creator, invoice)
CREATE OR REPLACE VIEW v_booking_details AS
SELECT
    b.booking_id,
    b.guest_id,
    g.full_name          AS guest_name,
    g.phone              AS guest_phone,
    g.email              AS guest_email,
    b.room_id,
    r.room_number,
    r.floor,
    r.operational_status AS room_operational_status,
    rt.type_id,
    rt.type_name         AS room_type,
    rt.capacity          AS room_capacity,
    b.created_by,
    u.full_name          AS created_by_name,
    b.check_in,
    b.check_out,
    DATEDIFF(b.check_out, b.check_in) AS nights,
    b.guest_count,
    b.nightly_rate,
    ROUND(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate, 2) AS total_charge,
    b.booking_status,
    b.notes,
    b.actual_check_in,
    b.actual_check_out,
    i.invoice_id,
    i.invoice_number,
    i.finalized_amount,
    i.generated_at       AS invoice_generated_at,
    b.created_at,
    b.updated_at
FROM bookings b
INNER JOIN guests g     ON b.guest_id = g.guest_id
INNER JOIN rooms r      ON b.room_id = r.room_id
INNER JOIN room_types rt ON r.type_id = rt.type_id
INNER JOIN users u      ON b.created_by = u.user_id
LEFT JOIN invoices i    ON b.booking_id = i.booking_id;

-- 2. Booking payment summary (computed dynamically from payments table)
CREATE OR REPLACE VIEW v_booking_payment_summary AS
SELECT
    b.booking_id,
    b.guest_id,
    b.room_id,
    b.booking_status,
    DATEDIFF(b.check_out, b.check_in) AS nights,
    b.nightly_rate,
    ROUND(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate, 2) AS total_charge,
    COALESCE(p.amount_paid, 0.00) AS amount_paid,
    CASE
        WHEN b.booking_status = 'Cancelled' THEN 0.00
        ELSE GREATEST(
            ROUND(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate, 2) - COALESCE(p.amount_paid, 0.00),
            0.00
        )
    END AS balance_due,
    COALESCE(p.payment_count, 0) AS payment_count,
    p.last_payment_date,
    CASE
        WHEN b.booking_status = 'Cancelled' THEN 'Cancelled'
        WHEN COALESCE(p.amount_paid, 0.00) = 0.00 THEN 'Unpaid'
        WHEN COALESCE(p.amount_paid, 0.00) < ROUND(DATEDIFF(b.check_out, b.check_in) * b.nightly_rate, 2) THEN 'Partial'
        ELSE 'Paid'
    END AS payment_status
FROM bookings b
LEFT JOIN (
    SELECT
        booking_id,
        SUM(amount)       AS amount_paid,
        COUNT(*)          AS payment_count,
        MAX(payment_date) AS last_payment_date
    FROM payments
    GROUP BY booking_id
) p ON b.booking_id = p.booking_id;

-- 3. Live room status overview (derives occupancy from active Checked In bookings)
CREATE OR REPLACE VIEW v_room_status_overview AS
SELECT
    r.room_id,
    r.room_number,
    r.floor,
    r.type_id,
    rt.type_name,
    rt.capacity,
    rt.base_price,
    rt.description       AS type_description,
    r.operational_status,
    r.is_active,
    CASE
        WHEN active_b.booking_id IS NOT NULL THEN 'Occupied'
        ELSE 'Vacant'
    END AS occupancy_status,
    active_b.booking_id  AS current_booking_id,
    active_b.guest_name  AS current_guest_name,
    active_b.check_out   AS current_check_out
FROM rooms r
INNER JOIN room_types rt ON r.type_id = rt.type_id
LEFT JOIN (
    SELECT
        b.booking_id,
        b.room_id,
        g.full_name AS guest_name,
        b.check_out
    FROM bookings b
    INNER JOIN guests g ON b.guest_id = g.guest_id
    WHERE b.booking_status = 'Checked In'
) active_b ON r.room_id = active_b.room_id;
