const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const config = require('./config');
const pool = require('./db/pool');
const requireAuth = require('./middleware/requireAuth');
const errorHandler = require('./middleware/errorHandler');
const { buildLimiters } = require('./middleware/rateLimit');

// `rateLimit` controls the auth throttling added in Milestone 2:
//   undefined  use the defaults (production and development)
//   false      disable it, so tests that make many logins on purpose are
//              not fighting the limiter
//   object     override windowMs / loginLimit / burstLimit, used by the
//              rate-limit tests to exercise the control with small numbers
// `clientDist` is the directory holding the built React client. The Docker
// image copies it next to the server, so in production one process serves both
// the API and the UI. Left undefined in development and in tests.
// `secureCookies` marks the session cookie Secure, which is required in
// production and impossible over plain HTTP in development. Exposed as an
// option so the deployment tests can exercise the production behaviour
// without reloading the whole config module.
function createApp({
  rateLimit = config.isTest ? false : undefined,
  clientDist = config.clientDist,
  secureCookies = config.isProduction,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Render terminates TLS at its edge and forwards the real client IP in
  // X-Forwarded-For and the original scheme in X-Forwarded-Proto. Without
  // this, the rate limiter would see one proxy address for every visitor, and
  // Express would treat every request as insecure and refuse to set the
  // Secure session cookie — login would succeed and then not stick.
  if (secureCookies) app.set('trust proxy', 1);

  // Security headers (OWASP A05, carried over from the Milestone 2 gap list).
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          // React writes inline style attributes and the progress chart sizes
          // its bars inline, so style-src needs 'unsafe-inline'. Recorded as a
          // known limitation rather than left unexplained.
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: config.isProduction ? [] : null,
        },
      },
      // Only meaningful over HTTPS; sending it in development would pin
      // localhost to HTTPS in the browser and make the dev server unreachable.
      hsts: config.isProduction
        ? { maxAge: 15_552_000, includeSubDomains: true }
        : false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(
    session({
      name: 'replog.sid',
      store: new PgStore({ pool, tableName: 'user_sessions' }),
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true, // not readable from JavaScript, so XSS can't steal it
        sameSite: 'lax', // basic CSRF protection for state-changing requests
        secure: secureCookies,
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      },
    }),
  );

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // Throttle credential guessing before it reaches the auth routes.
  if (rateLimit !== false) {
    const { loginLimiter, authBurstLimiter } = buildLimiters(rateLimit || {});
    app.use('/api/auth', authBurstLimiter);
    app.use('/api/auth/login', loginLimiter);
  }
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/workouts', requireAuth, require('./routes/workouts'));
  app.use('/api/exercises', requireAuth, require('./routes/exercises'));
  app.use('/api/routines', requireAuth, require('./routes/routines'));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // In production the Express process also serves the built React client, so
  // the deployed app is a single origin: the session cookie is first-party and
  // no CORS configuration is needed. In development Vite serves the client on
  // :5173 and proxies /api here, which produces the same same-origin behaviour.
  if (clientDist && fs.existsSync(path.join(clientDist, 'index.html'))) {
    // Hashed asset filenames can be cached hard; index.html must not be, or a
    // returning visitor keeps an old build that points at deleted assets.
    app.use(
      express.static(clientDist, {
        index: false,
        setHeaders(res, filePath) {
          res.setHeader(
            'Cache-Control',
            filePath.endsWith('index.html')
              ? 'no-cache'
              : 'public, max-age=31536000, immutable',
          );
        },
      }),
    );
    // Client-side routing: any non-API path renders the SPA shell and lets
    // React Router decide, so a deep link or refresh works.
    app.get(/^(?!\/api\/).*/, (req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}

module.exports = createApp;
