'use strict';
// Session regressions for 5.0.1:
//   A2  finished sessions stay finished while a done set remains; old unfinished sessions read as closed
//   A3  the progression hint and "上次" compare sessions with the same target
//   B2  correcting the reps of a ticked set keeps it ticked
//   B3  finishing with filled but unticked sets asks first
// "[new]" tests fail on 5.0.0, "[keep]" tests pass on both. All data below is fictional.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');

const REST = h.KEY + '-rest-v5';
const START = '2026-03-02'; // a Monday: Day A on 03-02 / 03-09 / 03-16, Day C on 03-06 / 03-13
const D = START, ID = D + '_0'; // "today" for the tests that log sets (openApp's default clock)

let server, browser;
before(async () => { server = await h.startServer(); browser = await h.launch(); });
after(async () => { await browser.close(); await server.close(); });

// ---- seeds -------------------------------------------------------------------------------------
// Plan snapshots exactly as the app stores them in weeks 1-5 (two sets per exercise, EN DASH ranges).
const TARGETS = {
  0: [['Seated Leg Press', '10–12'], ['Prone Leg Curl', '10–12'], ['Dumbbell Glute Bridge', '12–15'], ['Lat Pulldown', '10–12'],
    ['Chest Supported Row', '10–12'], ['Dead Bug', '8/侧'], ['Supported Triceps Kickback', '12–15']],
  2: [['Kettlebell Goblet Box Squat', '10–12'], ['Dumbbell Hip Thrust', '10–12'], ['Prone Leg Curl', '12–15'], ['Side Lying Hip Abduction', '15/侧'],
    ['Lat Pulldown', '10–12'], ['Dumbbell Bench Press', '10–12'], ['Bird Dog', '6–8/侧'], ['Lying Triceps Extension', '12–15']],
};
const weekOf = date => Math.floor((Date.parse(date) - Date.parse(START)) / 86400000 / 7) + 1;
const plan = (day, week) => ({ week, light: false, legacy: false,
  targets: Object.fromEntries(TARGETS[day].map(([name, range], i) => [i, { name, count: 2, range }])) });
// A stored session; finished unless `extra` says otherwise.
const session = (date, day, sets, extra = {}) => ({ date, day, sets, finished: true, plan: plan(day, weekOf(date)), ...extra });
const byId = list => Object.fromEntries(list.map(s => [s.date + '_' + s.day, s]));
// State for "today" (03-02, Day A, week 1) with a complete all-clear recovery check.
const todaySeed = (...list) => h.mkState({ recovery: { [D]: h.okCheck() }, sessions: byId(list) });

// ---- page helpers ------------------------------------------------------------------------------
async function withApp(opts, fn) {
  const app = await h.openApp(browser, server.url, opts);
  app.page.setDefaultTimeout(5000);
  try {
    assert.doesNotMatch(await h.text(app.page), /记录保护/, 'the seed must pass readData');
    assert.equal(await app.page.locator('#issue').isHidden(), true, 'no storage warning after loading the seed');
    await fn(app);
    assert.deepEqual(app.errors, [], 'no page errors');
  } finally { await app.context.close(); }
}
const sessionOf = async (page, id) => (await h.stored(page)).sessions[id];
const restOf = page => page.evaluate(k => JSON.parse(sessionStorage.getItem(k)), REST);
// Open one exercise of the current work page through the list.
async function showExercise(page, i) {
  await h.act(page, 'list');
  await h.act(page, 'move ' + i);
  await page.waitForSelector('#setAction');
}
// Home -> 「查看记录」 -> 「继续或编辑训练」 for a finished session of today.
async function reopen(page, id) {
  const view = page.locator(`button[data-act="detail ${id}"]`).first();
  assert.match(await view.innerText(), /查看记录/, 'home offers the finished session as 查看记录');
  await view.click();
  await h.act(page, 'resume ' + id);
  await page.waitForSelector('#setAction');
}
const rowOf = (page, j) => page.locator('.set').filter({ has: page.locator('#reps-' + j) });
// What the set row looks like to the user.
const rowState = async (page, j) => ({
  completed: await rowOf(page, j).evaluate(el => el.classList.contains('completed')),
  pressed: await rowOf(page, j).locator(`button[data-act="tick ${j}"]`).getAttribute('aria-pressed'),
});
// Put the caret at the end of a reps field and delete `count` characters; the field must end up empty.
async function emptyReps(page, j, count) {
  const field = page.locator('#reps-' + j);
  await field.focus();
  await field.press('End');
  for (let k = 0; k < count; k++) await field.press('Backspace');
  assert.equal(await field.inputValue(), '', 'the reps field is empty after deleting');
  return field;
}
// Log and tick set 1 of Seated Leg Press on a fresh Day A work page.
async function tickFirstSet(page) {
  await h.act(page, 'work');
  await showExercise(page, 0);
  await page.fill('#weight-0', '40');
  await page.fill('#reps-0', '12');
  await h.act(page, 'tick 0');
  assert.equal((await sessionOf(page, ID)).sets['0_0'].done, true, 'set 1 is ticked');
  assert.equal((await restOf(page))?.id, ID, 'ticking starts the rest timer');
}
// Record every dialog and answer it. Returns the list that fills up.
function answerDialogs(page, accept) {
  const seen = [];
  page.on('dialog', d => { seen.push({ type: d.type(), message: d.message() }); return accept ? d.accept() : d.dismiss(); });
  return seen;
}
// Which status word a piece of UI text shows ('已结束', '进行中', both joined, or the text itself when neither).
const status = t => ['已结束', '进行中'].filter(w => t.includes(w)).join('+') || t;
// Only the fields a test is about, so extra bookkeeping keys in a stored set do not matter.
const pick = (v, ...keys) => Object.fromEntries(keys.map(k => [k, v?.[k]]));

// ---- A2 (a): editing a finished session ----------------------------------------------------------
test('[new] A2a changing weight, reps or RIR of a done set keeps a finished session finished', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    const finished = {};
    await page.fill('#weight-0', '42.5');
    finished.afterWeight = (await sessionOf(page, ID)).finished;
    await page.fill('#reps-0', '11');
    finished.afterReps = (await sessionOf(page, ID)).finished;
    await page.selectOption('select[data-field="rir"][data-j="0"]', '2');
    const s = await sessionOf(page, ID);
    finished.afterRir = s.finished;
    assert.deepEqual(pick(s.sets['0_0'], 'weight', 'reps', 'rir', 'done'), { weight: '42.5', reps: '11', rir: '2', done: true }, 'the three edits were stored');
    assert.deepEqual(finished, { afterWeight: true, afterReps: true, afterRir: true });
  });
});

test('[new] A2a un-ticking a set of a finished session and ticking it again leaves the session finished', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    await h.act(page, 'tick 1');
    let s = await sessionOf(page, ID);
    assert.equal(s.sets['0_1'].done, false, 'set 2 was un-ticked');
    assert.equal(s.sets['0_0'].done, true, 'set 1 is still done');
    assert.equal(s.finished, false, 'a filled-in set without a tick is pending, so the session is open');
    await h.act(page, 'tick 1');
    s = await sessionOf(page, ID);
    assert.equal(s.sets['0_1'].done, true, 'set 2 is ticked again');
    assert.equal(s.finished, true, 'nothing is pending any more: finished again without tapping finish');
  });
});

test('[keep] A2a un-ticking the last done set reopens a finished session', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    await h.act(page, 'tick 0');
    const s = await sessionOf(page, ID);
    assert.deepEqual(pick(s.sets['0_0'], 'weight', 'reps', 'done'), { weight: '40', reps: '12', done: false }, 'the numbers stay as a draft');
    assert.equal(s.finished, false);
  });
});

// ---- A2 (b): old unfinished sessions are shown as closed -----------------------------------------
// One unfinished Day A session on 03-09 and one Day C session on 03-06 that has no `finished` key at all.
const openSessions = () => {
  const noFlag = session('2026-03-06', 2, { '0_0': h.set(20, 10, 3) });
  delete noFlag.finished;
  return h.mkState({ recovery: { '2026-03-06': h.okCheck(), '2026-03-09': h.okCheck() },
    sessions: byId([session('2026-03-09', 0, { '0_0': h.set(40, 12, 3) }, { finished: false }), noFlag]) });
};
// Calendar day details -> detail page -> history list, reading the status word shown for the 03-09 session.
async function statusEverywhere(page) {
  const seen = {};
  await h.act(page, 'cal 2026-03-09'); // week strip on the home page
  seen.calendar = status(await page.locator('button[data-act="detail 2026-03-09_0"]').first().innerText());
  await h.act(page, 'detail 2026-03-09_0');
  seen.detail = status(await h.text(page));
  await h.act(page, 'back');
  await h.act(page, 'me');
  await h.act(page, 'history');
  seen.history = status(await page.locator('button[data-act="detail 2026-03-09_0"]').first().innerText());
  seen.historyNoFinishedKey = status(await page.locator('button[data-act="detail 2026-03-06_2"]').first().innerText());
  return seen;
}

test('[new] A2b an unfinished session older than yesterday is shown as 已结束 in calendar, detail and history, without writing', async () => {
  const seed = JSON.stringify(openSessions());
  await withApp({ seed, now: h.local('2026-03-11T10:00:00') }, async ({ page }) => {
    const seen = await statusEverywhere(page);
    assert.equal(await h.raw(page), seed, 'viewing must not write anything');
    assert.deepEqual(seen, { calendar: '已结束', detail: '已结束', history: '已结束', historyNoFinishedKey: '已结束' });
  });
});

test('[keep] A2b an unfinished session from yesterday is still shown as 进行中', async () => {
  const seed = JSON.stringify(openSessions());
  await withApp({ seed, now: h.local('2026-03-10T10:00:00') }, async ({ page }) => {
    const { calendar, detail, history } = await statusEverywhere(page);
    assert.deepEqual({ calendar, detail, history }, { calendar: '进行中', detail: '进行中', history: '进行中' });
    assert.equal(await h.raw(page), seed, 'viewing must not write anything');
  });
});

// ---- A3: progression hint compares sessions with the same target ----------------------------------
// Prone Leg Curl is Day A index 1 ('10–12') and Day C index 2 ('12–15'). Today is Day A, 03-16, week 3.
const A1 = '2026-03-02', A2 = '2026-03-09', C2 = '2026-03-13', TODAY_A = '2026-03-16';
const sets = (i, list) => Object.fromEntries(list.map(([w, r, rir], j) => [i + '_' + j, h.set(w, r, rir)]));
const curlA = (date, list, extra) => session(date, 0, sets(1, list), extra);
const curlC = (date, list, extra) => session(date, 2, sets(2, list), extra);
const hintSeed = (...list) => h.mkState({ sessions: byId(list),
  recovery: Object.fromEntries([...list.map(s => s.date), TODAY_A].map(d => [d, h.okCheck()])) });
const hit = [[40, 12, 3], [40, 12, 3]]; // both sets at the upper bound of 10–12 with RIR 3
// Open today's Day A work page on Prone Leg Curl and return what it shows.
async function legCurlPage(page) {
  await h.act(page, 'work');
  await showExercise(page, 1);
  assert.match(await h.text(page), /Prone Leg Curl/, 'the work page shows Prone Leg Curl');
  return { hint: (await page.locator('#app .notice').allInnerTexts()).join('\n'), targets: await page.locator('#app .targets').innerText() };
}
// A3 fixtures exercise the original 12-week prescription and its week-6 changes.
const classicDay = (seed, date) => ({ seed, now: h.local(date + 'T10:00:00'), extra: { [h.KEY + '-program']: 'classic' } });
const atDayA = seed => classicDay(seed, TODAY_A);

test('[new] A3 two qualifying Day A sessions give 连续两次达标 even with a newer Day C session of the same exercise', async () => {
  const seed = hintSeed(curlA(A1, hit), curlA(A2, hit), curlC(C2, [[30, 15, 3], [30, 15, 3]]));
  await withApp(atDayA(seed), async ({ page }) => {
    const { hint } = await legCurlPage(page);
    assert.match(hint, /连续两次达标/);
    assert.doesNotMatch(hint, /先稳住动作和次数/);
  });
});

test('[keep] A3 history only from the other day (different target) renders and says 先稳住动作和次数', async () => {
  const seed = hintSeed(curlC(C2, [[30, 15, 3], [30, 15, 3]]));
  await withApp(atDayA(seed), async ({ page, errors }) => {
    const { hint } = await legCurlPage(page);
    assert.deepEqual(errors, [], 'the work page must not throw');
    assert.match(hint, /先稳住动作和次数/);
    assert.doesNotMatch(hint, /连续两次达标|从轻负重开始/);
  });
});

test('[keep] A3 no history at all says 从轻负重开始', async () => {
  await withApp(atDayA(hintSeed()), async ({ page }) => {
    const { hint } = await legCurlPage(page);
    assert.match(hint, /从轻负重开始/);
    assert.doesNotMatch(hint, /连续两次达标|先稳住动作和次数/);
  });
});

test('[keep] A3 reps below the upper bound in one of the two same-target sessions says 先稳住动作和次数', async () => {
  const short = [[40, 12, 3], [40, 11, 3]];
  const cases = {
    'latest Day A session short': hintSeed(curlA(A1, hit), curlA(A2, short)),
    'older Day A session short, plus a newer Day C session': hintSeed(curlA(A1, short), curlA(A2, hit), curlC(C2, [[30, 15, 3], [30, 15, 3]])),
  };
  for (const [name, seed] of Object.entries(cases)) {
    await withApp(atDayA(seed), async ({ page }) => {
      const { hint } = await legCurlPage(page);
      assert.match(hint, /先稳住动作和次数/, name);
      assert.doesNotMatch(hint, /连续两次达标/, name);
    });
  }
});

test('[new] A3 上次 shows the last set of the most recent same-target session, not the other day', async () => {
  const seed = hintSeed(curlA(A2, [[42.5, 12, 3], [42.5, 10, 3]]), curlC(C2, [[30, 15, 3], [30, 14, 3]]));
  await withApp(atDayA(seed), async ({ page }) => {
    const { targets } = await legCurlPage(page);
    assert.match(targets, /上次/);
    assert.match(targets, /42\.5 lb × 10 次/, 'last set of the Day A session on 03-09');
    assert.doesNotMatch(targets, /30 lb/, 'not the Day C session');
  });
});

test('[new] A3 old unfinished (closed) sessions count for the hint like finished ones', async () => {
  const seed = JSON.stringify(hintSeed(curlA(A1, hit, { finished: false }), curlA(A2, hit, { finished: false })));
  await withApp(atDayA(seed), async ({ page }) => {
    const { hint } = await legCurlPage(page);
    assert.equal(await h.raw(page), seed, 'closing is display only; nothing is written');
    assert.match(hint, /连续两次达标/);
  });
});

// ---- B2: correcting reps of a ticked set ----------------------------------------------------------
test('[new] B2 retyping the reps of a ticked set keeps it ticked and the rest timer running', async () => {
  await withApp({ seed: todaySeed() }, async ({ page }) => {
    await tickFirstSet(page);
    const field = await emptyReps(page, 0, 2);
    await field.pressSequentially('10');
    assert.equal(await field.inputValue(), '10');
    const v = (await sessionOf(page, ID)).sets['0_0'], timer = await restOf(page);
    assert.deepEqual({ reps: v.reps, done: v.done, row: await rowState(page, 0), timerFor: timer?.id ?? null },
      { reps: '10', done: true, row: { completed: true, pressed: 'true' }, timerFor: ID });
    assert.ok(timer.end > await page.evaluate(() => Date.now()), 'the rest timer has not run out');
  });
});

test('[keep] B2 an emptied reps field is stored as an unticked draft and stays one after leaving', async () => {
  await withApp({ seed: todaySeed() }, async ({ page }) => {
    await tickFirstSet(page);
    await emptyReps(page, 0, 2);
    const draft = { reps: '', done: false };
    const storedSet = async () => pick((await sessionOf(page, ID)).sets['0_0'], 'reps', 'done');
    assert.deepEqual(await storedSet(), draft, 'while the field is empty');
    await h.act(page, 'home');
    await page.waitForSelector('.weekstrip');
    assert.deepEqual(await storedSet(), draft, 'after leaving the work page');
    await h.act(page, 'work');
    await page.waitForSelector('#reps-0');
    assert.equal(await page.locator('#reps-0').inputValue(), '');
    assert.deepEqual(await rowState(page, 0), { completed: false, pressed: 'false' });
    assert.deepEqual(await storedSet(), draft, 'after coming back');
  });
});

test('[new] B2 retyping the reps of the only done set of a finished session leaves it finished', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    const field = await emptyReps(page, 0, 2);
    await field.pressSequentially('10');
    const s = await sessionOf(page, ID);
    assert.deepEqual({ reps: s.sets['0_0'].reps, done: s.sets['0_0'].done, finished: s.finished }, { reps: '10', done: true, finished: true });
  });
});

test('[keep] B2 typing and retyping reps in a set that was never ticked does not tick it', async () => {
  await withApp({ seed: todaySeed() }, async ({ page }) => {
    await tickFirstSet(page); // a ticked neighbour, so a running timer exists
    await page.locator('#reps-1').pressSequentially('12');
    const field = await emptyReps(page, 1, 2);
    await field.pressSequentially('10');
    const s = await sessionOf(page, ID);
    assert.equal(s.sets['0_1'].reps, '10');
    assert.notEqual(s.sets['0_1'].done, true, 'set 2 was never ticked');
    assert.deepEqual(await rowState(page, 1), { completed: false, pressed: 'false' });
    assert.equal(s.sets['0_0'].done, true, 'set 1 is untouched');
  });
});

// ---- B3: finish with unticked filled sets ---------------------------------------------------------
test('[new] B3 finishing with a filled but unticked set asks first; cancelling keeps the session open on the work page', async () => {
  await withApp({ seed: todaySeed() }, async ({ page }) => {
    const dialogs = answerDialogs(page, false);
    await tickFirstSet(page);
    await page.fill('#reps-1', '12'); // filled, not ticked
    await h.act(page, 'finish');
    assert.equal(dialogs.length, 1, 'finish must open one confirm dialog');
    assert.equal(dialogs[0].type, 'confirm');
    assert.match(dialogs[0].message, /没有勾选/);
    const s = await sessionOf(page, ID);
    assert.notEqual(s.finished, true, 'cancelled: not finished');
    assert.equal(await h.has(page, 'finish'), true, 'still on the work page');
    assert.equal(await page.locator('#reps-1').inputValue(), '12', 'the draft is still there');
  });
});

test('[new] B3 accepting the question finishes the session (draft in another exercise)', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '1_0': h.set(35, 12, undefined, false) }, { finished: false }));
  await withApp({ seed }, async ({ page }) => {
    const dialogs = answerDialogs(page, true);
    await h.act(page, 'work');
    await page.waitForSelector('#setAction');
    await h.act(page, 'finish');
    assert.equal(dialogs.length, 1, 'finish must open one confirm dialog');
    assert.match(dialogs[0].message, /没有勾选/);
    const s = await sessionOf(page, ID);
    assert.equal(s.finished, true, 'accepted: finished');
    assert.deepEqual(pick(s.sets['1_0'], 'weight', 'reps', 'done'), { weight: '35', reps: '12', done: false }, 'the unticked set stays a draft');
  });
});

test('[keep] B3 finishing without filled unticked sets shows no dialog', async () => {
  await withApp({ seed: todaySeed() }, async ({ page }) => {
    const dialogs = answerDialogs(page, true);
    await tickFirstSet(page);
    await h.act(page, 'finish');
    assert.deepEqual(dialogs, []);
    assert.equal((await sessionOf(page, ID)).finished, true);
  });
});

test('[keep] B3 a row with only a weight (no reps) does not trigger the dialog', async () => {
  await withApp({ seed: todaySeed() }, async ({ page }) => {
    const dialogs = answerDialogs(page, true);
    await tickFirstSet(page);
    await page.fill('#weight-1', '40');
    await h.act(page, 'finish');
    assert.deepEqual(dialogs, []);
    const s = await sessionOf(page, ID);
    assert.equal(s.finished, true);
    assert.deepEqual(pick(s.sets['0_1'], 'weight', 'reps', 'done'), { weight: '40', reps: '', done: false });
  });
});

// ---- B3 x A2: drafts in a session that is already finished ----------------------------------------
// A set that is filled in but not ticked reopens a finished session, so it goes through the finish question again.
const SAVED = { act: 'detail ' + ID, label: '查看已保存记录' }, UNSAVED = { act: 'finish', label: '结束并保存本次训练' };
const footer = async page => {
  const b = page.locator('button.finishAction');
  return { act: await b.getAttribute('data-act'), label: (await b.innerText()).trim() };
};

test('[new] B3 a finished session with a newly filled, unticked set asks again; ticking the set settles it', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    const dialogs = answerDialogs(page, false);
    await reopen(page, ID);
    await showExercise(page, 0);
    assert.deepEqual(await footer(page), SAVED, 'nothing pending in a finished session');
    await page.fill('#weight-1', '40');
    await page.fill('#reps-1', '12'); // filled, not ticked
    assert.equal((await sessionOf(page, ID)).finished, false, 'the pending set reopens the session');
    assert.deepEqual(await footer(page), UNSAVED, 'the footer offers to finish again while a draft is pending');
    await page.locator('button.finishAction').click();
    assert.equal(dialogs.length, 1, 'finish must open one confirm dialog');
    assert.match(dialogs[0].message, /没有勾选/);
    assert.equal(await h.has(page, 'finish'), true, 'cancelled: still on the work page');
    await h.act(page, 'tick 1');
    const s = await sessionOf(page, ID);
    assert.equal(s.sets['0_1'].done, true, 'set 2 is ticked now');
    assert.equal(s.finished, true, 'finished again once nothing is pending');
    assert.deepEqual(await footer(page), SAVED, 'no draft left');
  });
});

test('[new] B3 un-ticking a set of a finished session brings the question back; accepting keeps the draft and saves', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    const dialogs = answerDialogs(page, true);
    await reopen(page, ID);
    await showExercise(page, 0);
    await h.act(page, 'tick 1'); // un-tick: the row keeps its numbers
    assert.equal((await sessionOf(page, ID)).finished, false, 'the un-ticked set is pending');
    assert.deepEqual(await footer(page), UNSAVED);
    await page.locator('button.finishAction').click();
    assert.equal(dialogs.length, 1, 'finish must open one confirm dialog');
    assert.match(dialogs[0].message, /没有勾选/);
    await page.waitForSelector(`button[data-act="resume ${ID}"]`); // the saved record
    const s = await sessionOf(page, ID);
    assert.equal(s.finished, true);
    assert.deepEqual(pick(s.sets['0_1'], 'reps', 'done'), { reps: '12', done: false }, 'the unticked set stays a draft');
  });
});

// ---- A3 in weeks 1-5: every exercise is prescribed two sets ----------------------------------------
// Dumbbell Bench Press is Day C index 5 (2 sets in the plan table) and the manual swap on Day B, index 8
// (3 sets in the table). Both are '10–12', so until week 5 the two days show the same target.
const benchC = (date, list) => session(date, 2, sets(5, list));
const benchB = (date, list) => ({ date, day: 1, sets: sets(8, list), finished: true,
  plan: { week: weekOf(date), light: false, legacy: false, targets: { 8: { name: 'Dumbbell Bench Press', count: list.length, range: '10–12' } } } });
const benchSeed = (today, ...list) => h.mkState({ sessions: byId(list),
  recovery: Object.fromEntries([...list.map(s => s.date), today].map(d => [d, h.okCheck()])) });
const benchHit = [[20, 12, 3], [20, 12, 3]]; // both sets at the upper bound with RIR 3
// Open today's Day C work page on Dumbbell Bench Press and return what it shows.
async function benchPage(page) {
  await h.act(page, 'work');
  await showExercise(page, 5);
  assert.match(await h.text(page), /Dumbbell Bench Press/, 'the work page shows Dumbbell Bench Press');
  return { hint: (await page.locator('#app .notice').allInnerTexts()).join('\n'), targets: await page.locator('#app .targets').innerText() };
}

// 5.0.0 compared every earlier session of the exercise, so this one holds on 5.0.0 as well.
test('[keep] A3 in weeks 1–5 a newer Day B session with the same shown target is not skipped', async () => {
  const today = '2026-03-27'; // Friday of week 4, Day C
  const seed = benchSeed(today, benchC('2026-03-13', benchHit), benchC('2026-03-20', benchHit), benchB('2026-03-25', [[20, 10, 1], [20, 10, 1]]));
  await withApp(classicDay(seed, today), async ({ page }) => {
    const { hint, targets } = await benchPage(page);
    assert.match(targets, /2 组 × 10–12/, 'today is two sets of 10–12, exactly what the Day B session was');
    assert.match(targets, /× 10 次/, '上次 is the newer Day B session');
    assert.match(hint, /先稳住动作和次数/, 'the newest session with this target missed it');
    assert.doesNotMatch(hint, /连续两次达标/);
  });
});

test('[new] A3 from week 6 the same exercise with another set count on Day B is compared separately', async () => {
  const today = '2026-04-24'; // Friday of week 8, Day C: bench press is 2 sets here and 3 sets on Day B
  const seed = benchSeed(today, benchC('2026-04-10', benchHit), benchC('2026-04-17', benchHit),
    benchB('2026-04-22', [[20, 10, 1], [20, 10, 1], [20, 10, 1]]));
  await withApp(classicDay(seed, today), async ({ page }) => {
    const { hint, targets } = await benchPage(page);
    assert.match(targets, /2 组 × 10–12/);
    assert.match(targets, /× 12 次/, '上次 is the last Day C session');
    assert.match(hint, /连续两次达标/);
  });
});

// 5.0.0 reopened a finished session on any edit, so these two hold on 5.0.0 as well.
test('[keep] B3 a finished session left by the back button with a new unticked set is open on home and offered the next day', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3) }));
  let left;
  await withApp({ seed }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    await page.fill('#weight-1', '40');
    await page.fill('#reps-1', '12'); // filled, not ticked
    await h.act(page, 'home'); // the back button at the top of the work page
    assert.match(await h.text(page), /今天/);
    assert.equal(await h.has(page, 'begin 0'), true, 'home offers to continue the session');
    assert.equal(await h.has(page, 'detail ' + ID), false, 'it is not presented as a saved record');
    left = await h.raw(page);
    assert.equal(JSON.parse(left).sessions[ID].finished, false);
  });
  await withApp({ seed: left, now: h.local('2026-03-03T09:00:00') }, async ({ page }) => {
    assert.equal(await h.has(page, 'resume ' + ID), true, 'the next day home offers 继续昨天');
  });
});

test('[new] B3 a finished session whose accepted draft is still there stays finished when another set is corrected', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 10, undefined, false) }));
  await withApp({ seed }, async ({ page }) => {
    const dialogs = answerDialogs(page, true);
    await reopen(page, ID);
    await showExercise(page, 0);
    assert.deepEqual(await footer(page), SAVED, 'the draft was accepted when the session was finished');
    await page.fill('#weight-0', '42.5');
    await page.fill('#reps-0', '11');
    const s = await sessionOf(page, ID);
    assert.deepEqual(pick(s.sets['0_0'], 'weight', 'reps', 'done'), { weight: '42.5', reps: '11', done: true });
    assert.equal(s.finished, true, 'no new pending set, so the session stays finished');
    assert.deepEqual(await footer(page), SAVED);
    assert.deepEqual(dialogs, []);
  });
});

// ---- A3: the target a session showed, and how old it is -----------------------------------------------
// A stored session of one exercise with an explicit shown set count (and optionally a reduced day).
const shown = (date, day, i, name, range, list, { count = list.length, light = false, week = weekOf(date) } = {}) => ({ date, day, sets: sets(i, list),
  finished: true, plan: { week, light, legacy: false, targets: { [i]: { name, count, range } } } });
const recoveryFor = (today, list) => Object.fromEntries([...list.map(s => s.date), today].map(d => [d, h.okCheck()]));
async function exercisePage(page, i, name) {
  await h.act(page, 'work');
  await showExercise(page, i);
  assert.match(await h.text(page), new RegExp(name), 'the work page shows ' + name);
  return { hint: (await page.locator('#app .notice').allInnerTexts()).join('\n'), targets: await page.locator('#app .targets').innerText() };
}

test('[keep] A3 after a new cycle starts, sessions from two months ago do not produce 连续两次达标', async () => {
  // Leg press: on target with 2 sets in weeks 1-2, then 3 sets at 40 lb that fell short. A new cycle starts today.
  const today = '2026-04-27', press = (date, list) => shown(date, 0, 0, 'Seated Leg Press', '10–12', list);
  const list = [press('2026-03-02', [[25, 12, 3], [25, 12, 3]]), press('2026-03-09', [[25, 12, 3], [25, 12, 3]]),
    press('2026-04-13', [[40, 10, 1], [40, 9, 0], [40, 8, 0]]), press('2026-04-20', [[40, 10, 1], [40, 9, 0], [40, 8, 0]])];
  const seed = h.mkState({ startDate: today, sessions: byId(list), recovery: recoveryFor(today, list) });
  await withApp(classicDay(seed, today), async ({ page }) => {
    const { hint, targets } = await exercisePage(page, 0, 'Seated Leg Press');
    assert.match(targets, /2 组 × 10–12/, 'week 1 of the new cycle is two sets again');
    assert.match(targets, /40 lb × 8 次/, '上次 is last week, not two months ago');
    assert.match(hint, /先稳住动作和次数/);
    assert.doesNotMatch(hint, /连续两次达标/);
  });
});

test('[keep] A3 a reduced Day B session that showed the same target and missed it holds the hint back on Day C', async () => {
  // Week 8: Lying Triceps Extension is 2 sets on Day C (index 7) and 3 on Day B (index 9), 2 on a reduced day.
  const today = '2026-04-24', name = 'Lying Triceps Extension';
  const list = [shown('2026-04-10', 2, 7, name, '12–15', [[25, 15, 3], [25, 15, 3]]), shown('2026-04-17', 2, 7, name, '12–15', [[25, 15, 3], [25, 15, 3]]),
    shown('2026-04-22', 1, 9, name, '12–15', [[25, 11, 1], [25, 10, 0]], { light: true })];
  const seed = h.mkState({ sessions: byId(list), recovery: recoveryFor(today, list), light: { '2026-04-22': true } });
  await withApp(classicDay(seed, today), async ({ page }) => {
    const { hint, targets } = await exercisePage(page, 7, name);
    assert.match(targets, /2 组 × 12–15/);
    assert.match(targets, /× 10 次/, '上次 is Wednesday, which showed the same target');
    assert.match(hint, /先稳住动作和次数/);
    assert.doesNotMatch(hint, /连续两次达标/);
  });
});

test('[new] A3 when the set count has just changed, 上次 still comes from the newest session with the same rep range', async () => {
  // First Day A of week 6: Prone Leg Curl goes from 2 to 3 sets of 10–12. Day C does it at 12–15.
  const today = '2026-04-06', a = (date, list) => shown(date, 0, 1, 'Prone Leg Curl', '10–12', list), c = (date, list) => shown(date, 2, 2, 'Prone Leg Curl', '12–15', list);
  const list = [a('2026-03-23', [[35, 12, 3], [35, 11, 3]]), c('2026-03-27', [[25, 15, 3], [25, 15, 3]]),
    a('2026-03-30', [[35, 12, 3], [35, 12, 3]]), c('2026-04-03', [[25, 15, 3], [25, 14, 3]])];
  const seed = h.mkState({ sessions: byId(list), recovery: recoveryFor(today, list) });
  await withApp(classicDay(seed, today), async ({ page }) => {
    const { hint, targets } = await exercisePage(page, 1, 'Prone Leg Curl');
    assert.match(targets, /3 组 × 10–12/);
    assert.match(targets, /35 lb × 12 次/, 'last Monday, not Friday with the other rep range');
    assert.doesNotMatch(hint, /连续两次达标/, 'no session has shown three sets yet');
  });
});

// ---- A3: sessions that must keep holding the hint back -------------------------------------------------
// Leg press on Day A (index 0) at 40 lb: two sets of 10–12 until week 5, three from week 6.
const press = (date, list, opts) => shown(date, 0, 0, 'Seated Leg Press', '10–12', list, opts);
const pressHit3 = [[40, 12, 3], [40, 12, 3], [40, 12, 3]], pressHit2 = pressHit3.slice(0, 2), pressMiss3 = [[40, 9, 1], [40, 8, 0], [40, 7, 0]];

for (const [what, reduced, last] of [['missed its target', [[40, 8, 0], [40, 7, 0]], /40 lb × 7 次/], ['went well', pressHit2, null]]) {
  test(`[keep] A3 a reduced day that ${what} holds the hint back the week after`, async () => {
    // Weeks 7 and 8 on target, week 9 with 今天减量 (two sets shown). Today is the Monday of week 10.
    const today = '2026-05-04';
    const list = [press('2026-04-13', pressHit3), press('2026-04-20', pressHit3), press('2026-04-27', reduced, { light: true })];
    const seed = h.mkState({ sessions: byId(list), recovery: recoveryFor(today, list), light: { '2026-04-27': true } });
    await withApp(classicDay(seed, today), async ({ page }) => {
      const { hint, targets } = await exercisePage(page, 0, 'Seated Leg Press');
      assert.match(targets, /3 组 × 10–12/);
      if (last) assert.match(targets, last, '上次 is the reduced day, the most recent session');
      assert.match(hint, /先稳住动作和次数/);
      assert.doesNotMatch(hint, /连续两次达标/);
    });
  });
}

test('[keep] A3 a reduced day of the other training day holds the hint back as well', async () => {
  // Wednesday of week 9: Lying Triceps Extension is three sets on Day B (index 9). Friday of week 8 was a reduced Day C (one set).
  const today = '2026-04-29', name = 'Lying Triceps Extension', hit = [[25, 15, 3], [25, 15, 3], [25, 15, 3]];
  const list = [shown('2026-04-15', 1, 9, name, '12–15', hit), shown('2026-04-22', 1, 9, name, '12–15', hit),
    shown('2026-04-24', 2, 7, name, '12–15', [[25, 10, 0]], { light: true })];
  const seed = h.mkState({ sessions: byId(list), recovery: recoveryFor(today, list), light: { '2026-04-24': true } });
  await withApp(classicDay(seed, today), async ({ page }) => {
    const { hint, targets } = await exercisePage(page, 9, name);
    assert.match(targets, /3 组 × 12–15/);
    assert.match(targets, /× 10 次/, '上次 is the reduced Friday');
    assert.match(hint, /先稳住动作和次数/);
    assert.doesNotMatch(hint, /连续两次达标/);
  });
});

for (const [what, over] of [['a new cycle starts', { startDate: '2026-04-20' }], ['the week is fixed at 5', { weekOverride: '5' }]]) {
  test(`[keep] A3 when ${what}, last week's missed three-set sessions hold the hint back`, async () => {
    // On target with two sets in weeks 4-5, short of it with three sets in weeks 6-7. Today shows two sets again.
    const today = '2026-04-20';
    const list = [press('2026-03-23', pressHit2), press('2026-03-30', pressHit2), press('2026-04-06', pressMiss3), press('2026-04-13', pressMiss3)];
    const seed = h.mkState({ ...over, sessions: byId(list), recovery: recoveryFor(today, list) });
    await withApp(classicDay(seed, today), async ({ page }) => {
      const { hint, targets } = await exercisePage(page, 0, 'Seated Leg Press');
      assert.match(targets, /2 组 × 10–12/);
      assert.match(targets, /40 lb × 7 次/, '上次 is last week');
      assert.match(hint, /先稳住动作和次数/);
      assert.doesNotMatch(hint, /连续两次达标/);
    });
  });
}

test('[keep] A3 two sessions on target in the new cycle give 连续两次达标 again', async () => {
  const today = '2026-05-04';
  const list = [press('2026-04-06', pressMiss3), press('2026-04-13', pressMiss3), press('2026-04-20', pressHit2), press('2026-04-27', pressHit2)];
  const seed = h.mkState({ startDate: '2026-04-20', sessions: byId(list), recovery: recoveryFor(today, list) });
  await withApp(classicDay(seed, today), async ({ page }) => {
    const { hint, targets } = await exercisePage(page, 0, 'Seated Leg Press');
    assert.match(targets, /2 组 × 10–12/);
    assert.match(hint, /连续两次达标/);
  });
});

// ---- B2 x B3: a ticked set under correction while another set is filled in ------------------------------
// The reps of a ticked set are deleted, another set is typed in and left unticked, then the reps are typed again.
async function correctAround(page) {
  await reopen(page, ID);
  await showExercise(page, 0);
  await emptyReps(page, 0, 2); // set 1 is being corrected
  await page.fill('#weight-1', '40');
  await page.locator('#reps-1').pressSequentially('10'); // set 2: filled, not ticked
}
const afterCorrection = async page => {
  const s = await sessionOf(page, ID);
  return { set1: pick(s.sets['0_0'], 'reps', 'done'), set2: pick(s.sets['0_1'], 'reps', 'done'), finished: s.finished, footer: await footer(page) };
};
const PENDING = { set1: { reps: '11', done: true }, set2: { reps: '10', done: false }, finished: false, footer: UNSAVED };

test('[new] B2 retyping the reps of a ticked set does not finish the session over a set filled in meanwhile, also after answering no', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '1_0': h.set(30, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    const dialogs = answerDialogs(page, false);
    await correctAround(page);
    assert.equal((await sessionOf(page, ID)).finished, false, 'the pending set reopens the session');
    await page.locator('button.finishAction').click();
    assert.equal(dialogs.length, 1, 'the footer asks about the unticked set');
    await page.locator('#reps-0').pressSequentially('11'); // back to set 1
    assert.deepEqual(await afterCorrection(page), PENDING, 'set 1 is ticked again, set 2 is still pending, the session stays open');
    await h.act(page, 'tick 1');
    assert.equal((await sessionOf(page, ID)).finished, true, 'finished again once set 2 is ticked');
    assert.deepEqual(await footer(page), SAVED);
  });
});

test('[new] B2 the same when the corrected set is the only ticked one', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    await correctAround(page);
    await page.locator('#reps-0').pressSequentially('11');
    assert.deepEqual(await afterCorrection(page), PENDING, 'set 1 is ticked again, set 2 is still pending, the session stays open');
    await h.act(page, 'tick 1');
    assert.equal((await sessionOf(page, ID)).finished, true, 'finished again once set 2 is ticked');
    assert.deepEqual(await footer(page), SAVED);
  });
});

// A session that was finished with an unticked set (the question was accepted then): set 1 ticked, set 2 a draft.
const acceptedSeed = () => todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 10, undefined, false) }));

test('[new] B3 a session finished with an accepted unticked set is finished again after its only ticked set is corrected or re-ticked', async () => {
  await withApp({ seed: acceptedSeed() }, async ({ page }) => {
    const dialogs = answerDialogs(page, false);
    await reopen(page, ID);
    await showExercise(page, 0);
    const field = await emptyReps(page, 0, 2);
    assert.equal((await sessionOf(page, ID)).finished, false, 'no ticked set is left while the field is empty');
    await field.pressSequentially('11');
    assert.equal((await sessionOf(page, ID)).finished, true, 'corrected: finished again, the accepted set is not new');
    await h.act(page, 'tick 0');
    assert.equal((await sessionOf(page, ID)).finished, false, 'un-ticked: open');
    await h.act(page, 'tick 0');
    const s = await sessionOf(page, ID);
    assert.equal(s.finished, true, 'ticked again: finished');
    assert.deepEqual(pick(s.sets['0_0'], 'reps', 'done'), { reps: '11', done: true });
    assert.deepEqual(pick(s.sets['0_1'], 'reps', 'done'), { reps: '10', done: false }, 'the accepted set is untouched');
    assert.deepEqual(await footer(page), SAVED);
    assert.deepEqual(dialogs, []);
  });
});

test('[new] B3 but it stays open when the accepted unticked set was changed in the meantime', async () => {
  await withApp({ seed: acceptedSeed() }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    await emptyReps(page, 0, 2); // set 1 under correction: the session is open
    await (await emptyReps(page, 1, 2)).pressSequentially('12'); // the unticked set now says 12 instead of 10
    await page.locator('#reps-0').pressSequentially('11');
    const s = await sessionOf(page, ID);
    assert.deepEqual(pick(s.sets['0_0'], 'reps', 'done'), { reps: '11', done: true }, 'set 1 is ticked again');
    assert.deepEqual(pick(s.sets['0_1'], 'reps', 'done'), { reps: '12', done: false });
    assert.equal(s.finished, false, 'the changed set was never accepted');
    assert.deepEqual(await footer(page), UNSAVED);
  });
});

test('[keep] B3 changing the numbers of an accepted unticked set reopens the finished session', async () => {
  await withApp({ seed: acceptedSeed() }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    await page.locator('#reps-1').press('End');
    await page.locator('#reps-1').press('Backspace'); // 10 -> 1
    assert.equal((await sessionOf(page, ID)).finished, false, 'the unticked set no longer says what was accepted');
    await page.locator('#reps-1').pressSequentially('5'); // 15
    const s = await sessionOf(page, ID);
    assert.deepEqual(pick(s.sets['0_1'], 'reps', 'done'), { reps: '15', done: false });
    assert.equal(s.finished, false);
    assert.deepEqual(await footer(page), UNSAVED);
  });
});

test('[new] B3 a session that finished again by itself reopens when its unticked set is changed afterwards', async () => {
  await withApp({ seed: acceptedSeed() }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    await h.act(page, 'tick 0'); // open: no ticked set
    await (await emptyReps(page, 1, 2)).pressSequentially('15'); // the accepted 10 now says 15
    await h.act(page, 'tick 0');
    assert.equal((await sessionOf(page, ID)).finished, false, 'the changed set was never accepted');
    await page.locator('#reps-1').press('End');
    await page.locator('#reps-1').press('Backspace'); // 15 -> 1
    await page.locator('#reps-1').pressSequentially('0'); // 10: back to what was accepted
    assert.equal((await sessionOf(page, ID)).finished, true, 'finished again by itself');
    await page.locator('#reps-1').pressSequentially('0'); // 100
    const s = await sessionOf(page, ID);
    assert.deepEqual(pick(s.sets['0_1'], 'reps', 'done'), { reps: '100', done: false });
    assert.equal(s.finished, false, 'changed again: open, the footer will ask');
    assert.deepEqual(await footer(page), UNSAVED);
  });
});
