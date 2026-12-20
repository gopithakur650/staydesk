const { body, param, query } = require('express-validator');

const idParam = (name = 'id') =>
  param(name).isInt({ min: 1 }).withMessage(`Invalid ${name} parameter.`).toInt();

const loginValidator = [
  body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Password is required.'),
];

const roomTypeValidator = [
  body('type_name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Category name must be between 2 and 50 characters.'),
  body('capacity')
    .isInt({ min: 1, max: 12 })
    .withMessage('Capacity must be a positive integer between 1 and 12.')
    .toInt(),
  body('base_price')
    .isFloat({ gt: 0, max: 1000000 })
    .withMessage('Base price must be greater than zero.')
    .toFloat(),
  body('description')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 255 })
    .withMessage('Description must be 255 characters or fewer.'),
];

const roomCreateValidator = [
  body('room_number')
    .trim()
    .isLength({ min: 1, max: 10 })
    .withMessage('Room number must be between 1 and 10 characters.'),
  body('type_id')
    .isInt({ min: 1 })
    .withMessage('Please select a valid room category.')
    .toInt(),
  body('floor')
    .optional()
    .isInt({ min: 0, max: 100 })
    .withMessage('Floor must be a non-negative integer.')
    .toInt(),
  body('operational_status')
    .optional()
    .isIn(['Clean', 'Dirty', 'Maintenance'])
    .withMessage('Operational status must be Clean, Dirty, or Maintenance.'),
  body('is_active').optional().isBoolean().withMessage('is_active must be a boolean.').toBoolean(),
];

const roomUpdateValidator = [
  body('room_number')
    .optional()
    .trim()
    .isLength({ min: 1, max: 10 })
    .withMessage('Room number must be between 1 and 10 characters.'),
  body('type_id').optional().isInt({ min: 1 }).withMessage('Invalid room category.').toInt(),
  body('floor').optional().isInt({ min: 0, max: 100 }).withMessage('Invalid floor number.').toInt(),
  body('operational_status')
    .optional()
    .isIn(['Clean', 'Dirty', 'Maintenance'])
    .withMessage('Operational status must be Clean, Dirty, or Maintenance.'),
  body('is_active').optional().isBoolean().withMessage('is_active must be a boolean.').toBoolean(),
];

const guestValidator = [
  body('full_name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Guest full name must be between 2 and 100 characters.'),
  body('phone')
    .trim()
    .matches(/^[+\d\s\-()]{7,20}$/)
    .withMessage('Please enter a valid phone number (7-20 digits).'),
  body('email')
    .optional({ nullable: true, values: 'falsy' })
    .trim()
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .isLength({ max: 150 }),
  body('address')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 255 })
    .withMessage('Address must be 255 characters or fewer.'),
];

const availabilityQueryValidator = [
  query('check_in').isISO8601({ strict: true }).withMessage('Valid check-in date (YYYY-MM-DD) is required.'),
  query('check_out').isISO8601({ strict: true }).withMessage('Valid check-out date (YYYY-MM-DD) is required.'),
  query('guest_count')
    .optional()
    .isInt({ min: 1, max: 12 })
    .withMessage('Guest count must be at least 1.')
    .toInt(),
  query('type_id').optional().isInt({ min: 1 }).toInt(),
  query('exclude_booking_id').optional().isInt({ min: 1 }).toInt(),
];

const bookingCreateValidator = [
  body('guest_id').isInt({ min: 1 }).withMessage('Please select a guest.').toInt(),
  body('room_id').isInt({ min: 1 }).withMessage('Please select a room.').toInt(),
  body('check_in').isISO8601({ strict: true }).withMessage('Valid check-in date (YYYY-MM-DD) is required.'),
  body('check_out').isISO8601({ strict: true }).withMessage('Valid check-out date (YYYY-MM-DD) is required.'),
  body('guest_count').isInt({ min: 1, max: 12 }).withMessage('Guest count must be at least 1.').toInt(),
  body('notes').optional({ nullable: true }).trim().isLength({ max: 255 }),
];

const bookingUpdateValidator = [
  body('room_id').optional().isInt({ min: 1 }).withMessage('Invalid room ID.').toInt(),
  body('check_in').optional().isISO8601({ strict: true }).withMessage('Invalid check-in date.'),
  body('check_out').optional().isISO8601({ strict: true }).withMessage('Invalid check-out date.'),
  body('guest_count').optional().isInt({ min: 1, max: 12 }).withMessage('Guest count must be at least 1.').toInt(),
  body('notes').optional({ nullable: true }).trim().isLength({ max: 255 }),
];

const paymentCreateValidator = [
  body('booking_id').isInt({ min: 1 }).withMessage('Please select a valid booking.').toInt(),
  body('amount')
    .isFloat({ gt: 0, max: 10000000 })
    .withMessage('Payment amount must be greater than zero.')
    .toFloat(),
  body('payment_method')
    .isIn(['Cash', 'Card', 'UPI', 'Bank Transfer'])
    .withMessage('Payment method must be Cash, Card, UPI, or Bank Transfer.'),
  body('reference_note')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 100 })
    .withMessage('Reference note must be 100 characters or fewer.'),
];

const userCreateValidator = [
  body('full_name').trim().isLength({ min: 2, max: 100 }).withMessage('Full name is required.'),
  body('email').trim().isEmail().withMessage('Valid email is required.').normalizeEmail(),
  body('password')
    .isString()
    .isLength({ min: 8, max: 100 })
    .withMessage('Password must be at least 8 characters long.'),
  body('role').isIn(['ADMIN', 'RECEPTIONIST']).withMessage('Role must be ADMIN or RECEPTIONIST.'),
];

const userUpdateValidator = [
  body('full_name').optional().trim().isLength({ min: 2, max: 100 }),
  body('role').optional().isIn(['ADMIN', 'RECEPTIONIST']),
  body('is_active').optional().isBoolean().toBoolean(),
  body('password').optional().isString().isLength({ min: 8, max: 100 }),
];

module.exports = {
  idParam,
  loginValidator,
  roomTypeValidator,
  roomCreateValidator,
  roomUpdateValidator,
  guestValidator,
  availabilityQueryValidator,
  bookingCreateValidator,
  bookingUpdateValidator,
  paymentCreateValidator,
  userCreateValidator,
  userUpdateValidator,
};
