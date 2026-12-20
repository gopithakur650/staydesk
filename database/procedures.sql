-- ============================================================================
-- StayDesk Hotel Management System - Stored Procedures
-- ============================================================================

DELIMITER $$

-- ----------------------------------------------------------------------------
-- 1. sp_create_reservation
-- Atomically validates availability using row-level locking (SELECT ... FOR UPDATE)
-- on the room row to prevent concurrent double-booking race conditions.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_create_reservation$$
CREATE PROCEDURE sp_create_reservation(
    IN  p_guest_id    INT UNSIGNED,
    IN  p_room_id     INT UNSIGNED,
    IN  p_created_by  INT UNSIGNED,
    IN  p_check_in    DATE,
    IN  p_check_out   DATE,
    IN  p_guest_count TINYINT UNSIGNED,
    IN  p_notes       VARCHAR(255),
    OUT p_booking_id  INT UNSIGNED
)
BEGIN
    DECLARE v_type_id       INT UNSIGNED;
    DECLARE v_op_status     VARCHAR(20);
    DECLARE v_is_active     BOOLEAN;
    DECLARE v_capacity      TINYINT UNSIGNED;
    DECLARE v_base_price    DECIMAL(10, 2);
    DECLARE v_guest_exists  INT DEFAULT 0;
    DECLARE v_conflict_cnt  INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF p_check_in IS NULL OR p_check_out IS NULL OR p_check_out <= p_check_in THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Check-out date must be later than check-in date.';
    END IF;

    IF p_guest_count IS NULL OR p_guest_count <= 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Guest count must be at least 1.';
    END IF;

    START TRANSACTION;

    -- Verify guest exists
    SELECT COUNT(*) INTO v_guest_exists
    FROM guests
    WHERE guest_id = p_guest_id;

    IF v_guest_exists = 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Selected guest does not exist.';
    END IF;

    -- Lock the room row to serialize concurrent reservations for this room
    SELECT r.type_id, r.operational_status, r.is_active, rt.capacity, rt.base_price
    INTO v_type_id, v_op_status, v_is_active, v_capacity, v_base_price
    FROM rooms r
    INNER JOIN room_types rt ON r.type_id = rt.type_id
    WHERE r.room_id = p_room_id
    FOR UPDATE;

    IF v_type_id IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Selected room does not exist.';
    END IF;

    IF v_is_active = FALSE THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Selected room is inactive and cannot be booked.';
    END IF;

    IF v_op_status = 'Maintenance' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Selected room is currently under maintenance.';
    END IF;

    IF p_guest_count > v_capacity THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Guest count exceeds room capacity.';
    END IF;

    -- Overlap rule: existing.check_in < requested.check_out AND existing.check_out > requested.check_in
    -- Check-out dates are exclusive so back-to-back bookings are allowed.
    SELECT COUNT(*) INTO v_conflict_cnt
    FROM bookings
    WHERE room_id = p_room_id
      AND booking_status IN ('Reserved', 'Checked In')
      AND check_in < p_check_out
      AND check_out > p_check_in;

    IF v_conflict_cnt > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Room is already reserved for overlapping dates.';
    END IF;

    INSERT INTO bookings (
        guest_id,
        room_id,
        created_by,
        check_in,
        check_out,
        guest_count,
        nightly_rate,
        booking_status,
        notes
    ) VALUES (
        p_guest_id,
        p_room_id,
        p_created_by,
        p_check_in,
        p_check_out,
        p_guest_count,
        v_base_price,
        'Reserved',
        NULLIF(TRIM(COALESCE(p_notes, '')), '')
    );

    SET p_booking_id = LAST_INSERT_ID();
    COMMIT;
END$$

-- ----------------------------------------------------------------------------
-- 2. sp_checkout_booking
-- Atomic checkout + invoice generation + room housekeeping status transition.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_checkout_booking$$
CREATE PROCEDURE sp_checkout_booking(
    IN  p_booking_id           INT UNSIGNED,
    IN  p_user_id              INT UNSIGNED,
    IN  p_require_full_payment BOOLEAN,
    OUT p_invoice_id           INT UNSIGNED,
    OUT p_invoice_number       VARCHAR(30),
    OUT p_finalized_amount     DECIMAL(10, 2)
)
BEGIN
    DECLARE v_room_id        INT UNSIGNED;
    DECLARE v_status         VARCHAR(20);
    DECLARE v_check_in       DATE;
    DECLARE v_check_out      DATE;
    DECLARE v_nightly_rate   DECIMAL(10, 2);
    DECLARE v_amount_paid    DECIMAL(10, 2) DEFAULT 0.00;
    DECLARE v_existing_inv   INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT room_id, booking_status, check_in, check_out, nightly_rate
    INTO v_room_id, v_status, v_check_in, v_check_out, v_nightly_rate
    FROM bookings
    WHERE booking_id = p_booking_id
    FOR UPDATE;

    IF v_room_id IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Booking not found.';
    END IF;

    IF v_status <> 'Checked In' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Only checked-in reservations can be checked out.';
    END IF;

    SELECT COUNT(*) INTO v_existing_inv
    FROM invoices
    WHERE booking_id = p_booking_id;

    IF v_existing_inv > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Invoice has already been generated for this booking.';
    END IF;

    SET p_finalized_amount = ROUND(DATEDIFF(v_check_out, v_check_in) * v_nightly_rate, 2);

    SELECT COALESCE(SUM(amount), 0.00) INTO v_amount_paid
    FROM payments
    WHERE booking_id = p_booking_id;

    IF p_require_full_payment = TRUE AND v_amount_paid < p_finalized_amount THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Outstanding balance must be cleared before checkout.';
    END IF;

    SET p_invoice_number = CONCAT('INV-', DATE_FORMAT(NOW(), '%Y%m'), '-', LPAD(p_booking_id, 5, '0'));

    INSERT INTO invoices (
        booking_id,
        invoice_number,
        finalized_amount,
        generated_by
    ) VALUES (
        p_booking_id,
        p_invoice_number,
        p_finalized_amount,
        p_user_id
    );

    SET p_invoice_id = LAST_INSERT_ID();

    UPDATE bookings
    SET booking_status = 'Checked Out',
        actual_check_out = NOW()
    WHERE booking_id = p_booking_id;

    UPDATE rooms
    SET operational_status = 'Dirty'
    WHERE room_id = v_room_id;

    COMMIT;
END$$

-- ----------------------------------------------------------------------------
-- 3. sp_monthly_revenue_report
-- Operational reporting procedure returning collected revenue by month.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_monthly_revenue_report$$
CREATE PROCEDURE sp_monthly_revenue_report(
    IN p_start_date DATE,
    IN p_end_date   DATE
)
BEGIN
    SELECT
        DATE_FORMAT(p.payment_date, '%Y-%m') AS month_key,
        DATE_FORMAT(MIN(p.payment_date), '%b %Y') AS month_label,
        COUNT(DISTINCT p.booking_id) AS bookings_paid,
        COUNT(p.payment_id) AS payment_count,
        ROUND(SUM(p.amount), 2) AS collected_revenue,
        ROUND(AVG(p.amount), 2) AS avg_payment
    FROM payments p
    WHERE p.payment_date >= TIMESTAMP(p_start_date, '00:00:00')
      AND p.payment_date < TIMESTAMP(DATE_ADD(p_end_date, INTERVAL 1 DAY), '00:00:00')
    GROUP BY DATE_FORMAT(p.payment_date, '%Y-%m')
    ORDER BY month_key ASC;
END$$

DELIMITER ;
