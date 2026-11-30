// Milestone 3: the behaviour that only matters once the app is deployed.
//
// These are the failures that do not show up in development — a database that
// refuses a non-TLS connection, a deep link that 404s because the SPA shell
// is not served, a session cookie the browser silently drops. Each is cheap
// to test here and expensive to debug against a live deployment.
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const createApp = require('../src/app');
const { sslOption } = require('../src/db/pool');
const { pool, resetDb } = require('./helpers');

afterAll(() => pool.end());

describe('database TLS selection', () => {
  // DATABASE_SSL is an override, and a developer may well have it set in
  // their local .env. Clear it so these tests measure the default behaviour
  // rather than whatever happens to be on the machine running them.
  let savedOverride;
  beforeEach(() => {
    savedOverride = process.env.DATABASE_SSL;
    delete process.env.DATABASE_SSL;
  });
  afterEach(() => {
    if (savedOverride === undefined) delete process.env.DATABASE_SSL;
    else process.env.DATABASE_SSL = savedOverride;
  });

  test('a local database connects without TLS', () => {
    expect(sslOption('postgres://replog:replog@localhost:5432/replog')).toBe(false);
    expect(sslOption('postgres://replog:replog@127.0.0.1:5432/replog')).toBe(false);
  });

  test("the CI service container's hostname is treated as local", () => {
    expect(sslOption('postgres://replog:replog@postgres:5432/replog_test')).toBe(false);
    expect(sslOption('postgres://replog:replog@db:5432/replog')).toBe(false);
  });

  test('a managed provider connects with TLS and verifies the certificate', () => {
    const neon = 'postgres://u:p@ep-cool-name-123.us-east-2.aws.neon.tech/neondb?sslmode=require';
    expect(sslOption(neon)).toEqual({ rejectUnauthorized: true });
  });

  test('DATABASE_SSL can force TLS off or skip verification', () => {
    const remote = 'postgres://u:p@db.example.com:5432/replog';
    process.env.DATABASE_SSL = 'disable';
    expect(sslOption(remote)).toBe(false);
    process.env.DATABASE_SSL = 'no-verify';
    expect(sslOption(remote)).toEqual({ rejectUnauthorized: false });
  });
});

describe('serving the built client', () => {
  // A stand-in for the client build the Docker image copies to server/public.
  let dist;

  beforeAll(() => {
    dist = fs.mkdtempSync(path.join(os.tmpdir(), 'replog-dist-'));
    fs.mkdirSync(path.join(dist, 'assets'));
    fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>RepLog</title><div id="root"></div>');
    fs.writeFileSync(path.join(dist, 'assets', 'index-abc123.js'), 'console.log("bundle");');
  });

  afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

  const served = () => createApp({ clientDist: dist });

  test('the root path returns the SPA shell', async () => {
    const res = await request(served()).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toMatch(/id="root"/);
  });

  test('a deep link returns the shell so client-side routing can take over', async () => {
    // Refreshing on /progress must not 404; React Router renders the page.
    for (const route of ['/progress', '/workouts/new', '/workouts/42']) {
      const res = await request(served()).get(route);
      expect(res.status).toBe(200);
      expect(res.text).toMatch(/id="root"/);
    }
  });

  test('an unknown API route still returns a JSON 404, not the SPA shell', async () => {
    const res = await request(served()).get('/api/not-a-route');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found.' });
    expect(res.text).not.toMatch(/id="root"/);
  });

  test('hashed assets are cached hard and the shell is not', async () => {
    const asset = await request(served()).get('/assets/index-abc123.js');
    expect(asset.status).toBe(200);
    expect(asset.headers['cache-control']).toMatch(/immutable/);

    const shell = await request(served()).get('/');
    expect(shell.headers['cache-control'] || '').not.toMatch(/immutable/);
  });

  test('with no client build present the server runs API-only', async () => {
    const apiOnly = createApp({ clientDist: path.join(dist, 'does-not-exist') });
    expect((await request(apiOnly).get('/api/health')).status).toBe(200);
    expect((await request(apiOnly).get('/')).status).toBe(404);
  });
});

describe('security headers', () => {
  const app = createApp();

  test('a content security policy is sent', async () => {
    const res = await request(app).get('/api/health');
    const csp = res.headers['content-security-policy'];
    expect(csp).toBeDefined();
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp).toMatch(/object-src 'none'/);
    expect(csp).toMatch(/frame-ancestors 'none'/);
  });

  test('framing and MIME sniffing are blocked', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  test('the server does not advertise its framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers).not.toHaveProperty('x-powered-by');
  });
});

describe('session cookie behind a TLS-terminating proxy', () => {
  // In production the cookie is marked Secure. Render terminates TLS at its
  // edge and forwards plain HTTP with X-Forwarded-Proto: https, so without
  // `trust proxy` Express would think the request was insecure and refuse to
  // set the cookie — login would appear to succeed and then not stick. This
  // is the single most common way a working app breaks on first deploy.
  const prodApp = createApp({ rateLimit: false, secureCookies: true });

  beforeAll(async () => {
    await resetDb();
    await request(prodApp)
      .post('/api/auth/register')
      .set('X-Forwarded-Proto', 'https')
      .send({ email: 'deploy@example.test', password: 'password123' });
  });

  test('a request forwarded as HTTPS receives the session cookie', async () => {
    const res = await request(prodApp)
      .post('/api/auth/login')
      .set('X-Forwarded-Proto', 'https')
      .send({ email: 'deploy@example.test', password: 'password123' });

    expect(res.status).toBe(200);
    const cookie = (res.headers['set-cookie'] || []).join(';');
    expect(cookie).toMatch(/replog\.sid=/);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  test('a plain HTTP request is not given a Secure cookie', async () => {
    const res = await request(prodApp)
      .post('/api/auth/login')
      .send({ email: 'deploy@example.test', password: 'password123' });

    // The credentials are right, so the API answers 200, but the browser is
    // correctly never handed a Secure cookie over an insecure connection.
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
