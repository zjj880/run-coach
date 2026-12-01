import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activitySource, changePlan, classifyActivity, defaultCheckIn, demoHealth, emptyHealth, getAdvice, importDemo, initialState, visibleActivities } from '../src/training.ts';
import { weekSummary } from '../src/weekly.ts';

const today = '2026-11-24';
const makeState = () => initialState(today);
const sync = () => importDemo(makeState(), today);

test('old demo records stay out of personal training lists and totals', () => {
  const recorded = { date: today, title: '轻松跑', time: '07:10', minutes: 40, km: 7, role: '主课' };
  const activities = [
    { ...recorded, id: 'garmin-cn-demo-16' },
    { ...recorded, id: 'demo-history-1' },
    { ...recorded, id: 'garmin-cn-803' },
    { ...recorded, id: 'manual-23' },
    { ...recorded, id: 'xlsx-2026-11-24-1' },
  ];
  const personal = { ...makeState(), demoMode: true, activities };
  assert.deepEqual(visibleActivities(personal).map((item) => item.id), ['garmin-cn-803', 'manual-23', 'xlsx-2026-11-24-1']);
  assert.deepEqual(visibleActivities(personal).map((item) => activitySource(item.id)), ['佳明', '手动补记', '文件导入']);
  assert.equal(weekSummary(personal, today).actualMinutes, 120);
  assert.equal(weekSummary(personal, today).km, 21);
  assert.deepEqual(visibleActivities({ ...personal, demoSession: true }).filter((item) => activitySource(item.id) === '演示')
    .map((item) => item.id), ['garmin-cn-demo-16', 'demo-history-1']);
  assert.ok(!visibleActivities({ ...personal, demoSession: true }).some((item) => item.id === 'garmin-cn-803'));
  assert.deepEqual(visibleActivities(makeState()), []);
});

test('changing a workout retains its original type and adjustment reason', () => {
  const state = makeState();
  const entry = state.plan.find((item) => item.date === today);
  const replacement = { type: '轻松跑', minutes: 25 };
  const next = changePlan(state, entry.id, '降强度', '疲劳', replacement);
  const updated = next.plan.find((item) => item.id === entry.id);
  assert.deepEqual(updated.current, replacement);
  assert.equal(updated.original.type, '节奏跑');
  assert.equal(updated.changes[0].reason, '疲劳');
});

test('rescheduling checks key workouts near the target date and preserves the source row', () => {
  const state = makeState();
  const entry = state.plan.find((item) => item.date === today);
  assert.throws(() => changePlan(state, entry.id, '改期', '日程冲突', undefined, '2026-11-26'), /相邻/);
  const next = changePlan(state, entry.id, '改期', '日程冲突', undefined, '2026-11-27');
  assert.equal(next.plan.find((item) => item.id === entry.id).current, null);
  assert.equal(next.plan.find((item) => item.movedFrom === today).date, '2026-11-27');
});

test('sync is idempotent and keeps confirmed main, secondary and warmup roles', () => {
  const state = sync();
  const activities = state.activities.filter((item) => item.date === today);
  const [warmup, activity, cooldown, secondary] = activities;
  assert.throws(() => classifyActivity(state, warmup.id, '热身', activity.id), /请先标记/);
  let next = classifyActivity(state, activity.id, '主课');
  next = classifyActivity(next, secondary.id, '次课');
  next = classifyActivity(next, warmup.id, '热身', activity.id);
  next = classifyActivity(next, cooldown.id, '冷身', activity.id);
  next = importDemo(next, today);
  const saved = next.activities.filter((item) => item.date === today);
  assert.deepEqual(saved.map((item) => item.role), ['热身', '主课', '冷身', '次课']);
  assert.equal(saved.reduce((sum, item) => sum + item.minutes, 0), 70);
  assert.equal(getAdvice(next, today, demoHealth).label, '训练已记录');
});

test('unclassified synced training does not complete the main session', () => {
  const state = sync();
  assert.equal(getAdvice(state, today, demoHealth).label, '活动待确认');
});

test('symptoms override activity and missing-health states', () => {
  const state = sync();
  state.checkIns[today] = { ...defaultCheckIn, symptoms: ['嗓子痛', '发热'] };
  const advice = getAdvice(state, today, emptyHealth);
  assert.equal(advice.changeReason, '身体不适');
  assert.match(advice.title, /暂停训练/);
});

test('missing data allows a suggestion based on the active workout and feedback', () => {
  const state = makeState();
  state.activities = [{ id: 'garmin-cn-803', date: '2026-11-22', time: '07:30', title: '间歇跑',
    minutes: 48, km: 8.1, role: '主课' }];
  state.checkIns[today] = { ...defaultCheckIn, sensation: '偏累', minutes: 20 };
  const advice = getAdvice(state, today, emptyHealth);
  assert.deepEqual(advice.replacement, { type: '轻松跑', minutes: 20 });
});
