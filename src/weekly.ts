import { addDays, visibleActivities, weekStart, type CoachState } from './training.ts';

/** 本周训练汇总（纯函数，不依赖 React）。 */

export type WeekDay = { date: string; plannedMinutes: number; actualMinutes: number };

export type WeekSummary = {
  weekStart: string;
  plannedDays: number;
  doneDays: number;
  completionRate: number;
  plannedMinutes: number;
  actualMinutes: number;
  km: number;
  days: WeekDay[];
};

export type WeekTrendPoint = { weekStart: string; km: number; minutes: number };

const round1 = (value: number) => Math.round(value * 10) / 10;
const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * 计划口径：current 非 null 的课表条目；「休息」计入分钟合计，但不算计划训练天数。
 * 实际口径：与界面一致的可见活动；待归类活动在确认归属前不计入实际完成。
 */
export function weekSummary(state: CoachState, date: string): WeekSummary {
  const start = weekStart(date);
  const end = addDays(start, 6);
  const plan = state.plan.filter((entry) => entry.date >= start && entry.date <= end && entry.current !== null);
  const done = visibleActivities(state)
    .filter((item) => item.date >= start && item.date <= end && item.role !== '待归类');

  const plannedDates = new Set(plan
    .filter((entry) => entry.current && entry.current.type !== '休息' && entry.current.minutes > 0)
    .map((entry) => entry.date));
  const doneDates = new Set(done.map((item) => item.date));

  const days: WeekDay[] = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(start, index);
    return {
      date: day,
      plannedMinutes: plan.filter((entry) => entry.date === day).reduce((sum, entry) => sum + (entry.current?.minutes ?? 0), 0),
      actualMinutes: done.filter((item) => item.date === day).reduce((sum, item) => sum + item.minutes, 0),
    };
  });

  const plannedDays = plannedDates.size;
  const doneDays = doneDates.size;
  return {
    weekStart: start,
    plannedDays,
    doneDays,
    completionRate: plannedDays > 0 ? round2(doneDays / plannedDays) : 0,
    plannedMinutes: days.reduce((sum, day) => sum + day.plannedMinutes, 0),
    actualMinutes: days.reduce((sum, day) => sum + day.actualMinutes, 0),
    km: round1(done.reduce((sum, item) => sum + item.km, 0)),
    days,
  };
}

/** 最近 N 周（含当周）的里程与分钟，按时间升序；没有数据的周补 0。 */
export function recentWeeks(state: CoachState, date: string, weeks = 6): WeekTrendPoint[] {
  const count = Math.max(1, Math.floor(weeks));
  const current = weekStart(date);
  const points: WeekTrendPoint[] = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const summary = weekSummary(state, addDays(current, -7 * index));
    points.push({ weekStart: summary.weekStart, km: summary.km, minutes: summary.actualMinutes });
  }
  return points;
}
