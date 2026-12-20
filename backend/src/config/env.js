const path = require('path');
const dotenv = require('dotenv');

// Load .env from backend directory first, then project root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const isServerless = Boolean(process.env.VERCEL);
const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production' || isServerless;

const dbSslEnabled = String(process.env.DB_SSL || 'false').toLowerCase() === 'true';
const dbSslCa = process.env.DB_SSL_CA
  ? process.env.DB_SSL_CA.replace(/\\n/g, '\n').trim()
  : undefined;

// Use zero-configuration verified TLS (`ssl: true`) when no custom CA is provided.
// On MariaDB >= 11.4.1 (including 13.1.2), Connector/Node.js 3.5.x performs
// secure TLS negotiation with server certificate fingerprint verification automatically.
// When a custom CA is pinned, enforce strict CA verification with rejectUnauthorized: true.
const dbSsl = dbSslEnabled
  ? dbSslCa
    ? { ca: dbSslCa, rejectUnauthorized: true }
    : true
  : false;

const DEV_JWT_FALLBACK = 'dev_only_staydesk_secret_change_in_env';
const rawJwtSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';

if (isProduction && (!rawJwtSecret || rawJwtSecret === DEV_JWT_FALLBACK)) {
  throw new Error(
    '[StayDesk] Fatal: JWT_SECRET environment variable must be set to a secure secret in production.'
  );
}

const jwtSecret = rawJwtSecret || DEV_JWT_FALLBACK;

const config = {
  nodeEnv,
  isProduction,
  isServerless,
  port: Number(process.env.PORT) || 5000,
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'staydesk_app',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'staydesk',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || (isServerless ? 3 : 10),
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT) || (isServerless ? 15000 : 8000),
    acquireTimeout: Number(process.env.DB_ACQUIRE_TIMEOUT) || (isServerless ? 20000 : 10000),
    timezone: process.env.DB_TIMEZONE || '+05:30',
    ssl: dbSsl,
  },
  testDbName: process.env.TEST_DB_NAME || 'staydesk_test',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  requireFullPaymentAtCheckout:
    String(process.env.REQUIRE_FULL_PAYMENT_AT_CHECKOUT || 'false').toLowerCase() === 'true',
};

module.exports = config;
