const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const v = require('../validators/schemas');

const authController = require('../controllers/authController');
const roomController = require('../controllers/roomController');
const roomTypeController = require('../controllers/roomTypeController');
const guestController = require('../controllers/guestController');
const bookingController = require('../controllers/bookingController');
const paymentController = require('../controllers/paymentController');
const invoiceController = require('../controllers/invoiceController');
const dashboardController = require('../controllers/dashboardController');
const reportController = require('../controllers/reportController');
const userController = require('../controllers/userController');

const router = express.Router();

// --- Public Authentication ---
router.post('/auth/login', v.loginValidator, handleValidation, authController.login);

// --- Protected Routes ---
router.use(authenticate);

router.post('/auth/logout', authController.logout);
router.get('/auth/me', authController.me);

// --- Dashboard ---
router.get('/dashboard', dashboardController.getDashboard);

// --- Staff Management (ADMIN only) ---
router.get('/users', requireRole('ADMIN'), userController.listUsers);
router.post('/users', requireRole('ADMIN'), v.userCreateValidator, handleValidation, userController.createUser);
router.put('/users/:id', requireRole('ADMIN'), v.idParam(), v.userUpdateValidator, handleValidation, userController.updateUser);

// --- Room Categories ---
router.get('/room-types', roomTypeController.listRoomTypes);
router.post('/room-types', requireRole('ADMIN'), v.roomTypeValidator, handleValidation, roomTypeController.createRoomType);
router.put('/room-types/:id', requireRole('ADMIN'), v.idParam(), v.roomTypeValidator, handleValidation, roomTypeController.updateRoomType);
router.delete('/room-types/:id', requireRole('ADMIN'), v.idParam(), handleValidation, roomTypeController.deleteRoomType);

// --- Rooms ---
router.get('/rooms', roomController.listRooms);
router.post('/rooms', requireRole('ADMIN'), v.roomCreateValidator, handleValidation, roomController.createRoom);
router.get('/rooms/:id', v.idParam(), handleValidation, roomController.getRoom);
router.put('/rooms/:id', v.idParam(), v.roomUpdateValidator, handleValidation, roomController.updateRoom);
router.delete('/rooms/:id', requireRole('ADMIN'), v.idParam(), handleValidation, roomController.deleteRoom);

// --- Guests ---
router.get('/guests', guestController.listGuests);
router.post('/guests', v.guestValidator, handleValidation, guestController.createGuest);
router.get('/guests/:id', v.idParam(), handleValidation, guestController.getGuest);
router.put('/guests/:id', v.idParam(), v.guestValidator, handleValidation, guestController.updateGuest);
router.delete('/guests/:id', v.idParam(), handleValidation, guestController.deleteGuest);

// --- Reservations & Front Desk ---
router.get('/bookings/availability', v.availabilityQueryValidator, handleValidation, bookingController.getAvailability);
router.get('/bookings', bookingController.listBookings);
router.post('/bookings', v.bookingCreateValidator, handleValidation, bookingController.createBooking);
router.get('/bookings/:id', v.idParam(), handleValidation, bookingController.getBooking);
router.put('/bookings/:id', v.idParam(), v.bookingUpdateValidator, handleValidation, bookingController.updateBooking);
router.patch('/bookings/:id/cancel', v.idParam(), handleValidation, bookingController.cancelBooking);
router.post('/bookings/:id/check-in', v.idParam(), handleValidation, bookingController.checkInBooking);
router.post('/bookings/:id/check-out', v.idParam(), handleValidation, bookingController.checkOutBooking);
router.get('/bookings/:id/payments', v.idParam(), handleValidation, paymentController.listBookingPayments);

// --- Payments ---
router.get('/payments', paymentController.listPayments);
router.post('/payments', v.paymentCreateValidator, handleValidation, paymentController.createPayment);

// --- Invoices ---
router.get('/invoices', invoiceController.listInvoices);
router.get('/invoices/:id', v.idParam(), handleValidation, invoiceController.getInvoice);

// --- Reports & Analytics (ADMIN only for full analytics; revenue/occupancy/bookings) ---
router.get('/reports/revenue', requireRole('ADMIN'), reportController.getRevenueReport);
router.get('/reports/occupancy', requireRole('ADMIN'), reportController.getOccupancyReport);
router.get('/reports/bookings', requireRole('ADMIN'), reportController.getBookingsReport);

module.exports = router;
