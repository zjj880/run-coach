import { addDays, demoHealth, initialDemoState, weekStart, type Activity, type CheckIn, type CoachState, type PlanEntry, type TrainingNote, type TrainingPeriod, type Workout } from './training.ts';
import type { Profile } from './nutrition';
import { emptySchedule } from './schedule';

/**
 * 比赛演示数据：不依赖佳明账号、不依赖 AI 密钥，打开即可体验全部主要功能。
 * 所有记录都是虚构示例，用于展示界面与计算逻辑。
 */

const planWeek: [number, Workout][] = [
  [0, { type: '轻松跑', minutes: 40, detail: '有氧基础，5:20–5:50/km' }],
  [1, { type: '间歇跑', minutes: 45, detail: '4 × 1000 米，间歇 2 分钟' }],
  [2, { type: '力量训练', minutes: 35, detail: '核心 + 提踵 + 单腿稳定' }],
  [3, { type: '轻松跑', minutes: 45, detail: '跑后活动度 8 分钟' }],
  [4, { type: '节奏跑', minutes: 40, detail: '2 × 8 分钟阈值' }],
  [5, { type: '休息', minutes: 0, detail: '完全休息或轻度活动度' }],
  [6, { type: '长跑', minutes: 80, detail: '18 公里轻松长跑' }],
];

const makePlan = (cycleStart: string, weeks = 4): PlanEntry[] => {
  const entries: PlanEntry[] = [];
  for (let week = 0; week < weeks; week += 1) {
    const monday = addDays(cycleStart, week * 7);
    for (const [offset, workout] of planWeek) {
      entries.push({
        id: 'demo-plan-' + week + '-' + offset,
        date: addDays(monday, offset),
        original: { ...workout },
        current: { ...workout },
        changes: [],
      });
    }
  }
  // 展示一次"改课"记录：疲累时把间歇改成轻松跑
  const changed = entries.find((entry) => entry.id === 'demo-plan-2-1');
  if (changed) {
    changed.changes = [{ action: '降强度', reason: '疲劳', previous: { ...changed.original } }];
    changed.current = { type: '轻松跑', minutes: 38, detail: '改为有氧轻松跑，观察腿部状态' };
  }
  return entries;
};

const activity = (date: string, patch: Partial<Activity> & { id: string }): Activity => ({
  date, time: '07:10', title: '轻松跑', minutes: 40, km: 7, averageHr: 138,
  role: '主课', roleSource: 'manual', ...patch,
});

const makeActivities = (today: string): Activity[] => {
  const days: { offset: number; km: number; minutes: number; hr: number; title: string; role: Activity['role']; calories?: number }[] = [
    { offset: -20, km: 6.2, minutes: 38, hr: 136, title: '轻松跑', role: '主课' },
    { offset: -19, km: 8.4, minutes: 44, hr: 152, title: '间歇 4×1000', role: '主课', calories: 520 },
    { offset: -18, km: 0, minutes: 35, hr: 118, title: '力量 A', role: '主课', calories: 210 },
    { offset: -16, km: 7.1, minutes: 42, hr: 140, title: '轻松跑', role: '主课' },
    { offset: -15, km: 9.3, minutes: 46, hr: 158, title: '节奏跑 2×8 分', role: '主课', calories: 610 },
    { offset: -14, km: 18.0, minutes: 96, hr: 145, title: '长跑', role: '主课', calories: 1210 },
    { offset: -13, km: 5.0, minutes: 31, hr: 132, title: '恢复跑', role: '次课' },
    { offset: -12, km: 8.0, minutes: 43, hr: 150, title: '间歇 6×800', role: '主课', calories: 540 },
    { offset: -11, km: 6.6, minutes: 39, hr: 137, title: '轻松跑', role: '主课' },
    { offset: -9, km: 10.2, minutes: 51, hr: 155, title: '节奏跑 20 分钟', role: '主课', calories: 660 },
    { offset: -8, km: 20.0, minutes: 108, hr: 148, title: '长跑', role: '主课', calories: 1350 },
    { offset: -6, km: 7.5, minutes: 41, hr: 141, title: '轻松跑', role: '主课' },
    { offset: -5, km: 1.5, minutes: 10, hr: 120, title: '热身慢跑', role: '热身' },
    { offset: -5, km: 9.6, minutes: 48, hr: 160, title: '有氧功率混合间歇', role: '主课', calories: 640 },
    { offset: -3, km: 0, minutes: 30, hr: 115, title: '力量 B', role: '主课', calories: 180 },
    { offset: -2, km: 8.2, minutes: 45, hr: 139, title: '轻松跑', role: '主课' },
    { offset: -1, km: 7.0, minutes: 40, hr: 135, title: '轻松跑', role: '主课' },
    { offset: 0, km: 7.8, minutes: 43, hr: 142, title: '轻松跑', role: '主课', calories: 500 },
  ];
  return days.map((day, index) => activity(addDays(today, day.offset), {
    id: 'garmin-cn-demo-' + index,
    date: addDays(today, day.offset),
    title: day.title,
    role: day.role,
    km: day.km,
    minutes: day.minutes,
    averageHr: day.hr,
    ...(day.km === 0 ? { time: '19:30' } : {}),
    detail: {
      maxHr: day.hr + 18,
      ...(day.calories ? { calories: day.calories } : {}),
      ...(day.km > 0 ? { runningCadenceSpm: 176, strideLengthCm: 118, elevationGainM: 42 } : {}),
      aerobicTrainingEffect: 3.4,
    },
  }));
};

const checkIn = (patch: Partial<CheckIn> = {}): CheckIn => ({
  sensation: '良好', symptoms: ['无不适'], minutes: 50, schedule: '上午开会，晚上有空', mood: '状态不错', ...patch,
});

const demoProfile: Profile = {
  sex: '男', age: 22, heightCm: 175, weightKg: 63, bodyFatPct: 14,
  activityLevel: '轻度', goal: '维持',
};

const demoNotes = (today: string): TrainingNote[] => [
  { id: 'demo-note-1', date: addDays(today, -16), kind: '力量', title: '力量 A', text: '核心 3 组、提踵 2 组，留 3 次余力，跑后无明显不适。' },
  { id: 'demo-note-2', date: addDays(today, -12), kind: '跑技', title: 'A-march', text: '原地高抬腿 2×30 秒，注意落地轻、脚踝放松。' },
  { id: 'demo-note-3', date: addDays(today, -8), kind: '恢复', title: '赛后恢复', text: '长跑后 30 分钟慢跑 + 泡沫轴，睡眠 8 小时，第二天腿部基本恢复。' },
  { id: 'demo-note-4', date: addDays(today, -6), kind: '比赛', title: '目标比赛', text: '11/22 10 公里，目标 35:30（3:33/km）。赛前一周降量，保留 2 次短加速。' },
  { id: 'demo-note-5', date: addDays(today, -2), kind: '学习', title: '节奏跑体会', text: '阈值段前 2 分钟呼吸偏急，稳定后转顺；下次把首段配速放慢 3–5 秒。' },
];

const demoPeriods = (today: string): TrainingPeriod[] => [
  { id: 'demo-period-1', name: '基础期', from: addDays(today, -20), to: addDays(today, -14) },
  { id: 'demo-period-2', name: '专项期', from: addDays(today, -13), to: addDays(today, -7) },
  { id: 'demo-period-3', name: '调整期', from: addDays(today, -6), to: addDays(today, -3) },
  { id: 'demo-period-4', name: '比赛期', from: addDays(today, -2), to: today },
];

export function buildDemoState(today: string): CoachState {
  const base = initialDemoState(today);
  const cycleStart = addDays(weekStart(today), -21);
  const activities = makeActivities(today);
  const plan = makePlan(cycleStart);
  const reviewDate = addDays(today, -8);
  const review2Date = addDays(today, -1);
  return {
    ...base,
    cycleStart,
    weeks: 8,
    plan,
    activities,
    checkIns: {
      [today]: checkIn({ moodReply: { text: '今天状态不错，晚上那次轻松跑可以放心跑；跑完记得补水和拉伸，别把睡眠挤掉。', mood: '状态不错', note: '' } }),
      [addDays(today, -1)]: checkIn({ sensation: '偏累', mood: '有点疲惫', minutes: 40 }),
      [addDays(today, -8)]: checkIn({ sensation: '一般', symptoms: ['肌肉酸痛'], minutes: 60, mood: '紧张' }),
    },
    skipped: [addDays(today, -7)],
    demoMetrics: true,
    demoMode: true,
    demoSession: true,
    onboarded: true,
    guideDone: false,
    weatherEnabled: true,
    garmin: { date: today, syncedAt: new Date().toISOString(), health: demoHealth, unavailable: [] },
    reviews: {
      [reviewDate]: {
        signature: 'demo',
        reviewedAt: new Date().toISOString(),
        review: {
          summary: '长跑按计划完成，配速稳定，后半程略有掉速但整体可控。',
          execution: '计划 18 公里、80 分钟，实际 20 公里、108 分钟，超额完成但偏长；起跑偏快，中段稳定。',
          intensity: '平均心率 148，后 5 公里升到 155 左右，属于有氧偏中强度；步频 176 平稳。',
          next: '下一次长跑控制在 18 公里以内，前 5 公里再慢 10 秒；赛后 24 小时做 20–30 分钟恢复跑。',
          limitations: '没有逐圈数据与分段配速，无法判断具体哪一段掉速；天气与体感缺失。',
        },
        chat: [
          { role: 'user', text: '后半程心率升高是正常吗？' },
          { role: 'assistant', text: '长跑后程心率缓慢上升很常见，尤其在气温升高或补水不足时。你这次从 145 升到 155 属于可接受范围；下次注意前段别抢配速，并在 10 公里处补一次水。' },
        ],
      },
      [review2Date]: {
        signature: 'demo2',
        reviewedAt: new Date().toISOString(),
        review: {
          summary: '轻松跑完成度好，心率控制在有氧区间，适合作为恢复日。',
          execution: '计划 40 分钟轻松跑，实际 40 分钟 7 公里、平均心率 135，基本贴合。',
          intensity: '配速 5:43/km，心率 135，符合轻松跑区间；无明显漂移。',
          next: '明天节奏跑前保证 7 小时以上睡眠；如果晨起静息心率高于基线 5 次，改为轻松跑。',
          limitations: '缺少分段数据与主观体感评分（RPE），强度判断以心率和配速为主。',
        },
      },
    },
    coaching: {
      [today]: {
        messages: [
          { role: 'user', text: '今天有点累，晚上的轻松跑还要跑吗？' },
          { role: 'assistant', text: '可以先看体感和静息心率：如果只是主观疲劳、静息心率正常，晚上做 30–40 分钟轻松跑没问题；如果腿部发沉或心率偏高，改成 20 分钟慢跑 + 活动度。' },
          { role: 'user', text: '那就慢跑吧，晚饭怎么吃？' },
          { role: 'assistant', text: '跑前 1.5 小时吃点易消化的碳水（米饭/面条半份），跑后 30 分钟内补蛋白质（牛奶或鸡胸肉）加一份主食，今天热量预算还够，不用刻意少吃。' },
        ],
        confirmed: {
          signature: 'demo',
          proposal: {
            title: '轻松跑 35 分钟 + 正常晚餐',
            training: '晚上 35 分钟轻松跑，配速 5:40–6:00/km，心率不超过 145。',
            recovery: '跑后活动度 8 分钟，睡前拉伸小腿与髋部。',
            nutrition: '跑前半份主食，跑后牛奶 + 一份蛋白质，全天热量控制在预算内。',
          },
        },
      },
    },
    availability: {
      ...emptySchedule,
      manual: { [today]: [{ start: 540, end: 660, title: '组会' }] },
      selected: { [today]: { start: 1140, end: 1230 } },
    },
    periods: demoPeriods(today),
    notes: demoNotes(today),
    profile: demoProfile,
    intake: [
      { id: 'demo-intake-1', date: today, kcal: 420, label: '早餐：燕麦 + 鸡蛋 + 牛奶' },
      { id: 'demo-intake-2', date: today, kcal: 650, label: '午餐：食堂米饭 + 鸡腿 + 青菜' },
      { id: 'demo-intake-3', date: today, kcal: 210, label: '加餐：香蕉 + 酸奶' },
      { id: 'demo-intake-4', date: addDays(today, -1), kcal: 1800, label: '全天合计' },
    ],
    foodFavorites: [
      { label: '食堂鸡腿饭', kcal: 650 },
      { label: '豆浆 + 鸡蛋', kcal: 210 },
      { label: '香蕉', kcal: 90 },
    ],
    water: [
      { id: 'demo-water-1', date: today, ml: 300 },
      { id: 'demo-water-2', date: today, ml: 500 },
      { id: 'demo-water-3', date: today, ml: 400 },
    ],
  };
}
