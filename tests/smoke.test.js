'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');

let server, browser;
before(async () => { server = await h.startServer(); browser = await h.launch(); });
after(async () => { await browser.close(); await server.close(); });

test('opens on the home page and logs one set', async () => {
  const { page, context, errors } = await h.openApp(browser, server.url, { seed: h.mkState({ recovery: { '2026-03-02': h.okCheck() } }) });
  assert.match(await h.text(page), /今天/);
  await h.act(page, 'work');
  assert.equal(await page.locator('.movement h1').innerText(), '自重臀桥');
  await page.fill('#reps-0', '12');
  await h.act(page, 'tick 0');
  const s = (await h.stored(page)).sessions['2026-03-02_0'];
  assert.equal(s.sets['8_0'].done, true);
  assert.equal(s.sets['8_0'].reps, '12');
  assert.deepEqual(errors, []);
  await context.close();
});

test('opening existing records writes nothing', async () => {
  const seed = JSON.stringify(h.mkState({ recovery: { '2026-03-02': h.okCheck() } }));
  const { page, context } = await h.openApp(browser, server.url, { seed });
  await h.act(page, 'stats');
  await h.act(page, 'cal');
  assert.equal(await h.raw(page), seed);
  await context.close();
});
