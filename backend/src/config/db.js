const mariadb = require('mariadb');
const config = require('./env');

let lastPoolError = null;

function sanitizeError(err) {
  if (!err) return null;
  const root = err.cause || err;
  let message = String(root.sqlMessage || root.message || err.message || 'Database connection error');
  // Redact secret values if ever echoed by a driver error message
  if (config.db.password) {
    message = message.split(config.db.password).join('[REDACTED]');
  }
  return {
    code: root.code || err.code || null,
    errno: root.errno ?? err.errno ?? null,
    sqlState: root.sqlState || err.sqlState || null,
    message,
  };
}

const poolConfig = {
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  connectionLimit: config.db.connectionLimit,
  minimumIdle: config.isServerless ? 0 : 1,
  acquireTimeout: config.db.acquireTimeout,
  connectTimeout: config.db.connectTimeout,
  initializationTimeout: Math.max(config.db.acquireTimeout - 1000, config.db.connectTimeout),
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

pool.on('error', (err) => {
  lastPoolError = sanitizeError(err);
  console.error('[StayDesk DB Pool Error]', JSON.stringify(lastPoolError));
});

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
    lastPoolError = null;
    return { connected: true, version: rows[0].version, database: rows[0].db_name };
  } catch (err) {
    const primary = sanitizeError(err);
    const underlying = err.code === 'ER_GET_CONNECTION_TIMEOUT' && lastPoolError ? lastPoolError : null;
    console.error('[StayDesk DB Health Check Failed]', JSON.stringify({ primary, underlying }));
    return {
      connected: false,
      code: primary.code,
      error: primary.message,
      ...(underlying ? { cause: { code: underlying.code, errno: underlying.errno, sqlState: underlying.sqlState } } : {}),
    };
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
