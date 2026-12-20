-- ============================================================================
-- StayDesk Hotel Management System - Database Triggers
-- ============================================================================

DELIMITER $$

-- 1. Audit trigger: record newly created booking
DROP TRIGGER IF EXISTS trg_bookings_after_insert$$
CREATE TRIGGER trg_bookings_after_insert
AFTER INSERT ON bookings
FOR EACH ROW
BEGIN
    INSERT INTO booking_audit (
        booking_id,
        action_type,
        old_status,
        new_status,
        old_room_id,
        new_room_id,
        old_check_in,
        new_check_in,
        old_check_out,
        new_check_out
    ) VALUES (
        NEW.booking_id,
        'INSERT',
        NULL,
        NEW.booking_status,
        NULL,
        NEW.room_id,
        NULL,
        NEW.check_in,
        NULL,
        NEW.check_out
    );
END$$

-- 2. Audit trigger: record status, room, or date changes on a booking
DROP TRIGGER IF EXISTS trg_bookings_after_update$$
CREATE TRIGGER trg_bookings_after_update
AFTER UPDATE ON bookings
FOR EACH ROW
BEGIN
    IF (OLD.booking_status <> NEW.booking_status)
       OR (OLD.room_id <> NEW.room_id)
       OR (OLD.check_in <> NEW.check_in)
       OR (OLD.check_out <> NEW.check_out) THEN
        INSERT INTO booking_audit (
            booking_id,
            action_type,
            old_status,
            new_status,
            old_room_id,
            new_room_id,
            old_check_in,
            new_check_in,
            old_check_out,
            new_check_out
        ) VALUES (
            NEW.booking_id,
            'UPDATE',
            OLD.booking_status,
            NEW.booking_status,
            OLD.room_id,
            NEW.room_id,
            OLD.check_in,
            NEW.check_in,
            OLD.check_out,
            NEW.check_out
        );
    END IF;
END$$

-- 3. Defense-in-depth trigger: block payments against cancelled bookings
DROP TRIGGER IF EXISTS trg_payments_before_insert$$
CREATE TRIGGER trg_payments_before_insert
BEFORE INSERT ON payments
FOR EACH ROW
BEGIN
    DECLARE v_status VARCHAR(20);

    SELECT booking_status INTO v_status
    FROM bookings
    WHERE booking_id = NEW.booking_id;

    IF v_status IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Referenced booking does not exist.';
    END IF;

    IF v_status = 'Cancelled' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Cannot record payment for a cancelled reservation.';
    END IF;
END$$

DELIMITER ;
