'use strict';
// Shared helpers for the browser regression tests. Run with: node --test tests/
// Everything here uses fictional data in a throw-away browser profile.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = process.env.ASTER_ROOT ? path.resolve(process.env.ASTER_ROOT) : path.resolve(__dirname, '..');
const KEY = 'aster-training-v1';
const PREVIOUS = KEY + '-before-import';
const V4_COPY = KEY + '-before-v5';
const EXPORTED = KEY + '-exported';
const TZ = 'Etc/GMT+5'; // fixed UTC-5, no daylight saving
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.json': 'application/json' };

// Local wall-clock time in the test time zone -> epoch milliseconds. local('2026-03-02T23:59:00')
const local = s => Date.parse(s + '-05:00');

function startServer(root = ROOT) {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.join(root, name);
    if (!file.startsWith(root) || name.startsWith('tests') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () =>
    resolve({ url: 'http://127.0.0.1:' + server.address().port + '/', close: () => new Promise(r => server.close(r)) })));
}

// A complete "all clear" recovery check for one day.
const okCheck = () => ({ red: 'no', pain: 'ok', neck: 'ok', sleep: 'ok', sore: 'ok' });
const blank = () => ({ phase: 'start', day: 0, sessions: {}, posture: {}, notes: {}, swim: {}, recovery: {}, light: {}, choices: {}, weekOverride: '' });
// mkState({startDate:'2026-03-02', sessions:{...}, recovery:{...}}) -> schema 5 object as the app stores it.
const mkState = (over = {}) => ({ ...blank(), startDate: '2026-03-02', ...over, schema: 5 });
// A stored set. set(40,12,3) -> done set; set(40,12,3,false) -> draft.
const set = (weight, reps, rir, done = true) => ({ weight: String(weight), reps: String(reps), ...(rir === undefined ? {} : { rir: String(rir) }), done });

/**
 * Open the app in a fresh iPhone-sized context.
 *  seed:   object (stored under KEY as JSON) | string (stored verbatim) | null (empty storage)
 *  extra:  { [storageKey]: string } additional localStorage entries
 *  now:    epoch ms for the fake clock (use local()); the clock keeps ticking unless you pause it
 *  sw:     true to allow the service worker (default blocked so tests never see cached files)
 *  init:   function run in the page before any app script on every load (e.g. to stub navigator.share);
 *          initArg is passed to it. Use it for browser API stubs, not for seeding records.
 * The seed is written once per tab, so page.reload() keeps whatever the app stored.
 */
async function openApp(browser, base, { seed = null, extra = {}, now = local('2026-03-02T10:00:00'), sw = false, init = null, initArg = undefined, context: ctxOptions = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
    timezoneId: TZ, locale: 'zh-CN', serviceWorkers: sw ? 'allow' : 'block', ...ctxOptions });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.clock.install({ time: now });
  const items = { ...extra };
  if (seed !== null) items[KEY] = typeof seed === 'string' ? seed : JSON.stringify(seed);
  await page.addInitScript(items => {
    // Playwright also runs init scripts inside each child frame, including
    // blocked documents without storage. Only the app should receive fixtures.
    if (window !== window.top) return;
    if (sessionStorage.getItem('__seeded')) return;
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
    sessionStorage.setItem('__seeded', '1');
  }, items);
  if (init) await page.addInitScript(init, initArg);
  await page.goto(base);
  await page.waitForSelector('#app');
  return { page, context, errors };
}

const act = (page, cmd) => page.locator(`button[data-act="${cmd}"]`).first().click();
const has = (page, cmd) => page.locator(`button[data-act="${cmd}"]`).count().then(n => n > 0);
const raw = (page, key = KEY) => page.evaluate(k => localStorage.getItem(k), key);
const stored = async (page, key = KEY) => JSON.parse(await raw(page, key));
const text = page => page.locator('#app').innerText();
const launch = () => chromium.launch();

module.exports = { ROOT, KEY, PREVIOUS, V4_COPY, EXPORTED, TZ, local, startServer, okCheck, blank, mkState, set, openApp, act, has, raw, stored, text, launch };
