'use strict';
// One primary group per set. Secondary muscles are descriptive only.
const guides=new Map();
function guideFor(day,index,primaryGroup,secondary,setup,move,ace='',mayo='') {
  const e=plans[day].items[index];
  guides.set(e[1],{primary:primaryGroup,secondary,setup,move,ace,mayo});
}
const gluteBridge='49/glute-bridge';
guideFor(0,0,'大腿前侧','臀部','调好座椅，背部和骨盆贴住靠垫，双脚平稳踩住踏板。','膝盖顺着脚尖方向蹬出，膝微屈时停。控制回程，在骨盆开始卷起前停下。','154/seated-leg-press','leg-press/vid-20084684');
guideFor(0,1,'大腿后侧','小腿','膝关节对准转轴，滚垫落在脚踝上方。俯卧不适就跳过。','缓慢屈膝再还原。让髋骨贴垫，颈部自然，不拉扯把手借力。','','lying-hamstring-curl/vid-20084689');
guideFor(0,2,'臀部','大腿后侧','仰卧屈膝，双脚踩实。先练自重，再将有软垫保护的哑铃稳放在髋部。','呼气抬髋，肩、髋、膝接近一线即可。稳定放低，避免腰部过伸。',gluteBridge);
guideFor(0,3,'背部','肱二头肌','调好大腿压垫，握距略宽于肩。颈部保持自然，双脚踩地。','肘向下带动横杆到胸前，避免颈后下拉。缓慢还原，手臂上举时让肩胛自然移动。','158/seated-lat-pulldown','lat-pull-down/vid-20084683');
guideFor(0,4,'背部','肩后侧、肱二头肌','锁定斜凳角度，胸口贴稳，双脚分开支撑，目光朝前下方。','肘沿身体两侧拉向肋骨，停一下再缓慢下放。胸口不离凳，颈部保持放松。');
guideFor(0,5,'核心','髋部','仰卧屈髋屈膝，双手向上，腰背保持舒适。可以从单侧脚跟轻点地开始。','缓慢呼气，对侧手脚向远处伸展。腰背开始拱起就缩短距离，回到中间再换侧。');
guideFor(0,6,'肱三头肌','肩后侧','胸部贴稳斜凳，手握轻哑铃，上臂靠近躯干，肘弯曲。','固定上臂，伸肘把哑铃送向身后，再慢慢屈肘。颈部放松，避免摆臂。');
guideFor(0,7,'背部','肩后侧、肱二头肌','胸部贴稳斜凳，脚下站稳，单手握哑铃，另一手轻扶凳子。','肘朝同侧髋部拉近，缓慢还原。左右分别完成，保持胸口朝向凳面。');
guideFor(0,8,'臀部','大腿后侧','仰卧屈膝，双脚与髋同宽平踩地面，双臂放松。','呼气抬髋，臀部收紧，停一下再慢慢放下。避免肋骨上翻。',gluteBridge);
guideFor(0,9,'核心','髋部','仰卧屈膝，脚跟着地，放松肩颈，让骨盆保持稳定。','呼气时一侧脚跟缓慢向前滑，再收回。只滑到躯干仍稳定的位置，左右交替。');
guideFor(1,1,'胸部','肱三头肌','按器械示意调至胸部高度，坐稳贴住靠背，手腕与前臂对齐。','平稳向前推，肘部留有余地。回程不拉到肩前侧不适，避免腰部拱起。');
guideFor(1,2,'肩后侧','上背部','胸口贴斜凳，脚下有支撑。轻握哑铃，肘保持微弯。','两臂缓慢向斜外侧展开，到肩部舒适高度即可。控制还原，避免头向前探。');
guideFor(1,3,'肩中束','肩胛周围','双脚站稳，哑铃置于体侧，肘微屈，手腕自然。','手臂稍向前、向两侧平稳抬起。开始耸肩前停止，缓慢放下。','26/lateral-raise');
guideFor(1,4,'肱二头肌','前臂','可坐在有靠背的凳上，双脚踩地，上臂自然垂在躯干两侧。','掌心向前，缓慢屈肘再还原。让手腕保持中立，避免抬肩或向后仰。','44/seated-biceps-curl');
guideFor(1,5,'肱三头肌','前臂','确认高位滑轮和绳扣固定，双脚站稳，肘靠近身体。','保持上臂稳定，伸肘将绳端向下推，控制还原。避免用躯干压绳。');
guideFor(1,6,'核心','臀部','侧卧，前臂支撑，肘放在肩的正下方，屈膝，以膝和前臂支撑。','轻轻抬髋到肩、髋、膝大致对齐，维持呼吸。腰部下沉或肩部紧张时放下。','99/side-plank-modified');
guideFor(1,7,'下斜方肌','肩后侧','俯卧于稳固的斜凳，拇指朝上，双臂向斜前方展开成 Y 形。','从很小的范围抬起双臂，保持颈部自然，再缓慢落下。若耸肩明显就停。');
guideFor(1,8,'胸部','肱三头肌','仰卧在稳固平凳，头、背和臀部有支撑，脚踩地，手腕在肘上方。','呼气向上推，缓慢还原到舒适深度。保持肩部稳定，不为增加幅度而挺腰。','19/chest-press');
guideFor(1,9,'肱三头肌','前臂','仰卧平凳，双脚踩稳，轻哑铃举在肩膀上方，掌心相对。','上臂保持稳定，屈肘将哑铃缓慢降至头部两侧，再伸肘还原。选择能控制的幅度。');
guideFor(2,0,'大腿前侧','臀部','固定好身后的训练凳，先徒手练习坐起。使用壶铃时双手贴近胸前持铃。','缓慢屈髋屈膝，轻触凳面后起身。脚底踩稳，避免骨盆卷起或后倒。');
guideFor(2,1,'臀部','大腿后侧','固定训练凳，上背靠稳凳边，脚底踩实。先用自重检查舒适度。','抬髋至躯干和大腿接近一线即可。肋骨保持稳定，慢慢回落，避免用腰向上顶。');
guideFor(2,3,'臀部','髋外侧','侧卧，头部有支撑，骨盆上下对齐，下侧膝微屈。','上侧腿沿身体延长线小幅抬起，脚尖向前。慢慢放下，避免转髋或侧弯腰。');
guideFor(2,6,'核心','臀部、背部','四点支撑，手在肩下方，膝在髋下方，视线朝地面。','伸出对侧手脚，保持骨盆水平，缓慢收回再换边。也可以先只伸手或腿。');
guideFor(2,8,'大腿前侧','臀部','一手扶固定支撑，双脚前后分开，横向留出平衡空间。','在舒适幅度内垂直下蹲，再平稳起身。前膝顺着脚尖方向，避免躯干旋转。');
guideFor(2,9,'臀部','大腿后侧','仰卧垫上，双脚平踩，髋部垫软垫，用手稳住轻哑铃。','平稳抬髋至身体接近直线，臀部发力，缓慢回落。避免腰部过伸。',gluteBridge);
guideFor(2,10,'臀部','髋外侧','双手轻扶稳固支撑物，支撑腿微屈，双脚朝前。','一条腿小幅向侧面移开，缓慢收回。保持骨盆水平，身体不向另一侧倾斜。');

// YouTube ID, channel and a viewing cue. These keys describe the displayed movement,
// independent of its day, position in the list, or the user's saved choices.
const formVideos=new Map([
  ['Seated Leg Press',['qCR9bN3G1t4','PureGym','看双脚的位置和膝盖弯曲的幅度']],
  ['Prone Leg Curl',['SbSNUXPRkc8','PureGym','看膝盖如何对准器械转轴']],
  ['Dumbbell Glute Bridge',['0rafdvW5bJw','Coach Lavine','看哑铃放在哪里，以及髋部抬多高']],
  ['Lat Pulldown',['JGeRYIZdojU','PureGym','看横杆下拉到胸前的路线']],
  ['Chest Supported Row',['Nx0TzjgsI-0','PureGym','看胸口如何贴住斜凳，双肘向后拉']],
  ['Dead Bug',['ecVUxfanQ8k','Restore Physical Therapy, LLC','看对侧手脚如何一起伸展']],
  ['Supported Triceps Kickback',['1SQVlVN63gA','Block Fitness','看上臂保持稳定时，手肘如何伸直']],
  ['Single Arm Chest Supported Row',['IKwRmqJ4Bbw','QuickCoach','看单臂划船时躯干如何保持稳定']],
  ['Bodyweight Glute Bridge',['tqp5XQPpTxY','PureGym','看抬髋时肩、髋和膝的位置']],
  ['Supine Heel Slide',['I-zecheREQo','Dr. Sam Ritz | Ritz Wellness','看脚跟怎样贴着地面滑动']],
  ['Cable Chest Press',['mkhZNBljAnY','Mountain Goat Endurance Coaching','看手柄高度和向前推的路线']],
  ['Reverse Fly',['JWcFGlSM1e8','Drs. Mike & Kelly Swann','看胸口贴凳时双臂展开的方向']],
  ['Lateral Raise',['z-kOn7flIZg','PureGym','看手臂抬起时肩膀的位置']],
  ['Biceps Curl',['umSgj9KpQRk','House Call Personal Training','看坐姿弯举时手肘的位置']],
  ['Triceps Pushdown',['ZzNuKaKwCJA','OriGym','看上臂和绳端的移动幅度']],
  ['Modified Side Plank',['aOr1AEGhIwk','Total Physical Therapy','看手肘和膝盖的支撑位置']],
  ['Prone Y Raise',['3ZjwEIAW2Rw','E3 Rehab Exercise Library','看双臂的 Y 形角度和拇指朝向']],
  ['Dumbbell Bench Press',['AduT4Eq-iP0','PureGym','看手腕和手肘如何上下对齐']],
  ['Lying Triceps Extension',['bB2fIaQOV-w','The Human Movement Institute','看屈肘时哑铃在头部两侧的路线']],
  ['Kettlebell Goblet Box Squat',['eAXi5uuQiLk','Fitness Lab','看壶铃的位置和轻触凳面的深度']],
  ['Dumbbell Hip Thrust',['ETnhBWeWK74','PureGym','看上背如何靠凳，髋部如何升降']],
  ['Side Lying Hip Abduction',['ouhts0tCi0k','Catalyst Physical Therapy','看抬腿时骨盆和脚尖的朝向']],
  ['Bird Dog',['j-gYjF_ZROU','React Physical Therapy','看对侧手脚伸展时骨盆的位置']],
  ['Supported Split Squat',['6bwbXeIkUaU','Woven','看扶稳后身体如何垂直下蹲']],
  ['Supported Standing Hip Abduction',['2dFiXW0xOVo','Physical Therapy First','看扶稳后抬腿时躯干的位置']],
  ['下巴回收',['zBYpkBratE0','Evolve Physical Therapy','看侧面，注意下巴向后收的幅度']],
  ['靠墙滑手',['Axw6kLy08Cg','Giacomo Bellotti','看前臂沿墙向上滑动的路线']],
  ['门框胸肌拉伸',['0D4K0GglLNM','PhysioEdge Physical Therapy & Sports Performance','看单侧手臂扶门框的位置']],
  ['坐姿胸椎活动',['XFwITLlETTQ','VTS Performance','看上背部怎样靠着椅背伸展']],
  ['髋屈肌温和拉伸',['F55tzqJggAY','Cara Giusti, PT, DPT','看半跪姿下髋部和躯干的位置']],
]);
formVideos.set('Floor Dumbbell Glute Bridge',formVideos.get('Dumbbell Glute Bridge'));
