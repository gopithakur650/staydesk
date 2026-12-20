const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/env');
const { checkConnection } = require('./config/db');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.nodeEnv === 'production' ? config.frontendOrigin : true,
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

module.exports = { createApp };
