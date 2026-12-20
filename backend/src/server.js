const config = require('./config/env');
const { checkConnection, closePool } = require('./config/db');
const { createApp } = require('./app');

async function start() {
  const app = createApp();
  const dbStatus = await checkConnection();

  if (dbStatus.connected) {
    console.log(`[StayDesk] Connected to MariaDB ${dbStatus.version} (database: ${dbStatus.database})`);
  } else {
    console.warn(`[StayDesk] Warning: MariaDB not reachable yet (${dbStatus.code || dbStatus.error}). Server will still start and return 503 until DB is available.`);
  }

  const server = app.listen(config.port, () => {
    console.log(`[StayDesk] API server running on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    console.log('\n[StayDesk] Shutting down gracefully...');
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
