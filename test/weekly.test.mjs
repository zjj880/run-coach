import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, weekStart } from '../src/training.ts';
import { recentWeeks, weekSummary } from '../src/weekly.ts';

const today = '2026-11-25';
const monday = weekStart(today);

const base = (patch = {}) => ({
  cycleStart: monday,
  weeks: 8,
  plan: [],
  activities: [],
  checkIns: {},
  skipped: [],
  demoMetrics: false,
  ...patch,
});
const planned = (date, minutes, type = '轻松跑') => ({
  id: `plan-${date}-${minutes}`, date, original: { type, minutes }, current: { type, minutes }, changes: [],
});
const run = (date, minutes, km, patch = {}) => ({
  id: `act-${date}-${minutes}-${km}`, date, time: '07:00', title: '轻松跑', minutes, km, role: '主课', ...patch,
});

test('empty state reports no plan, zero rate and a zero-filled trend', () => {
  const state = base();
  const summary = weekSummary(state, today);
  assert.equal(summary.weekStart, monday);
  assert.equal(summary.plannedDays, 0);
  assert.equal(summary.doneDays, 0);
  assert.equal(summary.completionRate, 0);
  assert.equal(summary.plannedMinutes, 0);
  assert.equal(summary.actualMinutes, 0);
  assert.equal(summary.km, 0);
  assert.equal(summary.days.length, 7);
  assert.equal(summary.days[0].date, monday);
  assert.equal(summary.days[6].date, addDays(monday, 6));

  const trend = recentWeeks(state, today, 6);
  assert.equal(trend.length, 6);
  assert.ok(trend.every((point) => point.km === 0 && point.minutes === 0));
});

test('plan without activities keeps done days and rate at zero', () => {
  const state = base({ plan: [planned(monday, 40), planned(addDays(monday, 2), 45), planned(addDays(monday, 6), 80)] });
  const summary = weekSummary(state, today);
  assert.equal(summary.plannedDays, 3);
  assert.equal(summary.doneDays, 0);
  assert.equal(summary.completionRate, 0);
  assert.equal(summary.plannedMinutes, 165);
  assert.equal(summary.actualMinutes, 0);
});

test('four planned days with three trained days gives 0.75 completion', () => {
  const days = [0, 1, 3, 5];
  const state = base({
    plan: days.map((offset) => planned(addDays(monday, offset), 40)),
    activities: [run(monday, 40, 7), run(addDays(monday, 1), 42, 7.5), run(addDays(monday, 3), 38, 6.8)],
  });
  const summary = weekSummary(state, today);
  assert.equal(summary.plannedDays, 4);
  assert.equal(summary.doneDays, 3);
  assert.equal(summary.completionRate, 0.75);
});

test('summary only counts the selected week and never spills into neighbours', () => {
  const lastMonday = addDays(monday, -7);
  const state = base({
    plan: [planned(lastMonday, 30), planned(addDays(lastMonday, 2), 30), planned(monday, 40)],
    activities: [run(lastMonday, 30, 5), run(addDays(monday, 4), 40, 7)],
  });
  const summary = weekSummary(state, today);
  assert.equal(summary.plannedDays, 1);
  assert.equal(summary.doneDays, 1);
  assert.equal(summary.plannedMinutes, 40);
  assert.equal(summary.actualMinutes, 40);
  assert.equal(summary.km, 7);
  assert.equal(summary.days[0].plannedMinutes, 40);
  assert.equal(summary.days[0].actualMinutes, 0);
  assert.equal(summary.days[4].actualMinutes, 40);
});

test('recentWeeks is ascending, ends with the current week and keeps empty weeks', () => {
  const lastMonday = addDays(monday, -7);
  const state = base({ activities: [run(lastMonday, 30, 5)] });
  const trend = recentWeeks(state, today, 6);
  assert.equal(trend.length, 6);
  assert.equal(trend[0].weekStart, addDays(monday, -35));
  for (let index = 1; index < trend.length; index += 1) {
    assert.equal(trend[index].weekStart, addDays(trend[index - 1].weekStart, 7));
  }
  assert.equal(trend[trend.length - 1].weekStart, weekStart(today));
  assert.equal(trend[trend.length - 2].km, 5);
  assert.equal(trend[trend.length - 2].minutes, 30);
  assert.equal(trend[3].km, 0);
});

test('totals add multiple activities on the same day', () => {
  const state = base({
    plan: [planned(monday, 40)],
    activities: [run(monday, 20, 3), run(monday, 25, 2, { id: 'act-extra' })],
  });
  const summary = weekSummary(state, today);
  assert.equal(summary.actualMinutes, 45);
  assert.equal(summary.km, 5);
  assert.equal(summary.days[0].actualMinutes, 45);
});

test('rest days and unclassified activities stay out of completed days', () => {
  const state = base({
    plan: [planned(monday, 0, '休息'), planned(addDays(monday, 1), 40)],
    activities: [run(addDays(monday, 1), 40, 7), run(addDays(monday, 2), 30, 5, { role: '待归类' })],
  });
  const summary = weekSummary(state, today);
  assert.equal(summary.plannedDays, 1);
  assert.equal(summary.doneDays, 1);
  assert.equal(summary.completionRate, 1);
  assert.equal(summary.actualMinutes, 40);
  assert.equal(summary.km, 7);
});
