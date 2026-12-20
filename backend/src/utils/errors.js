class AppError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

/**
 * Translates MariaDB error codes / SQLSTATE into clean, user-friendly HTTP errors
 * without exposing raw SQL statements or internal credentials.
 */
function translateDatabaseError(err) {
  if (!err) return null;

  // Custom SIGNAL SQLSTATE '45000' messages from triggers / stored procedures
  if (err.sqlState === '45000') {
    const msg = err.sqlMessage || err.message || 'Operation violates a database business rule.';
    return new AppError(409, msg, 'BUSINESS_RULE_VIOLATION');
  }

  switch (err.errno) {
    case 1062: // ER_DUP_ENTRY
      if (String(err.sqlMessage || '').includes('uq_rooms_number')) {
        return new AppError(409, 'A room with this room number already exists.', 'DUPLICATE_ROOM_NUMBER');
      }
      if (String(err.sqlMessage || '').includes('uq_users_email')) {
        return new AppError(409, 'A staff account with this email already exists.', 'DUPLICATE_EMAIL');
      }
      if (String(err.sqlMessage || '').includes('uq_room_types_name')) {
        return new AppError(409, 'A room category with this name already exists.', 'DUPLICATE_ROOM_TYPE');
      }
      if (String(err.sqlMessage || '').includes('uq_invoices_booking')) {
        return new AppError(409, 'An invoice has already been generated for this booking.', 'DUPLICATE_INVOICE');
      }
      return new AppError(409, 'A record with this unique value already exists.', 'DUPLICATE_ENTRY');

    case 1451: // ER_ROW_IS_REFERENCED_2
      return new AppError(
        409,
        'This record cannot be deleted because it is linked to existing bookings or financial records.',
        'RECORD_IN_USE'
      );

    case 1452: // ER_NO_REFERENCED_ROW_2
      return new AppError(400, 'Referenced record does not exist.', 'INVALID_REFERENCE');

    case 4025: // ER_CONSTRAINT_FAILED (CHECK constraint violation in MariaDB)
      return new AppError(400, 'Submitted data violates a database constraint.', 'CHECK_CONSTRAINT_FAILED');

    case 1213: // ER_LOCK_DEADLOCK
      return new AppError(409, 'Concurrent update detected. Please retry the operation.', 'LOCK_CONFLICT');

    case 1205: // ER_LOCK_WAIT_TIMEOUT
      return new AppError(503, 'The record is temporarily locked by another transaction. Please retry.', 'LOCK_TIMEOUT');

    default:
      break;
  }

  if (
    err.code === 'ECONNREFUSED' ||
    err.code === 'ER_GET_CONNECTION_TIMEOUT' ||
    err.code === 'ER_ACCESS_DENIED_ERROR' ||
    err.code === 'PROTOCOL_CONNECTION_LOST' ||
    err.code === 'ENOTFOUND'
  ) {
    return new AppError(
      503,
      'Database service is currently unavailable. Please verify MariaDB is running and try again.',
      'DATABASE_UNAVAILABLE'
    );
  }

  return null;
}

module.exports = { AppError, translateDatabaseError };
