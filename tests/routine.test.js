'use strict';
// Exercise the default routine and round-trip fictional records from both layouts.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');

let server, browser;
before(async () => { server = await h.startServer(); browser = await h.launch(); });
after(async () => { await browser.close(); await server.close(); });
const mon = '2026-03-02', fri = '2026-03-06', wed3 = '2026-03-18';
const programKey = h.KEY + '-program';
const seedFor = d => h.mkState({ recovery: { [d]: h.okCheck() } });
async function run(d, fn, options = {}) {
  const app = await h.openApp(browser, server.url, { seed: seedFor(d), now: h.local(d + 'T10:00:00'), ...options });
  app.page.setDefaultTimeout(4000);
  try {
    await fn(app.page, app.context);
    assert.deepEqual(app.errors, []);
    assert.ok(await app.page.locator('#issue').isHidden());
  } finally { await app.context.close(); }
}
const click = h.act;
const gotoMove = async (page, i) => { await click(page, 'list'); await click(page, 'move ' + i); };
const record = async (page, reps = 10) => {
  await page.fill('#reps-0', String(reps));
  await click(page, 'tick 0');
};
const which = page => page.locator('.movement [lang=en]').innerText();
const switchPlan = async (page, name) => {
  await click(page, 'me');
  await click(page, 'cycle');
  await click(page, 'program ' + name);
  await click(page, 'back');
  await click(page, 'home');
};
const planRows = (page, d, day) => page.evaluate(([date, a]) =>
  exercises(date, a).map(t => [t.i, t.count, t.range]), [d, day]);
const a1 = [[8,2,'10–12'],[0,2,'10'],[1,1,'10'],[4,2,'10–12'],[10,2,'12–15'],[9,2,'6/侧']];
const a2 = a1.map(row => row[0] === 1 ? [1,2,'10'] : row);
const b = [[0,2,'10–12'],[1,2,'8–10'],[2,2,'12–15'],[3,2,'12–15'],[7,1,'6–8']];
const c = [[1,2,'8–10'],[0,2,'8–10'],[3,2,'12/侧'],[4,2,'10–12'],[5,2,'8–10'],[6,2,'5/侧']];

test('12 weeks follow the gym card and the cycle start, with B optional from week three', async () => {
  await run(mon, async page => {
    const before = await h.raw(page);
    assert.equal(await h.raw(page, programKey), null, 'no device preference written on first launch');
    const weeks = await page.evaluate(() => Array.from({length:12}, (_, w) => {
      const first = plus(state.startDate, 7*w);
      const week = Array.from({length:7}, (_,i) => schedule(plus(first,i)));
      return {
        schedule:week.map(x=>x.day??null), extra:week[2].optional,
        plans:[0,1,2].map(day=>exercises(plus(first,2*day),day).map(t=>[t.i,t.count,t.range]))
      };
    }));
    for (const [i,w] of weeks.entries()) {
      assert.deepEqual(w.schedule,[0,null,i>=2?1:null,null,2,null,null]);
      assert.equal(!!w.extra, i>=2);
      assert.deepEqual(w.plans,[i ? a2 : a1,b,c]);
    }
    assert.equal(await h.raw(page), before);
    assert.match(await h.text(page), /臀桥与上背/);
    assert.match(await h.text(page), /计划 11 组/);
  });
});

test('Plan tabs, demonstrations, and navigation are read-only and fit a 320px screen', async () => {
  await run(mon, async page => {
    const before = await h.raw(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await click(page,'routine');
    for(const [day, rows] of [a1,b,c].entries()){
      await click(page,'routineDay '+day);
      assert.equal(await page.locator('.prescription').count(),rows.length);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const expected = await planRows(page,mon,day);
      assert.deepEqual(expected,rows);
      const buttons=page.locator('.prescription');
      for(let j=0;j<rows.length;j++){
        const title=await buttons.nth(j).locator('b').innerText();
        const dose=await buttons.nth(j).locator('small').innerText();
        assert.ok(dose.includes(rows[j][1]+' 组 × '+rows[j][2]));
        await buttons.nth(j).click();
        assert.equal(await page.locator('h1').innerText(),title);
        assert.equal(await page.locator('.stepRow').count(),3);
        assert.equal(await page.locator('iframe').count(),0);
        assert.ok(await page.locator('.lesson').isVisible());
        await click(page,'back');
        assert.equal(await page.locator('.segments .on').getAttribute('data-act'),'routineDay '+day);
      }
    }
    assert.equal(await h.raw(page),before);
    await click(page,'begin 2');
    assert.equal(await which(page),'Dumbbell Hip Thrust');
    assert.match(await h.text(page),/先徒手/);
    assert.equal(await h.raw(page),before);
  });
});

test('A logs a bodyweight bridge, lateral raise and bird dog in stable slots, with totals and history in workout order', async () => {
  await run(mon, async page => {
    await click(page,'work');
    assert.equal(await which(page),'Bodyweight Glute Bridge');
    assert.equal(await page.locator('#weight-0').count(),0);
    await record(page);
    await gotoMove(page,10);
    await page.fill('#weight-0','2.5');
    await record(page,14);
    await gotoMove(page,9);
    await click(page,'swap 9');
    assert.equal(await which(page),'Bird Dog');
    await record(page,6);
    await click(page,'finish');
    const result=await h.stored(page);
    assert.equal(result.schema,5);
    const id=mon+'_0', saved=result.sessions[id];
    assert.deepEqual(Object.keys(saved).sort(),['cursor','date','day','finished','plan','sets']);
    assert.deepEqual(Object.keys(saved.plan).sort(),['legacy','light','targets','week']);
    assert.deepEqual(saved.plan.targets[10],{name:'Lateral Raise',range:'12–15',count:2});
    assert.deepEqual(saved.plan.targets[11],{name:'Bird Dog',range:'6/侧',count:2});
    assert.equal(saved.plan.targets[9],undefined);
    assert.equal(saved.sets['11_0'].done,true);
    assert.deepEqual(result.choices[id],{9:11});
    assert.match(await h.text(page),/已完成 3 \/ 11 组/);
    assert.deepEqual(await page.locator('.sectionTitle h2').allTextContents(),['自重臀桥','哑铃侧平举','鸟狗式']);
    await page.reload();
    await click(page,'stats');
    await click(page,'stat muscle');
    for(const title of ['臀部','肩中束','核心'])assert.ok((await h.text(page)).includes(title));
    await click(page,'stat strength');
    await page.selectOption('.exerciseSelect',{label:'哑铃侧平举'});
    assert.match(await h.text(page),/2\.5/);
    assert.match(await h.text(page),/lb\/手/);
    assert.deepEqual(await h.stored(page),result);
  });
});

test('A chest support substitutions survive reload before the first set and lock after input', async () => {
  await run(mon, async page => {
    await click(page,'work');
    await gotoMove(page,4);
    await click(page,'swap 4 3');
    assert.equal(await which(page),'Lat Pulldown');
    const id=mon+'_0';
    assert.deepEqual((await h.stored(page)).choices[id],{4:3});
    await page.reload();
    await click(page,'work');
    assert.equal(await which(page),'Lat Pulldown');
    await page.fill('#reps-0','10');
    assert.equal(await page.locator('#substitutions button').count(),0,'input immediately locks the variant');
    await page.evaluate(()=>swap(3,4));
    assert.equal((await h.stored(page)).sessions[id].sets['3_0'].reps,'10');
    assert.equal(await which(page),'Lat Pulldown');
    await click(page,'tick 0');
    assert.equal(await page.locator('button[data-act^="swap "]').count(),0);
    const rows=await planRows(page,mon,0);
    assert.equal(rows.length,6);
    assert.equal(rows[3][0],3);
  });
});

test('All supported substitutions keep valid names, ranges and alternatives in schema 5', async () => {
  await run(mon,async page=>{
    const result=await page.evaluate(()=>{
      const checked=[];
      for (const [day,info] of gymDays.entries()) for(const step of info.steps) for(const i of step.ids){
        const id=keyOf(today(),day);
        const session={date:today(),day,sets:{},finished:false,plan:snapshot(today(),day,exercises(today(),day))};
        const e=exercise(day,i);
        const data={...state,sessions:{[id]:session},choices:step.ids.length>1?{[id]:{[step.ids[0]]:i}}:{}};
        delete session.plan.targets[step.ids[0]];
        session.plan.targets[i]={name:e[1],...prescribed(step,e,1)};
        readData(JSON.stringify(data));
        checked.push([e[1],session.plan.targets[i].range,!!guides.get(e[1]),!!formVideos.get(e[1])]);
      }
      return checked;
    });
    assert.ok(result.every(row=>row[2]&&row[3]));
    assert.ok(result.some(([name,range])=>name==='Single Arm Chest Supported Row'&&range==='10–12/侧'));
    assert.ok(result.some(([name,range])=>name==='Supported Split Squat'&&range==='8–10/侧'));
    for(const selection of [{9:3},{4:11},{10:10},{4:'3'}]){
      const invalid=h.mkState({choices:{[mon+'_0']:selection}});
      assert.equal(await page.evaluate(data=>{try{readData(JSON.stringify(data));return true}catch{return false}},invalid),false);
    }
  });
});

test('C offers floor and standing alternatives, keeps the selected exercises and real targets when reduced', async () => {
  await run(fri,async page=>{
    await click(page,'work');
    await click(page,'swap 1');
    assert.equal(await which(page),'Floor Dumbbell Glute Bridge');
    await gotoMove(page,3);
    await click(page,'swap 3');
    assert.equal(await which(page),'Supported Standing Hip Abduction');
    await record(page,12);
    await click(page,'check');
    await page.locator('[data-field=light]').check();
    await click(page,'back');
    await gotoMove(page,6);
    await record(page,5);
    const s=(await h.stored(page)).sessions[fri+'_2'];
    assert.deepEqual(s.plan.targets[9],{name:'Floor Dumbbell Glute Bridge',count:1,range:'8–10'});
    assert.deepEqual(s.plan.targets[10],{name:'Supported Standing Hip Abduction',count:1,range:'12/侧'});
    assert.equal(Object.keys(s.plan.targets).length,6);
    await page.reload();
    assert.equal((await planRows(page,fri,2)).every(row=>row[1]===1),true);
  });
});

test('B is preview-only before week three, and entering a past set offers no training targets or countdown', async () => {
  await run(mon,async page=>{
    await click(page,'routine');
    await click(page,'routineDay 1');
    assert.equal(await h.has(page,'begin 1'),false);
    await click(page,'back');
    await click(page,'work');
    await click(page,'picker');
    await click(page,'begin 1');
    assert.match(await h.text(page),/仅补记已完成的训练/);
    await click(page,'open '+mon+'_1');
    assert.equal(await page.locator('.targets,.timer').count(),0);
    await record(page);
    assert.equal(await page.evaluate(()=>rest),null);
    assert.equal(await page.locator('.targets,.timer').count(),0);
  });
});

test('Recovery governs optional B even when a check is already filled, and light B never drops below a set',async()=>{
  await run(wed3,async page=>{
    const initial=await h.raw(page);
    assert.match(await h.text(page),/选练/);
    await click(page,'work');
    assert.match(await h.text(page),/前两周训练当晚和次日/);
    assert.match(await h.text(page),/腰背稳定，选练 B/);
    await click(page,'posture');
    assert.equal(await h.raw(page),initial);
    await click(page,'back');
    await page.locator('[data-field=light]').check();
    await click(page,'open '+wed3+'_1');
    assert.match(await h.text(page),/已完成 0 \/ 5 组/);
    await gotoMove(page,7);
    assert.match(await h.text(page),/1 组 × 6–8 次/);
    await record(page,6);
    await click(page,'home');
    await click(page,'work');
    assert.equal(await page.locator('.movement').count(),1,'resume active B directly');
  });
});

test('A paused B prioritizes the safety message and removes training targets and coaching cues',async()=>{
  const seed=seedFor(wed3);
  seed.recovery[wed3].red='yes';
  await run(wed3,async page=>{
    assert.match(await h.text(page),/先照顾好身体/);
    assert.doesNotMatch(await h.text(page),/计划 \d+ 组/);
    await click(page,'work');
    assert.match(await h.text(page),/急诊/);
    assert.doesNotMatch(await h.text(page),/腰背稳定，选练/);
    await click(page,'open '+wed3+'_1');
    assert.equal(await page.locator('.targets,.timer,.formCue').count(),0);
    assert.equal(await h.has(page,'swap 0'),false);
    assert.match(await h.text(page),/仅补记/);
    await click(page,'list');
    assert.match(await h.text(page),/补记动作/);
    assert.doesNotMatch(await h.text(page),/组 ×|\d+ \/ \d+ 组/);
    assert.equal(await page.locator('.move small, .ticks').count(),0);
  },{seed});
});

test('The four desk exercises keep the old seven checkbox IDs and open the right video without recording it',async()=>{
  const seed=seedFor(mon);
  seed.posture[mon]={0:true,4:true,6:true};
  await run(mon,async page=>{
    const initial=await h.raw(page);
    assert.match(await h.text(page),/1 \/ 4 项/);
    assert.match(await h.text(page),/坐姿胸椎活动/);
    await click(page,'posture');
    assert.deepEqual(await page.locator('.task input').evaluateAll(a=>a.map(e=>+e.dataset.j)),[3,0,1,2,4,5,6]);
    assert.equal(await page.locator('.task input:checked').count(),3);
    assert.match(await h.text(page),/每次 3 秒/);
    await click(page,'postureGuide 3');
    assert.equal(await page.locator('#lesson').getAttribute('data-video'),'XFwITLlETTQ');
    await click(page,'back');
    assert.equal(await h.raw(page),initial);
    for(const j of [3,1,2])await page.locator('.task input[data-j="'+j+'"]').check();
    await click(page,'home');
    assert.match(await h.text(page),/4 \/ 4 项/);
    assert.match(await h.text(page),/本轮完成/);
    assert.deepEqual((await h.stored(page)).posture[mon],{0:true,1:true,2:true,3:true,4:true,6:true});
    await click(page,'cal');
    assert.match(await h.text(page),/体态打卡 · 6 \/ 7 项/);
  },{seed});
});

test('The device preference never changes the diary and does not replace a started gym session',async()=>{
  await run(mon,async page=>{
    await click(page,'work');
    await record(page);
    await click(page,'home');
    const before=await h.raw(page);
    await switchPlan(page,'classic');
    assert.equal(await h.raw(page),before);
    await page.reload();
    assert.equal(await h.raw(page,programKey),'classic');
    assert.deepEqual(await planRows(page,mon,0),a1);
    assert.equal((await planRows(page,fri,2)).length,8);
    await click(page,'work');
    assert.equal(await which(page),'Bodyweight Glute Bridge');
    await click(page,'home');
    await switchPlan(page,'gym');
    assert.deepEqual(await planRows(page,fri,2),c);
    assert.equal(await h.raw(page),before);
  });
});

test('Prior unfinished sessions, saved swaps without sets, and V4 sessions keep their original layout and targets',async()=>{
  const seed=seedFor(mon);
  const id=mon+'_0';
  seed.sessions[id]={date:mon,day:0,sets:{'7_0':h.set(10,10,3)},finished:false,cursor:7,
    plan:{week:8,legacy:false,light:false,targets:{
      0:{name:'Seated Leg Press',count:3,range:'10–12'},7:{name:'Single Arm Chest Supported Row',count:3,range:'10–12/侧'},
      6:{name:'Supported Triceps Kickback',count:2,range:'12–15'}}}};
  seed.choices[id]={4:7};
  seed.choices[fri+'_2']={0:8};
  seed.sessions[wed3+'_1']={date:wed3,day:1,sets:{'5_0':h.set(20,10,1)}};
  await run(mon,async page=>{
    const before=await h.raw(page);
    assert.match(await h.text(page),/臀腿与背部/);
    assert.equal((await planRows(page,wed3,1)).length,8);
    assert.equal((await planRows(page,fri,2))[0][0],8);
    await click(page,'work');
    assert.equal(await which(page),'Single Arm Chest Supported Row');
    assert.match(await h.text(page),/3 组 × 10–12\/侧/);
    assert.equal(await h.raw(page),before);
    await page.fill('#reps-0','11');
    const after=(await h.stored(page)).sessions[id];
    assert.deepEqual(after.plan.targets[7],seed.sessions[id].plan.targets[7]);
    assert.equal(after.plan.targets[10],undefined);
    assert.equal(after.sets['7_0'].done,true);
  },{seed});
});

test('Hint comparisons use the saved rep range and do not infer completion from a different 5.1 target',async()=>{
  const seed=seedFor('2026-03-16');
  for(const d of [mon,'2026-03-09']){
    seed.recovery[d]=h.okCheck();
    seed.sessions[d+'_0']={date:d,day:0,finished:true,sets:{'0_0':h.set(25,12,3),'0_1':h.set(25,12,3)},
      plan:{week:1,legacy:false,light:false,targets:{0:{name:'Seated Leg Press',count:2,range:'10–12'}}}};
  }
  const current='2026-03-16';
  for(const [range,expected] of [['10–12',false],['10',true]]){
    for(const s of Object.values(seed.sessions))s.plan.targets[0].range=range;
    await run(current,async page=>{
      await click(page,'work');
      await gotoMove(page,0);
      assert.equal((await h.text(page)).includes('连续两次达标'),expected);
    },{seed});
  }
});

test('Offline routine and check-ins survive a service-worker reload with the same saved workout',async()=>{
  await run(mon,async(page,context)=>{
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    await click(page,'work');
    await gotoMove(page,9);
    await click(page,'swap 9');
    await record(page,6);
    const initial=await h.raw(page);
    await context.setOffline(true);
    await page.reload();
    await click(page,'routine');
    assert.match(await h.text(page),/鸟狗式/);
    await page.locator('.prescription').last().click();
    assert.ok(await page.locator('.lessonCover').isDisabled());
    assert.equal(await page.locator('.stepRow').count(),3);
    await click(page,'back');
    await click(page,'posture');
    assert.match(await h.text(page),/舒展肩背/);
    assert.equal(await h.raw(page),initial);
  },{sw:true});
});

test('Gym substitutions, draft data and old sessions survive JSON export and restore with the opposite preference',async()=>{
  const legacyDay='2026-02-25_1',seed=seedFor(mon);
  seed.sessions[legacyDay]={date:'2026-02-25',day:1,sets:{'6_0':h.set('',15,2)},finished:true};
  await run(mon,async page=>{
    await click(page,'work');
    await gotoMove(page,9);
    await click(page,'swap 9');
    await record(page,6);
    await gotoMove(page,10);
    await page.fill('#weight-0','5');
    await click(page,'home');
    const saved=await h.stored(page);
    await switchPlan(page,'classic');
    await click(page,'me');
    await click(page,'backup');
    const [file]=await Promise.all([page.waitForEvent('download'),click(page,'export')]);
    const path=await file.path();
    const contents=JSON.parse(require('node:fs').readFileSync(path,'utf8'));
    assert.deepEqual(contents,saved);
    assert.deepEqual(Object.keys(contents).sort(),[...Object.keys(seed),'selectedDate'].sort());
    await page.setInputFiles('#restore',path);
    page.once('dialog',dialog=>dialog.accept());
    await click(page,'replace');
    assert.deepEqual(await h.stored(page),saved);
    assert.deepEqual(saved.sessions[legacyDay],seed.sessions[legacyDay]);
    assert.equal(await h.raw(page,programKey),'classic');
    await click(page,'home');
    await click(page,'work');
    assert.equal(await which(page),'Lateral Raise');
    assert.equal(await page.inputValue('#weight-0'),'5');
    await gotoMove(page,11);
    assert.equal(await which(page),'Bird Dog');
    assert.equal(await page.inputValue('#reps-0'),'6');
  },{seed,init:()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true})});
});

test('Non-Monday cycle labels are anchored to the saved start date and settings never rewrite a started plan',async()=>{
  const d='2026-03-03',seed=seedFor(d);
  seed.startDate=d;
  await run(d,async page=>{
    await click(page,'routine');
    assert.deepEqual(await page.locator('.segments button').allTextContents(),['周二 · A','周四 · B 选练','周六 · C']);
    await click(page,'begin 0');
    await record(page);
    const saved=(await h.stored(page)).sessions;
    await click(page,'home');
    await click(page,'me');
    await click(page,'cycle');
    await page.selectOption('[data-field=override]','10');
    assert.deepEqual((await h.stored(page)).sessions,saved);
    assert.deepEqual(await planRows(page,d,0),a1);
    assert.deepEqual(await planRows(page,'2026-03-10',0),a2);
  },{seed});
});

test('Blocked device preferences do not silently change the plan or pause saving the journal',async()=>{
  await run(mon,async page=>{
    const initial=await h.raw(page);
    await page.evaluate(key=>{
      const setter=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v) {
        if(k===key)throw new DOMException('simulated quota','QuotaExceededError');
        setter.call(this,k,v);
      };
    },programKey);
    await click(page,'me');
    await click(page,'cycle');
    await click(page,'program classic');
    assert.match(await page.locator('#toast').innerText(),/无法保存训练方案/);
    assert.equal(await h.raw(page),initial);
    assert.deepEqual(await planRows(page,mon,0),a1);
    await click(page,'back');
    await click(page,'home');
    await click(page,'work');
    await record(page);
    assert.ok((await h.stored(page)).sessions[mon+'_0'].sets['8_0'].done);
  });
});

test('Shoulder work on A and B shares one progression graph and one primary muscle count',async()=>{
  const first='2026-03-16',seed=seedFor(wed3);
  for(const [date,day,i,weight] of [[first,0,10,2],[wed3,1,3,3]]) {
    seed.sessions[date+'_'+day]={date,day,sets:{[i+'_0']:h.set(weight,12,3)},finished:true};
  }
  await run(wed3,async page=>{
    await click(page,'stats');
    await page.selectOption('.exerciseSelect',{label:'哑铃侧平举'});
    assert.equal(await page.locator('.plot circle[fill]').count(),3);
    assert.equal(await page.locator('.plot path[stroke="currentColor"]').count(),1);
    assert.match(await page.locator('.plot').getAttribute('aria-label'),/3\/16 2，3\/18 3/);
    await click(page,'stat muscle');
    const muscle=page.locator('.muscle');
    assert.equal(await muscle.count(),1);
    assert.deepEqual(await muscle.locator('b').allTextContents(),['肩中束','2 组']);
    assert.equal(await muscle.locator('i').evaluate(el=>el.style.width),'100%');
  },{seed});
});
