const path = require('path');
const dotenv = require('dotenv');

// Load .env from backend directory first, then project root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const isServerless = Boolean(process.env.VERCEL);
const nodeEnv = process.env.NODE_ENV || 'development';
const dbSslEnabled = String(process.env.DB_SSL || 'false').toLowerCase() === 'true';
const dbSslRejectUnauthorized =
  String(process.env.DB_SSL_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false';
const dbSslCa = process.env.DB_SSL_CA
  ? process.env.DB_SSL_CA.replace(/\\n/g, '\n')
  : undefined;

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (nodeEnv === 'production' || isServerless) {
    console.warn('[StayDesk] Warning: JWT_SECRET is not set in environment variables.');
  }
  jwtSecret = 'dev_only_staydesk_secret_change_in_env';
}

const config = {
  nodeEnv,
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
    timezone: process.env.DB_TIMEZONE || '+05:30',
    ssl: dbSslEnabled
      ? {
          rejectUnauthorized: dbSslRejectUnauthorized,
          ...(dbSslCa ? { ca: dbSslCa } : {}),
        }
      : false,
  },
  testDbName: process.env.TEST_DB_NAME || 'staydesk_test',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  requireFullPaymentAtCheckout:
    String(process.env.REQUIRE_FULL_PAYMENT_AT_CHECKOUT || 'false').toLowerCase() === 'true',
};

module.exports = config;
