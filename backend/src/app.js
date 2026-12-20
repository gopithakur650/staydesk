const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/env');
const { checkConnection } = require('./config/db');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  // Respect X-Forwarded-* headers behind Vercel's edge proxy
  app.set('trust proxy', 1);

  app.use(helmet());

  const allowedOrigins = new Set(
    [config.frontendOrigin, process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null]
      .filter(Boolean)
      .map((origin) => origin.trim())
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin requests (no Origin header) and development localhost origins
        if (!origin || config.nodeEnv !== 'production') {
          return callback(null, true);
        }
        if (allowedOrigins.has(origin) || origin.endsWith('.vercel.app')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Lightweight health endpoint (verifies live MariaDB connection)
  app.get('/api/health', async (_req, res) => {
    const dbStatus = await checkConnection();
    const statusCode = dbStatus.connected ? 200 : 503;
    return res.status(statusCode).json({
      success: dbStatus.connected,
      service: 'staydesk-api',
      timestamp: new Date().toISOString(),
      database: dbStatus,
    });
  });

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

// Export the Express app instance directly for Vercel Functions, while keeping
// { createApp } accessible for localhost server.js and integration tests.
const app = createApp();
app.createApp = createApp;

module.exports = app;
