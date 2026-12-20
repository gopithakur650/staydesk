const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mariadb = require('mariadb');
const config = require('../config/env');
const { toISODate, addDays } = require('../utils/date');

const WRITE_SQL_ONLY = process.argv.includes('--write-sql');

const ROOM_TYPES = [
  { type_name: 'Standard', capacity: 2, base_price: 2800.00, description: 'Compact king or twin room with workspace, rain shower, and Wi-Fi.' },
  { type_name: 'Deluxe', capacity: 3, base_price: 4200.00, description: 'Spacious corner room with city view, seating lounge, and minibar.' },
  { type_name: 'Executive', capacity: 3, base_price: 6200.00, description: 'High-floor business room with dedicated desk, club lounge access, and espresso bar.' },
  { type_name: 'Suite', capacity: 4, base_price: 9800.00, description: 'One-bedroom suite with living area, soaking tub, and private dining table.' },
];

const ROOMS = [
  // Floor 1: Standard (101-106), Deluxe (107-110)
  { room_number: '101', type_idx: 0, floor: 1, operational_status: 'Clean' },
  { room_number: '102', type_idx: 0, floor: 1, operational_status: 'Clean' },
  { room_number: '103', type_idx: 0, floor: 1, operational_status: 'Clean' },
  { room_number: '104', type_idx: 0, floor: 1, operational_status: 'Dirty' },
  { room_number: '105', type_idx: 0, floor: 1, operational_status: 'Clean' },
  { room_number: '106', type_idx: 0, floor: 1, operational_status: 'Clean' },
  { room_number: '107', type_idx: 1, floor: 1, operational_status: 'Clean' },
  { room_number: '108', type_idx: 1, floor: 1, operational_status: 'Clean' },
  { room_number: '109', type_idx: 1, floor: 1, operational_status: 'Maintenance' },
  { room_number: '110', type_idx: 1, floor: 1, operational_status: 'Clean' },
  // Floor 2: Standard (201-202), Deluxe (203-206), Executive (207-210)
  { room_number: '201', type_idx: 0, floor: 2, operational_status: 'Clean' },
  { room_number: '202', type_idx: 0, floor: 2, operational_status: 'Clean' },
  { room_number: '203', type_idx: 1, floor: 2, operational_status: 'Clean' },
  { room_number: '204', type_idx: 1, floor: 2, operational_status: 'Clean' },
  { room_number: '205', type_idx: 1, floor: 2, operational_status: 'Dirty' },
  { room_number: '206', type_idx: 1, floor: 2, operational_status: 'Clean' },
  { room_number: '207', type_idx: 2, floor: 2, operational_status: 'Clean' },
  { room_number: '208', type_idx: 2, floor: 2, operational_status: 'Clean' },
  { room_number: '209', type_idx: 2, floor: 2, operational_status: 'Clean' },
  { room_number: '210', type_idx: 2, floor: 2, operational_status: 'Clean' },
  // Floor 3: Executive (301-305), Suite (306-310)
  { room_number: '301', type_idx: 2, floor: 3, operational_status: 'Clean' },
  { room_number: '302', type_idx: 2, floor: 3, operational_status: 'Clean' },
  { room_number: '303', type_idx: 2, floor: 3, operational_status: 'Maintenance' },
  { room_number: '304', type_idx: 2, floor: 3, operational_status: 'Clean' },
  { room_number: '305', type_idx: 2, floor: 3, operational_status: 'Clean' },
  { room_number: '306', type_idx: 3, floor: 3, operational_status: 'Clean' },
  { room_number: '307', type_idx: 3, floor: 3, operational_status: 'Clean' },
  { room_number: '308', type_idx: 3, floor: 3, operational_status: 'Clean' },
  { room_number: '309', type_idx: 3, floor: 3, operational_status: 'Clean' },
  { room_number: '310', type_idx: 3, floor: 3, operational_status: 'Clean' },
];

const GUESTS = [
  ['Aarav Sharma', '+91 98201 11201', 'aarav.sharma@example.com', 'Indiranagar, Bengaluru, Karnataka'],
  ['Diya Nair', '+91 98450 22304', 'diya.nair@example.com', 'Panampilly Nagar, Kochi, Kerala'],
  ['Rohan Deshmukh', '+91 98231 33409', 'rohan.deshmukh@example.com', 'Kothrud, Pune, Maharashtra'],
  ['Ananya Iyer', '+91 94441 55602', 'ananya.iyer@example.com', 'Adyar, Chennai, Tamil Nadu'],
  ['Vikram Malhotra', '+91 98111 66708', 'vikram.malhotra@example.com', 'Vasant Vihar, New Delhi'],
  ['Priya Reddy', '+91 98490 77815', 'priya.reddy@example.com', 'Banjara Hills, Hyderabad, Telangana'],
  ['Kabir Verma', '+91 98765 88921', 'kabir.verma@example.com', 'Sector 17, Chandigarh'],
  ['Neha Joshi', '+91 98250 99034', 'neha.joshi@example.com', 'Navrangpura, Ahmedabad, Gujarat'],
  ['Siddharth Rao', '+91 99001 12345', 'siddharth.rao@example.com', 'Jayanagar, Bengaluru, Karnataka'],
  ['Kavya Menon', '+91 98470 23456', 'kavya.menon@example.com', 'Kowdiar, Thiruvananthapuram, Kerala'],
  ['Arjun Patel', '+91 98240 34567', 'arjun.patel@example.com', 'Alkapuri, Vadodara, Gujarat'],
  ['Sneha Kapoor', '+91 98102 45678', 'sneha.kapoor@example.com', 'DLF Phase 4, Gurugram, Haryana'],
  ['Aditya Kulkarni', '+91 98220 56789', 'aditya.kulkarni@example.com', 'Shivajinagar, Pune, Maharashtra'],
  ['Ishita Chatterjee', '+91 98301 67890', 'ishita.chatterjee@example.com', 'Salt Lake, Kolkata, West Bengal'],
  ['Devansh Mehta', '+91 98204 78901', 'devansh.mehta@example.com', 'Bandra West, Mumbai, Maharashtra'],
  ['Tanvi Gupta', '+91 98180 89012', 'tanvi.gupta@example.com', 'Noida Sector 62, Uttar Pradesh'],
  ['Rahul Bhat', '+91 98451 90123', 'rahul.bhat@example.com', 'Malleshwaram, Bengaluru, Karnataka'],
  ['Pooja Hegde', '+91 98440 01234', 'pooja.hegde@example.com', 'Kadri, Mangaluru, Karnataka'],
  ['Nikhil Bansal', '+91 98290 13579', 'nikhil.bansal@example.com', 'Malviya Nagar, Jaipur, Rajasthan'],
  ['Riya Sen', '+91 98310 24680', 'riya.sen@example.com', 'Ballygunge, Kolkata, West Bengal'],
  ['Karthik Sundaram', '+91 98401 35791', 'karthik.sundaram@example.com', 'T. Nagar, Chennai, Tamil Nadu'],
  ['Shruti Tiwari', '+91 94150 46802', 'shruti.tiwari@example.com', 'Gomti Nagar, Lucknow, Uttar Pradesh'],
  ['Manish Agarwal', '+91 98260 57913', 'manish.agarwal@example.com', 'Vijay Nagar, Indore, Madhya Pradesh'],
  ['Aditi Saxena', '+91 98115 68024', 'aditi.saxena@example.com', 'Saket, New Delhi'],
  ['Varun Krishnan', '+91 98950 79135', 'varun.krishnan@example.com', 'Race Course, Coimbatore, Tamil Nadu'],
];

const PAYMENT_METHODS = ['UPI', 'Card', 'Bank Transfer', 'Cash'];

// Carefully designed non-overlapping bookings relative to today (offset in days)
// [guest_idx (0-24), room_idx (0-29), in_offset, out_offset, guest_count, status, pay_mode]
// pay_mode: 'full' | 'partial' | 'none' | 'split'
const BOOKING_SPECS = [
  // Historical Checked Out stays (spread across past ~120 days)
  [0, 0, -112, -109, 2, 'Checked Out', 'full'],
  [1, 6, -105, -102, 2, 'Checked Out', 'split'],
  [2, 16, -98, -94, 2, 'Checked Out', 'full'],
  [3, 25, -92, -89, 3, 'Checked Out', 'full'],
  [4, 1, -86, -83, 1, 'Checked Out', 'full'],
  [5, 7, -80, -76, 2, 'Checked Out', 'split'],
  [6, 17, -75, -72, 2, 'Checked Out', 'full'],
  [7, 26, -70, -67, 4, 'Checked Out', 'full'],
  [8, 2, -65, -62, 2, 'Checked Out', 'full'],
  [9, 12, -60, -56, 2, 'Checked Out', 'split'],
  [10, 18, -55, -52, 1, 'Checked Out', 'full'],
  [11, 27, -50, -46, 3, 'Checked Out', 'full'],
  [0, 10, -46, -43, 2, 'Checked Out', 'full'],
  [12, 13, -43, -40, 2, 'Checked Out', 'full'],
  [13, 20, -40, -37, 2, 'Checked Out', 'split'],
  [14, 28, -37, -34, 4, 'Checked Out', 'full'],
  [15, 4, -33, -30, 1, 'Checked Out', 'full'],
  [16, 15, -30, -27, 2, 'Checked Out', 'full'],
  [1, 21, -27, -23, 2, 'Checked Out', 'split'],
  [17, 29, -24, -21, 3, 'Checked Out', 'full'],
  [18, 5, -21, -18, 2, 'Checked Out', 'full'],
  [19, 11, -18, -15, 1, 'Checked Out', 'full'],
  [20, 19, -15, -12, 2, 'Checked Out', 'full'],
  [2, 23, -12, -9, 2, 'Checked Out', 'partial'],
  [21, 25, -10, -7, 3, 'Checked Out', 'full'],
  [22, 6, -9, -6, 2, 'Checked Out', 'full'],
  [23, 16, -7, -4, 2, 'Checked Out', 'full'],
  [24, 0, -5, -2, 2, 'Checked Out', 'partial'],
  [3, 12, -4, -1, 2, 'Checked Out', 'full'],
  [4, 3, -3, -1, 1, 'Checked Out', 'full'], // Room 104 is Dirty after checkout
  [5, 14, -4, -1, 2, 'Checked Out', 'full'], // Room 205 is Dirty after checkout

  // Cancelled bookings (do not block room availability)
  [6, 1, -35, -32, 2, 'Cancelled', 'none'],
  [7, 17, -14, -11, 2, 'Cancelled', 'none'],
  [8, 26, 4, 7, 3, 'Cancelled', 'none'],
  [9, 13, 10, 13, 2, 'Cancelled', 'none'],

  // Currently Checked In (in-house right now!)
  [0, 1, -2, 0, 2, 'Checked In', 'partial'],    // Today's departure
  [1, 7, -3, 0, 2, 'Checked In', 'full'],       // Today's departure
  [2, 18, -2, 1, 2, 'Checked In', 'partial'],
  [10, 26, -1, 2, 4, 'Checked In', 'partial'],
  [11, 10, -2, 2, 2, 'Checked In', 'full'],
  [12, 20, -1, 3, 2, 'Checked In', 'partial'],
  [13, 27, -2, 0, 3, 'Checked In', 'partial'],  // Today's departure
  [14, 13, -1, 1, 2, 'Checked In', 'none'],

  // Today's Arrivals (check_in = 0, Reserved)
  [15, 0, 0, 3, 2, 'Reserved', 'partial'],
  [16, 6, 0, 2, 2, 'Reserved', 'none'],
  [17, 16, 0, 4, 2, 'Reserved', 'partial'],
  [18, 25, 0, 3, 4, 'Reserved', 'partial'],

  // Upcoming Reservations (future check-ins, non-overlapping)
  [19, 2, 1, 4, 2, 'Reserved', 'none'],
  [20, 12, 2, 5, 2, 'Reserved', 'partial'],
  [21, 17, 2, 6, 2, 'Reserved', 'none'],
  [22, 28, 3, 6, 3, 'Reserved', 'partial'],
  [23, 5, 4, 7, 1, 'Reserved', 'none'],
  [24, 15, 5, 8, 2, 'Reserved', 'partial'],
  [3, 19, 6, 10, 2, 'Reserved', 'none'],
  [4, 29, 7, 11, 4, 'Reserved', 'partial'],
  [5, 11, 8, 12, 2, 'Reserved', 'none'],
];

function escapeSql(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function generateSqlScript(adminHash, receptionHash) {
  const lines = [
    '-- ============================================================================',
    '-- StayDesk Hotel Management System - Sample Seed Data',
    '-- Relative dates use CURDATE() so dashboard metrics stay current on import.',
    '-- Demo credentials (development only):',
    '--   Admin:        admin@staydesk.local     / Admin@1234',
    '--   Receptionist: reception@staydesk.local / Desk@1234',
    '-- ============================================================================',
    '',
    'SET NAMES utf8mb4;',
    '',
    '-- Staff Accounts (bcrypt hashed)',
    `INSERT INTO users (user_id, full_name, email, password_hash, role, is_active) VALUES`,
    `  (1, 'Rajesh Nair', 'admin@staydesk.local', ${escapeSql(adminHash)}, 'ADMIN', TRUE),`,
    `  (2, 'Kavitha Rao', 'reception@staydesk.local', ${escapeSql(receptionHash)}, 'RECEPTIONIST', TRUE);`,
    '',
    '-- Room Categories',
    'INSERT INTO room_types (type_id, type_name, capacity, base_price, description) VALUES',
    ...ROOM_TYPES.map((rt, i) => {
      const sep = i === ROOM_TYPES.length - 1 ? ';' : ',';
      return `  (${i + 1}, ${escapeSql(rt.type_name)}, ${rt.capacity}, ${rt.base_price.toFixed(2)}, ${escapeSql(rt.description)})${sep}`;
    }),
    '',
    '-- Hotel Rooms (30 rooms across 3 floors)',
    'INSERT INTO rooms (room_id, room_number, type_id, floor, operational_status, is_active) VALUES',
    ...ROOMS.map((r, i) => {
      const sep = i === ROOMS.length - 1 ? ';' : ',';
      return `  (${i + 1}, ${escapeSql(r.room_number)}, ${r.type_idx + 1}, ${r.floor}, ${escapeSql(r.operational_status)}, TRUE)${sep}`;
    }),
    '',
    '-- Fictional Guests (25 records)',
    'INSERT INTO guests (guest_id, full_name, phone, email, address) VALUES',
    ...GUESTS.map((g, i) => {
      const sep = i === GUESTS.length - 1 ? ';' : ',';
      return `  (${i + 1}, ${escapeSql(g[0])}, ${escapeSql(g[1])}, ${escapeSql(g[2])}, ${escapeSql(g[3])})${sep}`;
    }),
    '',
    '-- Bookings (56 non-overlapping historical, active, and upcoming reservations)',
    'INSERT INTO bookings (booking_id, guest_id, room_id, created_by, check_in, check_out, guest_count, nightly_rate, booking_status, actual_check_in, actual_check_out, created_at) VALUES',
  ];

  const paymentLines = [];
  const invoiceLines = [];
  let paymentId = 1;
  let invoiceId = 1;

  BOOKING_SPECS.forEach((spec, idx) => {
    const bookingId = idx + 1;
    const [guestIdx, roomIdx, inOff, outOff, guestCount, status, payMode] = spec;
    const room = ROOMS[roomIdx];
    const rate = ROOM_TYPES[room.type_idx].base_price;
    const nights = outOff - inOff;
    const total = Number((nights * rate).toFixed(2));
    const createdBy = idx % 3 === 0 ? 1 : 2;
    const createdOff = Math.min(inOff - 2, -1);

    const checkInSql = `DATE_ADD(CURDATE(), INTERVAL ${inOff} DAY)`;
    const checkOutSql = `DATE_ADD(CURDATE(), INTERVAL ${outOff} DAY)`;
    const actualInSql = (status === 'Checked In' || status === 'Checked Out')
      ? `TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${inOff} DAY), '14:15:00')`
      : 'NULL';
    const actualOutSql = status === 'Checked Out'
      ? `TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${outOff} DAY), '10:45:00')`
      : 'NULL';
    const createdAtSql = `TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${createdOff} DAY), '11:30:00')`;
    const sep = idx === BOOKING_SPECS.length - 1 ? ';' : ',';

    lines.push(
      `  (${bookingId}, ${guestIdx + 1}, ${roomIdx + 1}, ${createdBy}, ${checkInSql}, ${checkOutSql}, ${guestCount}, ${rate.toFixed(2)}, ${escapeSql(status)}, ${actualInSql}, ${actualOutSql}, ${createdAtSql})${sep}`
    );

    const methodA = PAYMENT_METHODS[idx % PAYMENT_METHODS.length];
    const methodB = PAYMENT_METHODS[(idx + 1) % PAYMENT_METHODS.length];
    const payDateOff = status === 'Checked Out' ? outOff : Math.min(inOff, 0);

    if (payMode === 'full') {
      paymentLines.push(
        `  (${paymentId++}, ${bookingId}, ${createdBy}, ${total.toFixed(2)}, ${escapeSql(methodA)}, ${escapeSql(`REF-${bookingId}-F`)}, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${payDateOff} DAY), '10:15:00'))`
      );
    } else if (payMode === 'split') {
      const part1 = Number((total * 0.4).toFixed(2));
      const part2 = Number((total - part1).toFixed(2));
      paymentLines.push(
        `  (${paymentId++}, ${bookingId}, ${createdBy}, ${part1.toFixed(2)}, ${escapeSql(methodA)}, ${escapeSql(`ADV-${bookingId}-1`)}, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${inOff} DAY), '14:30:00'))`
      );
      paymentLines.push(
        `  (${paymentId++}, ${bookingId}, ${createdBy}, ${part2.toFixed(2)}, ${escapeSql(methodB)}, ${escapeSql(`BAL-${bookingId}-2`)}, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${payDateOff} DAY), '10:20:00'))`
      );
    } else if (payMode === 'partial') {
      const part1 = Number((total * 0.5).toFixed(2));
      paymentLines.push(
        `  (${paymentId++}, ${bookingId}, ${createdBy}, ${part1.toFixed(2)}, ${escapeSql(methodA)}, ${escapeSql(`ADV-${bookingId}-1`)}, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${Math.min(inOff, 0)} DAY), '15:00:00'))`
      );
    }

    if (status === 'Checked Out') {
      const invNum = `INV-SEED-${String(bookingId).padStart(5, '0')}`;
      invoiceLines.push(
        `  (${invoiceId++}, ${bookingId}, ${escapeSql(invNum)}, ${total.toFixed(2)}, ${createdBy}, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL ${outOff} DAY), '10:45:00'))`
      );
    }
  });

  lines.push('');
  lines.push('-- Payments');
  lines.push('INSERT INTO payments (payment_id, booking_id, recorded_by, amount, payment_method, reference_note, payment_date) VALUES');
  paymentLines.forEach((p, i) => {
    lines.push(`${p}${i === paymentLines.length - 1 ? ';' : ','}`);
  });

  lines.push('');
  lines.push('-- Invoices (strictly for Checked Out bookings)');
  lines.push('INSERT INTO invoices (invoice_id, booking_id, invoice_number, finalized_amount, generated_by, generated_at) VALUES');
  invoiceLines.forEach((inv, i) => {
    lines.push(`${inv}${i === invoiceLines.length - 1 ? ';' : ','}`);
  });

  return `${lines.join('\n')}\n`;
}

async function seedDatabase(targetDbName) {
  const conn = await mariadb.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: targetDbName,
    timezone: '+05:30',
  });

  try {
    const existingUsers = await conn.query('SELECT COUNT(*) AS cnt FROM users');
    if (Number(existingUsers[0].cnt) > 0) {
      console.log(`[Seed] Database "${targetDbName}" already contains data. Skipping seed to preserve existing records.`);
      return;
    }

    const adminHash = await bcrypt.hash('Admin@1234', 10);
    const receptionHash = await bcrypt.hash('Desk@1234', 10);
    const today = toISODate();

    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, 'ADMIN', TRUE), (?, ?, ?, 'RECEPTIONIST', TRUE)`,
      ['Rajesh Nair', 'admin@staydesk.local', adminHash, 'Kavitha Rao', 'reception@staydesk.local', receptionHash]
    );
    const userRows = await conn.query('SELECT user_id, email FROM users');
    const adminId = userRows.find((u) => u.email === 'admin@staydesk.local').user_id;
    const deskId = userRows.find((u) => u.email === 'reception@staydesk.local').user_id;

    const typeIds = [];
    for (const rt of ROOM_TYPES) {
      const res = await conn.query(
        'INSERT INTO room_types (type_name, capacity, base_price, description) VALUES (?, ?, ?, ?)',
        [rt.type_name, rt.capacity, rt.base_price, rt.description]
      );
      typeIds.push(Number(res.insertId));
    }

    const roomIds = [];
    for (const room of ROOMS) {
      const res = await conn.query(
        'INSERT INTO rooms (room_number, type_id, floor, operational_status, is_active) VALUES (?, ?, ?, ?, TRUE)',
        [room.room_number, typeIds[room.type_idx], room.floor, room.operational_status]
      );
      roomIds.push(Number(res.insertId));
    }

    const guestIds = [];
    for (const g of GUESTS) {
      const res = await conn.query(
        'INSERT INTO guests (full_name, phone, email, address) VALUES (?, ?, ?, ?)',
        g
      );
      guestIds.push(Number(res.insertId));
    }

    for (let idx = 0; idx < BOOKING_SPECS.length; idx++) {
      const [guestIdx, roomIdx, inOff, outOff, guestCount, status, payMode] = BOOKING_SPECS[idx];
      const room = ROOMS[roomIdx];
      const rate = ROOM_TYPES[room.type_idx].base_price;
      const checkIn = addDays(today, inOff);
      const checkOut = addDays(today, outOff);
      const nights = outOff - inOff;
      const total = Number((nights * rate).toFixed(2));
      const creatorId = idx % 3 === 0 ? adminId : deskId;
      const actualIn = (status === 'Checked In' || status === 'Checked Out') ? `${checkIn} 14:15:00` : null;
      const actualOut = status === 'Checked Out' ? `${checkOut} 10:45:00` : null;
      const createdAt = `${addDays(today, Math.min(inOff - 2, -1))} 11:30:00`;

      const bRes = await conn.query(
        `INSERT INTO bookings
         (guest_id, room_id, created_by, check_in, check_out, guest_count, nightly_rate, booking_status, actual_check_in, actual_check_out, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [guestIds[guestIdx], roomIds[roomIdx], creatorId, checkIn, checkOut, guestCount, rate, status, actualIn, actualOut, createdAt]
      );
      const bookingId = Number(bRes.insertId);
      const methodA = PAYMENT_METHODS[idx % PAYMENT_METHODS.length];
      const methodB = PAYMENT_METHODS[(idx + 1) % PAYMENT_METHODS.length];
      const payDate = `${addDays(today, status === 'Checked Out' ? outOff : Math.min(inOff, 0))} 10:15:00`;

      if (payMode === 'full') {
        await conn.query(
          `INSERT INTO payments (booking_id, recorded_by, amount, payment_method, reference_note, payment_date)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [bookingId, creatorId, total, methodA, `REF-${bookingId}-F`, payDate]
        );
      } else if (payMode === 'split') {
        const part1 = Number((total * 0.4).toFixed(2));
        const part2 = Number((total - part1).toFixed(2));
        await conn.query(
          `INSERT INTO payments (booking_id, recorded_by, amount, payment_method, reference_note, payment_date)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [bookingId, creatorId, part1, methodA, `ADV-${bookingId}-1`, `${checkIn} 14:30:00`]
        );
        await conn.query(
          `INSERT INTO payments (booking_id, recorded_by, amount, payment_method, reference_note, payment_date)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [bookingId, creatorId, part2, methodB, `BAL-${bookingId}-2`, payDate]
        );
      } else if (payMode === 'partial') {
        const part1 = Number((total * 0.5).toFixed(2));
        await conn.query(
          `INSERT INTO payments (booking_id, recorded_by, amount, payment_method, reference_note, payment_date)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [bookingId, creatorId, part1, methodA, `ADV-${bookingId}-1`, `${addDays(today, Math.min(inOff, 0))} 15:00:00`]
        );
      }

      if (status === 'Checked Out') {
        await conn.query(
          `INSERT INTO invoices (booking_id, invoice_number, finalized_amount, generated_by, generated_at)
           VALUES (?, ?, ?, ?, ?)`,
          [bookingId, `INV-${checkOut.slice(0, 7).replace('-', '')}-${String(bookingId).padStart(5, '0')}`, total, creatorId, `${checkOut} 10:45:00`]
        );
      }
    }

    await conn.commit();
    console.log(`[Seed] Successfully seeded "${targetDbName}" with 2 staff users, 4 room types, 30 rooms, 25 guests, and ${BOOKING_SPECS.length} bookings.`);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    await conn.end();
  }
}

async function main() {
  if (WRITE_SQL_ONLY) {
    const adminHash = await bcrypt.hash('Admin@1234', 10);
    const receptionHash = await bcrypt.hash('Desk@1234', 10);
    const sql = generateSqlScript(adminHash, receptionHash);
    const outPath = path.resolve(__dirname, '../../../database/seed.sql');
    fs.writeFileSync(outPath, sql, 'utf8');
    console.log(`[Seed] Wrote ${outPath}`);
    return;
  }

  await seedDatabase(config.db.database);
}

main().catch((err) => {
  console.error('[Seed] Failed:', err.message);
  process.exit(1);
});

module.exports = { seedDatabase };
