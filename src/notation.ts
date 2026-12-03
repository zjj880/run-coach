/**
 * 训练记录简写（notation）。
 *
 * 目标：把佳明同步 / 导入的数据自动归类成跑者熟悉的写法，也允许手动粘贴同样的写法回填活动。
 *
 * 支持的格式（示例）：
 *   10km easy @5′30″
 *   45min rec @6′30″
 *   3×2km LT2 @4′25″ w/1km jog
 *   8×400m vo2max @3′50″ w/400m jog
 *   1k6LT2@(345 w/90s) *5
 *   (2k8 LT2@348 w/120s)*3
 *   45min rec ➕ 100m stride*4
 *   total 12km（正课 6km ＋ 热身 4km ＋ 冷身 2km）
 */

import type { Activity, WorkoutType } from './training';

export type IntensityKey = 'rec' | 'easy' | 'mod' | 'tempo' | 'LT2' | 'vo2max' | 'strength' | 'rest';

export type IntervalBlock = {
  reps: number;
  distanceKm?: number;
  meters?: number;
  minutes?: number;
  recoveryKm?: number;
  recoveryMeters?: number;
  recoverySeconds?: number;
  recoveryLabel?: 'jog' | 'slow' | 'walk';
};

export type Notation = {
  kind: 'distance' | 'duration' | 'intervals' | 'strength' | 'rest';
  distanceKm?: number;
  minutes?: number;
  intensity: IntensityKey;
  paceSecPerKm?: number;
  intervals?: IntervalBlock;
  strides?: { reps: number; meters: number };
  warmupKm?: number;
  cooldownKm?: number;
  mainKm?: number;
  totalKm?: number;
  note?: string;
  raw?: string;
};

const INTENSITY: Record<IntensityKey, { code: string; zh: string; note: string }> = {
  rec: { code: 'rec', zh: '恢复跑', note: '双腿放松，心率很低' },
  easy: { code: 'easy', zh: '有氧基础', note: '全程舒适，能正常聊天' },
  mod: { code: 'mod', zh: '中等强度', note: '能说短句' },
  tempo: { code: 'tempo', zh: '节奏跑', note: '略有吃力但可控' },
  LT2: { code: 'LT2', zh: '乳酸阈', note: '接近一小时能力上限' },
  vo2max: { code: 'vo2max', zh: '最大摄氧', note: '很喘，组间必须慢跑恢复' },
  strength: { code: 'strength', zh: '力量训练', note: '核心、提踵、单腿稳定' },
  rest: { code: 'rest', zh: '休息', note: '放松与恢复' },
};

export const intensityLabel = (key: IntensityKey) => INTENSITY[key];

/** 5'30" 这样的配速文本（用跑者常用的 ′ ″）。 */
export function formatPace(secPerKm?: number): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return '';
  const total = Math.round(secPerKm);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes + '′' + String(seconds).padStart(2, '0') + '″';
}

/** 解析 5′30″ / 5'30" / 5:30 / 345 / 348 / (345 这类写法。 */
export function parsePace(text: string): number | undefined {
  const raw = text.trim();
  if (!raw) return undefined;
  const mmss = /(\d{1,2})\s*[′':：]\s*(\d{1,2})/.exec(raw);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  const compact = /^(\d{1,2})(\d{2})$/.exec(raw);
  if (compact) {
    const minutes = Number(compact[1]);
    const seconds = Number(compact[2]);
    if (seconds < 60) return minutes * 60 + seconds;
  }
  return undefined;
}

const km = (value: number) => Math.round(value * 100) / 100;
const stripZero = (value: number) => (Math.abs(value - Math.round(value)) < 0.005 ? String(Math.round(value)) : String(km(value)));

/** 把结构化记录格式化成跑者简写。 */
export function formatNotation(input: Notation): string {
  const code = INTENSITY[input.intensity]?.code ?? 'easy';
  const parts: string[] = [];
  if (input.intervals) {
    const block = input.intervals;
    const unit = block.meters ? stripZero(block.meters) + 'm' : stripZero(block.distanceKm ?? 0) + 'km';
    let text = block.reps + '×' + unit + ' ' + code;
    if (input.paceSecPerKm) text += ' @' + formatPace(input.paceSecPerKm);
    const recovery: string[] = [];
    if (block.recoveryMeters) recovery.push(stripZero(block.recoveryMeters) + 'm');
    else if (block.recoveryKm) recovery.push(stripZero(block.recoveryKm) + 'km');
    else if (block.recoverySeconds) recovery.push(block.recoverySeconds + 's');
    if (recovery.length) text += ' w/' + recovery.join(' ') + (block.recoveryLabel === 'slow' ? ' 慢跑' : block.recoveryLabel === 'walk' ? ' 走' : ' jog');
    parts.push(text);
  } else if (input.kind === 'duration' || input.kind === 'strength' || input.kind === 'rest') {
    let text = (input.minutes ?? 0) + 'min ' + code;
    if (input.paceSecPerKm) text += ' @' + formatPace(input.paceSecPerKm);
    parts.push(text);
  } else if (input.distanceKm) {
    let text = stripZero(input.distanceKm) + 'km ' + code;
    if (input.paceSecPerKm) text += ' @' + formatPace(input.paceSecPerKm);
    parts.push(text);
  }
  if (input.strides) parts.push(stripZero(input.strides.meters) + 'm stride*' + input.strides.reps);
  let text = parts.join(' ➕ ');
  if (input.totalKm || input.warmupKm || input.cooldownKm) {
    const totals: string[] = [];
    if (input.mainKm) totals.push('正课 ' + stripZero(input.mainKm) + 'km');
    if (input.warmupKm) totals.push('热身 ' + stripZero(input.warmupKm) + 'km');
    if (input.cooldownKm) totals.push('冷身 ' + stripZero(input.cooldownKm) + 'km');
    text += ' total ' + stripZero(input.totalKm ?? (input.mainKm ?? 0) + (input.warmupKm ?? 0) + (input.cooldownKm ?? 0)) + 'km';
    if (totals.length) text += '（' + totals.join(' ＋ ') + '）';
  }
  return text.trim();
}

const CODE_ALIASES: Record<string, IntensityKey> = {
  rec: 'rec', recovery: 'rec', 恢复: 'rec',
  easy: 'easy', 轻松: 'easy', 有氧: 'easy',
  mod: 'mod', moderate: 'mod', 中等: 'mod',
  tempo: 'tempo', 节奏: 'tempo',
  lt: 'LT2', lt2: 'LT2', 阈值: 'LT2', 乳酸阈: 'LT2',
  vo2: 'vo2max', vo2max: 'vo2max', 间歇: 'vo2max',
  strength: 'strength', 力量: 'strength',
  rest: 'rest', 休息: 'rest',
};

const parseIntensity = (text: string): IntensityKey | undefined => {
  const lower = text.toLowerCase();
  const keys = Object.keys(CODE_ALIASES).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (lower.includes(key)) return CODE_ALIASES[key];
  }
  return undefined;
};

const parseDistanceKm = (text: string): number | undefined => {
  // 1k6 / 2k8 这种紧凑写法
  const compact = /(\d)k(\d)(?!\d)/.exec(text);
  if (compact) return Number(compact[1] + '.' + compact[2]);
  const kmMatch = /(\d+(?:\.\d+)?)\s*k(?:m)?\b/i.exec(text);
  if (kmMatch) return Number(kmMatch[1]);
  const meterMatch = /(\d{3,4})\s*m(?!in)\b/i.exec(text);
  if (meterMatch) return Number(meterMatch[1]) / 1000;
  return undefined;
};

const parseMinutes = (text: string): number | undefined => {
  const match = /(\d+(?:\.\d+)?)\s*min\b/i.exec(text);
  return match ? Number(match[1]) : undefined;
};

const parseIntervalBlock = (text: string): IntervalBlock | undefined => {
  // 3×2km / 8×400m / 3x2km
  const start = /(\d+)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*(k(?:m)?|m)\b/i.exec(text);
  if (start) {
    const reps = Number(start[1]);
    const amount = Number(start[2]);
    const unit = start[3].toLowerCase();
    if (reps >= 2) {
      return unit.startsWith('k') ? { reps, distanceKm: amount } : { reps, meters: amount };
    }
  }
  // 尾部 *5 或 ×5
  const tail = /\)\s*[*×x]\s*(\d+)/.exec(text);
  if (tail) {
    const reps = Number(tail[1]);
    const amount = parseDistanceKm(text);
    if (reps >= 2 && amount) {
      if (amount >= 1) return { reps, distanceKm: amount };
      return { reps, meters: Math.round(amount * 1000) };
    }
  }
  return undefined;
};

const parseRecovery = (text: string): Partial<IntervalBlock> => {
  const result: Partial<IntervalBlock> = {};
  const kmJog = /w\/\s*(\d+(?:\.\d+)?)\s*k(?:m)?\s*(jog|慢跑|走)?/i.exec(text);
  if (kmJog) {
    result.recoveryKm = Number(kmJog[1]);
    const label = (kmJog[2] ?? 'jog').toLowerCase();
    result.recoveryLabel = label.includes('慢跑') ? 'slow' : label.includes('走') ? 'walk' : 'jog';
    return result;
  }
  const meterJog = /w\/\s*(\d{2,4})\s*m\s*(jog|慢跑|走)?/i.exec(text);
  if (meterJog) {
    result.recoveryMeters = Number(meterJog[1]);
    const label = (meterJog[2] ?? 'jog').toLowerCase();
    result.recoveryLabel = label.includes('慢跑') ? 'slow' : label.includes('走') ? 'walk' : 'jog';
    return result;
  }
  const secondsJog = /w\/\s*(\d{1,3})\s*s/i.exec(text);
  if (secondsJog) {
    result.recoverySeconds = Number(secondsJog[1]);
    result.recoveryLabel = 'jog';
  }
  return result;
};

const parseStrides = (text: string): { reps: number; meters: number } | undefined => {
  const match = /(\d+)\s*m\s*stride\s*[*×]?\s*(\d+)/i.exec(text) ?? /stride\s*[*×]?\s*(\d+)\s*[×x]\s*(\d+)\s*m/i.exec(text);
  if (!match) return undefined;
  const first = Number(match[1]);
  const second = Number(match[2]);
  const meters = first > 40 ? first : second;
  const reps = first > 40 ? second : first;
  if (reps >= 1 && meters >= 20) return { reps, meters };
  return undefined;
};

const parseTotals = (text: string): Partial<Notation> => {
  const result: Partial<Notation> = {};
  const total = /total\s*(\d+(?:\.\d+)?)\s*k(?:m)?/i.exec(text);
  if (total) result.totalKm = Number(total[1]);
  const main = /正课\s*(\d+(?:\.\d+)?)\s*k/i.exec(text);
  if (main) result.mainKm = Number(main[1]);
  const warm = /热身\s*(\d+(?:\.\d+)?)\s*k/i.exec(text);
  if (warm) result.warmupKm = Number(warm[1]);
  const cool = /冷身\s*(\d+(?:\.\d+)?)\s*k/i.exec(text);
  if (cool) result.cooldownKm = Number(cool[1]);
  return result;
};

/** 解析一行训练记录；无法识别时返回 null。 */
export function parseNotationLine(line: string): Notation | null {
  const text = line.replace(/[（(]/g, '(').replace(/[）)]/g, ')').trim();
  if (!text) return null;
  const intensity = parseIntensity(text);
  if (!intensity) return null;

  const pace = (() => {
    const at = /@\s*\(?\s*([^)\s]+)/.exec(text);
    return at ? parsePace(at[1].replace(/[^0-9′'":：]/g, '')) : undefined;
  })();
  const intervals = parseIntervalBlock(text);
  const recovery = parseRecovery(text);
  const strides = parseStrides(text);
  const totals = parseTotals(text);
  const distanceKm = parseDistanceKm(text);
  const minutes = parseMinutes(text);

  if (intervals) {
    return {
      kind: 'intervals', intensity, paceSecPerKm: pace,
      intervals: { ...intervals, ...recovery },
      strides, ...totals,
      note: intensityLabel(intensity).note, raw: line,
    };
  }
  if (minutes) {
    return {
      kind: intensity === 'strength' ? 'strength' : intensity === 'rest' ? 'rest' : 'duration',
      minutes, intensity, paceSecPerKm: pace, strides, ...totals,
      note: intensityLabel(intensity).note, raw: line,
    };
  }
  if (distanceKm) {
    return {
      kind: 'distance', distanceKm, intensity, paceSecPerKm: pace, strides, ...totals,
      note: intensityLabel(intensity).note, raw: line,
    };
  }
  if (totals.totalKm) {
    return { kind: 'distance', distanceKm: totals.totalKm, intensity, paceSecPerKm: pace, ...totals, note: intensityLabel(intensity).note, raw: line };
  }
  return null;
}

/**
 * 从 FIT 圈数据里识别间歇：用中位配速分快慢段，忽略热身/冷身这类极慢圈。
 * 返回间歇块 + 热身/冷身里程。
 */
function detectIntervals(activity: Activity): { block: IntervalBlock; warmupKm?: number; cooldownKm?: number } | undefined {
  const laps = (activity.fit?.laps ?? [])
    .filter((lap) => (lap.meters ?? 0) > 50 && (lap.timerSeconds ?? 0) > 10)
    .map((lap) => ({ km: (lap.meters ?? 0) / 1000, pace: (lap.timerSeconds ?? 0) / ((lap.meters ?? 0) / 1000) }));
  if (laps.length < 4) return undefined;
  const paces = laps.map((lap) => lap.pace).sort((a, b) => a - b);
  const median = paces[Math.floor(paces.length / 2)];
  const fastIndexes: number[] = [];
  const slowIndexes: number[] = [];
  laps.forEach((lap, index) => {
    if (lap.pace <= median * 0.85) fastIndexes.push(index);
    else if (lap.pace >= median * 1.15) slowIndexes.push(index);
  });
  if (fastIndexes.length < 2 || slowIndexes.length < 2) return undefined;
  const fast = fastIndexes.map((index) => laps[index]);
  const slow = slowIndexes.map((index) => laps[index]);
  const fastPace = fast.reduce((sum, lap) => sum + lap.pace, 0) / fast.length;
  const slowPace = slow.reduce((sum, lap) => sum + lap.pace, 0) / slow.length;
  if (fastPace > slowPace * 0.82) return undefined;

  const medianOf = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const fastKm = medianOf(fast.map((lap) => lap.km));
  const slowKm = medianOf(slow.map((lap) => lap.km));
  const block: IntervalBlock = { reps: fast.length };
  if (fastKm >= 0.9) block.distanceKm = Math.round(fastKm * 10) / 10;
  else block.meters = Math.max(50, Math.round(fastKm * 1000 / 50) * 50);
  if (slowKm >= 0.5) block.recoveryKm = Math.round(slowKm * 10) / 10;
  else block.recoveryMeters = Math.max(50, Math.round(slowKm * 1000 / 50) * 50);
  block.recoveryLabel = 'jog';

  const firstFast = fastIndexes[0];
  const lastFast = fastIndexes[fastIndexes.length - 1];
  const warmupKm = firstFast > 0 ? laps.slice(0, firstFast).reduce((sum, lap) => sum + lap.km, 0) : undefined;
  const cooldownKm = lastFast < laps.length - 1 ? laps.slice(lastFast + 1).reduce((sum, lap) => sum + lap.km, 0) : undefined;
  return {
    block,
    warmupKm: warmupKm && warmupKm >= 0.3 ? Math.round(warmupKm * 10) / 10 : undefined,
    cooldownKm: cooldownKm && cooldownKm >= 0.3 ? Math.round(cooldownKm * 10) / 10 : undefined,
  };
}

const HR_ZONE_NOTES: { max: number; key: IntensityKey }[] = [
  { max: 0.62, key: 'rec' },
  { max: 0.70, key: 'easy' },
  { max: 0.78, key: 'mod' },
  { max: 0.85, key: 'tempo' },
  { max: 0.90, key: 'LT2' },
  { max: 2, key: 'vo2max' },
];

/** 自动把一条活动归类成训练简写；数据不足时返回 null。 */
export function classifyActivity(activity: Activity, options: { age?: number; maxHr?: number } = {}): Notation | null {
  const title = (activity.title ?? '') + ' ' + (activity.core ?? '');
  const km = Number.isFinite(activity.km) ? activity.km : 0;
  const minutes = Number.isFinite(activity.minutes) ? activity.minutes : 0;
  const strength = /力量|核心|weight|strength/i.test(title) || activity.sport === 'strength';
  const rest = /休息|rest/i.test(title) && km <= 0.05;

  const base: Notation = {
    kind: strength ? 'strength' : rest ? 'rest' : km >= 0.3 ? 'distance' : 'duration',
    intensity: strength ? 'strength' : rest ? 'rest' : 'easy',
    raw: formatNotation({ kind: 'distance', distanceKm: km || undefined, minutes: minutes || undefined, intensity: 'easy' }),
  };

  if (strength) {
    return { kind: 'strength', intensity: 'strength', minutes: Math.round(minutes), note: INTENSITY.strength.note };
  }
  if (rest) return { kind: 'rest', intensity: 'rest', minutes: Math.round(minutes), note: INTENSITY.rest.note };
  if (km < 0.3 && minutes <= 0) return null;

  const pace = km > 0.3 && minutes > 0 ? minutes / km * 60 : undefined;
  const maxHr = options.maxHr ?? (options.age ? 220 - options.age : undefined);
  let intensity: IntensityKey = 'easy';
  const pct = maxHr && activity.averageHr ? activity.averageHr / maxHr : undefined;
  if (pct) {
    intensity = HR_ZONE_NOTES.find((zone) => pct < zone.max)?.key ?? 'vo2max';
  } else if (/间歇|interval|vo2/i.test(title)) {
    intensity = 'vo2max';
  } else if (/节奏|tempo|阈值|乳酸/i.test(title)) {
    intensity = 'tempo';
  } else if (/长跑|long/i.test(title)) {
    intensity = 'easy';
  } else if (/恢复|recovery|rec/i.test(title)) {
    intensity = 'rec';
  }

  const detected = detectIntervals(activity);
  if (detected) {
    const zone: IntensityKey = intensity === 'easy' ? 'LT2' : intensity;
    return {
      kind: 'intervals', intensity: zone,
      paceSecPerKm: pace ? Math.round(pace) : undefined, intervals: detected.block,
      warmupKm: detected.warmupKm, cooldownKm: detected.cooldownKm,
      totalKm: km > 0 ? Math.round(km * 10) / 10 : undefined,
      note: INTENSITY[zone].note,
    };
  }

  if (km < 0.3) {
    return { kind: 'duration', intensity, minutes: Math.round(minutes), paceSecPerKm: pace ? Math.round(pace) : undefined, note: INTENSITY[intensity].note };
  }
  return {
    kind: 'distance', intensity, distanceKm: Math.round(km * 100) / 100,
    paceSecPerKm: pace ? Math.round(pace) : undefined, note: INTENSITY[intensity].note,
  };
}

/** 活动在记录页显示的一行简写（含中文说明）。 */
export function activityNotationLine(activity: Activity, options: { age?: number; maxHr?: number } = {}): string {
  const parsed = parseNotationLine(activity.detail?.notation ?? '');
  if (parsed) return formatNotation(parsed);
  const classified = classifyActivity(activity, options);
  if (!classified) return '';
  return formatNotation(classified);
}

/** 训练简写 → 课表类型（用于补记活动时回填）。 */
export function workoutTypeOf(notation: Notation): WorkoutType {
  switch (notation.intensity) {
    case 'strength': return '力量训练';
    case 'rest': return '休息';
    case 'vo2max': return '间歇跑';
    case 'tempo':
    case 'LT2': return '节奏跑';
    case 'easy':
    case 'mod':
    case 'rec': return '轻松跑';
    default: return '轻松跑';
  }
}

/**
 * 解析一段训练记录（可能两行：主段 + total 行）。
 * 例：
 *   3×2km LT2 @4′25″ w/1km jog
 *   total 12km（正课 6km ＋ 热身 4km ＋ 冷身 2km）
 */
export function parseNotationBlock(text: string): Notation | null {
  const lines = text.split(/[\n\r]+/).map((line) => line.trim()).filter(Boolean);
  let main: Notation | null = null;
  const totals: Partial<Notation> = {};
  for (const line of lines) {
    const parsed = parseNotationLine(line);
    if (parsed) {
      if (!main) main = parsed;
      const extra = parseTotals(line);
      Object.assign(totals, extra);
      if (parsed.strides && !main.strides) main.strides = parsed.strides;
      continue;
    }
    // 只有 total 行
    const extra = parseTotals(line);
    if (Object.keys(extra).length) Object.assign(totals, extra);
  }
  if (!main) {
    if (totals.totalKm) return { kind: 'distance', intensity: 'easy', distanceKm: totals.totalKm, ...totals };
    return null;
  }
  return { ...main, ...totals };
}
