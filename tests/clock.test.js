'use strict';
// Clock and rest-timer regressions for 5.0.1:
//   A4        continuing a session past midnight keeps the full training page until 04:00
//   A5        a pain score of 7 or more clears a running rest timer
//   A6-timer  screen wake lock while resting; a rest that was noticed late says how late
//   B5        「+15 秒」 keeps the ring total; a toast raised while typing moves out of the keyboard's way
// "[new]" tests fail on 5.0.0, "[keep]" tests pass on both. All data below is fictional.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');

const REST = h.KEY + '-rest-v5';
// Default clock of openApp: 2026-03-02 10:00, cycle start 2026-03-02 -> Day A, week 1.
const D = '2026-03-02', ID = D + '_0';
// Midnight tests: 2026-03-16 is day 14 of the cycle -> Day A, week 3 (two sets per exercise).
const NIGHT = '2026-03-16', NIGHT_ID = NIGHT + '_0', MORNING = '2026-03-17';
const LEG_PRESS_REST = 120; // Day A exercise 0, Seated Leg Press

let server, browser;
before(async () => { server = await h.startServer(); browser = await h.launch(); });
after(async () => { await browser.close(); await server.close(); });

// ---- seeds -------------------------------------------------------------------------------------
const daySeed = () => h.mkState({ recovery: { [D]: h.okCheck() } });
const nightSeed = () => h.mkState({ recovery: { [NIGHT]: h.okCheck() } });
// Day A plan snapshot exactly as the app stores it in weeks 1-5 (EN DASH ranges, copied from plan.js).
const planA = week => ({ week, light: false, legacy: false, targets: Object.fromEntries([
  ['Seated Leg Press', '10–12'], ['Prone Leg Curl', '10–12'], ['Dumbbell Glute Bridge', '12–15'], ['Lat Pulldown', '10–12'],
  ['Chest Supported Row', '10–12'], ['Dead Bug', '8/侧'], ['Supported Triceps Kickback', '12–15'],
].map(([name, range], i) => [i, { name, count: 2, range }])) });

// ---- page helpers ------------------------------------------------------------------------------
// Let promise callbacks and late page errors (unhandled rejections) reach the test.
async function settle(page) {
  await page.evaluate(() => Promise.resolve());
  await page.waitForTimeout(30);
  await page.evaluate(() => 0);
}
async function withApp(opts, fn) {
  const app = await h.openApp(browser, server.url, opts);
  app.page.setDefaultTimeout(5000);
  try {
    assert.doesNotMatch(await h.text(app.page), /记录保护/, 'the seed must pass readData');
    assert.equal(await app.page.locator('#issue').isHidden(), true, 'no storage warning after loading the seed');
    await fn(app);
    await settle(app.page);
    assert.deepEqual(app.errors, [], 'no page errors');
  } finally { await app.context.close(); }
}
const restOf = page => page.evaluate(k => JSON.parse(sessionStorage.getItem(k)), REST);
const sessionOf = async (page, id) => (await h.stored(page)).sessions[id];
const count = (page, selector) => page.locator(selector).count();
const pageDate = page => page.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
const focused = page => page.evaluate(() => ({ tag: document.activeElement?.tagName || '', id: document.activeElement?.id || '' }));
const toastOf = page => page.evaluate(() => {
  const el = document.getElementById('toast');
  return { shown: !el.hidden, text: el.textContent, top: el.style.top, bottom: el.style.bottom };
});
// Home -> today's work page (the recovery check of today must be complete in the seed).
async function openWork(page) {
  await h.act(page, 'work');
  await h.act(page, 'list');
  await h.act(page, 'move 0'); // Leg press is now second on Day A.
  await page.waitForSelector('#setAction');
}
// Type weight and reps into set row j of the shown exercise and tick it.
async function logSet(page, j, weight = '40', reps = '12') {
  await page.fill('#weight-' + j, weight);
  await page.fill('#reps-' + j, reps);
  await h.act(page, 'tick ' + j);
}
// Work page with set 1 of Seated Leg Press ticked and its 120 s rest running.
async function startRest(page, id = ID) {
  await openWork(page);
  await logSet(page, 0);
  const rest = await restOf(page);
  assert.equal(rest?.id, id, 'ticking a set starts the rest timer of this session');
  assert.equal(rest.seconds, LEG_PRESS_REST, 'Seated Leg Press rests for 120 s');
  assert.equal(await page.locator('#clock').isVisible(), true, 'the running clock is on screen');
  return rest;
}
// Jump the wall clock (no timers fire), then let the app's 500 ms interval notice it.
async function jumpTo(page, iso) {
  await page.clock.setSystemTime(h.local(iso));
  await page.clock.runFor(600);
}
// Re-render the work page the way a user would (列表 -> 专注), so no assertion reads a stale page.
async function redraw(page) {
  await h.act(page, 'list');
  await h.act(page, 'focus');
  await page.waitForSelector('#setAction');
}
// What makes the work page a training page rather than a log-only page.
async function workMode(page) {
  return { targets: await count(page, '#app .targets'), timerBox: await count(page, '#app .timer'),
    action: (await page.locator('#setAction').innerText()).replace(/\s+/g, ' ').trim(), logOnlyText: /补记/.test(await h.text(page)) };
}
// The full training page: target block, rest timer box and 「完成第 N 组」 as the primary action.
function assertTraining(mode, set, when) {
  assert.match(mode.action, new RegExp('完成第 ' + set + ' 组'), when + ': the primary action is 完成第 ' + set + ' 组');
  assert.doesNotMatch(mode.action, /补记/, when + ': the primary action is not 补记');
  assert.deepEqual({ targets: mode.targets, timerBox: mode.timerBox }, { targets: 1, timerBox: 1 }, when + ': target block and rest timer box are shown');
}
// 23:58 on a Day A date: tick set 1, then carry the open work page over midnight to `iso`.
async function pastMidnight(page, iso = MORNING + 'T00:01:00') {
  await startRest(page, NIGHT_ID);
  await jumpTo(page, iso);
  assert.equal(await pageDate(page), MORNING, 'the page clock is on the next day');
  assert.equal(await count(page, '#setAction'), 1, 'still on the work page');
}
const atNight = (time = '23:58:00') => ({ seed: nightSeed(), now: h.local(NIGHT + 'T' + time) });

// ---- A4: continuing past midnight ---------------------------------------------------------------
test('[new] A4 just after midnight the open work page is still a training page: targets, timer box and 完成第 N 组', async () => {
  await withApp(atNight(), async ({ page }) => {
    await pastMidnight(page);
    assertTraining(await workMode(page), 2, 'at 00:01');
    await redraw(page);
    assertTraining(await workMode(page), 2, 'at 00:01 after redrawing');
  });
});

test('[new] A4 ticking a set just after midnight starts a rest timer for the original session', async () => {
  await withApp(atNight(), async ({ page }) => {
    await pastMidnight(page);
    assert.equal(await restOf(page), null, 'the rest that started at 23:58 is over');
    await logSet(page, 1);
    assert.equal((await sessionOf(page, NIGHT_ID)).sets['0_1'].done, true, 'set 2 was ticked');
    const rest = await restOf(page);
    assert.ok(rest, 'ticking a set at 00:01 starts a rest timer');
    assert.deepEqual({ id: rest.id, seconds: rest.seconds }, { id: NIGHT_ID, seconds: LEG_PRESS_REST });
    assert.equal(await page.locator('#clock').isVisible(), true, 'the running clock is on screen');
  });
});

test('[new] A4 a rest timer that is running across midnight stays on screen', async () => {
  await withApp(atNight('23:59:30'), async ({ page }) => {
    await pastMidnight(page, MORNING + 'T00:00:20'); // about 70 s of the 120 s rest are left
    await redraw(page);
    assert.equal((await restOf(page))?.id, NIGHT_ID, 'the rest timer is still stored');
    assert.equal(await count(page, '#app .timer #clock'), 1, 'the timer box still shows the running clock');
    assert.match(await page.locator('#clock').innerText(), /^01:\d\d$/, 'about 70 s are left on the clock');
  });
});

test('[keep] A4 a set logged just after midnight is stored in the session of the original date', async () => {
  await withApp(atNight(), async ({ page }) => {
    await pastMidnight(page);
    await logSet(page, 1, '42.5', '11');
    const all = (await h.stored(page)).sessions;
    assert.deepEqual(Object.keys(all), [NIGHT_ID], 'no session is created for the new date');
    const s = all[NIGHT_ID];
    assert.equal(s.date, NIGHT);
    assert.deepEqual({ weight: s.sets['0_1'].weight, reps: s.sets['0_1'].reps, done: s.sets['0_1'].done }, { weight: '42.5', reps: '11', done: true });
    assert.equal(s.sets['0_0'].done, true, 'the set from before midnight is untouched');
  });
});

test('[keep] A4 from 04:00 the same morning the page is log-only again until the new day\'s check is filled', async () => {
  await withApp(atNight(), async ({ page }) => {
    await pastMidnight(page);
    for (const time of ['04:00:00', '09:00:00']) {
      await jumpTo(page, MORNING + 'T' + time);
      await redraw(page);
      const mode = await workMode(page);
      assert.equal(mode.logOnlyText, true, time + ': 补记 / 仅补记 is shown');
      assert.doesNotMatch(mode.action, /完成第 \d+ 组/, time + ': the primary action is not 完成第 N 组');
      assert.equal(mode.timerBox, 0, time + ': no rest timer box');
    }
    await logSet(page, 1);
    assert.equal((await sessionOf(page, NIGHT_ID)).sets['0_1'].done, true, 'a set can still be logged at 09:00');
    assert.equal(await restOf(page), null, 'logging at 09:00 without a check starts no rest timer');
    // Fill today's check from the work page and come back.
    await h.act(page, 'check');
    assert.match(await h.text(page), /训练前检查/);
    for (const q of ['red', 'pain', 'neck', 'sleep', 'sore']) await h.act(page, 'answer ' + q + ' 0');
    assert.deepEqual((await h.stored(page)).recovery[MORNING], h.okCheck(), 'the check of the new day is complete');
    await h.act(page, 'back');
    await page.waitForSelector('#setAction');
    await h.act(page, 'move 1'); // 「下一项」: an exercise with open sets
    assertTraining(await workMode(page), 1, 'after the check of the new day');
    await logSet(page, 0);
    assert.equal((await restOf(page))?.id, NIGHT_ID, 'ticking starts a rest timer again');
  });
});

test('[keep] A4 resuming yesterday\'s unfinished session from home at 09:00 goes to the recovery check first', async () => {
  const seed = h.mkState({ recovery: { [NIGHT]: h.okCheck() },
    sessions: { [NIGHT_ID]: { date: NIGHT, day: 0, sets: { '0_0': h.set(40, 12, 3) }, finished: false, plan: planA(3) } } });
  await withApp({ seed, now: h.local(MORNING + 'T09:00:00') }, async ({ page }) => {
    const resume = page.locator(`button[data-act="resume ${NIGHT_ID}"]`);
    assert.equal(await resume.count(), 1, 'home offers to continue yesterday\'s session');
    await resume.click();
    assert.match(await h.text(page), /训练前检查/, 'the recovery check comes first');
    assert.equal(await count(page, '#setAction'), 0, 'not on the work page yet');
    assert.equal(await restOf(page), null);
  });
});

// ---- A5: a high pain score stops the rest timer --------------------------------------------------
async function scoreWhileResting(page, score) {
  const before = await startRest(page);
  await h.act(page, 'check');
  assert.match(await h.text(page), /训练前检查/);
  await page.selectOption('select[data-field="score"]', score);
  const after = await restOf(page); // read right after the change, before any timer runs
  assert.equal((await h.stored(page)).notes[D].pain, score, 'the score was stored');
  return { before, after };
}

test('[new] A5 choosing pain score 7 on the check page clears the running rest timer', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    const { after } = await scoreWhileResting(page, '7');
    assert.equal(after, null, 'the rest timer is removed from sessionStorage');
  });
});

test('[new] A5 choosing pain score 10 on the check page clears the running rest timer', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    const { after } = await scoreWhileResting(page, '10');
    assert.equal(after, null, 'the rest timer is removed from sessionStorage');
  });
});

test('[keep] A5 a pain score below 7 leaves the rest timer running', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    const { before, after } = await scoreWhileResting(page, '6');
    assert.deepEqual(after, before, 'the rest timer is unchanged');
    await h.act(page, 'back');
    assert.equal(await page.locator('#clock').isVisible(), true, 'back on the work page the clock is still running');
  });
});

// ---- A6-timer (i): screen wake lock --------------------------------------------------------------
// Runs in the page before the app. mode: 'grant' | 'reject' | 'missing'. Counters live on window.__wl.
function stubWakeLock(mode) {
  const wl = window.__wl = { mode, requests: [], releases: 0, held: 0 };
  if (mode === 'missing') { delete Navigator.prototype.wakeLock; return; }
  const api = {
    request(type) {
      wl.requests.push(type);
      if (mode === 'reject') return Promise.reject(new DOMException('wake lock refused', 'NotAllowedError'));
      const listeners = [];
      const sentinel = {
        type, released: false, onrelease: null,
        addEventListener(name, fn) { if (name === 'release' && typeof fn === 'function') listeners.push(fn); },
        removeEventListener(name, fn) { const k = listeners.indexOf(fn); if (k >= 0) listeners.splice(k, 1); },
        release() {
          wl.releases++;
          if (!sentinel.released) {
            sentinel.released = true; wl.held--;
            // Like the real API, tell listeners that the lock is gone.
            Promise.resolve().then(() => {
              const ev = { type: 'release', target: sentinel, currentTarget: sentinel };
              for (const fn of [sentinel.onrelease, ...listeners]) if (typeof fn === 'function') fn.call(sentinel, ev);
            });
          }
          return Promise.resolve();
        },
      };
      wl.held++;
      return Promise.resolve(sentinel);
    },
  };
  Object.defineProperty(navigator, 'wakeLock', { value: api, configurable: true });
}
const withWakeLock = (mode = 'grant') => ({ seed: daySeed(), init: stubWakeLock, initArg: mode });
const lockOf = async page => {
  await settle(page);
  return page.evaluate(() => ({ requests: window.__wl.requests.slice(), releases: window.__wl.releases, held: window.__wl.held }));
};
// Rest running with one screen lock held.
async function restWithLock(page) {
  await startRest(page);
  const lock = await lockOf(page);
  assert.deepEqual({ requests: lock.requests, held: lock.held }, { requests: ['screen'], held: 1 }, 'one screen wake lock is held while the rest runs');
}
// After the rest stopped: the one lock that was requested has been released and nothing new was requested.
async function assertReleased(page, why) {
  const lock = await lockOf(page);
  assert.ok(lock.releases >= 1, why + ': release() was called');
  assert.deepEqual({ requests: lock.requests, held: lock.held }, { requests: ['screen'], held: 0 }, why + ': no lock is held any more');
}

test('[new] A6-timer ticking a set requests one screen wake lock for the rest', async () => {
  await withApp(withWakeLock(), async ({ page }) => {
    assert.deepEqual(await lockOf(page), { requests: [], releases: 0, held: 0 }, 'no lock before any rest timer');
    await startRest(page);
    assert.deepEqual(await lockOf(page), { requests: ['screen'], releases: 0, held: 1 });
  });
});

test('[new] A6-timer starting the rest timer by hand (60 秒) also requests a screen wake lock', async () => {
  await withApp(withWakeLock(), async ({ page }) => {
    await openWork(page);
    await h.act(page, 'timer 60');
    assert.equal((await restOf(page))?.seconds, 60, 'the 60 s rest is running');
    assert.deepEqual(await lockOf(page), { requests: ['screen'], releases: 0, held: 1 });
  });
});

test('[new] A6-timer 「跳过」 (timer stop) releases the wake lock', async () => {
  await withApp(withWakeLock(), async ({ page }) => {
    await restWithLock(page);
    await h.act(page, 'timer stop');
    assert.equal(await restOf(page), null, 'the rest timer stopped');
    await assertReleased(page, 'after timer stop');
  });
});

test('[new] A6-timer un-ticking the set releases the wake lock', async () => {
  await withApp(withWakeLock(), async ({ page }) => {
    await restWithLock(page);
    await h.act(page, 'tick 0');
    assert.equal((await sessionOf(page, ID)).sets['0_0'].done, false, 'the set was un-ticked');
    assert.equal(await restOf(page), null, 'the rest timer stopped');
    await assertReleased(page, 'after un-ticking');
  });
});

test('[new] A6-timer the wake lock is released when the rest ends', async () => {
  await withApp(withWakeLock(), async ({ page }) => {
    await restWithLock(page);
    await page.clock.runFor(LEG_PRESS_REST * 1000 + 600);
    assert.equal(await restOf(page), null, 'the rest timer ended');
    await assertReleased(page, 'after the rest ended');
  });
});

test('[new] A6-timer 「+15 秒」 (timer add) keeps the held wake lock and requests no second one', async () => {
  await withApp(withWakeLock(), async ({ page }) => {
    await restWithLock(page);
    await h.act(page, 'timer add');
    await h.act(page, 'timer add');
    await page.clock.runFor(1100);
    assert.ok(await restOf(page), 'the rest timer is still running');
    assert.deepEqual(await lockOf(page), { requests: ['screen'], releases: 0, held: 1 });
  });
});

// Start, extend, skip, start again and let it end: the whole timer life cycle must work.
async function timerLifeCycle(page) {
  await startRest(page);
  await h.act(page, 'timer add');
  assert.ok(await restOf(page), 'the rest timer survives +15 秒');
  await h.act(page, 'timer stop');
  assert.equal(await restOf(page), null, '跳过 stops the rest timer');
  await h.act(page, 'tick 0'); // un-tick
  await h.act(page, 'tick 0'); // tick again -> a new rest
  assert.equal((await restOf(page))?.id, ID, 'ticking again starts a new rest');
  await page.clock.runFor(LEG_PRESS_REST * 1000 + 600);
  assert.equal(await restOf(page), null, 'the rest ends on its own');
  assert.equal((await toastOf(page)).text, '休息结束');
}

test('[keep] A6-timer the rest timer works when navigator.wakeLock does not exist', async () => {
  await withApp(withWakeLock('missing'), async ({ page }) => {
    assert.equal(await page.evaluate(() => navigator.wakeLock === undefined && !('wakeLock' in navigator)), true, 'the stub removed navigator.wakeLock');
    await timerLifeCycle(page);
  });
});

test('[keep] A6-timer the rest timer works when the wake lock request is rejected', async () => {
  await withApp(withWakeLock('reject'), async ({ page }) => {
    await timerLifeCycle(page);
    assert.equal((await lockOf(page)).held, 0);
  });
});

// ---- A6-timer (ii): overrun text ------------------------------------------------------------------
test('[new] A6-timer a rest that ended minutes before the app next updates says how long ago: 休息已结束 N 分 N 秒', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    await startRest(page);
    await page.clock.fastForward(300000); // the 120 s rest ended 180 s ago
    await page.clock.runFor(600);
    assert.equal(await restOf(page), null, 'the rest timer ended');
    const toast = await toastOf(page);
    assert.equal(toast.shown, true, 'a toast is shown');
    const m = toast.text.match(/休息已结束 (?:(\d+) 分 )?(\d+) 秒/);
    assert.ok(m, 'toast text "' + toast.text + '" matches /休息已结束 (\\d+ 分 )?\\d+ 秒/');
    const late = Number(m[1] || 0) * 60 + Number(m[2]);
    assert.ok(late >= 175 && late <= 185, 'the toast reports about 180 s (3 分 0 秒), got ' + late + ' s');
  });
});

test('[new] A6-timer a rest that ended 30 s before the app next updates says 休息已结束 with about 30 秒', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    await startRest(page);
    await page.clock.fastForward(150000); // the 120 s rest ended 30 s ago
    await page.clock.runFor(600);
    const toast = await toastOf(page);
    assert.equal(toast.shown, true, 'a toast is shown');
    const m = toast.text.match(/休息已结束 (?:(\d+) 分 )?(\d+) 秒/);
    assert.ok(m, 'toast text "' + toast.text + '" matches /休息已结束 (\\d+ 分 )?\\d+ 秒/');
    const late = Number(m[1] || 0) * 60 + Number(m[2]);
    assert.ok(late >= 25 && late <= 35, 'the toast reports about 30 s, got ' + late + ' s');
  });
});

test('[keep] A6-timer a rest that ends on time says exactly 休息结束', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    await startRest(page);
    await page.clock.runFor(LEG_PRESS_REST * 1000 + 600);
    assert.equal(await restOf(page), null, 'the rest timer ended');
    const toast = await toastOf(page);
    assert.deepEqual({ shown: toast.shown, text: toast.text }, { shown: true, text: '休息结束' });
  });
});

// ---- B5 (i): +15 秒 --------------------------------------------------------------------------------
// 90 s into the 120 s rest, press 「+15 秒」 once.
async function addFifteen(page) {
  await startRest(page);
  await page.clock.runFor(90000);
  const before = await restOf(page);
  assert.equal(before?.seconds, LEG_PRESS_REST, 'still the 120 s rest after 90 s');
  await h.act(page, 'timer add');
  return { before, after: await restOf(page) };
}

test('[new] B5 「+15 秒」 keeps the ring total of the rest at 120 s', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    const { before, after } = await addFifteen(page);
    assert.ok(after, 'the rest timer is still running');
    assert.equal(after.seconds, 120, 'seconds (the ring total) stays 120');
    assert.equal(after.id, ID);
    const moved = after.end - before.end;
    assert.ok(moved >= 15000 && moved <= 16000, 'the end moved 15 s later, got ' + moved + ' ms');
  });
});

test('[keep] B5 「+15 秒」 moves the end of the rest 15 s later', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    const { before, after } = await addFifteen(page);
    assert.ok(after, 'the rest timer is still running');
    assert.equal(after.id, ID);
    const moved = after.end - before.end;
    assert.ok(moved >= 15000 && moved <= 16000, 'the end moved 15 s later, got ' + moved + ' ms');
    assert.match(await page.locator('#clock').innerText(), /^00:4[0-5]$/, '30 s left + 15 s on the clock');
  });
});

// ---- B5 (ii): toast position while typing ------------------------------------------------------------
test('[new] B5 a toast raised while a field is focused gets inline bottom auto and an inline top', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    await openWork(page);
    await h.act(page, 'tick 0'); // reps are empty
    assert.deepEqual(await focused(page), { tag: 'INPUT', id: 'reps-0' }, 'the app focuses the empty reps field');
    const toast = await toastOf(page);
    assert.equal(toast.shown, true, 'a toast is shown');
    assert.match(toast.text, /请先填写实际次数或秒数/);
    assert.equal(toast.bottom, 'auto', 'inline style bottom is auto');
    assert.notEqual(toast.top, '', 'inline style top is set');
    const box = await page.locator('#toast').boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 844, 'the toast is inside the viewport');
    assert.equal((await sessionOf(page, ID))?.sets?.['0_0']?.done ?? false, false, 'nothing was ticked');
  });
});

test('[keep] B5 a toast with no field focused has no inline top or bottom, also after a toast raised while typing', async () => {
  await withApp({ seed: daySeed() }, async ({ page }) => {
    page.on('dialog', d => d.dismiss());
    await openWork(page);
    // 「请先记录至少一组」 is only reachable when the page offers 结束 without a done set.
    if (await h.has(page, 'finish')) {
      await h.act(page, 'finish');
      const first = await toastOf(page);
      assert.match(first.text, /请先记录至少一组/);
      assert.deepEqual({ top: first.top, bottom: first.bottom }, { top: '', bottom: '' });
    }
    await h.act(page, 'tick 0'); // reps are empty: toast while #reps-0 is focused
    assert.match((await toastOf(page)).text, /请先填写实际次数或秒数/);
    await page.fill('#reps-0', '12');
    await h.act(page, 'tick 0');
    assert.ok(await restOf(page), 'the rest timer runs');
    assert.notEqual((await focused(page)).tag, 'INPUT', 'no field is focused after ticking');
    await page.clock.runFor(LEG_PRESS_REST * 1000 + 600);
    assert.deepEqual(await toastOf(page), { shown: true, text: '休息结束', top: '', bottom: '' });
  });
});
