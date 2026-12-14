'use strict';
function me() {
  const w=weekOn(today()),a=phase(w);
  return pair('<h1>我的</h1>',brand(),'pageTitle')+
    hero(pair('<b>12 周训练计划</b>',button('周期设置','cycle'))+`<h2>第 ${w} 周 <small>${a[0]}</small></h2>`+bar(w,12))+
    section('训练与日常')+card(row('cal','训练计划',classicMode?'原版全身 · 查看安排':'臀部与肩背 · 查看安排','routine')+row('train','动作教学',allExercises.length+' 个动作 · 视频示范与离线要领','library')+
      row('wave','游泳与换气','蛙泳与自由泳','swim','blue')+row('heart','饮食参考','三餐与训练加餐','food','gold'),'rows')+
    section('训练数据',icon('lock',14)+' 仅存本机')+card(row('cal','训练历史','查看训练、体态与恢复记录','history')+row('lock','本地备份','导出 JSON、预览导入和恢复','backup'),'rows')+
    `<p class="meta centered">Aster Training · V5.2.0 · <span id="offline">${esc(offline)}</span></p>`+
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
  const [title,description,dose]=posture[ui.index];
  return back('返回打卡')+head(title)+lessonVideo(title,title)+card('<b>'+dose+'</b><p>'+description+'</p>')+
    notice('保持自然呼吸。如果疼痛加重，停止这个动作。');
}
function postureTask([title,description,dose],i,d) {
  const links=formVideos.has(title)?button(icon('play',16)+'示范','postureGuide '+i,'pill',`aria-label="看${title}示范"`):'';
  const choicesForCore=title==='鸟狗式或死虫式'?
    `<div class="coreVideos">${['Bird Dog','Dead Bug'].map(name=>{
      const index=byName(name);
      return button(icon('play',16)+allExercises[index][0],'guide '+index,'pill');
    }).join('')}</div>`:'';
  return `<div class="task"><label><input type="checkbox" data-field="posture" data-j="${i}" ${state.posture[d]?.[i]?'checked':''}><span><b>${title}</b><small>${dose} · ${description}</small></span></label>${links}${choicesForCore}</div>`;
}
function posturePage(){
  const d=today(),n=deskCount(d);
  const tasks=ids=>card(ids.map(i=>postureTask(posture[i],i,d)).join(''),'deskTasks');
  return back()+head('体态与久坐',md(d))+
    (paused(d)?safety(d):hero(pair('<div><div class="eyebrow">工作间隙 · 约 3 分钟</div><h2>舒展肩背</h2><p>每天一轮，无需一直挺胸夹背。</p></div>',ring(n,4,'本轮完成'))))+
    tasks(deskRoutine)+section('其他活动','按需选择')+tasks(postureExtras)+
    section('腰背感受')+card(painPicker(d)+'<small>0 表示不疼，10 表示非常疼。未记录的日期会留空。</small>')+
    notice('<b>久坐和睡觉时</b>每坐 30–45 分钟，试着起身走 2–3 分钟。侧卧时可在两膝之间夹枕，仰卧时可在膝下垫枕。夜间疼痛加重或休息仍不缓解，请及时就医。'+
      external('Mayo Clinic · 睡姿建议','https://www.mayoclinic.org/diseases-conditions/back-pain/in-depth/sleeping-positions/art-20546852'))+
    button('回到今天','home','secondary wide');
}
function routinePage(){
  const d=today(),day=ui.day,w=weekOn(d),gym=usesGym(d,day),info=gymDays[day];
  const items=exercises(d,day),s=state.sessions[keyOf(d,day)],onHold=paused(d);
  const dayName=i=>dow(plus(state.startDate,i*2));
  const tabs=[0,1,2].map(i=>[dayName(i)+' · '+'ABC'[i]+(i===1&&usesGym(d,i)?' 选练':''),'routineDay '+i]);
  const note=gym?info.advice:'已开始的训练保留原计划，记录后不能再替换该动作。';
  const usesCurrentProgram=gym===!classicMode;
  const status=s?.finished?'已结束':isSet(s)?'进行中':state.light[d]?'今天减量':'';
  const title=trainingTitle(d,day);
  const launchLabel=s?.finished?'查看已保存记录':isSet(s)?'继续训练':gym&&day===1?'评估今天是否加练':'今天练 '+'ABC'[day];
  const early=gym&&day===1&&w<3&&!isSet(s);
  const launchAction=s?.finished?'detail '+keyOf(d,day):'begin '+day;
  return pair(back(),button('周期设置'+icon('chev',16),'cycle'))+
    head('训练计划','第 '+w+' 周 · '+(classicMode?'原版全身':'臀部与肩背'))+
    segments(tabs,'routineDay '+day)+
    hero(`<div class="eyebrow">${labelDay(day)} <em></em> ${status||(gym?info.duration:'力量训练')}</div><h2>${title}</h2><p>${items.length} 个动作 · ${totalOf(items)} 组${gym&&day===1?' · 第 3 周起选练':''}</p>`,'routineHero')+
    (!usesCurrentProgram?notice('今天这次训练沿用已保存的方案。新的安排从未开始的训练生效。'):'')+
    (onHold?safety(d):'')+
    section('动作顺序','点动作看示范')+
    card(items.map((it,index)=>button(`<span class="ordinal">${index+1}</span><span class="grow"><b>${it.e[0]}</b><small>${doseText(it)}</small></span>${icon('play',19)}`,
      'guide '+byName(it.e[1]),'row prescription')).join(''),'rows')+
    notice('<b>按身体感受调整</b>'+note)+
    (early?'':primary(onHold&&!s?.finished?'查看恢复检查':launchLabel,launchAction))+
    button('查看 3 分钟肩背活动','posture',early?'secondary wide':'text wide')+
    `<details class="card"><summary>热身、休息与训练重点</summary><p>先走 5 分钟热身，再从自重或轻负重试起。每组留约 3 次余力，组间休息 1–2 分钟，没缓过来可以多休息。疼痛加重时停下，不必补组。</p>${gym?'<p>臀桥和臀推优先练臀部，保留适量腿部训练。局部训练不能指定大腿根先减脂。侧平举、划船和反向飞鸟锻炼肩背，抬手时让肩胛自然活动。</p>':''}</details>`;
}
function cyclePage() {
  const w=weekOn(today());
  return back()+head('周期设置')+hero('<b>第 '+w+' 周 · '+phase(w)[0]+'</b><p>'+phase(w)[3]+'</p>'+bar(w,12))+
    section('力量训练方案')+card(segments([['臀部与肩背','program gym'],['原版全身','program classic']],classicMode?'program classic':'program gym')+
      '<small>只影响尚未开始的训练。已记录或替换过动作的训练会保留原安排。方案偏好仅存本机，不随备份导出。</small>','programChoice')+
    card(`<label>周期开始日期<input type="date" aria-label="周期开始日期" data-field="start" value="${state.startDate}"></label><label>周数调整<select data-field="override">${opt('','自动根据日期',state.weekOverride)}${Array.from({length:12},(_,i)=>opt(i+1,'固定为第 '+(i+1)+' 周',state.weekOverride)).join('')}</select></label><small>变更开始日会恢复自动计算。固定周数仅调整阶段和未开始的训练，已记录的组不会改写。</small>`,'fields')+
    section('12 周计划')+card(cycleStages().map(([title,a,b,s])=>`<div class="line"><b>第 ${a} 至 ${b} 周 · ${title}</b><small>${s}</small></div>`).join(''))+
    notice('每周从周期开始日算起。若希望周一练 A、周三选练 B、周五练 C，请选周一开始。休息或缺练无须补量。');
}
function swimPage(){
  const d=today(),v=state.swim[d]||{},w=weekOn(d),k=cycleStages().indexOf(phase(w));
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
