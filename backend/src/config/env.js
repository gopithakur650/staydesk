const path = require('path');
const dotenv = require('dotenv');

// Load .env from backend directory first, then project root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'staydesk_app',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'staydesk',
  },
  testDbName: process.env.TEST_DB_NAME || 'staydesk_test',
  jwtSecret: process.env.JWT_SECRET || 'dev_only_staydesk_secret_change_in_env',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  requireFullPaymentAtCheckout:
    String(process.env.REQUIRE_FULL_PAYMENT_AT_CHECKOUT || 'false').toLowerCase() === 'true',
};

module.exports = config;
