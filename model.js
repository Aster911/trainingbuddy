'use strict';
const KEY='aster-training-v1', V4_COPY=KEY+'-before-v5', PREVIOUS=KEY+'-before-import', EXPORTED=KEY+'-exported';
// Optional device preference only. Never included in the journal or its exports.
const PROGRAM=KEY+'-program';
const pad=n=>String(n).padStart(2,'0');
function today() {
  const d=new Date();
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
}
const utc=d=>Date.parse(d+'T00:00:00Z');
const plus=(d,n)=>new Date(utc(d)+n*86400000).toISOString().slice(0,10);
const diff=(a,b)=>Math.round((utc(a)-utc(b))/86400000);
const weekday=d=>new Date(utc(d)).getUTCDay();
const monday=d=>plus(d,-((weekday(d)+6)%7));
const md=d=>Number(d.slice(5,7))+' 月 '+Number(d.slice(-2))+' 日';
const shortDate=d=>Number(d.slice(5,7))+'/'+Number(d.slice(-2));
const dow=d=>'周'+'日一二三四五六'[weekday(d)];
const dateOK=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(utc(d)) && plus(d,0)===d;
const keyOf=(d,day)=>d+'_'+day;
const slot=(i,j)=>i+'_'+j;
const exercise=(day,i)=>plans[day].items[i];
const allExercises=[...new Map(plans.flatMap(p=>p.items.map(e=>[e[1],e]))).values()];
const byName=name=>allExercises.findIndex(e=>e[1]===name);
const blank=()=>({phase:'start',day:0,sessions:{},posture:{},notes:{},swim:{},recovery:{},light:{},choices:{},weekOverride:''});
const obj=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const present=v=>v!=='' && v!=null;
const num=(v,limit=99999,int=false)=>['number','string'].includes(typeof v) && /^\d+(?:\.\d+)?$/.test(String(v)) && Number(v)<=limit && (!int||Number.isInteger(+v));
const hasData=v=>!!v && (v.done||present(v.weight)||present(v.reps)||present(v.rir));
const done=v=>!!v && v.done===true && num(v.reps,99999,true) && +v.reps>0;
const entries=Object.entries;
const values=Object.values;
const dims={red:['no','yes'],pain:['ok','worse'],neck:['ok','strong'],sleep:['ok','poor'],sore:['ok','strong'],period:['ok','strong']};
const body=e=>e[4]==='自重'||e[1]==='Supported Split Squat';
const unit=e=>e[3].includes('秒')?'秒/侧':e[3].includes('侧')?'次/侧':'次';
const hand=e=>/Row|Kickback|Lateral Raise|Biceps Curl|Reverse Fly|Bench Press|Triceps Extension/.test(e[1]);
const weightUnit=e=>hand(e)?'lb/手':'lb';
const validate=(ok)=>{if(!ok)throw Error('备份内容或版本无法识别')};
function readData(raw) {
  const x=JSON.parse(raw, (k,v)=>{
    validate(!['__proto__','prototype','constructor'].includes(k));
    return v;
  });
  validate(obj(x) && (!('schema' in x)||x.schema===5) && ['start','middle','full'].includes(x.phase)
    && Number.isInteger(x.day) && !!plans[x.day] && obj(x.sessions) && obj(x.posture) && obj(x.notes));
  validate(!present(x.startDate)||dateOK(x.startDate));
  validate(!present(x.weekOverride)||(num(x.weekOverride,12,true)&&+x.weekOverride>=1));
  const out={...blank(),...x};
  for(const k of ['posture','notes','light','swim','recovery','choices']) {
    validate(obj(out[k]));
    if(k==='choices')continue;
    for(const [d,v] of entries(out[k])) {
      validate(dateOK(d) && (k==='light'?typeof v==='boolean':obj(v)));
      if(k==='notes')validate(!present(v.pain)||num(v.pain,10,true));
      if(k==='posture')validate(entries(v).every(([i,b])=>/^[0-6]$/.test(i)&&typeof b==='boolean'));
      if(k==='recovery')for(const [f,a] of entries(dims))validate(!present(v[f])||a.includes(v[f]));
      if(k==='swim')validate((!present(v.minutes)||num(v.minutes,1440))&&(!('breath' in v)||typeof v.breath==='boolean')&&(!('note' in v)||typeof v.note==='string'));
    }
  }
  for(const [id,choices] of entries(out.choices)) {
    const [d,day]=id.split('_');
    validate(/_\d$/.test(id)&&dateOK(d)&&id===keyOf(d,day)&&!!plans[day]&&obj(choices));
    for(const [k,v] of entries(choices))validate(
      [classicLayouts[day],gymDays[day].steps].some(layout=>layout.some(({ids})=>
        ids.length>1&&String(ids[0])===k&&ids.includes(v))));
  }
  for(const [id,s] of entries(out.sessions)) {
    validate(obj(s)&&dateOK(s.date)&&Number.isInteger(s.day)&&!!plans[s.day]&&id===keyOf(s.date,s.day)&&obj(s.sets));
    validate((!('note'in s)||typeof s.note==='string')&&(!('finished'in s)||typeof s.finished==='boolean'));
    const indexOK=i=>/^(0|[1-9]\d?)$/.test(i)&&!!exercise(s.day,i);
    if('legacyRir' in s)validate(obj(s.legacyRir)&&entries(s.legacyRir).every(([i,v])=>indexOK(i)&&num(v,5,true)));
    if('rir'in s) {
      validate(obj(s.rir));
      for(const [i,v] of entries(s.rir))validate(indexOK(i)&&(!present(v)||num(v,5,true)));
    }
    for(const [key,v] of entries(s.sets)) {
      const [i,j]=key.split('_');
      validate(indexOK(i)&&/^[0-9]$/.test(j)&&key===slot(i,j)&&obj(v));
      validate((!present(v.weight)||num(v.weight))&&(!present(v.reps)||num(v.reps,99999,true))&&
        (!present(v.rir)||num(v.rir,5,true))&&(!('done'in v)||typeof v.done==='boolean'));
    }
    if('plan'in s) {
      validate(obj(s.plan)&&Number.isInteger(s.plan.week)&&s.plan.week>=1&&s.plan.week<=12&&typeof s.plan.light==='boolean'&&obj(s.plan.targets));
      for(const [i,t] of entries(s.plan.targets))validate(indexOK(i)&&obj(t)&&t.name===exercise(s.day,i)[1]&&
        Number.isInteger(t.count)&&t.count>=1&&t.count<=5&&typeof t.range==='string'&&/^\d+(–\d+)?秒?(\/侧)?$/.test(t.range));
    }
  }
  out.startDate ||=values(x.sessions).map(s=>s.date).sort()[0]||today();
  return out;
}
// A diary nobody has written into yet: exactly what a first launch stores, whatever its start date.
const untouched=t=>{try{return JSON.stringify({...JSON.parse(t),startDate:''})===JSON.stringify({...blank(),startDate:'',schema:5})}catch{return false}};
function createStore(storage) {
  let raw=null, data, error='', stale=false, gone=false, behind=false, wiped=false;
  try {
    raw=storage.getItem(KEY);
    data=raw===null?{...blank(),startDate:today()}:readData(raw);
  } catch(e) {
    error=raw===null?'无法读取本机存储。请检查浏览器设置后重试。':'本机记录暂时无法解析，原始内容已保留。';
  }
  function copy(name,text) {
    storage.setItem(name,text);
    if(storage.getItem(name)!==text)throw Error('write');
  }
  function check() {
    try {
      const now=storage.getItem(KEY);
      if(now!==raw) {
        // No code path removes KEY, so a missing key means the site data was cleared under this page. The empty
        // diary that a page opened afterwards has stored counts as missing too, until something is written into it.
        gone=raw!==null&&(now===null||(untouched(now)&&!untouched(raw)));
        // Another page saved over these records while they were still in storage: this copy is the older one, and
        // the page must not claim the last copy later. Whatever gets stored after a wipe says nothing about that.
        if(!gone&&!wiped)behind=true;
        if(gone)wiped=true;
        stale=true;
      } else stale=gone=behind=wiped=false; // storage holds this page's own text again: nothing left to protect
    }catch{error='无法读取本机存储。'}
    return !stale&&!error;
  }
  // Put this page's copy back after such a wipe, verbatim. Never overwrites anything a page has written into since.
  // Another error (unreadable records, an earlier failed save) does not prevent it; that error stays reported.
  function restore() {
    try {
      const now=storage.getItem(KEY);
      if(!gone||(now!==null&&!untouched(now)))return false;
      copy(KEY,raw);stale=gone=behind=wiped=false;return true;
    } catch { return false }
  }
  function commit(next,importing=false) {
    if(!check())return false;
    let nextRaw,before=null,rotated=false,ok=false;
    try {
      nextRaw=JSON.stringify({...next,schema:5});
      const verified=readData(nextRaw);
      if(raw!==null) {
        if(data.schema!==5 && storage.getItem(V4_COPY)===null)copy(V4_COPY,raw);
        if(importing){before=storage.getItem(PREVIOUS);rotated=true;copy(PREVIOUS,raw)}
      }
      if(!check())return false;
      copy(KEY,nextRaw);
      raw=nextRaw;data=verified;ok=true;return true;
    } catch {
      error='写入或校验失败。请先导出记录，检查可用空间后重新载入。';
      return false;
    } finally {
      // The import did not land: put the older restore copy back rather than keep a duplicate of the current records.
      if(rotated&&!ok&&before!==null){try{if(storage.getItem(KEY)!==nextRaw)storage.setItem(PREVIOUS,before)}catch{}}
    }
  }
  return {get data(){return data},get raw(){return raw},get gone(){return gone},
    get error(){return gone?(behind?'本机存储里的记录已被清除。这个页面留着的是较早的一份，另一个页面保存过更新的内容：那个页面还开着的话，请到那里点「写回本机记录」；否则在这里写回或导出。不要直接重新载入。':
        '本机存储里的记录已被清除，这个页面里还留着最后一份。请先点「写回本机记录」或导出，不要直接重新载入。'):
      stale?'另一个页面已更新记录。为避免覆盖，当前页面已暂停写入。':error},
    check,commit,restore,backup(k){try{return storage.getItem(k)}catch{return null}},
    // Side notes kept outside the records (e.g. the last export date). Never throws.
    mark(k,v){try{storage.setItem(k,v);return true}catch{return false}}};
}
function weekOn(d) {
  return Math.min(12,Math.max(1,+state.weekOverride||Math.floor(diff(d,state.startDate)/7)+1));
}
const phases=[['动作适应',1,2,'熟悉器械，每周两次力量训练。'],['基础塑形',3,5,'每周三次力量训练，从每个动作两组起步。'],['进阶塑形',6,9,'主要动作保持稳定，部分辅助动作换为单侧版本。'],['强化巩固',10,12,'巩固动作质量，按恢复情况调整训练量。']];
const cycleStages=()=>classicMode?phases:gymPhases;
const phase=w=>cycleStages().find(p=>w<=p[2]);
const titles=['臀腿与背部','肩背与手臂','臀腿与全身'];
// A saved target list belongs to one layout, even if the user subsequently
// changes the device preference or starts another cycle. V4, incomplete
// snapshots and choices made without a session in V5.1 retain the old layout.
function usesGym(d,day) {
  const id=keyOf(d,day),s=state.sessions[id];
  if(!s)return !state.choices[id]&&!classicMode;
  const targets=s.plan?.targets,steps=gymDays[day].steps;
  return !!targets&&Object.keys(targets).length===steps.length&&steps.every(step=>step.ids.some(i=>targets[i]));
}
const trainingTitle=(d,day)=>usesGym(d,day)?gymDays[day].title:titles[day];
function schedule(d) {
  const n=diff(d,state.startDate);
  if(n<0||n>=84)return {kind:'cycle',title:n<0?'等待周期开始':'本周期已结束'};
  const day=[0,-1,weekOn(d)>2?1:-1,-1,2,-1,-1][n%7];
  if(day>=0)return {kind:'strength',title:trainingTitle(d,day),day,optional:day===1&&usesGym(d,day)};
  if(n%7===1)return {kind:'swim',title:'蛙泳与换气'};
  return {kind:'rest',title:['','','轻松步行与体态','普拉提或休息','','轻松游泳或散步','休息日'][n%7]};
}
function readiness(d) {
  const r=state.recovery[d]||{};
  if(r.red==='yes')return 'stop';
  if(r.pain==='worse'||+state.notes[d]?.pain>=7)return 'pain';
  if(['red','pain','neck','sleep','sore'].some(f=>!r[f]))return 'missing';
  if(r.neck==='strong'||r.sore==='strong'||r.period==='strong'||r.sleep==='poor'||state.light[d])return 'easy';
  return 'ok';
}
const paused=d=>['stop','pain'].includes(readiness(d));
function rows(s,i,onlyDone=false) {
  if(!s)return [];
  return entries(s.sets).filter(([k,v])=>k.startsWith(i+'_')&&(onlyDone?done(v):hasData(v)))
    .map(([k,v])=>({...v,j:Number(k.split('_')[1])})).sort((a,b)=>a.j-b.j);
}
function rowRir(s,i,j) {
  const v=s?.sets[slot(i,j)];
  if(v&&'rir' in v)return v.rir;
  return rows(s,i,true).at(-1)?.j===j?s?.rir?.[i]:undefined;
}
// Anchor a V4 last-set value to the old row BEFORE adding, editing or unchecking a set.
function pinRir(s,i) {
  const j=rows(s,i,true).at(-1)?.j;
  if(j!=null&&present(s.rir?.[i]))s.sets[slot(i,j)].rir??=s.rir[i];
  if(j==null&&present(s.rir?.[i]))(s.legacyRir??={})[i]=s.rir[i];
  if(s.rir)delete s.rir[i];
}
// All targets, including manual swaps, are derived from the same layout
// for the preview, the workout, saved records and progression comparisons.
function prescribed(step,e,w) {
  const count=step.range?(w===1&&step.firstWeek||step.count||2):(w<=5?2:e[2]);
  let range=step.range||e[3];
  if(e[3].endsWith('/侧')&&!range.endsWith('/侧'))range+='/侧';
  return {count,range};
}
function exercises(d,day) {
  const id=keyOf(d,day),s=state.sessions[id],w=s?.plan?.week||weekOn(d),light=!!state.light[d];
  const layout=usesGym(d,day)?gymDays[day].steps:classicLayouts[day];
  const result=[];
  for(const step of layout) {
    const {ids}=step,base=ids[0];
    const logged=ids.filter(i=>rows(s,i).length>0);
    const saved=ids.find(i=>s?.plan?.targets[i])??state.choices[id]?.[base];
    const chosen=ids.includes(saved)?saved:(w>=step.autoFrom?ids[1]:base);
    for(const i of logged.length?logged:[chosen]) {
      const e=exercise(day,i),target=s?.plan?.targets[i],goal=prescribed(step,e,w);
      const count=target&&s.plan.light===light?target.count:Math.max(1,goal.count-(light?1:0));
      const range=target?.range??goal.range;
      const recorded=rows(s,i),complete=recorded.filter(done).length;
      const visible=Array.from({length:Math.max(count,(recorded.at(-1)?.j??-1)+1)},(_,j)=>j).filter(j=>j<count||hasData(s?.sets[slot(i,j)]));
      const cue=step.cue&&(i===base?step.cue:e[5]);
      result.push({i,e,step,count,range,cue,complete,visible,locked:logged.length>0});
    }
  }
  return result;
}
function snapshot(d,day,items) {
  return {week:state.sessions[keyOf(d,day)]?.plan?.week||weekOn(d),light:!!state.light[d],
    targets:Object.fromEntries(items.map(({i,count,e,range})=>[i,{name:e[1],count,range}]))};
}
const totalOf=a=>a.reduce((n,t)=>n+t.count,0);
const doneOf=s=>values(s?.sets||{}).filter(done).length;
// Sets with a number of reps typed in but no tick, each as "slot weight reps". They are kept, but do not count.
const draftList=s=>entries(s?.sets||{}).filter(([,v])=>!done(v)&&num(v.reps,99999,true)&&+v.reps>0).map(([k,v])=>k+' '+v.weight+' '+v.reps);
const draftsOf=s=>draftList(s).length;
const newest=(a,b)=>b.date.localeCompare(a.date)||b.day-a.day;
const sessions=()=>values(state.sessions).sort(newest);
// A session older than yesterday can no longer be reopened, so it counts as finished.
const closed=s=>!!s.finished||diff(today(),s.date)>1;
// Which earlier sessions of an exercise are compared with the session of date d. Left out, and thereby compared
// separately: another rep range, more than four weeks ago, and another line of the plan whose page showed another
// number of sets on a normal day (bench press and triceps extension on Day B and Day C from week 6). Everything else
// stays in, and what stays in must qualify: this line's own sessions with another set count (before week 6, before a
// new cycle), a reduced day, and a record whose target is missing or was reconstructed only hold the hint back.
const sameRange=range=>h=>(h.s.plan?.targets[h.i]?.range??exercise(h.s.day,h.i)[3])===range;
const sameTarget=({e,count,range},d)=>h=>{
  const t=h.s.plan?.targets[h.i];
  return sameRange(range)(h)&&diff(d,h.s.date)<=28&&(!t||t.count===count||h.s.plan.light||h.s.plan.legacy||exercise(h.s.day,h.i)===e);
};
function historyFor(e,before='9999-12-31') {
  return sessions().filter(s=>s.date<before).flatMap(s=>{
    const i=plans[s.day].items.findIndex(x=>e[1]===x[1]);
    const sets=i>=0?rows(s,i,true):[];
    return sets.length?[{s,i,sets}]:[];
  });
}
function recommend(item,d,hist) {
  const {e,count,range}=item;
  if(readiness(today())!=='ok'||readiness(d)!=='ok'||today()!==d)return '';
  if(body(e)||e[3].includes('秒'))return '保持稳定和自然呼吸，动作变形就提前结束。';
  if(!hist.length)return '从轻负重开始，每组保留 2 至 4 次余力。';
  // Require two comparable sessions. V4 targets cannot be reconstructed reliably.
  const steady='先稳住动作和次数，保留余力，避免耸肩或借腰发力。';
  const same=hist.filter(sameTarget(item,d));
  if(!same.length)return steady;
  const lastTwo=same.slice(0,2),weight=+same[0].sets[0].weight;
  const qualifies=({s,i,sets})=>{
    const t=s.plan?.targets[i],r=state.recovery[s.date];
    if(!closed(s)||!t||s.plan.light||s.plan.legacy||t.count!==count||t.range!==range||sets.length!==count||
      r?.red!=='no'||readiness(s.date)!=='ok')return false;
    const high=Number(t.range.match(/\d+/g).at(-1));
    return sets.every((v,k)=>v.j===k&&+v.weight===weight&&+v.reps>=high&&+v.rir>=3);
  };
  return weight>0&&lastTwo.length===2&&lastTwo[0].s.date!==lastTwo[1].s.date&&lastTwo.every(qualifies)?
    '连续两次达标。若动作稳定、腰背舒适且不耸肩，可试最小增量，从次数下限开始。':steady;
}
function counts(o) {
  return [values(o.sessions).filter(s=>doneOf(s)>0).length,values(o.sessions).reduce((n,s)=>n+doneOf(s),0),
    values(o.swim).filter(p=>+p.minutes>0||p.breath||p.note).length,values(o.posture).filter(p=>values(p).some(Boolean)).length];
}
