// V4 persisted slots. Append new variants only; changing an index reassigns old history.
// Stored records are validated against this file on every load (readData in model.js). Renaming an English
// exercise name, removing a variants pair, using more than 5 sets, or writing a range in another format
// (it must match /^\d+(–\d+)?秒?(\/侧)?$/ with an en dash) makes existing records unreadable.
const plans = [
  { name: "A · 臀腿 / 背 / 三头 / 核心", short: "A 臀腿背", day: "周一", items: [
    ["坐姿腿举", "Seated Leg Press", 3, "10–12", "最低合适档位", "腰臀贴垫，下降到骨盆仍稳定的范围，不要猛锁膝。", 120],
    ["俯卧腿弯举", "Prone Leg Curl", 3, "10–12", "最低档试起", "膝对准旋转轴，滚轴在脚跟上方，髋贴垫；俯卧诱发腰痛就跳过。", 90],
    ["哑铃臀桥", "Dumbbell Glute Bridge", 3, "12–15", "自重或5–10 lb", "臀部发力，顶端不要反弓腰。", 90],
    ["高位下拉", "Lat Pulldown", 3, "10–12", "最低合适档位", "拉向上胸，避免后仰借力；回程允许肩胛自然上旋，不刻意压肩。", 120],
    ["胸部支撑哑铃划船", "Chest Supported Row", 3, "10–12", "每手5–10 lb", "上斜凳30–45°，胸部贴垫，不耸肩。", 120],
    ["死虫式", "Dead Bug", 2, "8/侧", "自重", "慢速伸展对侧手腿，保持腰部稳定。", 60],
    ["胸部支撑哑铃后踢", "Supported Triceps Kickback", 2, "12–15", "轻哑铃", "胸部靠凳，上臂稳定，避免耸肩。", 60],
    ["单侧胸部支撑哑铃划船", "Single Arm Chest Supported Row", 3, "10–12/侧", "每手轻哑铃", "胸部靠凳，逐侧拉动，不旋转身体。", 120],
    ["自重臀桥", "Bodyweight Glute Bridge", 3, "12–15", "自重", "肋骨与骨盆稳定，顶端不过伸腰。", 90],
    ["仰卧交替滑跟", "Supine Heel Slide", 2, "8/侧", "自重", "腰背舒适，脚跟沿地面缓慢滑动。", 60]
  ] },
  { name: "B · 肩颈体态 / 背肩 / 手臂", short: "B 上肢", day: "周三", items: [
    ["胸部支撑哑铃划船", "Chest Supported Row", 3, "10–12", "每手5–10 lb", "胸贴凳，手肘向后拉。", 120],
    ["坐姿绳索推胸", "Cable Chest Press", 3, "10–12", "最低合适档位", "按器械标示操作，背贴靠垫；也可换哑铃卧推。", 120],
    ["胸部支撑反向飞鸟", "Reverse Fly", 3, "12–15", "每手2–5 lb", "轻重量，避免耸肩和借力。", 90],
    ["哑铃侧平举", "Lateral Raise", 2, "12–15", "每手2–5 lb", "轻重量，手臂稍向前抬至舒适高度，不借力，不强压肩。", 60],
    ["哑铃二头弯举", "Biceps Curl", 2, "10–12", "每手5–10 lb", "上臂稳定，不晃动躯干。", 60],
    ["绳索三头下压", "Triceps Pushdown", 3, "12–15", "最低合适档位", "用合适的高位滑轮；否则改仰卧哑铃臂屈伸。", 60],
    ["跪姿侧平板", "Modified Side Plank", 2, "15–20秒/侧", "自重", "膝盖支撑，身体成直线，正常呼吸。", 60],
    ["俯卧Y字抬手", "Prone Y Raise", 2, "8–12", "自重", "胸部支撑，拇指朝上，舒适幅度；肩颈不适就停止。", 60],
    ["哑铃卧推", "Dumbbell Bench Press", 3, "10–12", "每手轻哑铃", "训练凳稳固，肩胛自然，控制下放。", 120],
    ["仰卧哑铃臂屈伸", "Lying Triceps Extension", 3, "12–15", "轻哑铃", "上臂稳定，肘关节舒适，不反弓腰。", 60],
    ["死虫式", "Dead Bug", 2, "8/侧", "自重", "动作慢，保持腰背舒适。", 60]
  ] },
  { name: "C · 臀腿 / 全身 / 三头", short: "C 臀腿全身", day: "周五", items: [
    ["壶铃高脚杯箱式深蹲", "Kettlebell Goblet Box Squat", 3, "10–12", "自重或轻壶铃", "训练凳控制深度，保持动作稳定。", 120],
    ["哑铃臀推", "Dumbbell Hip Thrust", 3, "10–12", "先自重", "训练凳固定，腰不适就改地面臀桥。", 120],
    ["俯卧腿弯举", "Prone Leg Curl", 2, "12–15", "最低档试起", "髋部贴垫，不反弓腰。", 90],
    ["侧卧髋外展", "Side Lying Hip Abduction", 2, "15/侧", "自重", "骨盆保持稳定，不向后翻。", 60],
    ["高位下拉", "Lat Pulldown", 3, "10–12", "最低合适档位", "控制回程，不大幅后仰。", 120],
    ["哑铃卧推", "Dumbbell Bench Press", 2, "10–12", "每手5–10 lb", "稳定肩胛和躯干，重量可控。", 120],
    ["鸟狗式", "Bird Dog", 2, "6–8/侧", "自重", "每次保持3–5秒，骨盆不旋转。", 60],
    ["仰卧哑铃臂屈伸", "Lying Triceps Extension", 2, "12–15", "轻哑铃", "上臂稳定，肘关节舒适，不反弓腰。", 60],
    ["扶支撑分腿蹲", "Supported Split Squat", 3, "8–10/侧", "自重起步", "扶稳固支撑，舒适幅度，骨盆稳定；不适则改回箱式深蹲。", 120],
    ["地面哑铃臀桥", "Floor Dumbbell Glute Bridge", 3, "10–15", "自重或轻哑铃", "臀部发力，腰背舒适。", 90],
    ["扶支撑站姿髋外展", "Supported Standing Hip Abduction", 2, "12–15/侧", "自重", "扶稳定物，骨盆水平，不侧弯躯干。", 60]
  ] },
];
// Keep the seven stored checkbox IDs. Presentation order is independent of these IDs.
const posture = [
  ['下巴回收','目视前方，下巴轻轻向后平移，别低头。','5 次，每次 3 秒'],
  ['靠墙滑手','前臂轻推墙面向上滑，肩胛自然移动，不要挺腰或强压肩。','6–8 次'],
  ['门框胸肌拉伸','前臂扶门框，小步向前，感觉胸前轻微拉伸即可。','每侧 15–20 秒'],
  ['坐姿胸椎活动','用稳固的椅子，上背靠椅背轻轻伸展，腰放松。','6 次'],
  ['髋屈肌温和拉伸','保持在舒适范围内。','每侧 30 秒'],
  ['鸟狗式或死虫式','选一个即可，训练日不必重复。','每侧 6–8 次'],
  ['久坐间歇','每坐 30 到 45 分钟，起身走一走，换个姿势。','2–3 分钟']
];
const deskRoutine=[3,0,1,2];
const postureExtras=[4,5,6];
const variants = [
  [{"base": 4, "alt": 7, "autoFrom": 6}, {"base": 2, "alt": 8, "autoFrom": 99}, {"base": 5, "alt": 9, "autoFrom": 99}],
  [{"base": 1, "alt": 8, "autoFrom": 99}, {"base": 5, "alt": 9, "autoFrom": 6}, {"base": 6, "alt": 10, "autoFrom": 99}],
  [{"base": 0, "alt": 8, "autoFrom": 6}, {"base": 1, "alt": 9, "autoFrom": 99}, {"base": 3, "alt": 10, "autoFrom": 10}]
];

// Freeze the original layout before appending any new slots. Both routines
// use the same exercise IDs, guides, set records and plan.targets format.
const classicLayouts=plans.map((plan,day)=>plan.items.flatMap((_,i)=>{
  if(variants[day].some(v=>v.alt===i))return [];
  const variant=variants[day].find(v=>v.base===i);
  return [variant?{ids:[i,variant.alt],autoFrom:variant.autoFrom}:{ids:[i]}];
}));
plans[0].items.push([...plans[1].items[3]],[...plans[2].items[6]]); // A10 lateral raise, A11 bird dog

// The first ID is the default and the key in choices. Alternatives share a
// movement slot, never a set. The numeric order of the stored keys is irrelevant.
const gymDays=[
  {title:'臀桥与上背',duration:'30–40 分钟',
    advice:'仰卧不舒服就跳过臀桥，滑跟可换鸟狗式。俯卧不适时跳过腿弯举，划船可换高位下拉。',
    steps:[
      {ids:[8,2],range:'10–12',cue:'先试自重。呼气抬髋，臀部发力，避免反弓腰。'},
      {ids:[0],range:'10',cue:'背和臀贴稳靠垫，回程到骨盆仍能贴住的位置。'},
      {ids:[1],range:'10',firstWeek:1,cue:'第一周先做一组，之后可做两组。俯卧不适就跳过。'},
      {ids:[4,7,3],range:'10–12',cue:'胸贴斜凳，颈部放松。俯卧不适可换高位下拉。'},
      {ids:[10],range:'12–15',cue:'用轻哑铃，手臂稍向前抬。需要耸肩借力时减重。'},
      {ids:[9,11],range:'6/侧',cue:'脚跟贴地慢慢滑动。仰卧不适可换鸟狗式。'}
    ]},
  {title:'肩线与上背',duration:'25–30 分钟',
    advice:'第 3 周起选练。前两周训练当晚和次日腰背都没有更痛，再加这一天。初次可选「今天减量」。俯卧不适就跳过胸托动作，改做靠墙滑手。',
    steps:[
      {ids:[0],range:'10–12',cue:'胸口靠稳斜凳，头颈顺着躯干，慢慢放下。'},
      {ids:[1,8],range:'8–10',cue:'手柄调至胸前，平稳推回，别用挺腰借力。'},
      {ids:[2],range:'12–15',cue:'从轻哑铃开始，手肘微弯，双臂向斜外侧展开。'},
      {ids:[3],range:'12–15',cue:'抬到舒适高度，慢慢放下。肩胛自然移动。'},
      {ids:[7],range:'6–8',count:1,cue:'先徒手，胸口靠稳斜凳，拇指朝上，小幅伸向斜前方。'}
    ]},
  {title:'臀部与全身',duration:'30–40 分钟',
    advice:'本周臀桥后腰痛加重，今天就跳过臀推。凳子不稳可改地面臀桥。仰卧不适时跳过卧推，侧卧不适可换站姿髋外展。',
    steps:[
      {ids:[1,9],range:'8–10',cue:'先徒手，靠稳固定凳。上次臀桥后腰更痛就跳过臀推。'},
      {ids:[0,8],range:'8–10',cue:'先徒手轻触稳固凳面再起身，熟练后再用壶铃。'},
      {ids:[3,10],range:'12/侧',cue:'脚尖向前，保持骨盆稳定，别侧弯腰。'},
      {ids:[4],range:'10–12',cue:'拉到胸前，身体不后倒。回程让肩胛自然移动。'},
      {ids:[5],range:'8–10',cue:'双脚踩稳，别刻意拱腰。仰卧不舒服就跳过。'},
      {ids:[6],range:'5/侧',cue:'先只伸一条腿，伸向远处。稳定后再加对侧手。'}
    ]}
];
const gymPhases=[
  ['动作适应',1,2,'每周练 A 和 C。先熟悉动作，观察训练当晚和次日的腰背感受。'],
  ['加入肩背',3,5,'恢复良好时可加 B，第一次可减量。只练 A 和 C 也可以。'],
  ['稳定练习',6,9,'保持原来的组数，先把动作做稳，再逐步增加次数。'],
  ['巩固习惯',10,12,'回看力量和恢复记录。按身体感受调整，缺练无需补量。']
];
