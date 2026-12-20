-- ============================================================================
-- StayDesk Hotel Management System - Database Schema (3NF)
-- Engine: InnoDB | Charset: utf8mb4 | DBMS: MariaDB 10.6+ / 11+ / 13+
-- ============================================================================
-- IMPORTANT: This script creates tables inside the currently selected database.
-- Run after: CREATE DATABASE IF NOT EXISTS staydesk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--            USE staydesk;
-- It never drops existing databases.

SET NAMES utf8mb4;
SET time_zone = '+05:30';

-- ----------------------------------------------------------------------------
-- 1. USERS (Staff accounts with role-based access control)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    email         VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role          ENUM('ADMIN', 'RECEPTIONIST') NOT NULL DEFAULT 'RECEPTIONIST',
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_name CHECK (CHAR_LENGTH(TRIM(full_name)) >= 2),
    CONSTRAINT chk_users_email CHECK (email LIKE '%_@_%._%')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. GUESTS (Customer directory - fictional data only for dev/demo)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS guests (
    guest_id   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name  VARCHAR(100) NOT NULL,
    phone      VARCHAR(20) NOT NULL,
    email      VARCHAR(150) NULL,
    address    VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_guests_name CHECK (CHAR_LENGTH(TRIM(full_name)) >= 2),
    CONSTRAINT chk_guests_phone CHECK (CHAR_LENGTH(TRIM(phone)) >= 7),

    INDEX idx_guests_name (full_name),
    INDEX idx_guests_phone (phone),
    INDEX idx_guests_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. ROOM_TYPES (Category catalog; avoids duplicating price/capacity in rooms)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS room_types (
    type_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    type_name   VARCHAR(50) NOT NULL,
    capacity    TINYINT UNSIGNED NOT NULL,
    base_price  DECIMAL(10, 2) NOT NULL,
    description VARCHAR(255) NULL,

    CONSTRAINT uq_room_types_name UNIQUE (type_name),
    CONSTRAINT chk_room_types_capacity CHECK (capacity > 0),
    CONSTRAINT chk_room_types_price CHECK (base_price > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. ROOMS (Physical inventory; occupancy is derived from bookings, NOT stored)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rooms (
    room_id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    room_number        VARCHAR(10) NOT NULL,
    type_id            INT UNSIGNED NOT NULL,
    floor              SMALLINT NOT NULL DEFAULT 1,
    operational_status ENUM('Clean', 'Dirty', 'Maintenance') NOT NULL DEFAULT 'Clean',
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT uq_rooms_number UNIQUE (room_number),
    CONSTRAINT chk_rooms_number CHECK (CHAR_LENGTH(TRIM(room_number)) >= 1),
    CONSTRAINT chk_rooms_floor CHECK (floor >= 0),
    CONSTRAINT fk_rooms_type
        FOREIGN KEY (type_id) REFERENCES room_types (type_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_rooms_type_status (type_id, operational_status, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. BOOKINGS (Reservations & stays; nightly_rate snapshots agreed rate)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
    booking_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    guest_id        INT UNSIGNED NOT NULL,
    room_id         INT UNSIGNED NOT NULL,
    created_by      INT UNSIGNED NOT NULL,
    check_in        DATE NOT NULL,
    check_out       DATE NOT NULL,
    guest_count     TINYINT UNSIGNED NOT NULL,
    nightly_rate    DECIMAL(10, 2) NOT NULL,
    booking_status  ENUM('Reserved', 'Checked In', 'Checked Out', 'Cancelled') NOT NULL DEFAULT 'Reserved',
    notes           VARCHAR(255) NULL,
    actual_check_in DATETIME NULL,
    actual_check_out DATETIME NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_bookings_dates CHECK (check_out > check_in),
    CONSTRAINT chk_bookings_guest_count CHECK (guest_count > 0),
    CONSTRAINT chk_bookings_rate CHECK (nightly_rate > 0),
    CONSTRAINT fk_bookings_guest
        FOREIGN KEY (guest_id) REFERENCES guests (guest_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_bookings_room
        FOREIGN KEY (room_id) REFERENCES rooms (room_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_bookings_user
        FOREIGN KEY (created_by) REFERENCES users (user_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,

    -- Composite index tuned for double-booking overlap checks:
    -- WHERE room_id = ? AND booking_status IN ('Reserved','Checked In')
    --   AND check_in < ? AND check_out > ?
    INDEX idx_bookings_room_dates (room_id, booking_status, check_in, check_out),
    -- Dashboard & front-desk filtering by status and date range
    INDEX idx_bookings_status_dates (booking_status, check_in, check_out),
    -- Guest booking history lookup
    INDEX idx_bookings_guest (guest_id, check_in),
    INDEX idx_bookings_check_in (check_in),
    INDEX idx_bookings_check_out (check_out)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. PAYMENTS (Immutable manual payment transactions; supports partial payments)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
    payment_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    booking_id     INT UNSIGNED NOT NULL,
    recorded_by    INT UNSIGNED NOT NULL,
    amount         DECIMAL(10, 2) NOT NULL,
    payment_method ENUM('Cash', 'Card', 'UPI', 'Bank Transfer') NOT NULL,
    reference_note VARCHAR(100) NULL,
    payment_date   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_payments_amount CHECK (amount > 0),
    CONSTRAINT fk_payments_booking
        FOREIGN KEY (booking_id) REFERENCES bookings (booking_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payments_user
        FOREIGN KEY (recorded_by) REFERENCES users (user_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_payments_booking (booking_id),
    INDEX idx_payments_date_method (payment_date, payment_method)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. INVOICES (Finalized billing record; strictly one invoice per booking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoices (
    invoice_id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    booking_id       INT UNSIGNED NOT NULL,
    invoice_number   VARCHAR(30) NOT NULL,
    finalized_amount DECIMAL(10, 2) NOT NULL,
    generated_by     INT UNSIGNED NOT NULL,
    generated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_invoices_booking UNIQUE (booking_id),
    CONSTRAINT uq_invoices_number UNIQUE (invoice_number),
    CONSTRAINT chk_invoices_amount CHECK (finalized_amount > 0),
    CONSTRAINT fk_invoices_booking
        FOREIGN KEY (booking_id) REFERENCES bookings (booking_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_invoices_user
        FOREIGN KEY (generated_by) REFERENCES users (user_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. BOOKING_AUDIT (Automatic audit log populated by triggers)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS booking_audit (
    audit_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    booking_id   INT UNSIGNED NOT NULL,
    action_type  ENUM('INSERT', 'UPDATE') NOT NULL,
    old_status   VARCHAR(20) NULL,
    new_status   VARCHAR(20) NOT NULL,
    old_room_id  INT UNSIGNED NULL,
    new_room_id  INT UNSIGNED NULL,
    old_check_in DATE NULL,
    new_check_in DATE NULL,
    old_check_out DATE NULL,
    new_check_out DATE NULL,
    changed_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_audit_booking
        FOREIGN KEY (booking_id) REFERENCES bookings (booking_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    INDEX idx_audit_booking (booking_id, changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
