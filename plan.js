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
const posture = [
  ["下巴回收", "Chin tuck · 2×10"],
  ["靠墙滑手", "Serratus wall slide · 2×8–10，前臂轻推墙，不挺腰或强压肩"],
  ["门框胸肌拉伸", "每侧30秒×2"],
  ["坐姿胸椎活动", "8次，避免过度挺腰"],
  ["髋屈肌温和拉伸", "每侧30秒，无痛范围"],
  ["鸟狗式或死虫式", "每侧6–8次，训练日可不重复"],
  ["久坐间歇", "每30–45分钟起身活动2–3分钟"]
];
const variants = [
  [{"base": 4, "alt": 7, "autoFrom": 6}, {"base": 2, "alt": 8, "autoFrom": 99}, {"base": 5, "alt": 9, "autoFrom": 99}],
  [{"base": 1, "alt": 8, "autoFrom": 99}, {"base": 5, "alt": 9, "autoFrom": 6}, {"base": 6, "alt": 10, "autoFrom": 99}],
  [{"base": 0, "alt": 8, "autoFrom": 6}, {"base": 1, "alt": 9, "autoFrom": 99}, {"base": 3, "alt": 10, "autoFrom": 10}]
];
