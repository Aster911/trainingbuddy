'use strict';
// Real player URLs are checked separately. Never send test traffic or fixture records to YouTube.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./harness');

let server, browser;
before(async () => { server = await h.startServer(); browser = await h.launch(); });
after(async () => { await browser.close(); await server.close(); });

const date = '2026-03-02';
const fixture = JSON.stringify(h.mkState({
  recovery: { [date]: h.okCheck() }, posture: { [date]: { 0: true } },
  notes: { [date]: { pain: '1' } }
}));
const embed = 'https://www.youtube-nocookie.com/embed/';
const clipId = page => page.locator('#lesson').getAttribute('data-video');
const openLibrary = async page => { await h.act(page, 'me'); await h.act(page, 'library'); };
async function withGuide(run, sw = false) {
  const { page, context, errors } = await h.openApp(browser, server.url, { seed: fixture, sw });
  const requests = [];
  try {
    page.setDefaultTimeout(5000);
    await context.route(/^https:\/\//, route => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<p>Simulated video</p>' });
    });
    await run(page, context, requests);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

test('All 26 strength guides include a clip, a Chinese cue and offline steps without loading a player', async () => {
  await withGuide(async (page, context, requests) => {
    await openLibrary(page);
    assert.match(await h.text(page), /视频需联网/);
    const clips = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#app [data-act^="guide "]')];
      return rows.map((row, i) => {
        document.querySelector('[data-act="guide ' + i + '"]').click();
        const data = {
          name: document.querySelector('h1').textContent,
          expected: row.querySelector('b').textContent,
          id: document.querySelector('#lesson').dataset.video,
          cue: document.querySelector('.lessonInfo b').textContent,
          steps: document.querySelectorAll('.stepRow').length,
          frames: document.querySelectorAll('iframe').length
        };
        document.querySelector('[data-act="back"]').click();
        return data;
      });
    });
    assert.equal(clips.length, 26);
    for (const item of clips) {
      assert.equal(item.name, item.expected);
      assert.match(item.id, /^[a-zA-Z0-9_-]{11}$/);
      assert.match(item.cue, /[\u4e00-\u9fff]/);
      assert.equal(item.steps, 3);
      assert.equal(item.frames, 0);
    }
    const byTitle = Object.fromEntries(clips.map(item => [item.name, item.id]));
    assert.equal(byTitle['哑铃臀桥'], byTitle['地面哑铃臀桥']);
    assert.notEqual(byTitle['哑铃臀推'], byTitle['地面哑铃臀桥']);
    assert.equal(new Set(clips.map(c => c.id)).size, 25);
    assert.deepEqual(requests, []);
    assert.equal(await h.raw(page), fixture);
  });
});

test('Play is opt-in under the production CSP, inline, origin-only, and has a working close control and direct link', async () => {
  await withGuide(async (page, context, requests) => {
    const rules = JSON.parse(fs.readFileSync(path.join(h.ROOT, 'vercel.json'), 'utf8'));
    const headers = rules.headers.find(group => group.source === '/(.*)').headers;
    const values = Object.fromEntries(headers.map(({ key, value }) => [key, value]));
    const csp = values['Content-Security-Policy'];
    assert.match(csp, /frame-src https:\/\/www\.youtube-nocookie\.com;/);
    for (const directive of ['script-src', 'connect-src']) assert.ok(csp.includes(directive + " 'self';"));
    assert.equal(values['Referrer-Policy'], 'no-referrer');
    await page.route(server.url + '?test=fixture', async route => {
      const res = await route.fetch();
      await route.fulfill({ response: res, headers: { ...res.headers(), ...values } });
    });
    await page.goto(server.url + '?test=fixture');
    await openLibrary(page);
    await h.act(page, 'guide 0');
    assert.deepEqual(requests, []);
    assert.ok(await page.locator('.lessonActions a').isVisible(), 'direct link without loading a player');
    assert.ok(await page.locator('.lessonActions button').isHidden());
    const request = page.waitForRequest(r => r.url().startsWith(embed));
    await h.act(page, 'playVideo');
    const req = await request;
    const url = new URL(req.url());
    assert.equal(url.origin + url.pathname, embed + 'qCR9bN3G1t4');
    assert.equal(url.searchParams.get('playsinline'), '1');
    assert.equal(url.searchParams.get('autoplay'), '1');
    assert.equal((await req.allHeaders()).referer, server.url);
    assert.equal(requests.length, 1);
    const frame = page.locator('iframe');
    assert.equal(await frame.getAttribute('title'), '坐姿腿举视频示范');
    const embedded = page.frameLocator('iframe').getByText('Simulated video');
    assert.equal(await embedded.evaluate((el, key) => localStorage.getItem(key), h.KEY), null);
    assert.ok((await frame.boundingBox()).height >= 200);
    const link = page.locator('.lessonActions a');
    assert.ok(await link.isVisible(), 'external fallback even when the embedded player needs sign-in');
    assert.equal(await link.getAttribute('href'), 'https://www.youtube.com/watch?v=qCR9bN3G1t4');
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
    await h.act(page, 'closeVideo');
    assert.equal(await frame.count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'playVideo');
    assert.equal(await h.raw(page), fixture);
  });
});

test('Watching during rest preserves the written set and the running countdown when returning to training', async () => {
  await withGuide(async page => {
    await h.act(page, 'work');
    await h.act(page, 'list');
    await h.act(page, 'move 0');
    await page.fill('#weight-0', '42');
    await page.fill('#reps-0', '10');
    await h.act(page, 'tick 0');
    const saved = await h.raw(page);
    const clock = () => page.evaluate(k => sessionStorage.getItem(k), h.KEY + '-rest-v5');
    const end = await clock();
    assert.ok(end);
    await page.getByRole('button', { name: '看示范' }).click();
    await h.act(page, 'playVideo');
    await page.clock.fastForward(5000);
    await h.act(page, 'back');
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(await page.inputValue('#weight-0'), '42');
    assert.ok(await page.locator('.set.completed').isVisible());
    assert.equal(await clock(), end);
    assert.ok(await page.locator('.timer.running').isVisible());
    assert.equal(await h.raw(page), saved);
  });
});

test('The swapped row has its own one-arm lesson and returns to that variant on narrow phones', async () => {
  await withGuide(async page => {
    await page.setViewportSize({ width: 320, height: 640 });
    await h.act(page, 'work');
    await h.act(page, 'list');
    await h.act(page, 'move 4');
    await h.act(page, 'guide 4');
    assert.equal(await clipId(page), 'Nx0TzjgsI-0');
    await h.act(page, 'back');
    await h.act(page, 'swap 4');
    const swapped = await h.raw(page);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert.ok(await fits());
    await page.getByRole('button', { name: '看示范' }).click();
    assert.equal(await clipId(page), 'IKwRmqJ4Bbw');
    await h.act(page, 'playVideo');
    assert.ok(await fits());
    await h.act(page, 'back');
    assert.equal(await page.locator('.movement h1').innerText(), '单侧胸部支撑哑铃划船');
    assert.equal(await h.raw(page), swapped);
  });
});

test('Progress opens the selected lesson and retains the chart selection', async () => {
  await withGuide(async page => {
    await h.act(page, 'stats');
    await page.selectOption('.exerciseSelect', { label: '鸟狗式' });
    await page.getByRole('button', { name: '看示范' }).click();
    assert.equal(await clipId(page), 'j-gYjF_ZROU');
    await h.act(page, 'back');
    assert.equal(await page.locator('.exerciseSelect option:checked').innerText(), '鸟狗式');
    assert.equal(await h.raw(page), fixture);
  });
});

test('The five posture demos and two core choices never toggle a check-in, and the labels still do', async () => {
  await withGuide(async page => {
    await page.setViewportSize({ width: 320, height: 640 });
    await h.act(page, 'posture');
    const ids = new Set();
    for (let i = 0; i < 5; ++i) {
      const title = await page.locator(`.task:has([data-act="postureGuide ${i}"]) b`).innerText();
      await h.act(page, 'postureGuide ' + i);
      assert.equal(await page.locator('h1').innerText(), title);
      ids.add(await clipId(page));
      await h.act(page, 'playVideo');
      assert.equal(await page.locator('iframe').getAttribute('title'), title + '视频示范');
      await h.act(page, 'back');
      assert.equal(await h.raw(page), fixture);
    }
    assert.equal(ids.size, 5);
    for (const name of ['鸟狗式', '死虫式']) {
      await page.getByRole('button', { name }).click();
      assert.equal(await page.locator('h1').innerText(), name);
      await h.act(page, 'back');
    }
    assert.equal(await page.locator('.task').count(), 7);
    assert.equal(await page.locator('.task').last().locator('button').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await h.raw(page), fixture);
    await page.locator('.task:has([data-act="postureGuide 1"]) label').click();
    assert.deepEqual((await h.stored(page)).posture[date], { 0: true, 1: true });
  });
});

test('Losing the connection removes the frame and reconnecting needs a fresh tap', async () => {
  await withGuide(async (page, context, requests) => {
    await openLibrary(page);
    await h.act(page, 'guide 1');
    await h.act(page, 'playVideo');
    await page.frameLocator('iframe').getByText('Simulated video').waitFor();
    await context.setOffline(true);
    await page.locator('.lessonCover:disabled').waitFor();
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(await page.locator('.stepRow').count(), 3);
    await context.setOffline(false);
    await page.locator('.lessonCover:enabled').waitFor();
    assert.equal(requests.length, 1);
    assert.equal(await page.locator('iframe').count(), 0);
    await h.act(page, 'playVideo');
    await page.frameLocator('iframe').getByText('Simulated video').waitFor();
    assert.equal(requests.length, 2);
    assert.equal(await h.raw(page), fixture);
  });
});

test('An offline reload serves the local text and no foreign resources are cached', async () => {
  await withGuide(async (page, context, requests) => {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await context.setOffline(true);
    await page.reload();
    await openLibrary(page);
    await h.act(page, 'guide 0');
    assert.match(await h.text(page), /当前离线/);
    assert.ok(await page.locator('.lessonCover').isDisabled());
    assert.ok(await page.locator('.lessonActions a').isHidden());
    assert.equal(await page.locator('.stepRow').count(), 3);
    assert.equal(await page.locator('iframe').count(), 0);
    const cached = await page.evaluate(async () => {
      const cache = await caches.open('aster-training-pwa-v5.2.0');
      return (await cache.keys()).map(req => req.url);
    });
    assert.ok(cached.length && cached.every(url => url.startsWith(server.url)));
    assert.deepEqual(requests, []);
    assert.equal(await h.raw(page), fixture);
  }, true);
});

test('A blocked player leaves the steps, external fallback and return button usable', async () => {
  await withGuide(async page => {
    await page.route(embed + '**', route => route.abort('blockedbyclient'));
    await openLibrary(page);
    await h.act(page, 'guide 5');
    const blocked = page.waitForEvent('requestfailed', req => req.url().startsWith(embed));
    await h.act(page, 'playVideo');
    await blocked;
    assert.ok(await page.locator('.lessonActions a').isVisible());
    assert.equal(await page.locator('.stepRow').count(), 3);
    await h.act(page, 'back');
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(await page.locator('h1').innerText(), '动作教学');
    assert.equal(await h.raw(page), fixture);
  });
});
