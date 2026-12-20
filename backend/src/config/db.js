const mariadb = require('mariadb');
const config = require('./env');

const poolConfig = {
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  connectionLimit: config.db.connectionLimit,
  acquireTimeout: 8000,
  connectTimeout: 5000,
  idleTimeout: config.isServerless ? 30 : 1800,
  dateStrings: true,
  decimalAsNumber: true,
  bigIntAsNumber: true,
  multipleStatements: false,
  timezone: config.db.timezone,
};

if (config.db.ssl) {
  poolConfig.ssl = config.db.ssl;
}

const pool = mariadb.createPool(poolConfig);

/**
 * Run a parameterized query using a pooled connection.
 * Always returns normalized plain JS rows (no MariaDB metadata arrays).
 */
async function query(sql, params = []) {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(sql, params);
  } finally {
    if (conn) conn.release();
  }
}

/**
 * Acquire a connection for an explicit multi-statement transaction.
 * Caller handles commit/rollback via the helper callback.
 */
async function withTransaction(fn) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_rollbackErr) {
        // Ignore rollback failure when connection was dropped
      }
    }
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

async function checkConnection() {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query('SELECT 1 AS ok, VERSION() AS version, DATABASE() AS db_name');
    return { connected: true, version: rows[0].version, database: rows[0].db_name };
  } catch (err) {
    return { connected: false, error: err.message, code: err.code };
  } finally {
    if (conn) conn.release();
  }
}

function getPool() {
  return pool;
}

async function closePool() {
  await pool.end();
}

module.exports = { query, withTransaction, checkConnection, getPool, closePool };
