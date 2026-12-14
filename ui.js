'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
  arrow:'M4 12h16m-6-6 6 6-6 6',back:'M15 5l-7 7 7 7',chev:'m9 6 6 6-6 6',
  train:'m7 17 10-10M13 3l8 8m-5-10 7 7M3 13l8 8m-10-5 7 7',
  cal:'M6 5h12q3 0 3 3v11q0 3-3 3H6q-3 0-3-3V8q0-3 3-3M8 2v6m8-6v6M3 10h18M7 14h.1m5 0h.1m5 0h.1M7 18h.1m5 0h.1',
  trend:'m2 18 7-7 5 4 8-10M15 5h7v7',
  me:'M17 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22v-2q0-5 9-5t9 5v2',
  clock:'M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 1h4m-2 8v5l3 2',
  play:'M7 4v16l12-8Z', heart:'M12 21 3 12C-2 5 6-2 12 6c6-8 14-1 9 6Z',
  wave:'M2 9q2-3 5 0t5 0 5 0 5 0M2 16q2-3 5 0t5 0 5 0 5 0',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
  check:'m5 12 5 5L20 6', lock:'M5 11h14v10H5zm3 0V7a4 4 0 1 1 8 0v4m-4 4v2',
  warn:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 7v6m0 3v.2',
  external:'M8 5H4v15h15v-4M12 3h9v9m0-9L10 14',close:'M6 6l12 12M6 18 18 6'
};
function icon(k,n=21) {
  if(k==='flower')return `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="-16 -16 32 32">${Array.from({length:12},(_,j)=>`<ellipse rx="1.8" ry="5.6" cy="-9.5" transform="rotate(${j*30+5})" fill="currentColor"/>`).join('')}<circle r="2.5" fill="#ba8e52"/></svg>`;
  return `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="${paths[k]}"/></svg>`;
}
const brand=()=>`<span class="brand">${icon('flower',26)}<i>Aster</i><b>TRAINING</b></span>`;
const button=(label,action,cls='text',extra='')=>`<button type="button" class="${cls}" data-act="${esc(action)}" ${extra}>${label}</button>`;
const primary=(t,a,cls='')=>button(t+icon('arrow'),a,'primary '+cls);
const external=(name,url)=>`<a href="${esc(url)}" class="out" rel="noopener noreferrer" target="_blank">${name}${icon('external',17)}</a>`;
const pair=(a,b='',cls='')=>`<div class="pair ${cls}">${a}${b}</div>`;
const head=(title,meta='')=>pair(`<h1>${title}</h1>`,`<span class="meta">${meta}</span>`,'pageTitle');
const section=(t,r='')=>pair(`<h2>${t}</h2>`,`<span class="meta">${r}</span>`,'sectionTitle');
const back=(t='返回',action='back')=>button(icon('back')+t,action,'back');
const card=(s,cls='')=>`<section class="card ${cls}">${s}</section>`;
const notice=(s,t='')=>`<div class="notice ${t}">${s}</div>`;
const empty=t=>`<p class="empty">${t}</p>`;
const opt=(v,t,selected)=>`<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(t)}</option>`;
const segments=(a,sel)=>`<div class="segments">${a.map(([t,id])=>button(t,id,sel===id?'on':'',`aria-pressed="${sel===id}"`)).join('')}</div>`;
const row=(ic,t,s,a,color='')=>button(`<span class="badge ${color}">${icon(ic)}</span><span class="grow"><b>${t}</b>${s?`<small>${s}</small>`:''}</span>${icon('chev',18)}`,a,'row');
const bar=(n,max,cls='')=>`<div class="ticks ${cls}" aria-hidden="true">${Array.from({length:max},(_,i)=>`<i class="${i<n?'fill':''}"></i>`).join('')}</div>`;
function ring(n,max,sub='完成组数') {
  return `<div class="ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="none" stroke="#4c7763" stroke-width="5"/><circle cx="50" cy="50" r="45" pathLength="100" fill="none" stroke="#D5EFB3" stroke-width="5" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="${Math.min(100,n*100/max)} 100"/></svg><b>${n} / ${max}</b><small>${sub}</small></div>`;
}
const flower=`<svg viewBox="-110 -110 220 220" class="petals" aria-hidden="true">${Array.from({length:11},(_,i)=>`<g transform="rotate(${i*360/11+5})">${[0,1,2,3].map(j=>`<path d="M0 -35 C${24-4*j} -50 ${27-4*j} -${102-j*5} 0 -${102-j*5} C-${27-4*j} -${102-j*5} -${24-4*j} -50 0 -35"/>`).join('')}</g>`).join('')}</svg>`;
const hero=(s,cls='')=>`<section class="hero ${cls}">${flower}<div>${s}</div></section>`;
const pageTabs=[['home','flower','今天'],['work','train','训练'],['cal','cal','日历'],['stats','trend','进步'],['me','me','我的']];
function navbar() {
  const k=ui.page;
  if(!pageTabs.some(t=>t[0]===k)||k==='work')return '';
  return pageTabs.map(([id,ic,t])=>button(icon(ic,24)+t,id,id===k?'active':'',id===k?'aria-current="page"':'')).join('');
}
const labelDay=day=>'Day '+'ABC'[day];
const stateNames={missing:'待完成恢复检查',ok:'已完成，今天按计划练',easy:'建议减量或休息',stop:'请暂停训练，及时就医',pain:'先暂停诱发不适的动作'};
function safety(d) {
  const mode=readiness(d);
  if(mode==='stop')return notice(`<b>请暂停训练，尽快就医评估。</b>若腰痛伴双腿疼痛、麻木或无力，会阴感觉异常，或新发大小便功能改变，请立即去急诊。${external('NHS · 腰痛警示','https://www.nhs.uk/conditions/back-pain/')}`,'danger');
  if(mode==='pain')return notice('腰痛加重或评分较高，先暂停诱发症状的训练，及时咨询医生或物理治疗师。','caution');
  if(mode==='easy')return notice('今天以恢复为先。可以休息，或在动作舒适时减少组数。肩颈紧张、动作变形就停下。','caution');
  if(mode==='missing')return notice('完成必填项后再决定训练强度。经期感受和疼痛评分可留空。');
  return notice('按舒适程度训练，腰背或肩颈不适加重就停下。');
}
const isSet=s=>s&&(doneOf(s)||s.note||values(s.sets).some(hasData));
function activeToday(d) {
  const open=sessions().filter(s=>s.date===d&&!s.finished&&isSet(s));
  return open.find(s=>s.day===state.day)||open[0];
}
const deskCount=d=>deskRoutine.filter(i=>state.posture[d]?.[i]).length;
const postureCount=d=>values(state.posture[d]||{}).filter(Boolean).length;
// Days since the last export (or since the first logged session when never exported) once training newer than
// that export exists and a week has passed; otherwise 0. The date lives outside the records, under EXPORTED.
function backupDue() {
  if(demo)return 0;
  const dates=values(state.sessions).filter(s=>doneOf(s)>0).map(s=>s.date).sort();
  if(!dates.length)return 0;
  const saved=db.backup(EXPORTED),last=dateOK(saved)?saved:'';
  if(last&&!dates.some(d=>d>=last))return 0;
  const n=diff(today(),last||dates[0]);
  return n>=7?n:0;
}
function home() {
  const d=today(),w=weekOn(d),p=schedule(d),inProgress=activeToday(d),a=inProgress?.day??p.day;
  const previous=sessions().find(s=>s.date<d&&diff(d,s.date)===1&&!s.finished&&isSet(s));
  const check=readiness(d),hold=paused(d);
  const start=monday(d),strip=Array.from({length:7},(_,j)=>{
    const k=plus(start,j),s=schedule(k);
    return button(`<small>${'一二三四五六日'[j]}</small><b>${+k.slice(-2)}</b><i class="dot ${s.kind}"></i>`,'cal '+k,d===k?'selected':'',`aria-label="${md(k)} ${s.title}"`);
  }).join('');
  let lead='';
  if(a!=null){
    const s=state.sessions[keyOf(d,a)],items=exercises(d,a),n=doneOf(s),total=totalOf(items),next=items.find(it=>it.i===s?.cursor&&it.complete<it.count)||items.find(it=>it.complete<it.count);
    const first=next?.visible.find(j=>!done(s?.sets[slot(next.i,j)]));
    let info=next?next.e[0]+' · 第 '+(first+1)+' 组待完成':'计划组已完成';
    let label=s?.finished?'查看记录':isSet(s)?'继续训练':'开始训练';
    let act=s?.finished?'detail '+keyOf(d,a):'begin '+a;
    const gym=usesGym(d,a),optional=gym&&a===1&&!isSet(s);
    if(!isSet(s))info=gym?'先走 5 分钟热身，每组留约 3 次余力':'热身 5 至 8 分钟，按状态调整';
    if(optional){info='前两周练完腰背没有更痛，再加这一天';label='评估今天是否加练'}
    if(s?.finished)info='本次已结束 · 共完成 '+n+' 组';
    if(hold){info='暂缓训练，先查看恢复提示';label='查看恢复建议';act='check'}
    const overview=hold?'':`<p>${items.length} 个动作 · 计划 ${total} 组</p>`;
    lead=hero(pair(`<div><div class="eyebrow">${labelDay(a)} <em></em> ${hold?'恢复优先':inProgress?'进行中':optional?'选练':gym?gymDays[a].duration:'力量训练'}</div><h2>${hold?'先照顾好身体':trainingTitle(d,a)}</h2>${overview}</div>`,hold?'':ring(n,total))+`<div class="resume">${info}</div>`+primary(label,act,'lime')+(optional&&!hold?button('今天休息或舒展肩背','posture','text wide'):''),'featured');
  }else{
    const type=hold?'check':p.kind==='swim'?'swim':p.kind==='cycle'?'cycle':'posture';
    lead=hero(`<div class="eyebrow">第 ${w} 周 <em></em> ${phase(w)[0]}</div><h2>${hold?'先照顾好身体':p.title}</h2><p>${hold?'今天优先休息，暂缓训练。':({swim:'轻松游泳 · 浅水区练习换气',cycle:'在「我的」中管理下一轮训练。',posture:'按身体感受选择活动，给自己恢复时间。'})[type]}</p>`+primary(({check:'查看恢复建议',swim:'查看游泳安排',cycle:'查看周期',posture:'体态打卡'})[type],type,'lime'));
  }
  const n=deskCount(d),next=deskRoutine.find(i=>!state.posture[d]?.[i]),due=backupDue();
  return pair(brand(),button(md(d)+' · '+dow(d),'cal','date'),'mast')+head('今天',button((p.kind==='cycle'?p.title:'第 '+w+' 周')+' · 查看计划'+icon('chev',16),'routine','planLink'))+
    `<div class="weekstrip">${strip}</div>`+lead+
    card(row('heart','恢复检查',stateNames[check],'check',hold?'red':''),'rows solo')+
    (previous?card(row('clock','继续昨天的 '+labelDay(previous.day),'记录仍归入 '+md(previous.date),'resume '+keyOf(previous.date,previous.day)),'rows solo'):'')+
    (due?card(row('lock','导出一份备份',dateOK(db.backup(EXPORTED))?'距上次导出已 '+due+' 天，之后有新的训练记录':'这台设备上还没有导出记录','backup','gold'),'rows solo'):'')+
    section('体态与久坐','3 分钟 · '+n+' / 4 项')+
    button(pair('<small>'+(next==null?'本轮完成':'下一项')+'</small>','<strong>查看全部</strong>')+
      pair(`<b>${next==null?'起身走一走':posture[next][0]}</b>`,`<small>${posture[next??6][2]}</small>`)+bar(n,4),'posture','card reset');
}
