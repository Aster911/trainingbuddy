'use strict';
const demo=!!window.ASTER_PREVIEW;
const db=createStore({
  getItem:k=>(window.ASTER_PREVIEW||window.localStorage).getItem(k),
  setItem:(k,v)=>(window.ASTER_PREVIEW||window.localStorage).setItem(k,v)
});
let classicMode=db.backup(PROGRAM)==='classic';
let state=db.data,ui={page:'home'},trail=[],offline=demo?'临时试用':'检查离线状态',lastDate=today(),toastHandle;
// A ticked set whose reps field is momentarily empty while the number is being corrected: {mark}.
let retick=null;
const pages={home,work,check:checkPage,picker,cal:calendarPage,stats:statsPage,me,posture:posturePage,
  cycle:cyclePage,routine:routinePage,food:foodPage,swim:swimPage,backup:backupPage,preview:previewPage,library:resources,
  guide:tutorial,postureGuide:postureTutorial,history:historyPage,detail};
// While a field has focus the iPhone keyboard covers the bottom of the page, so show the toast at the top of the visible area.
function placeToast(){
  const el=$('toast'),vv=window.visualViewport;
  const typing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
  if(!vv||!typing||el.hidden){el.style.top=el.style.bottom='';return}
  el.style.bottom='auto';
  el.style.top='calc('+Math.round(vv.offsetTop+12)+'px + env(safe-area-inset-top))';
}
function toast(t){
  const el=$('toast');
  el.textContent=t;el.hidden=false;placeToast();clearTimeout(toastHandle);
  toastHandle=setTimeout(()=>{el.hidden=true;placeToast()},2600);
}
window.visualViewport?.addEventListener('resize',placeToast);
window.visualViewport?.addEventListener('scroll',placeToast);
function issue() {
  if(!db.error){$('issue').hidden=true;return}
  $('issue').hidden=false;
  $('issue').innerHTML=`<b>${db.gone?'本机记录已被清除':'已暂停保存'}</b><p>${esc(db.error)}</p>${db.gone?button('写回本机记录','rewrite'):''} ${db.raw!==null?button('导出原始内容','raw'):''} ${state?button('导出当前副本','export'):''}${button('重新载入','reload')}`;
}
function write(fn) {
  if(!state||db.error){issue();return false}
  const next=JSON.parse(JSON.stringify(state));
  fn(next);
  if(!db.commit(next)){issue();return false}
  state=db.data;return true;
}
function render(scroll=false) {
  issue();
  if(!state){$('app').innerHTML=brand()+head('记录保护')+notice('请保留原始内容。页面没有重置你的训练记录。');$('nav').hidden=true;return}
  retick=null;
  const memo=$('worknote')?.open,nav=navbar();
  $('nav').hidden=!nav;$('nav').innerHTML=nav;
  $('app').className=nav?'hasNav':'';
  $('app').innerHTML=(demo?'<div class="previewFlag">V5 试用 · 虚构示例 · 刷新后重置</div>':'')+pages[ui.page]();
  if(!scroll&&memo&&$('worknote'))$('worknote').open=true;
  updateTimer();
  if(scroll){window.scrollTo(0,0);$('app').focus({preventScroll:true})}
}
function go(page,params={},root=false) {
  if(root)trail=[];else trail.push({ui,y:window.scrollY});
  ui={page,...params};render(true);
}
function pop() {
  const before=trail.pop();ui=before?.ui||{page:'home'};render(true);window.scrollTo(0,before?.y||0);
}
function requestWork(id) {
  if(['missing','stop','pain'].includes(readiness(today()))||optionalStart(id))return go('check',{pending:id});
  trail=[];startWork(id);
}
function download(raw,file) {
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=file;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
// On phones prefer the system share sheet (save to Files, AirDrop); elsewhere keep the plain download.
// saved() runs once the file has been handed over. A cancelled share sheet counts as not exported.
function exportText(raw,name,saved=()=>{}) {
  if(raw==null)return;
  const file='aster-training-'+name+'-'+today()+'.json';
  const save=()=>{download(raw,file);saved()};
  try {
    const phone=navigator.maxTouchPoints>0||navigator.standalone||window.matchMedia?.('(display-mode: standalone)').matches;
    const f=new File([raw],file,{type:'application/json'});
    if(phone&&navigator.share&&navigator.canShare?.({files:[f]})){
      navigator.share({files:[f]}).then(saved,e=>{if(!['AbortError','InvalidStateError'].includes(e?.name))save()});
      return;
    }
  } catch {}
  save();
}
function preview(raw,filename){
  try {const data=readData(raw);go('preview',{data,filename})}
  catch{toast('备份格式不兼容，现有记录未更改。')}
}
// Only an explicit play request creates a third-party frame. Keep the player out
// of UI history and storage, so returning to the guide never starts a video.
function setLessonPlayback(play,moveFocus=false) {
  const panel=$('lesson');
  if(!panel)return;
  const cover=panel.querySelector('.lessonCover'),stage=panel.querySelector('.lessonScreen');
  cover.disabled=navigator.onLine===false;
  const playing=play&&!cover.disabled;
  cover.hidden=playing;
  stage.hidden=!playing;
  stage.replaceChildren();
  if(playing){
    const frame=document.createElement('iframe');
    frame.title=panel.getAttribute('aria-label');
    frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen=true;
    // YouTube needs the embedding origin, never the page path or query.
    frame.referrerPolicy='strict-origin';
    frame.src='https://www.youtube-nocookie.com/embed/'+panel.dataset.video+'?playsinline=1&autoplay=1&rel=0';
    stage.append(frame);
    if(moveFocus)frame.focus({preventScroll:true});
  }else if(moveFocus)cover.focus({preventScroll:true});
}
window.addEventListener('offline',()=>setLessonPlayback(false));
window.addEventListener('online',()=>setLessonPlayback(false));
function dispatch(cmd) {
  const [a,p,q]=cmd.split(' '),d=today(),id=keyOf(ui.date,ui.day);
  switch(a) {
    case 'reload':location.reload();break;
    case 'raw':exportText(db.raw,'original');break;
    case 'export':exportText(JSON.stringify(state,null,2),demo?'sample':'backup',()=>{
      if(!demo&&db.mark(EXPORTED,today())&&ui.page==='backup'&&!db.error)render();
    });break;
    case 'rewrite':db.restore();db.check();render();break;
    case 'back':pop();break;
    case 'home':go('home',{},true);break;
    case 'cal':go('cal',{selected:p||d},!p);break;
    case 'selectDate':ui.selected=p;render();break;
    case 'stats':case 'me':go(a,{},true);break;
    case 'check':case 'food':case 'history':case 'picker':case 'library':case 'cycle':
    case 'posture':case 'swim':case 'backup':go(a);break;
    case 'routine':go('routine',{day:activeToday(d)?.day??schedule(d).day??0});break;
    case 'routineDay':ui.day=+p;render(true);break;
    case 'program':{
      if(!db.mark(PROGRAM,p))return toast('无法保存训练方案，当前设置已保留。');
      classicMode=p==='classic';
      render();toast('已切换方案，已开始的训练保持原样。');break;
    }
    case 'stat':ui.tab=p;ui.offset=0;render();break;
    case 'week':ui.offset=Math.min(0,(ui.offset||0)+Number(p));render();break;
    case 'detail':go('detail',{id:p});break;
    case 'work':{
      const day=activeToday(d)?.day??schedule(d).day;
      if(day===undefined)return go('picker');
      requestWork(keyOf(d,day));break;
    }
    case 'begin':requestWork(keyOf(d,+p));break;
    case 'resume':requestWork(p);break;
    case 'open':trail=[];startWork(p);break;
    case 'focus':case 'list':ui.mode=a;render(true);break;
    case 'move':ui.mode='focus';ui.i=+p;render(true);break;
    case 'swap':swap(+p,q===undefined?undefined:+q);break;
    case 'guide':go('guide',{index:+p});break;
    case 'postureGuide':go('postureGuide',{index:+p});break;
    case 'playVideo':case 'closeVideo':setLessonPlayback(a==='playVideo',true);break;
    case 'answer':{
      const v=dims[p][q];
      if(write(x=>{const r=x.recovery[d]??={};r[p]=r[p]===v?'':v})){
        if(paused(d))setTimer('',0);render();
        if(p==='red'&&state.recovery[d].red==='yes')window.scrollTo(0,0);
      }
      break;
    }
    case 'timer':{
      const left=rest?Math.max(0,Math.ceil((rest.end-Date.now())/1000)):0;
      if(p==='add')setTimer(id,left+15,Math.max(rest?.seconds||0,left+15));
      else setTimer(id,p==='stop'?0:+p);
      render();break;
    }
    case 'tick':toggle(ui.i,+p);break;
    case 'finish':{
      const s=state.sessions[id];
      if(!doneOf(s))return toast('请先记录至少一组。');
      // Filled-in but unticked sets stay drafts for good once the session can no longer be reopened.
      const drafts=draftsOf(s);
      if(drafts&&!window.confirm('还有 '+drafts+' 组填了次数但没有勾选，结束后不计入统计。仍要结束吗？'))return;
      if(writeSession(s=>s.finished=true)){
        setTimer('',0);trail=[];go('detail',{id},true);toast(demo?'示例训练已结束':'本次训练已保存在本机');
      }
      break;
    }
    case 'import':$('restore').click();break;
    case 'snapshot':preview(db.backup(p==='v4'?V4_COPY:PREVIOUS),p==='v4'?'升级前副本':'导入前副本');break;
    case 'replace':
      if(ui.page!=='preview'||!window.confirm('将用预览中的备份替换全部当前记录，确定继续吗？'))return;
      if(!db.commit(ui.data,true))return issue();
      state=db.data;setTimer('',0);go('me',{},true);toast('备份已导入');break;
  }
}
function rollover() {
  if(today()===lastDate)return false;
  if(ui.page==='work'&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return false;
  lastDate=today();
  if(ui.page==='work'){render();return false}
  if(['home','check','posture','swim','picker','routine','me','stats','cal'].includes(ui.page)){
    go('home',{},true);toast('新的一天，已更新今日安排。');return true;
  }
  return false;
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button[data-act]');
  if(!b||rollover())return;
  if(db.error&&!['raw','export','reload','rewrite'].includes(b.dataset.act)){issue();return}
  const invalid=document.querySelector('[aria-invalid="true"]');
  if(invalid&&!db.error){invalid.focus();return toast('请修正标出的数字或清空该项。')}
  dispatch(b.dataset.act);
});
// Update neighbouring controls without detaching the focused field or closing the iPhone keyboard.
function syncWorkStatus(){
  if(ui.page!=='work'||!document.createElement)return;
  const newPage=document.createElement('template');
  newPage.innerHTML=work();
  for(const selector of ['.trainMeta','.ticks','#setAction','.finishAction','.timer','#substitutions']){
    const old=document.querySelector(selector),now=newPage.content.querySelector(selector);
    if(old&&now&&old.outerHTML!==now.outerHTML)old.replaceWith(now);
  }
  updateTimer();
}
function inputField(el) {
  const f=el.dataset.field,d=today(),j=+el.dataset.j;
  if(!f||!state)return;
  if(f==='weight'||f==='reps'||f==='rir'){
    const v=el.value.trim().replace(',','.');
    const valid=!present(v)||num(v,f==='rir'?5:99999,f!=='weight')&&(f!=='reps'||+v>0);
    el.setAttribute('aria-invalid',String(!valid));
    if(!valid)return;
    // Correcting a ticked set's reps passes through an empty field. The empty value is stored truthfully as a draft;
    // the tick comes back by itself when a number is typed into the same field again.
    const id=keyOf(ui.date,ui.day),mark=id+' '+slot(ui.i,j),cell=()=>state.sessions[id]?.sets[slot(ui.i,j)];
    const was=done(cell());
    const again=f==='reps'&&present(v)&&retick?.mark===mark;
    if(!changeSet(ui.i,j,f,v,again))return;
    if(f==='reps'&&was&&!present(v))retick={mark};
    else if(again)retick=null;
    const ok=done(cell()),line=el.closest('.set');
    if(line&&line.classList.contains('completed')!==ok){
      line.classList.toggle('completed',ok);
      const check=line.querySelector('button');
      check.setAttribute('aria-pressed',String(ok));check.setAttribute('aria-label',(ok?'撤销':'完成')+'第'+(j+1)+'组');
      check.innerHTML=ok?icon('check',19):j+1;
    }
    syncWorkStatus();return;
  }
  if(f==='note'){writeSession(s=>s.note=el.value);return}
  if(f==='chart'){ui.exercise=+el.value;render();return}
  if(f==='minutes'){
    const valid=!el.value||num(el.value,1440,true);el.setAttribute('aria-invalid',String(!valid));if(!valid)return;
  }
  if(f==='start'&&!dateOK(el.value)){render();return}
  const ok=write(x=>{
    switch(f){
      case 'start':x.startDate=el.value;x.weekOverride='';break;
      case 'override':x.weekOverride=el.value;break;
      case 'score':(x.notes[d]??={}).pain=el.value;break;
      case 'light':x.light[d]=el.checked;break;
      case 'posture':(x.posture[d]??={})[j]=el.checked;break;
      case 'swimnote':(x.swim[d]??={}).note=el.value;break;
      case 'breath':(x.swim[d]??={}).breath=el.checked;break;
      case 'minutes':(x.swim[d]??={}).minutes=el.value;break;
    }
  });
  // Same rule as the answer buttons: once training is paused for pain, a running rest countdown is dropped.
  if(ok&&paused(d))setTimer('',0);
  if(ok&&!['minutes','swimnote'].includes(f))render();
}
document.addEventListener('input',ev=>{
  const el=ev.target;if(el.type==='text'||el.tagName==='TEXTAREA')inputField(el);
});
document.addEventListener('change',ev=>{
  const el=ev.target;if(el.type!=='text'&&el.tagName!=='TEXTAREA'&&el.dataset.field)inputField(el);
});
$('restore').addEventListener('change',async ev=>{
  const f=ev.target.files[0];ev.target.value='';
  if(!f)return;
  try{if(f.size>12000000)throw Error();preview(await f.text(),f.name)}
  catch{toast('文件太大或读取失败，当前记录未更改。')}
});
// Look at storage again and update the warning. A page that was paused and may save again is redrawn from the
// stored records, because fields edited under the warning show values that were never saved.
function recheck(){
  const was=!!db.error;
  db.check();
  if(was&&!db.error&&state)render();else issue();
}
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)recheck()});
function refresh(){recheck();rollover();updateTimer();holdScreen()}
window.addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
setInterval(()=>{if(!document.hidden){updateTimer();rollover()}},500);
function offlineLabel(t){offline=t;if($('offline'))$('offline').textContent=t}
if(!demo){
  if('serviceWorker' in navigator&&location.protocol!=='file:'){
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
      const show=()=>offlineLabel(reg.waiting?'有更新，关闭全部页面后重开':reg.installing?'正在准备离线资源':reg.active?.state==='activated'?'离线已就绪':'正在准备离线资源');
      const watch=()=>reg.installing?.addEventListener('statechange',function(){
        if(this.state==='redundant')offlineLabel('离线更新失败，请联网重试');else show();
      });
      reg.addEventListener('updatefound',watch);watch();show();navigator.serviceWorker.ready.then(show);
    }).catch(()=>offlineLabel('离线不可用，请联网重试'));
  }else offlineLabel('当前环境不支持离线安装');
}
if(state&&db.raw===null&&!demo&&db.commit(state))state=db.data;
// Ask the browser not to evict this site's storage. Harmless where it is unsupported or declined.
if(!demo)try{navigator.storage?.persisted?.().then(p=>p||navigator.storage.persist?.()).catch(()=>{})}catch{}
render(true);
