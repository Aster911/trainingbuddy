'use strict';
function me() {
  const w=weekOn(today()),a=phase(w);
  return pair('<h1>我的</h1>',brand(),'pageTitle')+
    hero(pair('<b>12 周训练计划</b>',button('周期设置','cycle'))+`<h2>第 ${w} 周 <small>${a[0]}</small></h2>`+bar(w,12))+
    section('训练与日常')+card(row('train','动作教学',allExercises.length+' 个动作 · 视频示范与离线要领','library')+
      row('wave','游泳与换气','蛙泳与自由泳','swim','blue')+row('heart','饮食参考','三餐与训练加餐','food','gold'),'rows')+
    section('训练数据',icon('lock',14)+' 仅存本机')+card(row('cal','训练历史','查看训练、体态与恢复记录','history')+row('lock','本地备份','导出 JSON、预览导入和恢复','backup'),'rows')+
    `<p class="meta centered">Aster Training · V5.1.0 · <span id="offline">${esc(offline)}</span></p>`+
    `<details class="card"><summary>使用说明与参考资料</summary><p>用 Safari 打开原网址，轻点分享，选择「添加到主屏幕」。首次联网打开后，看到「离线已就绪」再断网使用。</p><p>主屏幕应用和 Safari 的记录互不相通。如果已经在 Safari 里记过训练，添加到主屏幕前先在「本地备份」导出，再到主屏幕应用里导入。</p><p>应用不上传训练记录。数据仅在当前浏览器和网址下可用，清除网站数据或更换设备前请导出备份。外部参考资料需要联网。</p><p>加重提醒采用保守的应用规则，不代表医疗许可。先考虑当天状态，只看最近四周内的同动作记录（另一个训练日里组数或次数范围不同的同名动作分开比较）：最近两次都按今天的目标完成、同重达到次数上限且每组 RIR 至少 3 时，才会提示小幅尝试；减量日和组数刚变过之前的记录不算达标。超过一天没有结束的训练按已结束计算。旧记录缺少训练目标时不推断。当天腰痛加重或评分达到 7 分时，应用会暂停进阶提示。此分数是提醒设置，不是诊断标准。</p>${external('ACSM · 力量训练一般原则','https://acsm.org/resistance-training-guidelines-update-2026/')}${external('NHS · 腰痛警示','https://www.nhs.uk/conditions/back-pain/')}</details>`;
}
function resources() {
  return back()+head('动作教学','视频需联网 · 要领可离线')+card(allExercises.map((e,i)=>row(formVideos.has(e[1])?'play':'train',e[0],guides.get(e[1]).primary+' · '+e[1],'guide '+i)).join(''),'rows');
}
function lessonVideo(title,key) {
  const clip=formVideos.get(key);
  if(!clip)return '';
  const [videoId,channel,cue]=clip;
  const label=title+'视频示范';
  return `<section class="lesson" id="lesson" data-video="${videoId}" aria-label="${esc(label)}">
    ${button(`<span class="lessonPlay">${icon('play',24)}</span><span class="grow"><b>播放动作示范</b><small>YouTube · 点按后联网</small></span>
      <span class="grow offlineHint"><b>当前离线</b><small>联网后可播放 · 下方文字仍可看</small></span>${flower}`,
      'playVideo','lessonCover',navigator.onLine===false?'disabled':'')}
    <div class="lessonScreen" hidden></div>
    <div class="lessonInfo">
      <b>${esc(cue)}</b>
      <div class="lessonActions">
        <small>${esc(channel)}</small>
        ${external('在 YouTube 打开','https://www.youtube.com/watch?v='+videoId)}
        ${button(icon('close',16)+'收起','closeVideo')}
      </div>
    </div>
  </section>`;
}
function tutorial() {
  const e=allExercises[ui.index],g=guides.get(e[1]);
  const sources=[];
  if(g.mayo)sources.push(external('Mayo Clinic · 视频示范','https://www.mayoclinic.org/healthy-lifestyle/fitness/multimedia/'+g.mayo));
  if(g.ace)sources.push(external('ACE · '+(g.ace.startsWith('49/')?'自重基础版':e[1]==='Biceps Curl'?'坐姿示范':'图文示范'),'https://www.acefitness.org/resources/everyone/exercise-library/'+g.ace));
  if(e[1]==='Bird Dog')sources.push(external('AAOS · 鸟狗式图解（第 6 项）','https://orthoinfo.aaos.org/en/recovery/spine-conditioning-program/'));
  return pair(back(),'<span class="pill">动作教学</span>')+
    `<h1 class="lessonTitle">${e[0]}</h1><small lang="en">${e[1]}</small><div class="lessonMuscles"><span class="pill">${g.primary}</span><small>辅助 · ${g.secondary}</small></div>`+
    lessonVideo(e[0],e[1])+
    card([['准备',g.setup],['动作',g.move],['留意代偿',e[5]]].map(([t,v],i)=>`<div class="stepRow"><span>${i+1}</span><div><b>${t}</b><p>${v}</p></div></div>`).join(''))+
    notice('保持自然呼吸。如果疼痛加重，停止这个动作。')+
    (sources.length?card('<small>更多参考 · 点开后联网</small>'+sources.join('')):'')+
    button('返回','back','wide secondary');
}
function postureTutorial() {
  const [title,description]=posture[ui.index];
  return back('返回打卡')+head(title)+lessonVideo(title,title)+card(description)+
    notice('保持自然呼吸。如果疼痛加重，停止这个动作。');
}
function postureTask([title,description],i,d) {
  const links=formVideos.has(title)?button(icon('play',16)+'示范','postureGuide '+i,'pill',`aria-label="看${title}示范"`):'';
  const choicesForCore=title==='鸟狗式或死虫式'?
    `<div class="coreVideos">${['Bird Dog','Dead Bug'].map(name=>{
      const index=byName(name);
      return button(icon('play',16)+allExercises[index][0],'guide '+index,'pill');
    }).join('')}</div>`:'';
  return `<div class="task"><label><input type="checkbox" data-field="posture" data-j="${i}" ${state.posture[d]?.[i]?'checked':''}><span><b>${title}</b><small>${description}</small></span></label>${links}${choicesForCore}</div>`;
}
function posturePage(){
  const d=today(),n=postureCount(d);
  return back()+head('体态与久坐',md(d))+
    (paused(d)?safety(d):hero(pair('<div><b>今日打卡</b><h2>'+n+' / 7 项</h2></div>',ring(n,7,'已完成'))))+
    card(posture.map((item,i)=>postureTask(item,i,d)).join(''))+
    card(painPicker(d)+'<small>0 表示不疼，10 表示非常疼。未记录的日期会留空。</small>')+
    notice('在舒适范围内活动，分散到一天里完成即可。休息时可以换姿势，无需一直挺胸。')+button('回到今天','home','secondary wide');
}
function cyclePage() {
  const w=weekOn(today());
  return back()+head('周期设置')+hero('<b>第 '+w+' 周 · '+phase(w)[0]+'</b><p>'+phase(w)[3]+'</p>'+bar(w,12))+
    card(`<label>周期开始日期<input type="date" aria-label="周期开始日期" data-field="start" value="${state.startDate}"></label><label>周数调整<select data-field="override">${opt('','自动根据日期',state.weekOverride)}${Array.from({length:12},(_,i)=>opt(i+1,'固定为第 '+(i+1)+' 周',state.weekOverride)).join('')}</select></label><small>变更开始日会恢复自动计算。固定周数仅调整阶段和未开始的训练，已记录的组不会改写。</small>`,'fields')+
    section('12 周计划')+card(phases.map(([title,a,b,s])=>`<div class="line"><b>第 ${a} 至 ${b} 周 · ${title}</b><small>${s}</small></div>`).join(''))+
    notice('每周从周期开始日算起。休息或缺练无须补量，阶段调整以实际恢复为先。');
}
function swimPage(){
  const d=today(),v=state.swim[d]||{},w=weekOn(d),k=phases.indexOf(phase(w));
  const skill=['在浅水区扶边练习，脸入水后自然呼气，出水吸气。','在浅水区练习随身体转动侧头吸气，避免抬头抢气。','在教练或救生员在场时短距离练习侧身打腿和侧头换气。','换气稳定后再试短距离完整自由泳，随时可以停下。'][k];
  return back()+head('游泳与换气',md(d))+
    (paused(d)?safety(d):hero('<b>第 '+w+' 周</b><h2>蛙泳与自由泳</h2><p>'+skill+'</p>')+
      card([['轻松蛙泳','5 分钟'],['换气练习','5 至 10 分钟'],['舒适蛙泳','10 至 15 分钟'],['放松','3 至 5 分钟']].map(([a,b])=>pair('<b>'+a+'</b>','<span>'+b+'</span>','line')).join('')))+
    notice('按熟练程度进阶，只在教练或救生员在场时练习。避免持续仰头、塌腰、憋气挑战和过度换气。不适时立即停止并求助。')+
    section('今日游泳记录')+card(`<label class="pair">时长（分钟）<input type="text" inputmode="numeric" data-field="minutes" value="${esc(v.minutes)}" maxlength="4" placeholder="—"></label><label class="pair">练习了换气<input type="checkbox" data-field="breath" ${v.breath?'checked':''}></label><textarea data-field="swimnote" aria-label="游泳感受" placeholder="今天的感受">${esc(v.note)}</textarea>`,'fields')+
    section('游泳历史')+card(Object.keys(state.swim).filter(hasSwim).sort().reverse().map(d=>row('wave',d,esc(state.swim[d].minutes||'—')+' 分钟'+(state.swim[d].breath?' · 换气练习':''),'cal '+d,'blue')).join('')||empty('暂无训练记录'),'rows');
}
function foodPage() {
  return back()+head('饮食参考')+hero('<div class="eyebrow">训练日搭配</div><h2>吃得够，恢复好</h2><p>三餐正常吃，按饥饿感和训练量调整。</p>')+
    section('一日示例')+card([['早餐','燕麦、鸡蛋、牛奶和水果'],['午餐','米饭、鸡肉或鱼肉和蔬菜'],['可选加餐','香蕉和酸奶，或吐司和牛奶'],['晚餐','三文鱼或豆腐、土豆和蔬菜']].map(([a,b])=>pair('<b>'+a+'</b>','<span>'+b+'</span>','line')).join(''))+
    section('每日参考')+card(pair('<b>蛋白质</b>','约 90 至 105 克','line')+pair('<b>膳食纤维</b>','25 至 30 克','line')+'<p>保留每餐主食和适量脂肪，注意饮水。休息日也要正常进餐，无需因为聚餐而补偿性少吃。</p>')+
    notice('沿用原计划的参考量。有特殊饮食限制时，以医生或营养师的建议为准。');
}
function backupPage(){
  return back()+head('本地备份')+notice('备份包含健康信息和备注，请保存到自己的设备。应用不会上传文件。')+
    card('<h2>当前记录</h2>'+summaryCounts(state)+button('导出 JSON','export','primary wide')+button('选择 JSON 预览','import','secondary wide')+
      (demo?'':`<small>${dateOK(db.backup(EXPORTED))?'上次导出：'+md(db.backup(EXPORTED)):'这台设备上还没有导出记录。'}</small>`))+
    (db.backup(PREVIOUS)?button('查看上次导入前的记录','snapshot previous','secondary wide'):'')+
    (db.backup(V4_COPY)?button('查看升级前的原始记录','snapshot v4','secondary wide'):'');
}
function summaryCounts(o,prev=null){
  const a=counts(o),b=prev&&counts(prev);
  return ['力量训练','完成组数','游泳记录','体态打卡','腰痛评分','恢复检查'].map((name,i)=>{
    const val=(x,c)=>i<4?c[i]:i===4?values(x.notes).filter(n=>present(n.pain)).length:values(x.recovery).filter(r=>values(r).some(present)).length;
    return pair('<b>'+name+'</b>',(prev?val(prev,b)+' → ':'')+val(o,a),'line');
  }).join('');
}
function previewPage(){
  return back()+head('备份预览')+notice('当前记录 → 备份内容。确认后会整体替换，包含未完成的训练。','caution')+
    card('<b>'+esc(ui.filename)+'</b>'+summaryCounts(ui.data,state))+notice('替换前会在本机保留当前记录。下次导入会更新这份恢复副本。')+
    button('确认替换本机记录','replace','primary wide')+button('取消','back','secondary wide');
}
