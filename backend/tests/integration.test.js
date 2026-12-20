const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const mariadb = require('mariadb');

// Force tests to use the isolated TEST_DB_NAME before loading app/db modules
const rootEnvPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(rootEnvPath)) {
  require('dotenv').config({ path: rootEnvPath });
}
const TEST_DB = process.env.TEST_DB_NAME || 'staydesk_test';
process.env.DB_NAME = TEST_DB;
process.env.NODE_ENV = 'test';
process.env.REQUIRE_FULL_PAYMENT_AT_CHECKOUT = 'false';

const config = require('../src/config/env');
const { createApp } = require('../src/app');
const { closePool } = require('../src/config/db');
const { toISODate, addDays } = require('../src/utils/date');

let server;
let baseUrl;
let adminToken;
let deskToken;
let setupConn;

const today = toISODate();

function stripDelimiterBlocks(sql) {
  // Split SQL scripts that contain DELIMITER $$ blocks into executable individual statements
  const statements = [];
  let delimiter = ';';
  let buffer = '';

  const lines = sql.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^DELIMITER\s+(\S+)$/i.test(trimmed)) {
      delimiter = trimmed.split(/\s+/)[1];
      continue;
    }
    if (trimmed.startsWith('--') && !buffer.trim()) {
      continue;
    }
    buffer += rawLine + '\n';
    if (buffer.trimEnd().endsWith(delimiter)) {
      const idx = buffer.lastIndexOf(delimiter);
      const stmt = buffer.slice(0, idx).trim();
      buffer = '';
      if (stmt) statements.push(stmt);
    }
  }
  if (buffer.trim()) statements.push(buffer.trim());
  return statements;
}

async function execSqlFile(conn, filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const statements = stripDelimiterBlocks(content);
  for (const stmt of statements) {
    await conn.query(stmt);
  }
}

async function api(method, endpoint, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json };
}

describe('StayDesk Integration Tests (isolated staydesk_test database)', () => {
  before(async () => {
    assert.ok(TEST_DB.endsWith('_test'), 'Safety guard: test database name must end with _test');

    setupConn = await mariadb.createConnection({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: TEST_DB,
      multipleStatements: false,
      timezone: '+05:30',
    });

    // Cleanly drop tables/views/routines ONLY inside staydesk_test
    await setupConn.query('SET FOREIGN_KEY_CHECKS = 0');
    const views = await setupConn.query(
      'SELECT table_name FROM information_schema.views WHERE table_schema = ?',
      [TEST_DB]
    );
    for (const v of views) {
      await setupConn.query(`DROP VIEW IF EXISTS \`${v.table_name}\``);
    }
    const tables = await setupConn.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'",
      [TEST_DB]
    );
    for (const t of tables) {
      await setupConn.query(`DROP TABLE IF EXISTS \`${t.table_name}\``);
    }
    await setupConn.query('SET FOREIGN_KEY_CHECKS = 1');

    const dbDir = path.resolve(__dirname, '../../database');
    await execSqlFile(setupConn, path.join(dbDir, 'schema.sql'));
    await execSqlFile(setupConn, path.join(dbDir, 'views.sql'));
    await execSqlFile(setupConn, path.join(dbDir, 'triggers.sql'));
    await execSqlFile(setupConn, path.join(dbDir, 'procedures.sql'));

    // Seed minimum auth users for login test
    const adminHash = await bcrypt.hash('Admin@1234', 10);
    const deskHash = await bcrypt.hash('Desk@1234', 10);
    await setupConn.query(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES ('Test Admin', 'admin@staydesk.local', ?, 'ADMIN', TRUE),
              ('Test Desk', 'reception@staydesk.local', ?, 'RECEPTIONIST', TRUE)`,
      [adminHash, deskHash]
    );

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await closePool();
    if (setupConn) await setupConn.end();
  });

  it('01. Health endpoint confirms MariaDB connectivity', async () => {
    const res = await api('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.database.connected, true);
    assert.equal(res.body.database.database, TEST_DB);
  });

  it('02. Rejects unauthorized access to protected routes', async () => {
    const res = await api('GET', '/rooms');
    assert.equal(res.status, 401);
  });

  it('03. Rejects wrong password', async () => {
    const res = await api('POST', '/auth/login', {
      email: 'admin@staydesk.local',
      password: 'WrongPassword!',
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('04. Successful login for ADMIN and RECEPTIONIST', async () => {
    const adminRes = await api('POST', '/auth/login', {
      email: 'admin@staydesk.local',
      password: 'Admin@1234',
    });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.data.user.role, 'ADMIN');
    adminToken = adminRes.body.data.token;

    const deskRes = await api('POST', '/auth/login', {
      email: 'reception@staydesk.local',
      password: 'Desk@1234',
    });
    assert.equal(deskRes.status, 200);
    assert.equal(deskRes.body.data.user.role, 'RECEPTIONIST');
    deskToken = deskRes.body.data.token;
  });

  it('05. Dashboard handles empty hotel with zero rooms safely', async () => {
    const res = await api('GET', '/dashboard', null, adminToken);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.summary.total_rooms, 0);
    assert.equal(res.body.data.summary.occupancy_percentage, 0);
    assert.equal(res.body.data.summary.month_revenue, 0);
  });

  it('06. Enforces backend RBAC (RECEPTIONIST cannot create room categories or view reports)', async () => {
    const catRes = await api('POST', '/room-types', {
      type_name: 'Forbidden',
      capacity: 2,
      base_price: 2000,
    }, deskToken);
    assert.equal(catRes.status, 403);

    const repRes = await api('GET', '/reports/revenue', null, deskToken);
    assert.equal(repRes.status, 403);
  });

  let standardTypeId;
  let suiteTypeId;
  let room101Id;
  let room102Id;
  let maintenanceRoomId;
  let unusedRoomId;

  it('07. Admin creates room categories and rooms', async () => {
    const t1 = await api('POST', '/room-types', {
      type_name: 'Standard',
      capacity: 2,
      base_price: 3000,
      description: 'Standard king room',
    }, adminToken);
    assert.equal(t1.status, 201);
    standardTypeId = t1.body.data.type_id;

    const t2 = await api('POST', '/room-types', {
      type_name: 'Suite',
      capacity: 4,
      base_price: 9000,
      description: 'Luxury suite',
    }, adminToken);
    assert.equal(t2.status, 201);
    suiteTypeId = t2.body.data.type_id;

    const r1 = await api('POST', '/rooms', { room_number: '101', type_id: standardTypeId, floor: 1 }, adminToken);
    assert.equal(r1.status, 201);
    room101Id = r1.body.data.room_id;

    const r2 = await api('POST', '/rooms', { room_number: '102', type_id: standardTypeId, floor: 1 }, adminToken);
    assert.equal(r2.status, 201);
    room102Id = r2.body.data.room_id;

    const r3 = await api('POST', '/rooms', { room_number: '103', type_id: suiteTypeId, floor: 1, operational_status: 'Maintenance' }, adminToken);
    assert.equal(r3.status, 201);
    maintenanceRoomId = r3.body.data.room_id;

    const r4 = await api('POST', '/rooms', { room_number: '104', type_id: standardTypeId, floor: 1 }, adminToken);
    assert.equal(r4.status, 201);
    unusedRoomId = r4.body.data.room_id;
  });

  it('08. Rejects duplicate room number', async () => {
    const res = await api('POST', '/rooms', { room_number: '101', type_id: standardTypeId, floor: 1 }, adminToken);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'DUPLICATE_ROOM_NUMBER');
  });

  it('09. Allows deleting an unused room', async () => {
    const res = await api('DELETE', `/rooms/${unusedRoomId}`, null, adminToken);
    assert.equal(res.status, 200);
  });

  let guestAId;
  let guestBId;

  it('10. Registers guests, rejects invalid required fields, and supports search', async () => {
    const bad = await api('POST', '/guests', { full_name: '', phone: '12' }, deskToken);
    assert.equal(bad.status, 400);

    const g1 = await api('POST', '/guests', {
      full_name: 'Aarav Test',
      phone: '+91 98000 11111',
      email: 'aarav.test@example.com',
      address: 'Bengaluru',
    }, deskToken);
    assert.equal(g1.status, 201);
    guestAId = g1.body.data.guest_id;

    const g2 = await api('POST', '/guests', {
      full_name: 'Diya Test',
      phone: '+91 98000 22222',
      email: 'diya.test@example.com',
      address: 'Mumbai',
    }, deskToken);
    assert.equal(g2.status, 201);
    guestBId = g2.body.data.guest_id;

    const searchRes = await api('GET', '/guests?search=Diya', null, deskToken);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.length, 1);
    assert.equal(searchRes.body.data[0].guest_id, guestBId);
  });

  let booking1Id;
  let booking2Id;
  let bookingCancelId;

  it('11. Creates a valid reservation (today to today+3)', async () => {
    const res = await api('POST', '/bookings', {
      guest_id: guestAId,
      room_id: room101Id,
      check_in: today,
      check_out: addDays(today, 3),
      guest_count: 2,
    }, deskToken);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.total_charge, 9000);
    assert.equal(res.body.data.booking_status, 'Reserved');
    booking1Id = res.body.data.booking_id;
  });

  it('12. Rejects overlapping reservation on same room', async () => {
    const res = await api('POST', '/bookings', {
      guest_id: guestBId,
      room_id: room101Id,
      check_in: addDays(today, 1),
      check_out: addDays(today, 4),
      guest_count: 1,
    }, deskToken);
    assert.equal(res.status, 409);
  });

  it('13. Allows consecutive non-overlapping reservation (check_out == next check_in)', async () => {
    const res = await api('POST', '/bookings', {
      guest_id: guestBId,
      room_id: room101Id,
      check_in: addDays(today, 3),
      check_out: addDays(today, 5),
      guest_count: 2,
    }, deskToken);
    assert.equal(res.status, 201);
    booking2Id = res.body.data.booking_id;
  });

  it('14. Prevents double-booking under two simultaneous concurrent requests', async () => {
    const payload = {
      room_id: room102Id,
      check_in: addDays(today, 10),
      check_out: addDays(today, 13),
      guest_count: 2,
    };
    const [r1, r2] = await Promise.all([
      api('POST', '/bookings', { ...payload, guest_id: guestAId }, deskToken),
      api('POST', '/bookings', { ...payload, guest_id: guestBId }, deskToken),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);
    bookingCancelId = r1.status === 201 ? r1.body.data.booking_id : r2.body.data.booking_id;
  });

  it('15. Rejects invalid date range, capacity exceeded, and maintenance room', async () => {
    const badDates = await api('POST', '/bookings', {
      guest_id: guestAId,
      room_id: room102Id,
      check_in: addDays(today, 5),
      check_out: addDays(today, 5),
      guest_count: 1,
    }, deskToken);
    assert.equal(badDates.status, 400);

    const badCap = await api('POST', '/bookings', {
      guest_id: guestAId,
      room_id: room102Id,
      check_in: addDays(today, 20),
      check_out: addDays(today, 22),
      guest_count: 4,
    }, deskToken);
    assert.equal(badCap.status, 409);

    const badMaint = await api('POST', '/bookings', {
      guest_id: guestAId,
      room_id: maintenanceRoomId,
      check_in: addDays(today, 20),
      check_out: addDays(today, 22),
      guest_count: 2,
    }, deskToken);
    assert.equal(badMaint.status, 409);
  });

  it('16. Modifies a Reserved booking and cancels another booking cleanly', async () => {
    const mod = await api('PUT', `/bookings/${bookingCancelId}`, {
      check_in: addDays(today, 11),
      check_out: addDays(today, 14),
    }, deskToken);
    assert.equal(mod.status, 200);
    assert.equal(mod.body.data.nights, 3);

    const cancel = await api('PATCH', `/bookings/${bookingCancelId}/cancel`, null, deskToken);
    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.data.booking_status, 'Cancelled');
  });

  it('17. Rejects payment against a cancelled reservation', async () => {
    const res = await api('POST', '/payments', {
      booking_id: bookingCancelId,
      amount: 1000,
      payment_method: 'UPI',
    }, deskToken);
    assert.equal(res.status, 409);
  });

  it('18. Rejects invalid checkout status before check-in', async () => {
    const res = await api('POST', `/bookings/${booking1Id}/check-out`, null, deskToken);
    assert.equal(res.status, 409);
  });

  it('19. Performs valid check-in and rejects duplicate/invalid check-in', async () => {
    const ci = await api('POST', `/bookings/${booking1Id}/check-in`, null, deskToken);
    assert.equal(ci.status, 200);
    assert.equal(ci.body.data.booking_status, 'Checked In');

    const dup = await api('POST', `/bookings/${booking1Id}/check-in`, null, deskToken);
    assert.equal(dup.status, 409);

    const early = await api('POST', `/bookings/${booking2Id}/check-in`, null, deskToken);
    assert.equal(early.status, 409);
  });

  it('20. Handles partial payment, rejects negative payment and overpayment', async () => {
    const neg = await api('POST', '/payments', {
      booking_id: booking1Id,
      amount: -500,
      payment_method: 'Cash',
    }, deskToken);
    assert.equal(neg.status, 400);

    const partial = await api('POST', '/payments', {
      booking_id: booking1Id,
      amount: 4000,
      payment_method: 'UPI',
      reference_note: 'ADV-1',
    }, deskToken);
    assert.equal(partial.status, 201);
    assert.equal(partial.body.data.summary.balance_due, 5000);
    assert.equal(partial.body.data.summary.payment_status, 'Partial');

    const over = await api('POST', '/payments', {
      booking_id: booking1Id,
      amount: 6000,
      payment_method: 'Card',
    }, deskToken);
    assert.equal(over.status, 409);
    assert.equal(over.body.error.code, 'OVERPAYMENT');
  });

  it('21. Atomic checkout generates invoice, marks room Dirty, prevents duplicate invoice', async () => {
    const co = await api('POST', `/bookings/${booking1Id}/check-out`, null, deskToken);
    assert.equal(co.status, 200);
    assert.equal(co.body.data.booking.booking_status, 'Checked Out');
    assert.equal(co.body.data.invoice.finalized_amount, 9000);
    assert.ok(co.body.data.invoice.invoice_number.startsWith('INV-'));

    const roomCheck = await api('GET', `/rooms/${room101Id}`, null, deskToken);
    assert.equal(roomCheck.body.data.operational_status, 'Dirty');

    const dupCo = await api('POST', `/bookings/${booking1Id}/check-out`, null, deskToken);
    assert.equal(dupCo.status, 409);

    // Direct DB duplicate invoice check (UNIQUE constraint)
    await assert.rejects(
      () =>
        setupConn.query(
          "INSERT INTO invoices (booking_id, invoice_number, finalized_amount, generated_by) VALUES (?, 'INV-DUP-01', 9000, 1)",
          [booking1Id]
        )
    );
  });

  it('22. Audit trigger recorded INSERT and UPDATE status transitions automatically', async () => {
    const detail = await api('GET', `/bookings/${booking1Id}`, null, deskToken);
    assert.equal(detail.status, 200);
    assert.ok(detail.body.data.audit_log.length >= 3); // INSERT -> Checked In -> Checked Out
  });

  it('23. Prevents deleting rooms and guests with booking history', async () => {
    const delRoom = await api('DELETE', `/rooms/${room101Id}`, null, adminToken);
    assert.equal(delRoom.status, 409);

    const delGuest = await api('DELETE', `/guests/${guestAId}`, null, deskToken);
    assert.equal(delGuest.status, 409);
  });

  it('24. Admin reports return accurate SQL aggregates with date filters', async () => {
    const rev = await api(
      'GET',
      `/reports/revenue?start_date=${addDays(today, -30)}&end_date=${addDays(today, 30)}`,
      null,
      adminToken
    );
    assert.equal(rev.status, 200);
    assert.equal(rev.body.data.totals.collected_revenue, 4000);
    assert.equal(rev.body.data.totals.invoiced_total, 9000);

    const occ = await api(
      'GET',
      `/reports/occupancy?start_date=${today}&end_date=${addDays(today, 7)}`,
      null,
      adminToken
    );
    assert.equal(occ.status, 200);

    const bk = await api(
      'GET',
      `/reports/bookings?start_date=${addDays(today, -30)}&end_date=${addDays(today, 30)}`,
      null,
      adminToken
    );
    assert.equal(bk.status, 200);
    assert.ok(bk.body.data.by_status.length >= 2);
  });

  it('25. env.js uses ssl:true without custom CA, pins CA securely, and fails closed without JWT_SECRET in production', () => {
    const { spawnSync } = require('node:child_process');
    const envModulePath = path.resolve(__dirname, '../src/config/env.js');

    // Case A: DB_SSL=true, no CA -> zero-config verified TLS (`ssl: true`)
    const noCaRun = spawnSync(
      process.execPath,
      ['-e', `const c = require(${JSON.stringify(envModulePath)}); console.log(JSON.stringify({ ssl: c.db.ssl, ct: c.db.connectTimeout, at: c.db.acquireTimeout }));`],
      { env: { ...process.env, NODE_ENV: 'production', VERCEL: '1', DB_SSL: 'true', DB_SSL_CA: '', JWT_SECRET: 'test-prod-secret-value-at-least-32-chars' }, encoding: 'utf8' }
    );
    assert.equal(noCaRun.status, 0, noCaRun.stderr);
    const noCaCfg = JSON.parse(noCaRun.stdout.trim());
    assert.equal(noCaCfg.ssl, true);
    assert.equal(noCaCfg.ct, 15000);
    assert.equal(noCaCfg.at, 20000);

    // Case B: DB_SSL=true, custom CA -> { ca, rejectUnauthorized: true }
    const withCaRun = spawnSync(
      process.execPath,
      ['-e', `const c = require(${JSON.stringify(envModulePath)}); console.log(JSON.stringify(c.db.ssl));`],
      { env: { ...process.env, NODE_ENV: 'production', VERCEL: '1', DB_SSL: 'true', DB_SSL_CA: 'LINE1\\nLINE2', JWT_SECRET: 'test-prod-secret-value-at-least-32-chars' }, encoding: 'utf8' }
    );
    assert.equal(withCaRun.status, 0, withCaRun.stderr);
    assert.deepEqual(JSON.parse(withCaRun.stdout.trim()), {
      ca: 'LINE1\nLINE2',
      rejectUnauthorized: true,
    });

    // Case C: Missing JWT_SECRET in production -> fails closed (non-zero exit)
    const missingSecretRun = spawnSync(
      process.execPath,
      ['-e', `require(${JSON.stringify(envModulePath)});`],
      { env: { ...process.env, NODE_ENV: 'production', VERCEL: '', JWT_SECRET: '' }, encoding: 'utf8' }
    );
    assert.notEqual(missingSecretRun.status, 0);
    assert.match(missingSecretRun.stderr, /JWT_SECRET/);
  });
});
