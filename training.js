'use strict';
const questions=[
 ['red','有新出现的放射痛、麻木或无力吗？','没有','有'],
 ['pain','腰背','和平时一样','更疼了'],
 ['neck','肩颈','放松或轻微紧张','明显紧张'],
 ['sleep','睡眠','充足','睡眠不足'],
 ['sore','肌肉酸痛','不影响动作','影响动作'],
 ['period','经期感受（可选）','无或轻微','明显不适']
];
const painPicker=d=>`<label class="pair"><b>腰痛评分</b><select aria-label="腰痛评分" data-field="score">${opt('','未填',state.notes[d]?.pain)}${Array.from({length:11},(_,j)=>opt(j,j+' / 10',state.notes[d]?.pain)).join('')}</select></label>`;
const optionalStart=id=>id===keyOf(today(),1)&&usesGym(today(),1)&&!isSet(state.sessions[id]);
function checkPage() {
  const d=today(),r=state.recovery[d]||{},mode=readiness(d),hold=paused(d),pending=ui.pending;
  const boxes=questions.map(([k,label,a,b],i)=>{
    return `<fieldset><legend>${label}</legend><div class="answers">${[a,b].map((t,j)=>{
      const on=r[k]===dims[k][j];
      return button((on?icon('check',17):'')+t,'answer '+k+' '+j,on?(j===1?'bad':'good'):'',`aria-pressed="${on}"`);
    }).join('')}</div></fieldset>`;
  });
  const can=mode!=='missing'&&!hold;
  const next=pending||'',optional=optionalStart(next);
  const enter=optional&&weekOn(d)>=3?'腰背稳定，选练 B':'进入训练';
  return pair(back(),`<span class="meta">${md(d)}</span>`)+head('训练前检查')+
    card(boxes.shift())+(hold?safety(d):'')+card(boxes.join('')+painPicker(d))+
    (!hold?card(`<label class="pair"><b>今天减量</b><input type="checkbox" data-field="light" ${state.light[d]?'checked':''}></label><small>每个动作少一组，至少一组。已有的组始终保留。</small>`):'')+
    (!hold?safety(d):'')+
    (optional&&!hold?notice('<b>肩背加练 · 可以休息</b>'+gymDays[1].advice)+button('今天不加练，查看久坐活动','posture','secondary wide'):'')+
    (next?(can&&(!optional||weekOn(d)>=3)?primary(enter,'open '+next):button('仅补记已完成的训练','open '+next,'secondary wide')):'')+
    button('返回'+(pending?'上一页':'并保留记录'),'back','subtle wide')+`<p class="meta">再次点选可取消。检查用于训练提醒，不能替代医疗评估。</p>`;
}
function picker() {
  const d=today(),p=schedule(d);
  return pair(back(),`<span class="meta">${md(d)}</span>`)+head('选择训练')+
    card(plans.map((plan,i)=>{
      const s=state.sessions[keyOf(d,i)],n=doneOf(s);
      const tag=i===1&&usesGym(d,i)?'第 3 周起选练 · ':p.day===i?'今日计划 · ':'';
      return row('train',labelDay(i)+' · '+trainingTitle(d,i),(s?.finished?'已结束 · ':tag)+n+' / '+totalOf(exercises(d,i))+' 组','begin '+i);
    }).join('')+row('wave','游泳与换气','查看计划或补记','swim','blue')+row('sun','体态与久坐','每日活动','posture'),'rows')+
    button('查看动作与组数','routine','secondary wide')+
    notice('今天的安排为「'+p.title+'」。调整顺序不会删除其他训练记录。');
}
const clockKey=KEY+'-rest-v5';
let rest=null;
try{const cached=!window.ASTER_PREVIEW&&JSON.parse(sessionStorage.getItem(clockKey));if(cached?.end>Date.now()&&cached.end-Date.now()<3600000)rest=cached}catch{}
function timerFor(id){return rest?.id===id&&rest.end>Date.now()}
// Keep the screen awake while a rest countdown runs. Silent no-op where unsupported or refused.
let lock=null,asking=false;
const letGo=l=>{try{Promise.resolve(l.release()).catch(()=>{})}catch{}};
async function holdScreen() {
  if(window.ASTER_PREVIEW||lock||asking||!rest||document.hidden||!navigator.wakeLock)return;
  asking=true;
  try {
    const l=await navigator.wakeLock.request('screen');
    // The countdown may have been stopped while the request was pending.
    if(rest&&!document.hidden){lock=l;l.addEventListener('release',()=>{if(lock===l)lock=null})}
    else letGo(l);
  } catch {} finally {asking=false}
}
function freeScreen(){const l=lock;lock=null;if(l)letGo(l)}
// total keeps the progress ring's full length when a running countdown is extended.
function setTimer(id,sec,total=sec) {
  rest=sec?{id,end:Date.now()+sec*1000,seconds:total}:null;
  if(!window.ASTER_PREVIEW){
    try{if(rest)sessionStorage.setItem(clockKey,JSON.stringify(rest));else sessionStorage.removeItem(clockKey)}catch{}
  }
  if(rest)holdScreen();else freeScreen();
}
function updateTimer() {
  if(!rest)return;
  const left=rest.end-Date.now(),seconds=Math.max(0,Math.ceil(left/1000));
  const clock=$('clock');
  if(clock){
    clock.textContent=pad(Math.floor(seconds/60))+':'+pad(seconds%60);
    clock.closest('.timer').style.setProperty('--rest',(seconds/rest.seconds*360)+'deg');
  }
  if(seconds===0) {
    // Say how long ago it ended when the phone was locked or the app was in the background meanwhile.
    const late=Math.floor(-left/1000);
    const label=late>5&&late<3600?'休息已结束 '+(late>=60?Math.floor(late/60)+' 分 ':'')+late%60+' 秒':'休息结束';
    setTimer('',0);
    if(clock){clock.parentElement.querySelector('small').textContent=label;clock.textContent='00:00';clock.closest('.timer').classList?.add('ended')}
    toast(label);
  }
}
function timerBox(id) {
  const on=timerFor(id);
  return `<div class="timer ${on?'running':''}"><span class="timerIcon">${icon('clock',20)}</span><div class="grow"><small>组间休息</small>${on?'<b id="clock"></b>':'<b>计时</b>'}</div>${on?
    button('+15 秒','timer add')+button('跳过','timer stop'):
    [60,90,120].map(s=>button(s+'秒','timer '+s)).join('')}</div>`;
}
function startWork(id,mode='focus',i=null) {
  const [d,a]=id.split('_'),day=Number(a),items=exercises(d,day),s=state.sessions[id];
  const last=items.find(t=>t.i===s?.cursor&&t.complete<t.count);
  const it=items.find(t=>t.i===i)||last||items.find(t=>t.complete<t.count)||items[0];
  ui={page:'work',date:d,day,i:it.i,mode,opened:today()};render(true);
}
// A session opened on its own date may run past midnight under that day's recovery check (until 04:00),
// as long as the new day's check has not been filled in. Leaving the work page ends the exemption.
const overnight=d=>ui.page==='work'&&ui.opened===d&&diff(today(),d)===1&&new Date().getHours()<4;
const gateDay=d=>overnight(d)&&readiness(today())==='missing'?d:today();
function writeSession(change) {
  const {date:d,day}=ui,id=keyOf(d,day),items=exercises(d,day);
  // Set while a finished session is open again during this visit: the unticked sets it was finished with.
  let kept=ui.reopened?.id===id?ui.reopened.drafts:null;
  const ok=write(x=>{
    const s=x.sessions[id]??={date:d,day,sets:{},finished:false};
    const legacy=!s.plan&&!!isSet(s);
    s.plan={...snapshot(d,day,items),legacy:!!(legacy||s.plan?.legacy)};
    x.day=day;x.selectedDate=d;
    s.cursor=ui.i;
    const before=draftList(s),finished=!!s.finished;
    change(s,x);
    // A finished session is open again when an unticked set with reps is new or has other numbers than before, or
    // when its last ticked set is gone: home offers to continue it (also the next day) and its footer asks. During the same
    // visit it is finished again by itself once a ticked set exists and no unticked set is left other than those it
    // was finished with, unchanged. Nothing else finishes a session without the footer button, and correcting
    // numbers alone never reopens one.
    const now=draftList(s);
    if(finished&&now.some(v=>!before.includes(v)))s.finished=false;
    if(finished&&!s.finished)kept=before;
    else if(kept&&!s.finished&&doneOf(s)&&now.every(v=>kept.includes(v)))s.finished=true;
    if(s.finished)kept=null;
  });
  if(ok)ui.reopened=kept&&{id,drafts:kept};
  return ok;
}
function swap(i,replacement) {
  const {date:d,day}=ui;
  const it=exercises(d,day).find(t=>t.i===i);
  if(!it||it.locked)return toast('已记录的动作不能替换，可以先练其他动作。');
  const ids=it.step.ids,next=replacement??ids.find(k=>k!==i);
  if(!ids.includes(next)||next===i)return;
  // Capture the target list even for a swap before the first set. This keeps
  // the chosen layout and its alternatives stable across reloads and imports.
  if(writeSession((s,x)=>{
    (x.choices[keyOf(d,day)]??={})[ids[0]]=next;
    const e=exercise(day,next);
    delete s.plan.targets[i];
    s.plan.targets[next]={name:e[1],count:it.count,range:prescribed(it.step,e,s.plan.week).range};
    s.cursor=next;
  })){ui.i=next;render(true)}
}
// again: this set was ticked just before its reps field was emptied for a correction (the in-memory note in app.js).
function changeSet(i,j,field,v,again=false) {
  return writeSession(s=>{
    pinRir(s,i);
    const r=s.sets[slot(i,j)]??={weight:'',reps:'',done:false};
    r[field]=v;
    if(again)r.done=true;
    if(!done(r))r.done=false;
    if(!doneOf(s))s.finished=false;
  });
}
// The early weeks offer manual backfill for B, without targets or a timer.
function isLogOnly() {
  return ui.day===1&&usesGym(ui.date,1)&&(state.sessions[keyOf(ui.date,1)]?.plan?.week||weekOn(ui.date))<3;
}
function toggle(i,j) {
  const {date:d,day}=ui,id=keyOf(d,day),old=state.sessions[id]?.sets[slot(i,j)];
  const was=done(old);
  if(!was&&(!num(old?.reps,99999,true)||+old.reps<=0)){
    $('reps-'+j)?.focus();return toast('请先填写实际次数或秒数，使用正整数。');
  }
  if(!writeSession(s=>{pinRir(s,i);s.sets[slot(i,j)].done=!was;if(!doneOf(s))s.finished=false}))return;
  if(!was&&!isLogOnly()&&!paused(today())&&!paused(d)&&readiness(gateDay(d))!=='missing')setTimer(id,exercise(day,i)[6]);
  if(was&&rest?.id===id)setTimer(id,0);
  render(false);
}
const fmtSet=(e,v)=>!v?'暂无记录':(body(e)?'':(present(v.weight)?(+v.weight===0?'自重':v.weight+' '+weightUnit(e)):'未填重量')+' × ')+v.reps+' '+unit(e);
function swapControl(it) {
  const others=it.step.ids.filter(i=>i!==it.i);
  if(!others.length)return '';
  if(it.locked)return '<small>已录入数据，当前动作已锁定。可从列表切换到其他动作。</small>';
  return others.map((other,j)=>button('换成'+exercise(ui.day,other)[0],'swap '+it.i+(j?' '+other:''),'secondary wide')).join('');
}
const doseText=it=>it.count+' 组 × '+it.range+(/侧|秒/.test(it.range)?'':' 次');
function movementList(items,it,logOnly) {
  return card(items.map((a,k)=>{
    const selected=a.i===it.i;
    const prescription=logOnly?'':'<small>'+doseText(a)+'</small>';
    const progress=logOnly?'已记 '+a.complete+' 组':a.complete+' / '+a.count;
    return button(`<span class="${a.complete>=a.count?'checked':'step'}">${a.complete>=a.count?icon('check',16):k+1}</span><span class="grow">${a.e[0]}${prescription}</span><span>${progress}</span>${icon('chev',17)}`,'move '+a.i,'move '+(selected?'current':''));
  }).join(''),'moves');
}
function setTable(it,s) {
  const {e,i}=it;
  return section('每组记录','RIR 可选')+`<div class="setGrid labels"><span>组</span><span>${body(e)?'负重':hand(e)?'每手 (lb)':'重量 (lb)'}</span><span>${unit(e)==='次'?'次数':unit(e)}</span><span>RIR</span></div>`+
    it.visible.map(j=>{
      const v=s?.sets[slot(i,j)]||{},ok=done(v),a=e[0]+'第'+(j+1)+'组';
      const field=(k,t,ph)=>`<input aria-label="${a+t}" id="${k}-${j}" data-field="${k}" data-j="${j}" type="text" inputmode="${k==='weight'?'decimal':'numeric'}" autocomplete="off" placeholder="${ph}" value="${esc(v[k])}" maxlength="9">`;
      return `<div class="setGrid set ${ok?'completed':''}">${button(ok?icon('check',19):j+1,'tick '+j,'toggle',`aria-label="${ok?'撤销':'完成'}第${j+1}组" aria-pressed="${ok}"`)}
        ${body(e)?'<span>自重</span>':field('weight','重量','—') }${field('reps','次数或秒数','—')}
        <select aria-label="${a} RIR" data-field="rir" data-j="${j}">${['',0,1,2,3,4,5].map(k=>opt(k,k===''?'—':k===5?'5+':k,rowRir(s,i,j))).join('')}</select></div>`;
    }).join('')+`<small class="hint">RIR 是这组还能做的次数，不确定可留空。${!body(e)&&/Hip Thrust|Box Squat|Glute Bridge/.test(e[1])?'徒手练可填 0 lb。':''}${it.visible.some(j=>j>=it.count)?'减量后保留已录入的额外组。':''}</small>`;
}
function work() {
  const {date:d,day,mode}=ui,id=keyOf(d,day),s=state.sessions[id],items=exercises(d,day);
  const it=items.find(a=>a.i===ui.i)||items[0],j=items.indexOf(it),e=it.e;
  ui.i=it.i;
  const gate=gateDay(d);
  const groups=doneOf(s),total=totalOf(items),hold=paused(d)||paused(today()),missing=readiness(gate)==='missing';
  const first=it.visible.find(k=>k<it.count&&!done(s?.sets[slot(it.i,k)]));
  const next=items.slice(j+1).concat(items.slice(0,j)).find(a=>a.complete<a.count);
  const idNext=next?.i;
  // 上次: the newest session that showed this target; failing that the newest with this rep range, then any.
  const history=historyFor(e,d),prior=(history.find(sameTarget(it,d))||history.find(sameRange(it.range))||history[0])?.sets.at(-1),tip=recommend(it,d,history);
  const listed=mode==='list',logOnly=hold||missing||isLogOnly();
  const brief=usesGym(d,day)?gymDays[day]:null;
  const report=()=>{
    if(hold)return safety(paused(today())?today():d)+button('仅补记 · 查看恢复检查','check','wide secondary');
    if(isLogOnly())return notice('B 从第 3 周起选练，之前仅补记已完成的动作。');
    if(missing)return button('仅补记 · 先完成恢复检查','check','secondary wide');
    if(readiness(gate)==='easy')return button(state.light[d]?'减量中 · 查看恢复检查':'建议减量或休息 · 查看检查','check','caution wide');
    return '';
  };
  const counter=logOnly?'':timerBox(id);
  const footer=`<details class="card" id="worknote"><summary>训练备注与腰背感受</summary><textarea data-field="note" rows="3" aria-label="训练备注" placeholder="记下器械档位、腰背感受或动作调整">${esc(s?.note)}</textarea></details>`+
    button(s?.finished?'查看已保存记录':groups?'结束并保存本次训练':'先返回，记录自动保存',s?.finished?'detail '+id:groups?'finish':'home','secondary wide finishAction');
  let html=pair(back(labelDay(day),'home'),segments([['专注','focus'],['列表','list']],mode),'worktop')+
    (d!==today()?notice('跨日训练 · 本次仍记在 '+md(d)+'。'+button('回到今天','home')):'')+report();
  const tally=logOnly?'已记 '+groups+' 组':groups+' / '+total+' 组';
  if(listed)return html+section(logOnly?'补记动作':'整套训练',tally)+counter+pair(logOnly?'<small>仅补记已完成的动作。</small>':'<small>器械被占用时，可以先练其他动作。</small>',button('换训练日','picker'))+
    movementList(items,it,logOnly)+(brief&&!logOnly?notice(brief.advice):'')+footer;
  html+=pair(`<strong>动作 ${j+1} / ${items.length}</strong>`,`<span>${logOnly?tally:'已完成 '+tally}</span>`,'meta trainMeta')+(logOnly?'':bar(groups,total))+
    pair(`<div><h1>${e[0]}</h1><small lang="en">${e[1]}</small></div>`,button(icon('play',16)+'看示范','guide '+byName(e[1]),'pill'),'movement')+
    (logOnly?'':`<div class="targets"><div><small>目标</small><b>${doseText(it)}</b></div><div><small>上次</small><b>${fmtSet(e,prior)}</b></div></div>`)+
    (!logOnly&&it.cue?`<div class="formCue">${icon('sun',17)}<span>${it.cue}</span></div>`:'')+
    counter+setTable(it,s);
  html+='<div id="setAction">';
  if(logOnly){
    if(first!==undefined)html+=primary('补记第 '+(first+1)+' 组','tick '+first);
    html+=button('查看已记录动作','list','text wide');
  }else if(it.complete<it.count&&first!==undefined){
    html+=primary('完成第 '+(first+1)+' 组','tick '+first);
    if(next)html+=button('下一项　·　'+next.e[0],'move '+idNext,'text wide next');
  }else if(next)html+=primary('下一项 · '+next.e[0],'move '+idNext);
  else html+=notice('计划组数已完成。可以在下方补充备注并结束训练。');
  return html+'</div>'+(tip&&!logOnly?notice(tip):'')+(logOnly?'':'<div id="substitutions">'+swapControl(it)+'</div>')+pair(button('换训练日','picker'),button('恢复检查与减量','check'))+footer;
}
