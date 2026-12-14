'use strict';
// Storage, backup and release checks for 5.0.1: spec items A1, B1, A6-backup, B4, VERSION and COMPAT.
// "[new]" tests describe behaviour added in 5.0.1 (they fail on 5.0.0); "[keep]" tests must pass on both.
// All records below are fictional.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./harness');

let server, browser;
before(async () => { server = await h.startServer(); browser = await h.launch(); });
after(async () => { await browser.close(); await server.close(); });

// ---------------------------------------------------------------- helpers

// One app per call, always closed, with a short action timeout so a missing control fails fast.
async function withApp(options, fn) {
  const app = await h.openApp(browser, server.url, options);
  app.page.setDefaultTimeout(5000);
  try { return await fn(app); } finally { await app.context.close(); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Poll briefly (about 300 ms of real time at most) for something the app does asynchronously.
// Returns the last value read, so the caller can assert on it instead of timing out.
async function settle(read, ok, tries = 15) {
  let v;
  for (let i = 0; i < tries; i++) { v = await read(); if (ok(v)) return v; await sleep(20); }
  return v;
}

// Static plan data copied from plan.js: [english name, rep range] by exercise index. – is the EN DASH.
const PLAN = [
  [['Seated Leg Press', '10–12'], ['Prone Leg Curl', '10–12'], ['Dumbbell Glute Bridge', '12–15'], ['Lat Pulldown', '10–12'],
    ['Chest Supported Row', '10–12'], ['Dead Bug', '8/侧'], ['Supported Triceps Kickback', '12–15'], ['Single Arm Chest Supported Row', '10–12/侧']],
  [['Chest Supported Row', '10–12'], ['Cable Chest Press', '10–12'], ['Reverse Fly', '12–15'], ['Lateral Raise', '12–15'],
    ['Biceps Curl', '10–12'], ['Triceps Pushdown', '12–15'], ['Modified Side Plank', '15–20秒/侧'], ['Prone Y Raise', '8–12']],
  [['Kettlebell Goblet Box Squat', '10–12'], ['Dumbbell Hip Thrust', '10–12'], ['Prone Leg Curl', '12–15'], ['Side Lying Hip Abduction', '15/侧'],
    ['Lat Pulldown', '10–12'], ['Dumbbell Bench Press', '10–12'], ['Bird Dog', '6–8/侧'], ['Lying Triceps Extension', '12–15']],
];
const BASE = [[0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7]];
const START = '2026-03-02';
const days = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
// A V5 session as the app stores it (weeks 1-5: two sets per exercise, one when light).
function session(date, day, sets, { finished = true, light = false, indices = BASE[day], start = START, ...more } = {}) {
  const targets = Object.fromEntries(indices.map(i => [i, { name: PLAN[day][i][0], count: light ? 1 : 2, range: PLAN[day][i][1] }]));
  return { date, day, sets, finished, plan: { week: Math.floor(days(date, start) / 7) + 1, light, legacy: false, targets }, ...more };
}
// The smallest store that has "a session with a done set" on the given date (Day A).
const oneSession = (date, extra = {}) => ({ [date + '_0']: session(date, 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 12, 3) }, extra) });
const pretty = raw => JSON.stringify(JSON.parse(raw), null, 2);
const reminder = page => page.locator('#app button.row[data-act="backup"]');
const issueText = page => page.locator('#issue').innerText();

// ---------------------------------------------------------------- A1 import

const CURRENT = JSON.stringify(h.mkState({ sessions: oneSession('2026-03-02'), recovery: { '2026-03-02': h.okCheck() } }));
const OLDER = JSON.stringify(h.mkState({ startDate: '2026-01-05', sessions: oneSession('2026-01-05', { start: '2026-01-05' }) }));
const INCOMING = h.mkState({ startDate: '2026-02-16', sessions: oneSession('2026-02-16', { start: '2026-02-16' }), notes: { '2026-02-17': { pain: '2' } } });

// me -> 本地备份 -> pick a file -> preview page with the "replace" button.
async function openPreview(page, data) {
  await h.act(page, 'me');
  await h.act(page, 'backup');
  await page.setInputFiles('#restore', { name: 'aster-training-backup-2026-02-28.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data, null, 2)) });
  await page.locator('button[data-act="replace"]').waitFor();
}
async function confirmReplace(page) {
  let asked = 0;
  page.once('dialog', d => { asked++; d.accept(); });
  await h.act(page, 'replace');
  assert.equal(asked, 1, 'replace asks for confirmation once');
}

test('[new] A1 a failed import keeps the older restore copy and the current records', async () => {
  await withApp({ seed: CURRENT, extra: { [h.PREVIOUS]: OLDER } }, async ({ page, errors }) => {
    await openPreview(page, INCOMING);
    assert.equal(await h.raw(page, h.PREVIOUS), OLDER, 'previewing alone must not touch the restore copy');
    // The quota is "full" for the main key only; every other key can still be written.
    await page.evaluate(key => {
      const real = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (this === window.localStorage && k === key) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        return real.call(this, k, v);
      };
    }, h.KEY);
    await confirmReplace(page);
    assert.equal(await h.raw(page), CURRENT, 'current records stay as they were');
    assert.equal(await h.raw(page, h.PREVIOUS), OLDER, 'the restore copy from the earlier import must survive a failed import');
    assert.deepEqual(errors, []);
  });
});

test('[keep] A1 a successful import stores the pre-import records as the restore copy', async () => {
  await withApp({ seed: CURRENT, extra: { [h.PREVIOUS]: OLDER } }, async ({ page, errors }) => {
    await openPreview(page, INCOMING);
    await confirmReplace(page);
    assert.equal(await h.raw(page, h.PREVIOUS), CURRENT, 'restore copy is the exact text that was stored before the import');
    const now = await h.stored(page);
    assert.deepEqual(now.sessions, INCOMING.sessions);
    assert.deepEqual(now.notes, INCOMING.notes);
    assert.deepEqual(now.recovery, {});
    assert.equal(now.startDate, '2026-02-16');
    assert.equal(now.schema, 5);
    assert.match(await page.locator('#toast').innerText(), /备份已导入/);
    assert.equal(await page.locator('#issue').isHidden(), true);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- B1 storage wiped under a live page

// Today is the second Day A (week 2) with last week's session on record and today's check done.
const LIVE = JSON.stringify(h.mkState({ sessions: oneSession('2026-03-02'), recovery: { '2026-03-02': h.okCheck(), '2026-03-09': h.okCheck() } }));
const LIVE_NOW = h.local('2026-03-09T10:00:00');
const OTHER = JSON.stringify(h.mkState({ startDate: '2026-02-02', recovery: { '2026-03-09': h.okCheck() } }));
const pageshow = page => page.evaluate(() => { window.dispatchEvent(new Event('pageshow')); });
async function wipe(page) {
  await page.evaluate(() => localStorage.clear());
  await pageshow(page);
}

test('[new] B1 wiped storage is reported as cleared and offers to write the records back', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await wipe(page);
    const issue = page.locator('#issue');
    assert.equal(await issue.isVisible(), true);
    assert.match(await issueText(page), /已被清除/);
    const rewrite = issue.locator('button[data-act="rewrite"]');
    assert.equal(await rewrite.count(), 1, 'one data-act="rewrite" button');
    assert.match(await rewrite.innerText(), /写回本机记录/);
    assert.equal(await issue.locator('button[data-act="raw"]').count(), 1, 'export of the original text is still offered');
    assert.equal(await issue.locator('button[data-act="export"]').count(), 1, 'export of the current copy is still offered');
    assert.equal(await h.raw(page), null, 'nothing is written back before the user asks');
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 rewrite restores the exact text, clears the warning and saving works again', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await wipe(page);
    assert.equal(await h.has(page, 'rewrite'), true, 'the cleared-storage warning must offer data-act="rewrite"');
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), LIVE, 'records are written back byte for byte');
    assert.equal(await page.locator('#issue').isHidden(), true);
    await h.act(page, 'work');
    await h.act(page, 'list');
    await h.act(page, 'move 0');
    await page.fill('#weight-0', '45');
    await page.fill('#reps-0', '10');
    await h.act(page, 'tick 0');
    const data = await h.stored(page);
    assert.equal(data.sessions['2026-03-09_0'].sets['0_0'].done, true);
    assert.equal(data.sessions['2026-03-09_0'].sets['0_0'].reps, '10');
    assert.deepEqual(data.sessions['2026-03-02_0'], JSON.parse(LIVE).sessions['2026-03-02_0'], 'older records are intact');
    assert.equal(await page.locator('#issue').isHidden(), true);
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 rewrite never overwrites records that another page stored in the meantime', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await wipe(page);
    assert.equal(await h.has(page, 'rewrite'), true, 'the cleared-storage warning must offer data-act="rewrite"');
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [h.KEY, OTHER]);
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), OTHER);
    assert.deepEqual(errors, []);
  });
});

test('[keep] B1 records changed by another page pause saving without a rewrite button', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [h.KEY, OTHER]);
    await pageshow(page);
    const issue = page.locator('#issue');
    assert.equal(await issue.isVisible(), true);
    assert.match(await issueText(page), /另一个页面已更新记录/);
    assert.doesNotMatch(await issueText(page), /已被清除/);
    assert.equal(await h.has(page, 'rewrite'), false);
    assert.equal(await issue.locator('button[data-act="raw"]').count(), 1);
    assert.equal(await issue.locator('button[data-act="export"]').count(), 1);
    // Saving stays paused: trying to answer today's check must not replace the other page's records.
    await h.act(page, 'check');
    if (await h.has(page, 'answer sleep 1')) await h.act(page, 'answer sleep 1');
    assert.equal(await h.raw(page), OTHER);
    assert.equal(await issue.isVisible(), true);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- B1 with more than one page, or another error

// Another tab on the same storage. It shares the browser context (hence the fake clock) and is not seeded.
async function secondTab(context, errors) {
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(server.url);
  await page.waitForSelector('#app');
  assert.equal(await page.evaluate(() => today()), '2026-03-09', 'the second tab runs on the same fake clock');
  return page;
}
const hasRewrite = page => page.locator('#issue button[data-act="rewrite"]').count().then(n => n > 0);
const issueHidden = page => page.locator('#issue').isHidden();
const setKey = (page, text) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [h.KEY, text]);
// Answer one question of today's recovery check: a real save made by the page.
async function answerSleep(page) {
  await h.act(page, 'check');
  await h.act(page, 'answer sleep 1');
}

test('[new] B1 a fresh page opened after the wipe does not take the write-back away', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, context, errors }) => {
    await wipe(page);
    assert.equal(await hasRewrite(page), true, 'the cleared-storage warning offers the write-back');
    const fresh = await secondTab(context, errors);
    assert.deepEqual((await h.stored(fresh)).sessions, {}, 'opening the app again stored an empty first-run diary');
    await pageshow(page);
    assert.match(await issueText(page), /已被清除/);
    assert.doesNotMatch(await issueText(page), /另一个页面已更新记录/);
    assert.equal(await hasRewrite(page), true, 'still offered after the app was opened again');
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), LIVE, 'the records replace the empty diary byte for byte');
    assert.equal(await issueHidden(page), true);
    // The fresh page is now the one that is behind.
    await pageshow(fresh);
    assert.match(await issueText(fresh), /另一个页面已更新记录/);
    assert.equal(await hasRewrite(fresh), false);
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 a fresh page opened before the old page notices the wipe leaves the write-back available', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, context, errors }) => {
    await page.evaluate(() => localStorage.clear()); // the page has not looked at storage yet
    const fresh = await secondTab(context, errors);
    assert.deepEqual((await h.stored(fresh)).sessions, {}, 'opening the app again stored an empty first-run diary');
    await pageshow(page);
    assert.match(await issueText(page), /已被清除/);
    assert.equal(await hasRewrite(page), true);
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), LIVE);
    assert.equal(await issueHidden(page), true);
    assert.deepEqual(errors, []);
  });
});

test('[keep] B1 a fresh page that has been used after the wipe is never overwritten', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, context, errors }) => {
    await wipe(page);
    const fresh = await secondTab(context, errors);
    await answerSleep(fresh);
    const used = await h.raw(fresh);
    assert.equal(JSON.parse(used).recovery['2026-03-09'].sleep, 'poor', 'the fresh page saved an answer');
    await pageshow(page);
    assert.match(await issueText(page), /另一个页面已更新记录/);
    assert.equal(await hasRewrite(page), false, 'no write-back over records that are in use');
    assert.equal(await page.locator('#issue button[data-act="export"]').count(), 1, 'the old page can still export its copy');
    assert.equal(await h.raw(page), used);
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 a page that was already behind says so after a wipe and can still write its older copy back', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await wipe(page);
    assert.match(await issueText(page), /最后一份/, 'an up-to-date page holds the last copy');
    assert.doesNotMatch(await issueText(page), /较早/);
  });
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await setKey(page, OTHER); // another page saved something newer
    await pageshow(page);
    assert.match(await issueText(page), /另一个页面已更新记录/);
    await wipe(page);
    const warning = await issueText(page);
    assert.match(warning, /已被清除/);
    assert.match(warning, /较早/, 'the page admits that its copy is the older one');
    assert.doesNotMatch(warning, /最后一份/);
    assert.equal(await hasRewrite(page), true, 'it may be the only copy left, so the write-back stays possible');
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), LIVE);
    assert.equal(await issueHidden(page), true);
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 write-back also works when the stored text could not be read', async () => {
  const BROKEN = '{broken';
  await withApp({ seed: BROKEN, now: LIVE_NOW }, async ({ page, errors }) => {
    assert.match(await h.text(page), /记录保护/);
    assert.match(await issueText(page), /无法解析/);
    await wipe(page);
    assert.match(await issueText(page), /已被清除/);
    assert.equal(await hasRewrite(page), true);
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), BROKEN, 'the original text is back, byte for byte');
    assert.match(await issueText(page), /无法解析/, 'the original problem is reported again');
    assert.equal(await hasRewrite(page), false);
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 write-back also works after an earlier save failed', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    // Saving the records fails, as it does when storage is full.
    await page.evaluate(k => {
      const real = Storage.prototype.setItem;
      window.__unblock = () => { Storage.prototype.setItem = real; };
      Storage.prototype.setItem = function (key, value) {
        if (key === k) throw new DOMException('full', 'QuotaExceededError');
        return real.call(this, key, value);
      };
    }, h.KEY);
    await answerSleep(page);
    assert.match(await issueText(page), /写入或校验失败/);
    assert.equal(await h.raw(page), LIVE, 'the failed save left the records alone');
    await page.evaluate(() => window.__unblock());
    await wipe(page);
    assert.match(await issueText(page), /已被清除/);
    assert.equal(await hasRewrite(page), true);
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), LIVE, 'the last good copy is back');
    assert.match(await issueText(page), /写入或校验失败/, 'saving stays paused until the page is reloaded');
    await page.reload();
    await page.waitForSelector('#app');
    assert.equal(await issueHidden(page), true, 'a reload now finds the records');
    assert.equal(await h.raw(page), LIVE);
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 when one page writes the records back, the other page resumes by itself', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, context, errors }) => {
    const other = await secondTab(context, errors);
    assert.equal(await h.raw(other), LIVE, 'the second page loaded the same records without writing');
    await wipe(page);
    await pageshow(other);
    assert.match(await issueText(page), /已被清除/);
    assert.match(await issueText(other), /已被清除/);
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), LIVE);
    // No pageshow here: the storage event alone has to clear the warning on the other page.
    assert.equal(await settle(() => issueHidden(other), v => v === true, 50), true, 'the warning disappears on the other page');
    await answerSleep(other);
    assert.equal((await h.stored(other)).recovery['2026-03-09'].sleep, 'poor', 'the other page saves again');
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 a paused page resumes once storage holds its own text again', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await setKey(page, OTHER);
    await pageshow(page);
    assert.match(await issueText(page), /另一个页面已更新记录/);
    await setKey(page, LIVE);
    await pageshow(page);
    assert.equal(await issueHidden(page), true, 'nothing left to protect: the page is current again');
    await answerSleep(page);
    assert.equal((await h.stored(page)).recovery['2026-03-09'].sleep, 'poor', 'saving works again');
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 a page that resumes by itself shows the stored records again, not what was typed while it was paused', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, context, errors }) => {
    await h.act(page, 'work');
    await h.act(page, 'list');
    await h.act(page, 'move 0');
    await page.fill('#weight-0', '40');
    await page.fill('#reps-0', '12');
    await h.act(page, 'tick 0');
    const saved = await h.raw(page);
    assert.equal(JSON.parse(saved).sessions['2026-03-09_0'].sets['0_0'].reps, '12');
    const other = await secondTab(context, errors);
    await wipe(page);
    await pageshow(other);
    assert.match(await issueText(page), /已被清除/);
    // Typed under the warning, so not saved.
    await page.fill('#reps-0', '8');
    await page.fill('#reps-1', '10');
    assert.equal(await h.raw(page), null, 'nothing is saved while the warning is up');
    await h.act(other, 'rewrite');
    assert.equal(await h.raw(other), saved);
    assert.equal(await settle(() => issueHidden(page), v => v === true, 50), true, 'the warning disappears on the paused page');
    assert.equal(await page.locator('#reps-0').inputValue(), '12', 'set 1 shows what is stored');
    assert.equal(await page.locator('#reps-1').inputValue(), '', 'set 2 shows what is stored');
    assert.deepEqual(errors, []);
  });
});

test('[new] B1 only a save seen before the wipe makes a page the older copy', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW }, async ({ page, errors }) => {
    await wipe(page);
    assert.match(await issueText(page), /最后一份/);
    await setKey(page, OTHER); // a page opened after the wipe has been used
    await pageshow(page);
    assert.match(await issueText(page), /另一个页面已更新记录/);
    await wipe(page); // cleared a second time
    const warning = await issueText(page);
    assert.match(warning, /已被清除/);
    assert.match(warning, /最后一份/, 'this page still holds the records from before the first wipe');
    assert.doesNotMatch(warning, /较早/);
    assert.equal(await hasRewrite(page), true);
    await h.act(page, 'rewrite');
    assert.equal(await h.raw(page), LIVE);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- A6-backup (i) persistent storage

// Replaces navigator.storage; counts calls on window.__st.
const storageStub = persisted => {
  window.__st = { persisted: 0, persist: 0 };
  const fake = {
    persisted: () => { window.__st.persisted++; return Promise.resolve(persisted); },
    persist: () => { window.__st.persist++; return Promise.resolve(true); },
    estimate: () => Promise.resolve({ usage: 0, quota: 1e9 }),
  };
  Object.defineProperty(navigator, 'storage', { configurable: true, get: () => fake });
};
const persistCalls = page => page.evaluate(() => window.__st.persist);

test('[new] A6 asks for persistent storage once at startup when it is not granted yet', async () => {
  await withApp({ seed: CURRENT, init: storageStub, initArg: false }, async ({ page, errors }) => {
    await page.clock.runFor(600);
    assert.equal(await settle(() => persistCalls(page), n => n > 0), 1, 'navigator.storage.persist() calls');
    await page.clock.runFor(1500);
    assert.equal(await persistCalls(page), 1, 'not asked again by the timers');
    assert.equal(await h.raw(page), CURRENT, 'asking does not write records');
    assert.deepEqual(errors, []);
  });
});

test('[keep] A6 does not ask for persistent storage when it is already granted', async () => {
  await withApp({ seed: CURRENT, init: storageStub, initArg: true }, async ({ page, errors }) => {
    await page.clock.runFor(600);
    await sleep(60);
    assert.equal(await persistCalls(page), 0);
    assert.match(await h.text(page), /今天/);
    assert.deepEqual(errors, []);
  });
});

test('[keep] A6 opens normally in a browser without navigator.storage', async () => {
  const init = () => Object.defineProperty(navigator, 'storage', { configurable: true, get: () => undefined });
  await withApp({ seed: CURRENT, init }, async ({ page, errors }) => {
    assert.equal(await page.evaluate(() => navigator.storage), undefined);
    await page.clock.runFor(600);
    await sleep(60);
    assert.match(await h.text(page), /今天/);
    assert.equal(await page.locator('#issue').isHidden(), true);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- A6-backup (ii) export

const EXPORT_NAME = 'aster-training-backup-2026-03-02.json';
async function openBackup(page) {
  await h.act(page, 'me');
  await h.act(page, 'backup');
}
// Replaces the Web Share API; mode: 'ok' | 'abort' | 'fail'. Calls are kept on window.__share.
const shareStub = mode => {
  window.__share = { calls: [] };
  Object.defineProperty(navigator, 'canShare', { configurable: true, writable: true, value: () => true });
  Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: data => {
    window.__share.calls.push(data);
    if (mode === 'abort') return Promise.reject(new DOMException('Share canceled', 'AbortError'));
    if (mode === 'fail') return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
    return Promise.resolve();
  } });
};
const shared = page => page.evaluate(() => Promise.all(window.__share.calls.map(async data => {
  const f = data && data.files && data.files[0];
  return { count: data && data.files ? data.files.length : -1, isFile: f instanceof File, name: f && f.name, text: f && typeof f.text === 'function' ? await f.text() : null };
})));
const downloadText = async download => fs.readFileSync(await download.path(), 'utf8');

test('[new] A6 export without touch downloads the file and remembers the local export date', async () => {
  // 22:30 local time is already the next day in UTC, so only the local date is right.
  await withApp({ seed: CURRENT, now: h.local('2026-03-02T22:30:00'), context: { hasTouch: false, isMobile: false } }, async ({ page, errors }) => {
    await openBackup(page);
    assert.equal(await h.raw(page, h.EXPORTED), null);
    const waiting = page.waitForEvent('download');
    await h.act(page, 'export');
    const download = await waiting;
    assert.equal(download.suggestedFilename(), EXPORT_NAME);
    const text = await downloadText(download);
    assert.equal(text, pretty(CURRENT), 'the file is the pretty-printed current records');
    assert.doesNotMatch(text, /exported/, 'the export marker is not part of the records');
    assert.equal(await settle(() => h.raw(page, h.EXPORTED), v => v !== null), '2026-03-02', 'localStorage["aster-training-v1-exported"]');
    assert.equal(await h.raw(page), CURRENT, 'exporting does not rewrite the records');
    assert.deepEqual(errors, []);
  });
});

test('[new] A6 export on a touch device shares one JSON file and remembers the date without downloading', async () => {
  await withApp({ seed: CURRENT, extra: { [h.EXPORTED]: '2026-02-20' }, init: shareStub, initArg: 'ok' }, async ({ page, errors }) => {
    const downloads = [];
    page.on('download', d => downloads.push(d));
    await openBackup(page);
    await h.act(page, 'export');
    const calls = await settle(() => shared(page), c => c.length > 0);
    assert.equal(calls.length, 1, 'navigator.share() calls');
    assert.equal(calls[0].count, 1, 'share({files}) carries exactly one file');
    assert.equal(calls[0].isFile, true);
    assert.equal(calls[0].name, EXPORT_NAME);
    assert.equal(calls[0].text, pretty(CURRENT), 'the shared file is the pretty-printed current records');
    assert.doesNotMatch(calls[0].text, /exported/);
    assert.equal(await settle(() => h.raw(page, h.EXPORTED), v => v === '2026-03-02'), '2026-03-02', 'export date is updated once sharing succeeds');
    await sleep(150);
    assert.equal(downloads.length, 0, 'no download next to a successful share');
    assert.equal(await h.raw(page), CURRENT, 'exporting does not rewrite the records');
    assert.deepEqual(errors, []);
  });
});

test('[new] A6 a cancelled share neither remembers an export nor downloads', async () => {
  await withApp({ seed: CURRENT, init: shareStub, initArg: 'abort' }, async ({ page, errors }) => {
    const downloads = [];
    page.on('download', d => downloads.push(d));
    await openBackup(page);
    await h.act(page, 'export');
    const calls = await settle(() => shared(page), c => c.length > 0);
    assert.equal(calls.length, 1, 'navigator.share() calls');
    assert.equal(calls[0].name, EXPORT_NAME);
    await sleep(200);
    assert.equal(downloads.length, 0, 'cancelling must not fall back to a download');
    assert.equal(await h.raw(page, h.EXPORTED), null, 'a cancelled share is not an export');
    assert.equal(await h.raw(page), CURRENT);
    assert.deepEqual(errors, []);
  });
});

test('[new] A6 a share that fails for another reason falls back to the download and remembers the date', async () => {
  await withApp({ seed: CURRENT, init: shareStub, initArg: 'fail' }, async ({ page, errors }) => {
    const waiting = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await openBackup(page);
    await h.act(page, 'export');
    const calls = await settle(() => shared(page), c => c.length > 0);
    assert.equal(calls.length, 1, 'navigator.share() is tried first');
    const download = await waiting;
    assert.ok(download, 'the download fallback happens');
    assert.equal(download.suggestedFilename(), EXPORT_NAME);
    assert.equal(await downloadText(download), pretty(CURRENT));
    assert.equal(await settle(() => h.raw(page, h.EXPORTED), v => v !== null), '2026-03-02');
    assert.equal(await h.raw(page), CURRENT);
    assert.deepEqual(errors, []);
  });
});

test('[new] A6 export on a touch device without file sharing still downloads and remembers the date', async () => {
  await withApp({ seed: CURRENT }, async ({ page, errors }) => {
    assert.equal(await page.evaluate(() => typeof navigator.share), 'undefined', 'this browser build has no Web Share API');
    await openBackup(page);
    const waiting = page.waitForEvent('download');
    await h.act(page, 'export');
    const download = await waiting;
    assert.equal(download.suggestedFilename(), EXPORT_NAME);
    assert.equal(await downloadText(download), pretty(CURRENT));
    assert.equal(await settle(() => h.raw(page, h.EXPORTED), v => v !== null), '2026-03-02', 'localStorage["aster-training-v1-exported"]');
    assert.equal(await h.raw(page), CURRENT);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- A6-backup (iii) home reminder

const DRAFT_ONLY = date => ({ [date + '_0']: session(date, 0, { '0_0': h.set(40, '', undefined, false) }, { finished: false, start: date }) });

test('[new] A6 home reminds to back up a week after the first logged session and stops right after an export', async () => {
  const seed = h.mkState({ sessions: oneSession('2026-03-02'), recovery: { '2026-03-02': h.okCheck() } });
  await withApp({ seed, now: h.local('2026-03-09T10:00:00'), context: { hasTouch: false, isMobile: false } }, async ({ page, errors }) => {
    assert.match(await h.text(page), /今天/);
    assert.equal(await reminder(page).count(), 1, 'home shows button.row[data-act="backup"]');
    assert.match(await reminder(page).innerText(), /备份/);
    await reminder(page).click();
    assert.match(await h.text(page), /本地备份/);
    const waiting = page.waitForEvent('download');
    await h.act(page, 'export');
    await waiting;
    assert.equal(await settle(() => h.raw(page, h.EXPORTED), v => v !== null), '2026-03-09');
    await h.act(page, 'back');
    assert.match(await h.text(page), /今天/);
    assert.equal(await reminder(page).count(), 0, 'no reminder right after exporting');
    assert.deepEqual(errors, []);
  });
});

test('[new] A6 home reminder is due a week after the last export, or after the first ticked set, when sets were logged since', async () => {
  const cases = [
    ['a session after the export', { ...oneSession('2026-03-02'), '2026-03-06_2': session('2026-03-06', 2, { '0_0': h.set(0, 10, 3) }) }],
    ['a session on the export day itself', oneSession('2026-03-02')],
    // the draft-only session from long ago does not count; the first logged set is exactly a week old
    ['never exported, older draft-only session', { ...DRAFT_ONLY('2026-02-16'), ...oneSession('2026-03-02') }, null],
  ];
  for (const [label, sessions, exported = '2026-03-02'] of cases) {
    const seed = h.mkState({ startDate: sessions['2026-02-16_0'] ? '2026-02-16' : START, sessions });
    await withApp({ seed, extra: exported ? { [h.EXPORTED]: exported } : {}, now: h.local('2026-03-09T10:00:00') }, async ({ page, errors }) => {
      assert.match(await h.text(page), /今天/);
      assert.equal(await page.locator('#issue').isHidden(), true, label + ': seed loads');
      assert.equal(await reminder(page).count(), 1, label + ': home shows button.row[data-act="backup"]');
      assert.match(await reminder(page).innerText(), /备份/);
      assert.deepEqual(errors, []);
    });
  }
});

test('[keep] A6 home shows no backup reminder when nothing is due', async () => {
  const done = oneSession('2026-03-02');
  const cases = [
    ['no sessions at all', {}, null, '2026-03-20'],
    ['first session only 6 days old, never exported', done, null, '2026-03-08'],
    ['only an unticked draft, never exported', DRAFT_ONLY('2026-03-02'), null, '2026-03-20'],
    ['exported after the last session', done, '2026-03-03', '2026-03-20'],
    ['exported 6 days ago, session since', { ...done, '2026-03-06_2': session('2026-03-06', 2, { '0_0': h.set(0, 10, 3) }) }, '2026-03-05', '2026-03-11'],
  ];
  for (const [label, sessions, exported, date] of cases) {
    await withApp({ seed: h.mkState({ sessions }), extra: exported ? { [h.EXPORTED]: exported } : {}, now: h.local(date + 'T10:00:00') }, async ({ page, errors }) => {
      assert.match(await h.text(page), /今天/, label);
      assert.equal(await page.locator('#issue').isHidden(), true, label + ': seed loads');
      assert.equal(await reminder(page).count(), 0, label);
      assert.deepEqual(errors, [], label);
    });
  }
});

test('[new] A6 the reminder does not claim that nothing was ever exported', async () => {
  // True for someone who just imported a backup or exported under 5.0.0: only this device has no export on record.
  const seed = h.mkState({ sessions: oneSession('2026-03-02'), recovery: { '2026-03-02': h.okCheck() } });
  await withApp({ seed, now: h.local('2026-03-23T10:00:00') }, async ({ page, errors }) => {
    assert.equal(await reminder(page).count(), 1, 'home shows button.row[data-act="backup"]');
    const row = await reminder(page).innerText();
    assert.match(row, /这台设备上还没有导出记录/);
    assert.doesNotMatch(row, /还没有导出过|只存在这台设备上/);
    await openBackup(page);
    const body = await h.text(page);
    assert.match(body, /这台设备上还没有导出记录/);
    assert.doesNotMatch(body, /还没有导出过/);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- B4 help text

test('[new] B4 the help text explains that separate copies of the app do not share records', async () => {
  await withApp({ seed: CURRENT }, async ({ page, errors }) => {
    await h.act(page, 'me');
    const help = (await page.locator('#app details').allTextContents()).join('\n');
    assert.match(help, /添加到主屏幕/, 'this is the help block of the me page');
    assert.match(help, /互不相通/);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- VERSION

const source = name => fs.readFileSync(path.join(h.ROOT, name), 'utf8');

test('[new] VERSION index.html and sw.js are stamped 5.2.0', () => {
  const html = source('index.html');
  const stamps = [...html.matchAll(/\?v=([0-9][0-9.]*)/g)].map(m => m[1]);
  assert.deepEqual(stamps, Array(9).fill('5.2.0'), 'nine ?v=5.2.0 URLs in index.html and no other version');
  assert.doesNotMatch(html, /5\.0\.[01]/);
  const sw = source('sw.js');
  assert.match(sw, /version\s*=\s*['"]5\.2\.0['"]/, "sw.js has version='5.2.0'");
});

test('[new] VERSION the me page shows V5.2.0', async () => {
  await withApp({ seed: CURRENT }, async ({ page, errors }) => {
    await h.act(page, 'me');
    assert.match(await h.text(page), /V5\.2\.0/);
    assert.deepEqual(errors, []);
  });
});

test('[keep] VERSION every local file referenced by index.html is precached by the service worker', async () => {
  await withApp({ seed: CURRENT, sw: true }, async ({ page, errors }) => {
    const { wanted, cached, index } = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const cached = [];
      for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) cached.push(req.url);
      const wanted = [...document.querySelectorAll('link[href],script[src]')].map(el => el.href || el.src);
      return { wanted, cached, index: new URL('index.html', location.href).href };
    });
    const local = wanted.filter(u => u.startsWith(server.url));
    assert.equal(local.length, wanted.length, 'index.html loads nothing from other origins');
    assert.equal(local.filter(u => /\.(js|css)\?v=/.test(u)).length, 9, 'nine versioned scripts and stylesheets');
    assert.deepEqual(local.filter(u => !cached.includes(u)), [], 'referenced by index.html but missing from the sw.js precache list');
    assert.ok(cached.includes(index), 'index.html itself is precached');
    // One version everywhere: what the worker cached is what index.html asks for.
    const stamps = new Set([...source('index.html').matchAll(/\?v=([0-9][0-9.]*)/g)].map(m => m[1]));
    assert.equal(stamps.size, 1);
    assert.ok(cached.filter(u => u.includes('?v=')).every(u => u.endsWith('?v=' + [...stamps][0])), 'no file of another version in the cache');
    assert.deepEqual(errors, []);
  });
});

test('[keep] VERSION the app still loads offline once the service worker is ready', async () => {
  await withApp({ seed: LIVE, now: LIVE_NOW, sw: true }, async ({ page, context, errors }) => {
    assert.equal(await page.evaluate(() => navigator.serviceWorker.ready.then(reg => !!reg.active)), true);
    await context.setOffline(true);
    await page.reload();
    await page.locator('#app h1').first().waitFor();
    assert.match(await h.text(page), /今天/);
    assert.equal(await page.locator('#nav button').count(), 5, 'scripts ran and drew the navigation');
    assert.equal(await page.evaluate(() => [...document.styleSheets].some(sheet => sheet.cssRules.length > 10)), true, 'the stylesheet loaded');
    assert.equal(await h.raw(page), LIVE);
    await h.act(page, 'me');
    assert.match(await h.text(page), /Aster Training · V5/);
    assert.deepEqual(errors, []);
  });
});

// ---------------------------------------------------------------- COMPAT

// Looks at every read-only page; after each step the stored text must be untouched.
async function browse(page, raw, ids, dates, onDetail = async () => {}) {
  const same = async step => {
    assert.equal(await h.raw(page), raw, 'records changed by merely viewing: ' + step);
    assert.equal(await page.locator('#issue').isHidden(), true, 'warning shown at: ' + step);
    assert.doesNotMatch(await h.text(page), /记录保护/, step);
  };
  assert.match(await h.text(page), /今天/);
  await same('home');
  await h.act(page, 'cal');
  assert.match(await h.text(page), /日历/);
  await same('calendar');
  for (const d of dates) {
    await h.act(page, 'selectDate ' + d);
    await same('calendar ' + d);
  }
  await h.act(page, 'stats');
  await same('stats');
  for (const tab of ['muscle', 'recovery', 'strength']) {
    await h.act(page, 'stat ' + tab);
    assert.equal(await page.locator(`button[data-act="stat ${tab}"]`).getAttribute('aria-pressed'), 'true');
    await same('stats ' + tab);
  }
  await h.act(page, 'stat muscle');
  await page.locator('button[data-act="week -1"]').click();
  await same('stats muscle, previous week');
  await h.act(page, 'me');
  await h.act(page, 'history');
  assert.match(await h.text(page), /训练历史/);
  await same('history');
  for (const id of ids) {
    assert.equal(await h.has(page, 'detail ' + id), true, 'history lists ' + id);
    await h.act(page, 'detail ' + id);
    assert.match(await h.text(page), /已完成 \d+/, 'detail page of ' + id);
    await same('detail ' + id);
    await onDetail(id, await h.text(page));
    await h.act(page, 'back');
  }
  await h.act(page, 'back');
  assert.match(await h.text(page), /我的/);
  await same('me');
  await h.act(page, 'backup');
  assert.match(await h.text(page), /本地备份/);
  await same('backup');
  await page.clock.runFor(1100);
  await same('after the timers ran');
}

test('[keep] COMPAT a legacy store opens and can be browsed without being rewritten', async () => {
  // No schema, no plan/finished on sessions, RIR per exercise ("rir") plus an unplaceable "legacyRir".
  const legacy = JSON.stringify({
    phase: 'start', day: 0, startDate: '2026-02-02',
    sessions: {
      '2026-02-02_0': { date: '2026-02-02', day: 0, note: '腿举座位 4 档',
        sets: { '0_0': { weight: '40', reps: '12', done: true }, '0_1': { weight: '40', reps: '11', done: true },
          '1_0': { weight: '20', reps: '12', done: true }, '3_0': { weight: '30', reps: '', done: false } },
        rir: { 0: '3', 1: '' }, legacyRir: { 3: '2' } },
      '2026-02-06_2': { date: '2026-02-06', day: 2,
        sets: { '0_0': { weight: '0', reps: '10', done: true }, '2_0': { weight: '20', reps: '15', done: true }, '6_0': { weight: '', reps: '8', done: true } },
        rir: { 2: '4' } },
      '2026-02-09_0': { date: '2026-02-09', day: 0,
        sets: { '0_0': { weight: '45', reps: '10', done: true }, '5_0': { weight: '', reps: '8', done: true } }, rir: { 0: '2' } },
    },
    posture: { '2026-02-03': { 0: true, 3: false }, '2026-02-09': { 1: true, 6: true } },
    notes: { '2026-02-03': { pain: '2' }, '2026-02-09': { pain: '4' } },
    swim: { '2026-02-03': { minutes: '25', breath: true, note: '换气顺了一点' } },
  });
  await withApp({ seed: legacy, now: h.local('2026-02-10T10:00:00') }, async ({ page, errors }) => {
    await browse(page, legacy, ['2026-02-02_0', '2026-02-06_2', '2026-02-09_0'], ['2026-02-02', '2026-02-03', '2026-02-06', '2026-02-09'], (id, text) => {
      if (id !== '2026-02-02_0') return;
      assert.match(text, /腿举座位 4 档/, 'the old note is shown');
      assert.match(text, /旧版 RIR/, 'the per-exercise RIR of the old format is shown');
      assert.match(text, /旧版动作 RIR 为 2/, 'the unplaceable legacyRir value is shown');
    });
    assert.equal(await h.raw(page, h.V4_COPY), null, 'no upgrade copy is made before the first real change');
    assert.deepEqual(errors, []);
  });
});

test('[keep] COMPAT a V5 store can be browsed without being rewritten', async () => {
  const ok = h.okCheck();
  const v5 = JSON.stringify(h.mkState({
    day: 1, selectedDate: '2026-03-18',
    sessions: {
      '2026-03-02_0': session('2026-03-02', 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 12, 3), '1_0': h.set(20, 12, 3), '1_1': h.set(20, 11, 2) }, { note: '座位 4 档', cursor: 1 }),
      '2026-03-06_2': session('2026-03-06', 2, { '0_0': h.set(0, 10, 4), '2_0': h.set(20, 15, 3) }, { light: true }),
      '2026-03-09_0': session('2026-03-09', 0, { '0_0': h.set(45, 10, 2), '7_0': h.set(8, 12, 3) }, { indices: [0, 1, 2, 3, 7, 5, 6] }),
      '2026-03-16_0': session('2026-03-16', 0, { '0_0': h.set(45, 11, 3), '0_1': h.set(45, '', undefined, false) }, { finished: false }),
      '2026-03-17_2': session('2026-03-17', 2, { '1_0': h.set(10, 12, 3) }, { finished: false }),
      '2026-03-18_1': session('2026-03-18', 1, { '0_0': h.set(8, 12, 3), '0_1': h.set(8, '', undefined, false) }, { finished: false, cursor: 0 }),
    },
    recovery: { '2026-03-02': ok, '2026-03-06': { ...ok, sleep: 'poor' }, '2026-03-09': ok, '2026-03-16': ok, '2026-03-17': { ...ok, period: 'ok' }, '2026-03-18': ok },
    notes: { '2026-03-06': { pain: '3' }, '2026-03-17': { pain: '2' } },
    posture: { '2026-03-10': { 0: true, 2: true } },
    swim: { '2026-03-10': { minutes: '30', breath: true, note: '浅水区练习' } },
    light: { '2026-03-06': true },
    choices: { '2026-03-09_0': { 4: 7 } },
  }));
  await withApp({ seed: v5, now: h.local('2026-03-18T10:00:00') }, async ({ page, errors }) => {
    await browse(page, v5, ['2026-03-02_0', '2026-03-06_2', '2026-03-09_0', '2026-03-16_0', '2026-03-17_2', '2026-03-18_1'],
      ['2026-03-02', '2026-03-06', '2026-03-10', '2026-03-16', '2026-03-17']);
    assert.deepEqual(errors, []);
  });
});
