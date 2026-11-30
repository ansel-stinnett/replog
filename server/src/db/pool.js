const pg = require('pg');
const config = require('../config');

// pg returns NUMERIC as a string to avoid precision loss; weights are small
// decimals (e.g. 102.5), so converting to a JS number is safe here.
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
// Return DATE columns as 'YYYY-MM-DD' strings instead of local-time Date objects,
// which avoids off-by-one-day bugs across time zones.
pg.types.setTypeParser(1082, (v) => v);

// Managed Postgres providers (Neon, Render, Supabase) require TLS; a local
// database or the CI service container does not have it and would refuse the
// connection outright. Rather than guess from NODE_ENV alone, decide from the
// connection string, with an escape hatch for a provider whose certificate
// chain we cannot verify.
//
//   DATABASE_SSL=disable     never use TLS
//   DATABASE_SSL=no-verify   use TLS but skip certificate verification
//   (unset)                  TLS whenever the host is not local
function sslOption(url) {
  const override = process.env.DATABASE_SSL;
  if (override === 'disable') return false;
  if (override === 'no-verify') return { rejectUnauthorized: false };
  if (/@(localhost|127\.0\.0\.1|\[::1\]|db|postgres)[:/]/.test(url)) return false;
  // Neon and Render both present certificates signed by a public CA, so we
  // verify rather than disabling the check.
  return { rejectUnauthorized: true };
}

const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: sslOption(config.databaseUrl),
  // Neon's free tier caps connections; a small pool with a short idle timeout
  // keeps us well under it and lets scaled-to-zero instances release cleanly.
  max: Number(process.env.DB_POOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// An idle client erroring (a provider dropping the connection, say) emits on
// the pool. Without a listener Node treats it as an unhandled error and exits.
pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err.message);
});

module.exports = pool;
// Exported for its own unit tests; the pool itself stays the default export
// so every existing `require('./pool')` call site is unchanged.
module.exports.sslOption = sslOption;
