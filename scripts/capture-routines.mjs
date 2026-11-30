// Captures evidence for the routines feature (stories #9, #10) by driving a
// real browser through the whole flow: save a logged session as a routine,
// see it listed, then start a new workout prefilled from it.
//
// Run with both dev servers up:
//   node scripts/capture-routines.mjs
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE_URL || 'http://localhost:5173';
const OUT = 'docs/milestone-3/evidence/routines';
const EMAIL = process.env.DEMO_EMAIL || 'demo@replog.test';
const PASSWORD = process.env.DEMO_PASSWORD || 'demo1234';

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();

// Accept the name prompt that "Save as routine" opens, keeping the name the
// app suggests (the workout's note) rather than inventing one.
page.on('dialog', (d) => d.accept(d.defaultValue()));

await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PASSWORD);
await page.click('button[type="submit"]');
await page.waitForURL(`${BASE}/`, { timeout: 10_000 });

// 1. Open the most recent workout and save it as a routine (story #9).
await page.click('.history-item');
await page.waitForSelector('text=Save as routine');
await page.screenshot({ path: `${OUT}/1-workout-with-save-button.png`, fullPage: true });

await page.click('text=Save as routine');
await page.waitForSelector('.notice', { timeout: 10_000 });
await page.screenshot({ path: `${OUT}/2-saved-confirmation.png`, fullPage: true });

// 2. The routine is listed (story #9).
await page.goto(`${BASE}/routines`, { waitUntil: 'networkidle' });
await page.waitForSelector('.routine');
await page.screenshot({ path: `${OUT}/3-routines-list.png`, fullPage: true });

// 3. Starting it prefills a new workout (story #10).
await page.click('.routine .btn.primary');
await page.waitForURL(/\/workouts\/new\?routine=\d+/, { timeout: 10_000 });
await page.waitForSelector('.exercise-name');
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/4-prefilled-from-routine.png`, fullPage: true });

const prefilled = await page.locator('.exercise-name').first().inputValue();
const setRows = await page.locator('.exercise').first().locator('tbody tr').count();
console.log(`prefilled first exercise: "${prefilled}" with ${setRows} set row(s)`);

// 4. Phone width, since the Start button must stay thumb-reachable.
const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
const phonePage = await phone.newPage();
await phonePage.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await phonePage.fill('input[type="email"]', EMAIL);
await phonePage.fill('input[type="password"]', PASSWORD);
await phonePage.click('button[type="submit"]');
await phonePage.waitForURL(`${BASE}/`, { timeout: 10_000 });
await phonePage.goto(`${BASE}/routines`, { waitUntil: 'networkidle' });
await phonePage.screenshot({ path: `${OUT}/5-routines-phone.png`, fullPage: true });

const overflow = await phonePage.evaluate(
  () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
);
console.log(`phone horizontal overflow: ${overflow ? 'YES (problem)' : 'no'}`);

await browser.close();
console.log('Done.');
