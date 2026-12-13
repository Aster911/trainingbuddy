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

test('[new] A2a un-ticking one of several done sets keeps a finished session finished', async () => {
  const seed = todaySeed(session(D, 0, { '0_0': h.set(40, 12, 3), '0_1': h.set(40, 12, 3) }));
  await withApp({ seed }, async ({ page }) => {
    await reopen(page, ID);
    await showExercise(page, 0);
    await h.act(page, 'tick 1');
    const s = await sessionOf(page, ID);
    assert.equal(s.sets['0_1'].done, false, 'set 2 was un-ticked');
    assert.equal(s.sets['0_0'].done, true, 'set 1 is still done');
    assert.equal(s.finished, true, 'one done set remains, so the session stays finished');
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
const atDayA = seed => ({ seed, now: h.local(TODAY_A + 'T10:00:00') });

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
// A2 keeps an edited session finished, so the footer has to send it through the finish question again.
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
    assert.equal((await sessionOf(page, ID)).finished, true, 'editing does not reopen the session');
    assert.deepEqual(await footer(page), UNSAVED, 'the footer offers to finish again while a draft is pending');
    await page.locator('button.finishAction').click();
    assert.equal(dialogs.length, 1, 'finish must open one confirm dialog');
    assert.match(dialogs[0].message, /没有勾选/);
    assert.equal(await h.has(page, 'finish'), true, 'cancelled: still on the work page');
    await h.act(page, 'tick 1');
    assert.equal((await sessionOf(page, ID)).sets['0_1'].done, true, 'set 2 is ticked now');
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
    assert.equal((await sessionOf(page, ID)).finished, true, 'one done set remains, so the session stays finished');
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
  await withApp({ seed, now: h.local(today + 'T10:00:00') }, async ({ page }) => {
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
  await withApp({ seed, now: h.local(today + 'T10:00:00') }, async ({ page }) => {
    const { hint, targets } = await benchPage(page);
    assert.match(targets, /2 组 × 10–12/);
    assert.match(targets, /× 12 次/, '上次 is the last Day C session');
    assert.match(hint, /连续两次达标/);
  });
});
