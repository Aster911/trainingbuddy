'use strict';
const hasSwim=d=>{
  const p=state.swim[d];
  return !!(p&&(+p.minutes>0||p.breath||p.note));
};
const hasRecovery=d=>present(state.notes[d]?.pain)||values(state.recovery[d]||{}).some(present);
const stamp=(v,t)=>`<span class="stamp ${v}">${t}</span>`;
function calendarPage() {
  const d=ui.selected||today(),start=d.slice(0,7)+'-01',first=monday(start),ss=sessions().filter(isSet);
  const next=plus(start,32).slice(0,7)+'-01',size=Math.ceil(diff(next,first)/7)*7;
  const title=d.slice(0,4)+' 年 '+Number(d.slice(5,7))+' 月';
  let days=Array.from({length:size},(_,j)=>{
    const k=plus(first,j),p=schedule(k),a=ss.filter(s=>s.date===k),b=hasSwim(k),c=postureCount(k);
    const dots=[];
    if(a.length||p.kind==='strength')dots.push('<i class="dot strength '+(a.some(s=>doneOf(s)>0)?'':'hollow')+'"></i>');
    if(b||p.kind==='swim')dots.push('<i class="dot swim '+(b?'':'hollow')+'"></i>');
    if(c)dots.push('<i class="dot pose"></i>');
    return button(+k.slice(-2)+`<span>${dots.join('')}</span>`,'selectDate '+k,[k===d?'selected':'',k===today()?'today':'',k<start||k>=next?'outside':''].join(' '),`aria-pressed="${k===d}" aria-label="${md(k)}，${p.title}${a.length?'，力量有记录':''}${b?'，游泳有记录':''}${c?'，体态有记录':''}"`);
  }).join('');
  const plan=schedule(d),r=state.recovery[d],p=state.swim[d],score=state.notes[d]?.pain;
  const doneList=ss.filter(s=>s.date===d);
  let details=doneList.map(s=>row('train',labelDay(s.day)+' · '+trainingTitle(s.date,s.day),doneOf(s)+' 组 · '+(closed(s)?'已结束':'进行中'),'detail '+keyOf(d,s.day))).join('');
  if(hasSwim(d))details+=`<div class="line"><b>游泳 · ${esc(p.minutes||'未填')} 分钟</b><small>${p.breath?'练习了换气　':''}${esc(p.note)}</small></div>`;
  if(postureCount(d))details+=`<div class="line"><b>体态打卡 · ${postureCount(d)} / 7 项</b><small>${posture.filter((x,i)=>state.posture[d][i]).map(x=>x[0]).join('、')}</small></div>`;
  if(hasRecovery(d))details+=`<div class="line"><b>恢复记录 ${present(score)?' · 腰痛 '+score+' / 10':''}</b><small>${questions.filter(([k])=>r?.[k]).map(([k,t,a,b])=>(k==='red'?'警示症状':t)+' '+(r[k]===dims[k][0]?a:b)).join(' · ')}</small></div>`;
  return head('日历',button('回到今天','selectDate '+today()))+
    card(pair(button(icon('back'),'selectDate '+plus(start,-1),'text','aria-label="上个月"'),`<h2>${title}</h2>`+button(icon('chev'),'selectDate '+next,'text','aria-label="下个月"'))+
    `<div class="calendar">${[...'一二三四五六日'].map(s=>`<small>${s}</small>`).join('')}${days}</div><div class="legend"><span><i class="dot strength"></i>力量</span><span><i class="dot swim"></i>游泳</span><span><i class="dot pose"></i>体态</span><span><i class="dot strength hollow"></i>计划</span></div>`,'month')+
    section(md(d),dow(d)+(d===today()?' · 今天':''))+
    card(`<div class="line"><small>按当前周期排期</small><b>${plan.day!=null?labelDay(plan.day)+' · ':''}${plan.title}${plan.optional?' · 选练':''}</b></div>`+(details||empty(d>today()?'这是未来的安排。':'这天还没有记录。')),'rows')+
    (d===today()?button('回到今天的安排','home','secondary wide'):'')+button('全部训练历史','history','wide text');
}
function detail() {
  const s=state.sessions[ui.id];
  if(!s)return back()+empty('此记录已更新，请返回查看。');
  const actual=doneOf(s),target=s.plan&&values(s.plan.targets).reduce((a,t)=>a+t.count,0);
  // Follow the saved routine order, then include any additional recorded slots.
  const order=new Set([...exercises(s.date,s.day).map(it=>it.i),...plans[s.day].items.keys()]);
  const sets=[...order].map(i=>{
    const e=exercise(s.day,i);
    const data=rows(s,i);
    if(!data.length)return '';
    return section(e[0],s.plan?.targets[i]?s.plan.targets[i].count+' 组 × '+s.plan.targets[i].range:'')+card(
      `<div class="setGrid labels"><span>组</span><span>${body(e)?'负重':weightUnit(e)}</span><span>${unit(e)}</span><span>RIR</span></div>`+
      data.map(v=>{
        const rir=rowRir(s,i,v.j);
        return `<div class="setGrid record"><span>${v.j+1}</span><span>${present(v.weight)?v.weight:body(e)?'自重':'—'}</span><span>${present(v.reps)?v.reps:'—'}</span><span>${present(rir)?+rir===5?'5+':rir:'—'}</span></div>${done(v)?'':'<small>草稿 · 不计入统计</small>'}`;
      }).join('')+(present(s.rir?.[i])?'<small>旧版 RIR 仅对应末组。</small>':'')+(present(s.legacyRir?.[i])?'<small>旧版动作 RIR 为 '+s.legacyRir[i]+'，无法对应到具体组。</small>':''));
  }).join('');
  return back()+head(md(s.date),s.date.slice(0,4)+' 年 · '+dow(s.date))+
    hero(`<div class="eyebrow">${labelDay(s.day)} · ${closed(s)?'已结束':'进行中'}${s.plan?.light?' · 减量':''}</div><h2>${trainingTitle(s.date,s.day)}</h2><p>已完成 ${actual}${target?' / '+target:''} 组</p>`)+sets+
    (s.note?card('<b>备注</b><p class="wrap">'+esc(s.note)+'</p>'):'')+
    (s.date===today()||(!s.finished&&diff(today(),s.date)===1)?button('继续或编辑训练','resume '+ui.id,'secondary wide'):'');
}
function historyPage() {
  const [n,count,sw,post]=counts(state),ss=sessions().filter(isSet);
  const days=[...new Set([...Object.keys(state.notes),...Object.keys(state.swim),...Object.keys(state.posture),...Object.keys(state.recovery)])]
    .filter(d=>hasRecovery(d)||hasSwim(d)||postureCount(d)).sort().reverse();
  return back()+head('训练历史')+hero(`<div class="eyebrow">累计完成</div><h2>${count} 组 · ${n} 次力量</h2><p>游泳 ${sw} 次 · 体态 ${post} 天</p>`)+section('力量记录')+
    card(ss.map(s=>row('train',s.date+' · '+labelDay(s.day),doneOf(s)+' 组 · '+(closed(s)?'已结束':'进行中'),'detail '+keyOf(s.date,s.day))).join('')||empty('记录第一组后，就能在这里回看。'),'rows')+
    section('体态、游泳和恢复')+card(days.map(d=>row(hasSwim(d)?'wave':'heart',d,[postureCount(d)?'体态 '+postureCount(d)+' 项':'',hasSwim(d)?'游泳':'',present(state.notes[d]?.pain)?'腰痛 '+state.notes[d].pain+'/10':hasRecovery(d)?'恢复检查':''].filter(Boolean).join(' · '),'cal '+d)).join('')||empty('暂无记录'),'rows');
}
// Area is split at missing observations. No interpolation of unreported symptoms.
function plot(data,score=false) {
  const ys=data.map(x=>x.v).filter(present);
  if(!ys.length)return empty(score?'还没有腰痛评分，未填写的日期不会计作 0。':'还没有可比较的记录。');
  const low=score?0:Math.max(0,Math.floor(Math.min(...ys)*.8)),high=score?10:Math.max(low+2,Math.ceil(Math.max(...ys)));
  const points=data.map(({v},j)=>[data.length===1?168:39+256*j/(data.length-1),present(v)?120-99*(v-low)/(high-low):null]);
  let curveMarkup='',dots='',axes='';
  for(let k=0;k<3;k++) {
    const y=120-k*49.5;
    axes+=`<path d="M33 ${y}H306" stroke="#e1e9e1"/><text x="26" y="${y+4}" text-anchor="end">${+(low+(high-low)*k/2).toFixed(1)}</text>`;
  }
  points.forEach(([x,y],i)=>{
    const label=data[i].label;
    if(score||data.length<6||i%2===0||i===points.length-1)dots+=`<text x="${x}" y="143">${label}</text>`;
    if(y===null){dots+=`<text x="${x}" y="74">—</text>`;return}
    const prev=points[i-1];
    if(prev&&prev[1]!==null)curveMarkup+=`<path d="M${prev[0]} 120V${prev[1]}L${x} ${y}V120Z" fill="url(#shade)"/><path d="M${prev.join(' ')}L${x} ${y}" stroke="currentColor" stroke-width="2.4"/>`;
    if(i===points.length-1)dots+=`<circle cx="${x}" cy="${y}" r="9" fill="currentColor" opacity=".17"/>`;
    dots+=`<circle cx="${x}" cy="${y}" r="4" fill="${i===points.length-1?'currentColor':'white'}" stroke="currentColor" stroke-width="2"><title>${label} · ${data[i].v}</title></circle>`;
  });
  return `<svg class="plot ${score?'sky':''}" viewBox="0 0 320 154" role="img" aria-label="${data.map(p=>p.label+' '+(p.v??'未填')).join('，')}"><defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".16"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>${axes}${curveMarkup}${dots}</svg>`;
}
function strengthStats() {
  const first=sessions().find(s=>doneOf(s)>0);
  const last=first&&entries(first.sets).find(([k,v])=>done(v));
  const index=ui.exercise??(last?byName(exercise(first.day,+last[0].split('_')[0])[1]):0);
  const e=allExercises[index],hist=historyFor(e),plain=body(e),u=plain?unit(e):weightUnit(e);
  const options=allExercises.map((m,i)=>opt(i,m[0],index)).join('');
  const points=hist.map(({s,sets})=>{
    const arr=sets.filter(v=>plain||present(v.weight)).sort((a,b)=>(plain?0:+b.weight-+a.weight)||+b.reps-+a.reps);
    const best=arr[0];
    return {s,best,v:best?+(plain?best.reps:best.weight):null,label:shortDate(s.date),count:sets.length};
  });
  const graph=points.slice(0,7).reverse(),latest=graph.at(-1);
  const described=plain?'每次训练的最佳'+(u.startsWith('秒')?'保持时间':'次数'):'每次训练的最大重量';
  return card(pair(`<select class="exerciseSelect" aria-label="选择动作" data-field="chart">${options}</select>`,button('看示范'+icon('chev',16),'guide '+index))+
    (latest?.best?pair(`<div class="big">${latest.v}<span>${u}</span>${plain?'':'<b>'+latest.best.reps+' '+unit(e)+'</b>'}</div>`,'<small>最近一次</small>'):'')+
    `<small>${described}（${u}）</small>`+plot(graph)+(!plain?'<small>仅比较同器械、同单位的负重。未填重量留空。</small>':''))
    +section('最近记录',points.length+' 次')+card(points.slice(0,7).map(({s,best,count})=>button(
      `<span class="grow"><b>${md(s.date)}</b><small>${s.date.slice(0,4)} · ${labelDay(s.day)} · ${count} 组</small></span><strong>${best?fmtSet(e,best):'未填负重'}</strong>${icon('chev',17)}`,'detail '+keyOf(s.date,s.day),'row')).join('')||empty('完成第一组后，这里会显示你的记录。'),'rows');
}
function muscleStats(start) {
  const groups=new Map(),ss=sessions().filter(s=>s.date>=start&&s.date<plus(start,7)&&doneOf(s));
  let n=0;
  for(const s of ss)for(const [k,v] of entries(s.sets)){
    if(!done(v))continue;
    const e=exercise(s.day,+k.split('_')[0]),m=guides.get(e[1]).primary;
    groups.set(m,(groups.get(m)||0)+1);n++;
  }
  const sorted=[...groups].sort((a,b)=>b[1]-a[1]);
  return hero(`<div class="eyebrow">完成组数</div><div class="big">${n}<span>组</span><b>${ss.length} 次力量训练</b></div>`)+
    section('按主练肌群统计')+card(sorted.map(([name,setCount],j)=>`<div class="muscle"><b>${name}</b><div><i style="width:${100*setCount/sorted[0][1]}%;opacity:${Math.max(.46,1-j*.08)}"></i></div><b>${setCount} 组</b></div>`).join('')||empty('本周还没有完成的训练组。'))+
    notice('每个完成组只计入一个主练肌群。辅助肌群可在动作要领中查看。');
}
function recoveryStats(start) {
  const days=Array.from({length:7},(_,j)=>plus(start,j));
  const data=days.map(d=>({label:+d.slice(-2),v:present(state.notes[d]?.pain)?+state.notes[d].pain:null}));
  const vals=data.map(t=>t.v).filter(present);
  const avg=vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1):null;
  const prior=days.map(d=>state.notes[plus(d,-7)]?.pain).filter(present).map(Number);
  let compare='连续两段各有至少 3 天评分后，可比较平均分。';
  if(prior.length>=3&&vals.length>=3){
    const prev=prior.reduce((a,b)=>a+b,0)/prior.length;
    const delta=Number((vals.reduce((a,b)=>a+b,0)/vals.length-prev).toFixed(1));
    compare='前 7 天记录 '+prior.length+' 天，平均 '+prev.toFixed(1)+' 分。本期平均分'+(delta===0?'持平':(delta>0?'高 ':'低 ')+Math.abs(delta).toFixed(1)+' 分')+'。只比较已记录的日子。';
  }
  const grid=`<div class="matrix"><span></span>${days.map(d=>button(+d.slice(-2),'cal '+d,'matrixDate',`aria-label="${md(d)}"`)).join('')}${[
    ['pain','腰痛加重'],['neck','肩颈紧张'],['sleep','睡眠不足'],['sore','明显酸痛'],['period','经期不适']
  ].map(([k,label])=>`<span>${label}</span>`+days.map(d=>{
    const v=state.recovery[d]?.[k],hit=v===dims[k][1];
    return `<span class="cell ${!v?'':hit?'bad':'good'}" aria-label="${md(d)+label+(!v?'未填':hit?'有':'无')}">${!v?'—':hit?'●':icon('check',16)}</span>`;
  }).join('')).join('')}</div>`;
  return card(pair('<h2>腰痛评分</h2>','<small>0 至 10 分</small>')+`<p class="meta">记录了 ${vals.length} 天${avg?' · 平均 '+avg+' 分':''} · 缺失日期留空</p>`+plot(data,true)+'<small>'+compare+'</small>')+
    card('<h2>每日恢复</h2>'+grid+'<small>✓ 无此情况　　 ● 有此情况　　 — 未填</small>')+
    button('记录今天的恢复情况','check','secondary wide');
}
function statsPage() {
  const mode=ui.tab||'strength',offset=ui.offset||0;
  const start=plus(mode==='recovery'?today():monday(today()),(mode==='recovery'?-6:0)+offset*7);
  const pager=pair(button(icon('back'),'week -1','text','aria-label="前一周"'),`<b>${shortDate(start)} 至 ${shortDate(plus(start,6))}</b>`+button(icon('chev'),'week 1','text',`aria-label="后一周" ${offset===0?'disabled':''}`));
  return head('进步',mode==='strength'?'最近 7 次':mode==='muscle'?'每周训练量':'7 天回顾')+segments([['力量','stat strength'],['肌群','stat muscle'],['恢复','stat recovery']],'stat '+mode)+
    (mode==='strength'?strengthStats():pager+(mode==='muscle'?muscleStats(start):recoveryStats(start)))+button('全部训练历史','history','wide text');
}
