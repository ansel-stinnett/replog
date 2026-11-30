const config = require('./config');
const createApp = require('./app');
const migrate = require('./db/migrate');
const pool = require('./db/pool');

// Applies pending migrations before accepting traffic, so a deploy can never
// serve requests against a schema the code does not expect. The runner is
// forward-only and idempotent, so a restart with nothing pending is a no-op.
async function start() {
  if (config.migrateOnBoot) {
    console.log('Checking for pending migrations...');
    await migrate();
  }

  const server = createApp().listen(config.port, () => {
    console.log(`RepLog listening on port ${config.port} (${config.env})`);
  });

  // Render sends SIGTERM before replacing an instance. Finishing in-flight
  // requests and closing the pool avoids dropped responses and a backend
  // holding connections open against Neon's connection cap.
  const shutdown = (signal) => () => {
    console.log(`${signal} received, shutting down.`);
    server.close(() => {
      pool.end().then(
        () => process.exit(0),
        () => process.exit(0),
      );
    });
    // Don't hang forever on a stuck connection.
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', shutdown('SIGTERM'));
  process.on('SIGINT', shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
