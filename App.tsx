import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode , type ComponentRef } from 'react';
import { AppState, KeyboardAvoidingView, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AiSettings, errorMessage, PlanImport, requestMoodReply, TrainingReviewDialog } from './src/AiTools';
import { ActivityFeedbackDialog } from './src/ActivityFeedbackDialog';
import { CoachDialog } from './src/CoachDialog';
import { brandTheme, displayFont } from './src/brandTheme';
import { SiyuanCampusBackdrop, SiyuanFountain } from './src/SiyuanFountain';
import { CalorieCards, IntakeDialog, WaterDialog, ProfileEditor } from './src/CalorieCards';
import { WeeklyCard } from './src/WeeklyCard';
import { SyncDialog } from './src/SyncDialog';
import { WelcomeScreen } from './src/WelcomeScreen';
import { GuidedTour, type TourStep } from './src/GuidedTour';
import { QrCode } from './src/QrCode';
import { buildDemoState } from './src/demoData';
import { appVersionLabel } from './src/version';
import { waterGoalMl, type FoodItem, type IntakeEntry, type Profile, type WaterEntry } from './src/nutrition';
import { formatNotation, parseNotationBlock, workoutTypeOf } from './src/notation';
import type { CoachDay } from './src/coach';
import { canReviewTraining, trainingComparison, trainingReviewInput, type SavedReview } from './src/evaluation';
import { GarminSetup, pullGarmin, pullGarminDetails } from './src/GarminSetup';
import { HistorySync } from './src/HistorySync';
import type { GarminHistory, GarminSync } from './src/garmin';
import { ScheduleEditor } from './src/ScheduleEditor';
import { PeriodEditor } from './src/PeriodEditor';
import { RecordsView } from './src/RecordsView';
import { RecordImport } from './src/RecordImport';
import { NoteEditor } from './src/NoteEditor';
import { emptySchedule, rangeLabel, scheduleForDay, type ScheduleBook } from './src/schedule';
import {
  addDays, applyGarminSync, changePlan, classifyActivity, cycleContains, dateIsValid, dateLabel, defaultCheckIn, demoHealth,
  activitySource, commonSymptoms, emptyHealth, getAdvice, ensureCycleCovers, importDemo, importPlan, initialState, isDefaultDemoPlan, localDate, makeEntry, mergeActivities, moreSymptoms, periodForDate, roles, sensations, weekStart,
  visibleActivities, workoutLabel, workoutTypes, type Activity, type ActivityFeedback, type ChangeAction, type ChangeReason, type CheckIn, type CoachState, type ImportRow,
  type PlanEntry, type Role, type Sensation, type Symptom, type TrainingNote, type TrainingPeriod, type WorkoutType,
} from './src/training';
import { autoClassifyDates, autoClassifyDay, pendingDates } from './src/autoclassify';

const { accent, border, ink, muted, paper, tint } = brandTheme;
const key = 'run-coach/v1';
const tabs = ['今天', '课表', '记录', '我的'] as const;
type Tab = (typeof tabs)[number];
type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
type EditorSheet =
  | { type: 'checkin' }
  | { type: 'cycle' }
  | { type: 'workout'; date: string; entry?: PlanEntry }
  | { type: 'log'; date: string }
  | { type: 'classify'; activity: Activity; returnToReview?: string };
type Sheet = EditorSheet | { type: 'aiSettings' } | { type: 'planImport' } | { type: 'review'; date: string } | { type: 'schedule'; date: string } | { type: 'garmin' } | { type: 'coach' } | { type: 'history' } | { type: 'periods' } | { type: 'recordImport' } | { type: 'noteEdit'; note?: TrainingNote } | { type: 'profile' } | { type: 'intake' } | { type: 'water' } | { type: 'sync' }
  | { type: 'activityFeedback'; activity: Activity; returnToReview?: string };

const tabIcons: Record<Tab, IconName> = { 今天: 'view-dashboard-outline', 课表: 'calendar-outline', 记录: 'chart-timeline-variant', 我的: 'account-circle-outline' };
const changeActions: ChangeAction[] = ['缩短', '降强度', '换课', '取消', '改期'];
const changeReasons: ChangeReason[] = ['日程冲突', '疲劳', '身体不适', '其他'];

export default function App() {
  const [fontReady, fontError] = useFonts({ JiaowopaoSong: require('./assets/JiaowopaoSong.ttf') });
  return (
    <SafeAreaProvider>
      {fontReady || fontError ? <CoachApp /> : <View style={styles.shell} />}
    </SafeAreaProvider>
  );
}

function Icon({ name, color = accent, size = 20 }: { name: IconName; color?: string; size?: number }) {
  return <MaterialCommunityIcons name={name} color={color} size={size} />;
}

function Action({ label, onPress, secondary = false, icon, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; icon?: IconName; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.action, secondary && styles.actionSecondary, (pressed || disabled) && styles.dim]}>
      {icon && <Icon name={icon} color={secondary ? accent : 'white'} size={18} />}
      <Text style={[styles.actionLabel, secondary && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  );
}

function Options<T extends string>({ values, selected, onPress }: { values: readonly T[]; selected: readonly T[]; onPress: (item: T) => void }) {
  return (
    <View style={styles.options}>
      {values.map((item) => {
        const active = selected.includes(item);
        return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onPress(item)}
          style={[styles.option, active && styles.activeOption]}>
          <Text style={[styles.optionText, active && styles.activeText]}>{item}</Text>
        </Pressable>;
      })}
    </View>
  );
}

function Input({ label, value, onChangeText, placeholder, numeric = false, multiline = false, maxLength }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; numeric?: boolean; multiline?: boolean; maxLength?: number;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder}
        placeholderTextColor={brandTheme.hint} autoCorrect={false} keyboardType={numeric ? 'number-pad' : 'default'}
        multiline={multiline} maxLength={maxLength} style={[styles.input, multiline && styles.multiline]} />
    </View>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function restorePersonalState(loaded: CoachState) {
  const state = { ...loaded, onboarded: loaded.onboarded ?? true, demoMode: false, demoSession: false, demoMetrics: false };
  const affectedDates = state.activities.filter((item) => activitySource(item.id) === '演示').map((item) => item.date);
  return autoClassifyDates(state, [...pendingDates(state), ...affectedDates]).state;
}

function activeReview(state: CoachState, date: string) {
  const review = state.reviews?.[date];
  return !state.demoSession && (review?.signature === 'demo' || review?.signature === 'demo2') ? undefined : review;
}

function CoachApp() {
  const date = localDate();
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const [state, setState] = useState(() => initialState(date));
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const match = /[?&]tab=([^&]+)/.exec(window.location.search);
      const requested = match ? decodeURIComponent(match[1]) : '';
      if ((tabs as readonly string[]).includes(requested)) return requested as Tab;
    }
    return '今天';
  });
  const [week, setWeek] = useState(0);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [notice, setNotice] = useState('');
  // 仅 Web：用 ?sheet=intake / water / sync 直接打开弹窗，方便截图与自测
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const match = /[?&]sheet=(intake|water|sync)/.exec(window.location.search);
    if (!match) return;
    const timer = setTimeout(() => { setSheet({ type: match[1] as 'intake' | 'water' | 'sync' }); }, 1200);
    return () => clearTimeout(timer);
  }, []);
  const [storageError, setStorageError] = useState(false);
  const [details, setDetails] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const syncLock = useRef(false);
  const heroRef = useRef<ComponentRef<typeof View> | null>(null);
  const calorieRef = useRef<ComponentRef<typeof View> | null>(null);
  const planRef = useRef<ComponentRef<typeof View> | null>(null);
  const recordsRef = useRef<ComponentRef<typeof View> | null>(null);
  const mySyncRef = useRef<ComponentRef<typeof View> | null>(null);
  const guideScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const guideScrollY = useRef(0);
  const lastAutoAttempt = useRef(0);

  useEffect(() => {
    let mounted = true;
    const demoFromUrl = Platform.OS === 'web' && typeof window !== 'undefined' && /(?:^|[?&])demo=1/.test(window.location.search);
    AsyncStorage.getItem(key).then((saved) => {
      if (mounted && demoFromUrl) {
        setState(buildDemoState(date));
        return;
      }
      if (mounted && saved) {
        const loaded = JSON.parse(saved) as CoachState;
        setState(restorePersonalState(loaded));
      }
    }).catch(() => { if (mounted) setStorageError(true); }).finally(() => {
      if (mounted) setReady(true);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    // 演示会话只在内存里，绝不覆盖用户真实数据
    if (ready && !storageError && !state.demoSession) AsyncStorage.setItem(key, JSON.stringify(state)).catch(() => setStorageError(true));
  }, [ready, state, storageError]);

  const workouts = state.plan.filter((entry) => entry.date === date && entry.current);
  const active = workouts[0];
  const activitiesInUse = visibleActivities(state);
  const actualToday = activitiesInUse.filter((activity) => activity.date === date);
  const reviewActivities = sheet?.type === 'review' ? activitiesInUse.filter((activity) => activity.date === sheet.date) : [];
  const garmin = state.garmin;
  const health = garmin ? garmin.date === date ? garmin.health : emptyHealth : state.demoMetrics ? demoHealth : emptyHealth;
  const book = state.availability ?? emptySchedule;
  const todaySchedule = scheduleForDay(book, date);
  const chosen = todaySchedule.selected;
  const advice = getAdvice(state, date, health, chosen ? chosen.end - chosen.start : undefined);
  const todayCheckIn = state.checkIns[date];
  const coachContext = {
    date,
    initialAdvice: { title: advice.title, reason: advice.reason },
    plan: workouts.slice(0, 12).map((entry) => entry.current),
    recovery: { source: garmin ? '佳明' : state.demoMetrics ? '演示' : '未同步', ...health },
    checkIn: todayCheckIn ? {
      sensation: todayCheckIn.sensation, symptoms: todayCheckIn.symptoms, customSymptom: todayCheckIn.customSymptom,
      timeMinutes: todayCheckIn.timeEstimated ? undefined : todayCheckIn.minutes,
    } : null,
    availableMinutes: chosen ? chosen.end - chosen.start : null,
    recent: activitiesInUse.filter((item) => item.date >= addDays(date, -3) && item.date <= date)
      .slice(-20).map(({ date, minutes, km, role, averageHr }) => ({ date, minutes, km, role, averageHr })),
  };
  const coaching = state.coaching?.[date];
  const confirmed = coaching?.confirmed?.signature === JSON.stringify(coachContext) ? coaching.confirmed.proposal : undefined;
  const savedReply = todayCheckIn?.moodReply;
  const pending = actualToday.filter((item) => item.role === '待归类').length;
  const displayedWeek = Math.min(week, state.weeks - 1);
  const first = addDays(state.cycleStart, displayedWeek * 7);
  const days = Array.from({ length: 7 }, (_, index) => addDays(first, index));
  const weekActivities = activitiesInUse.filter((item) => item.date >= first && item.date <= days[6]);
  const syncText = state.lastSync ? new Date(state.lastSync).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '尚未同步';
  const garminTime = garmin ? new Date(garmin.syncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';

  const refreshGarmin = useCallback(async (manual: boolean) => {
    if (!ready || !garmin || state.demoSession || sheet?.type === 'garmin' || syncLock.current) return;
    const target = localDate();
    const now = Date.now();
    if (!manual && (now - lastAutoAttempt.current < 30_000 ||
      (garmin.date === target && now - Date.parse(garmin.syncedAt) < 60_000))) return;
    lastAutoAttempt.current = now;
    syncLock.current = true;
    setSyncing(true);
    if (manual) setNotice('');
    try {
      const data = await pullGarmin(target);
      setState((current) => {
        if (current.demoSession || current.garmin !== garmin) return current;
        const synced = applyGarminSync(current, data);
        return autoClassifyDates(synced, data.activities.map((item) => item.date)).state;
      });
      if (manual) setNotice(data.unavailable.length ? '已更新可用数据，缺少' + data.unavailable.join('、') + '。' : '已同步晨间数据和训练记录，并自动归类活动。');
    } catch (error) {
      if (manual) setNotice(errorMessage(error));
    } finally {
      syncLock.current = false;
      setSyncing(false);
    }
  }, [ready, garmin, sheet?.type, state.demoSession]);

  useEffect(() => {
    if (AppState.currentState !== 'background') void refreshGarmin(false);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshGarmin(false);
    });
    return () => subscription.remove();
  }, [refreshGarmin]);

  function startGarminSync() {
    if (state.demoSession) {
      setNotice('当前是演示模式。请先到「我的」退出演示，再同步佳明。');
      return;
    }
    if (garmin) void refreshGarmin(true);
    else open({ type: 'garmin' });
  }

  function saveGarmin(data: GarminSync) {
    lastAutoAttempt.current = Date.now();
    setState((current) => {
      const synced = applyGarminSync(current, data);
      return autoClassifyDates(synced, data.activities.map((item) => item.date)).state;
    });
  }

  const tourSteps: TourStep[] = [
    { tab: '今天', target: heroRef, placement: 'bottom', title: '今天：先看身体再决定强度',
      body: '晨间打卡后这里给出今天怎么练；身体不适或疲劳时会自动降低强度建议。' },
    { tab: '今天', target: calorieRef, placement: 'top', title: '热量与喝水',
      body: '这里算出今天还能吃多少千卡：基础代谢 + 日常活动 + 运动消耗，跑完自动增加。' },
    { tab: '课表', target: planRef, placement: 'bottom', title: '课表：计划 / 实际 / 评估',
      body: '左列计划、中间实际、右边可以生成复盘。状态不好时点「调整」，缩短或降强度都会留记录。' },
    { tab: '记录', target: recordsRef, placement: 'bottom', title: '记录：训练与笔记',
      body: '按月份和训练阶段查看历史训练，每条都标着消耗热量；切到「训练笔记」记录力量、跑技、恢复和比赛。' },
    { tab: '我的', target: mySyncRef, placement: 'top', title: '设备同步与个人信息',
      body: '手机和电脑同一 Wi-Fi 下用 6 位配对码双向合并；这里还能填身高体重，让热量更准。' },
  ];

  async function exitDemo() {
    try {
      const saved = await AsyncStorage.getItem(key);
      if (saved) {
        const loaded = JSON.parse(saved) as CoachState;
        setState(restorePersonalState(loaded));
        setSheet(null);
        setNotice('已退出演示，回到你自己的数据。');
        return;
      }
    } catch { /* 读取失败则回欢迎页 */ }
    setState({ ...initialState(date), onboarded: false, demoSession: false });
    setSheet(null);
  }

  function saveProfile(profile: Profile) {
    setState((current) => ({ ...current, profile }));
    setSheet(null);
    setNotice('个人信息已保存，今日热量预算已更新。');
  }

  function addIntake(entry: IntakeEntry) {
    setState((current) => ({ ...current, intake: [...(current.intake ?? []), entry] }));
  }

  function setFoodFavorites(list: FoodItem[]) {
    setState((current) => ({ ...current, foodFavorites: list }));
  }

  function deleteIntake(id: string) {
    setState((current) => ({ ...current, intake: (current.intake ?? []).filter((item) => item.id !== id) }));
  }

  function addWater(entry: WaterEntry) {
    setState((current) => ({ ...current, water: [...(current.water ?? []), entry] }));
  }

  function deleteWater(id: string) {
    setState((current) => ({ ...current, water: (current.water ?? []).filter((item) => item.id !== id) }));
  }

  function saveNote(note: TrainingNote) {
    setState((current) => {
      const notes = current.notes ?? [];
      const existing = notes.some((item) => item.id === note.id);
      return { ...current, notes: existing ? notes.map((item) => (item.id === note.id ? note : item)) : [...notes, note] };
    });
    setSheet(null);
    setNotice('笔记已保存。');
  }

  function deleteNote(id: string) {
    setState((current) => ({ ...current, notes: (current.notes ?? []).filter((item) => item.id !== id) }));
    setSheet(null);
    setNotice('笔记已删除。');
  }

  function savePeriods(periods: TrainingPeriod[]) {
    setState((current) => ({ ...current, periods }));
    setSheet(null);
    setNotice('训练周期已保存：共 ' + periods.length + ' 个阶段。');
  }

  function recordsContent() {
    return (
      <View ref={recordsRef}>
        <RecordsView state={state} onEditPeriods={() => open({ type: 'periods' })} onImportRecords={() => open({ type: 'recordImport' })}
          onClassify={(activity) => open({ type: 'classify', activity })}
          onReview={(day) => open({ type: 'review', date: day })} />
      </View>
    );
  }
  function saveHistory(history: GarminHistory) {
    const dates = history.activities.map((item) => item.date);
    setState((current) => autoClassifyDates(ensureCycleCovers(mergeActivities(current, history.activities), dates), dates).state);
    setSheet(null);
    const suffix = history.truncated ? '（达到单次上限，可再选更早的日期段继续同步）' : '';
    setNotice('已导入 ' + history.activities.length + ' 条历史活动' + suffix + '，并按心率/配速自动归类。');
  }

  function disconnectGarmin() {
    setState((current) => {
      const next = { ...current, demoMetrics: false };
      delete next.garmin;
      return next;
    });
  }

  function update(transform: (current: CoachState) => CoachState, message: string) {
    try {
      const next = transform(state);
      setState(next);
      setSheet(sheet?.type === 'classify' && sheet.returnToReview ? { type: 'review', date: sheet.returnToReview } : null);
      setNotice(message);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '暂时无法保存，请重试。');
    }
  }

  function open(next: Sheet) {
    if (state.demoSession && (next.type === 'garmin' || next.type === 'history' || next.type === 'sync')) {
      setNotice('请先到「我的」退出演示，再同步真实数据。');
      return;
    }
    setNotice('');
    setSheet(next);
  }

  function closeSheet() {
    setNotice('');
    setSheet(null);
  }

  function saveFeeling(sensation: Sensation) {
    const initialMinutes = active?.current?.minutes ?? defaultCheckIn.minutes;
    setNotice('');
    setState((current) => {
      const previous = current.checkIns[date] ?? { ...defaultCheckIn, minutes: initialMinutes, timeEstimated: true };
      return { ...current, checkIns: { ...current.checkIns, [date]: { ...previous, sensation } } };
    });
  }

  function saveReview(day: string, review: SavedReview) {
    setState((current) => ({ ...current, reviews: { ...current.reviews, [day]: review } }));
  }

  function confirmAdvice() {
    const proposal = {
      title: advice.title,
      training: advice.reason,
      recovery: advice.recovery,
      nutrition: advice.nutrition,
    };
    const signature = JSON.stringify(coachContext);
    setState((current) => {
      const day = current.coaching?.[date] ?? { messages: [] };
      return { ...current, coaching: { ...current.coaching, [date]: { ...day, confirmed: { signature, proposal }, draft: undefined } } };
    });
    if (advice.action && advice.replacement && active?.current) {
      setState((current) => autoClassifyDates(changePlan(current, active.id, advice.action!, advice.changeReason ?? '疲劳', advice.replacement), [date]).state);
      setNotice('已按建议执行：今天改成「' + advice.replacement.type + '」，课表里记录了调整。');
    } else {
      setNotice('已按今日建议执行，训练、恢复和饮食都记下来了。');
    }
  }

  function unconfirmAdvice() {
    setState((current) => {
      const day = current.coaching?.[date];
      if (!day) return current;
      const next = { ...day };
      delete next.confirmed;
      return { ...current, coaching: { ...current.coaching, [date]: next } };
    });
    setNotice('已取消今天的确认，可以重新选择。');
  }

  function restToday() {
    if (!active?.current) { setNotice('今天课表本来就是休息，记得补水和拉伸。'); return; }
    setState((current) => autoClassifyDates(changePlan(current, active.id, '取消', '疲劳'), [date]).state);
    setNotice('今天已改成休息，课表里记录了这次调整（原因：疲劳）。');
  }

  function saveCoaching(day: CoachDay) {
    setState((current) => ({ ...current, coaching: { ...current.coaching, [date]: day } }));
  }

  async function syncReviewDetails(day: string) {
    const ids = activitiesInUse.filter((item) => item.date === day && activitySource(item.id) === '佳明').map((item) => item.id);
    const data = await pullGarminDetails(ids, state.weatherEnabled !== false);
    const details = new Map(data.map((record) => [record.id, record]));
    setState((current) => autoClassifyDay({ ...current, activities: current.activities.map((item) => {
      const record = details.get(item.id);
      return record ? { ...item, detail: record.detail ?? item.detail, fit: record.fit ?? item.fit } : item;
    }) }, day).state);
    return { details: data.filter(({ detail }) => detail).length, parsed: data.filter(({ fit }) => fit).length, requested: ids.length };
  }

  function finishFeedback(target: Extract<Sheet, { type: 'activityFeedback' }>, feedback?: ActivityFeedback, save = false) {
    if (save) setState((current) => autoClassifyDay({
      ...current, activities: current.activities.map((item) => item.id === target.activity.id ? { ...item, feedback } : item),
    }, target.activity.date).state);
    if (target.returnToReview) open({ type: 'review', date: target.returnToReview });
    else {
      closeSheet();
      if (save) setNotice(feedback ? '课后体感已保存。' : '课后体感已清空。');
    }
  }

  function saveSchedule(change: (book: ScheduleBook) => ScheduleBook) {
    setState((current) => ({ ...current, availability: change(current.availability ?? emptySchedule) }));
  }

  function saveImportedPlan(rows: ImportRow[], replaceDemo: boolean) {
    const result = importPlan(state, rows, replaceDemo);
    const firstDate = rows.map((row) => row.date).sort()[0];
    if (firstDate) {
      setWeek(Math.max(0, Math.floor((Date.parse(firstDate) - Date.parse(result.state.cycleStart)) / (86_400_000 * 7))));
    }
    setState(autoClassifyDates(result.state, rows.map((row) => row.date)).state);
    setSheet(null);
    setNotice('已导入 ' + result.added + ' 条训练' + (result.duplicates ? '，跳过 ' + result.duplicates + ' 条重复训练。' : '。'));
  }

  function selectTab(next: Tab) {
    setNotice('');
    setTab(next);
    if (next === '课表') {
      const daysSinceStart = (Date.parse(date) - Date.parse(state.cycleStart)) / 86_400_000;
      setWeek(Math.max(0, Math.min(state.weeks - 1, Math.floor(daysSinceStart / 7))));
    }
  }

  function syncDemo() {
    update((current) => autoClassifyDay(importDemo(current, date), date).state,
      '已同步演示跑步并按心率/配速自动归类，可在课表手动修改。');
  }

  function todayContent() {
    const metricItems: { label: string; value: string; icon: IconName }[] = [
      { label: '睡眠时长', value: health.sleepMinutes === null ? '未同步' : Math.floor(health.sleepMinutes / 60) + ' 小时 ' + health.sleepMinutes % 60 + ' 分', icon: 'moon-waning-crescent' },
      { label: '夜间 HRV', value: health.hrv === null ? '未同步' : health.hrv + ' ms', icon: 'pulse' },
      { label: '静息心率', value: health.restingHr === null ? '未同步' : health.restingHr + ' 次/分', icon: 'heart-outline' },
    ];
    return (
      <>
        <View style={styles.pageHeading}>
          <View style={styles.todayHeading}><View><Text style={styles.date}>{dateLabel(date)}</Text><Text accessibilityRole="header" style={styles.heading}>今天</Text></View>{!wide && <SiyuanFountain compact />}</View>
          <View style={styles.pill}><Icon name={garmin ? 'watch-variant' : state.demoMetrics ? 'flask-outline' : 'sync'} size={15} />
            <Text style={styles.pillText}>{state.demoSession ? '演示数据' : garmin ? '佳明中国区' : '待同步'}</Text></View>
        </View>
        <View style={[styles.pageGrid, wide && styles.pageGridWide]}>
          {/* 第一栏：身体状态 + 今日建议 */}
          <View style={[styles.column, wide && styles.wideColumn]}>
            <Card>
              <Text style={styles.cardTitle}>今早起床感受</Text>
              <Options values={sensations} selected={state.checkIns[date] ? [state.checkIns[date].sensation] : []} onPress={saveFeeling} />
              <Pressable accessibilityRole="button" onPress={() => open({ type: 'checkin' })} style={styles.textButton}>
                <Text style={styles.link}>补充晨间打卡 · 不适、心情和备注</Text><Icon name="chevron-right" size={16} />
              </Pressable>
            </Card>
            <View ref={heroRef} style={styles.hero}>
              <View style={styles.heroTop}><Icon name="run-fast" color={brandTheme.onWashAccent} size={23} />
                <Text style={styles.heroLabel}>{confirmed ? '已确认方案' : '初步建议 · ' + advice.label}</Text></View>
              <Text style={styles.heroTitle}>{confirmed?.title ?? advice.title}</Text>
              <Text style={styles.heroReason}>{confirmed?.training ?? advice.reason}</Text>
              <View style={styles.heroDivider} />
              <Text style={styles.heroPlan}>当前课表  ·  {active?.current ? workoutLabel(active.current) : '休息或未安排'}</Text>
            </View>
            {!confirmed && (
              <View style={styles.actions}>
                <Action label="照此执行" icon="check" onPress={confirmAdvice} />
                <Action label="今天改成休息" secondary onPress={restToday} />
              </View>
            )}
            <View style={styles.actions}>
              <Action label={coaching?.messages.length ? '继续和 AI 教练聊' : '和 AI 教练聊聊'} icon="chat-outline" onPress={() => open({ type: 'coach' })} />
              {active && <Action label="调整课表" secondary onPress={() => open({ type: 'workout', date, entry: active })} />}
              {confirmed && <Action label="取消确认" secondary onPress={unconfirmAdvice} />}
            </View>
            {!confirmed && coaching?.confirmed && <Text style={styles.small}>今天的数据已更新，可继续对话并重新确认方案。</Text>}
            {pending > 0 && <Card><Text style={styles.cardTitle}>{pending} 条活动待归类</Text>
              <View style={styles.actions}>
                <Action label="自动归类" icon="auto-fix" onPress={() => update((current) => autoClassifyDates(current, pendingDates(current)).state, '已按心率/配速自动归类，可在课表手动修改。')} />
                <Action label="打开课表" secondary onPress={() => selectTab('课表')} />
              </View>
            </Card>}
          </View>

          {/* 第二栏：日程 + 晨间数据 + 休息饮食 */}
          <View style={[styles.column, wide && styles.wideColumn]}>
            <Card>
              <Text style={styles.cardTitle}>今日可训练时段</Text>
              <Text style={styles.body}>{chosen ? '已标注 ' + rangeLabel(chosen) + ' · ' + (chosen.end - chosen.start) + ' 分钟'
                : todaySchedule.hasConflict ? '原时段与日程冲突，请重新选择。'
                  : todaySchedule.covered || todaySchedule.supplied.length
                    ? todaySchedule.available.slice(0, 2).map(rangeLabel).join(' · ') || '计算范围内暂无空档。'
                    : '同步日历或手动添加忙碌时段，查看当天空档。'}</Text>
              <Pressable accessibilityRole="button" onPress={() => open({ type: 'schedule', date })} style={styles.textButton}>
                <Text style={styles.link}>日程与训练时间</Text><Icon name="chevron-right" size={16} />
              </Pressable>
            </Card>
            <Card>
              <View style={styles.rowBetween}><Text style={styles.cardTitle}>晨间数据</Text><Text style={styles.small}>
                {garmin ? garmin.date === date ? '今天 ' + garminTime : '今天尚未同步' : state.demoMetrics ? '演示数据' : '尚未同步'}
              </Text></View>
              <View style={styles.metricGrid}>
                {metricItems.map((item) => <View key={item.label} style={styles.metric}>
                  <Icon name={item.icon} size={17} /><Text style={styles.metricValue}>{item.value}</Text><Text style={styles.small}>{item.label}</Text>
                </View>)}
              </View>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: details }} onPress={() => setDetails(!details)} style={styles.textButton}>
                <Text style={styles.link}>{details ? '收起依据' : '查看依据'}</Text><Icon name={details ? 'chevron-up' : 'chevron-down'} size={17} />
              </Pressable>
              <Action label={syncing ? '同步中…' : garmin ? '立即同步佳明' : '连接佳明'} secondary disabled={syncing} onPress={startGarminSync} />
              {details && <Text style={styles.small}>{garmin && garmin.date === date
                ? '建议结合佳明已同步指标、课表、近期训练和晨间反馈。' + (garmin.unavailable.length ? ' 缺少：' + garmin.unavailable.join('、') + '。' : '')
                : !garmin && state.demoMetrics ? '建议结合演示指标、课表、近期训练和晨间反馈。' : '建议依据课表、近期训练和晨间反馈。'}</Text>}
            </Card>
            <Card>
              <View style={styles.tip}><Icon name="power-sleep" /><View style={styles.tipText}><Text style={styles.cardTitle}>休息</Text><Text style={styles.body}>{confirmed?.recovery ?? advice.recovery}</Text></View></View>
              <View style={styles.rule} />
              <View style={styles.tip}><Icon name="food-apple-outline" /><View style={styles.tipText}><Text style={styles.cardTitle}>饮食</Text><Text style={styles.body}>{confirmed?.nutrition ?? advice.nutrition}</Text></View></View>
            </Card>
          </View>

          {/* 第三栏：周报 + AI 回应 + 热量与喝水 */}
          <View style={[styles.column, wide && styles.wideColumn]}>
            <WeeklyCard state={state} date={date} />
            {savedReply && savedReply.mood === todayCheckIn.mood.trim() && savedReply.note === (todayCheckIn.note ?? '').trim() &&
              <Card><Text style={styles.cardTitle}>AI 心情回应</Text><Text style={styles.body}>{savedReply.text}</Text></Card>}
            <View ref={calorieRef}>
              <CalorieCards state={state} date={date}
                onProfile={() => open({ type: 'profile' })} onIntake={() => open({ type: 'intake' })} onWater={() => open({ type: 'water' })} />
            </View>
          </View>
        </View>
      </>
    );
  }

  function activityItem(item: Activity) {
    const parent = activitiesInUse.find((entry) => entry.id === item.parentId);
    return (
      <View key={item.id} style={styles.activity}>
      <Pressable accessibilityRole="button" accessibilityLabel={'归类 ' + item.title} onPress={() => open({ type: 'classify', activity: item })}>
        <View style={styles.rowBetween}><Text style={styles.activityName}>{item.title}</Text><Icon name="chevron-right" size={17} /></View>
        <Text style={styles.small}>{item.time} · {item.minutes} 分钟 · {item.km.toFixed(1)} 公里</Text>
        <Text style={styles.small}>{activitySource(item.id)}</Text>
        {item.averageHr !== undefined && <Text style={styles.small}>平均心率 {item.averageHr} 次/分</Text>}
        <Text style={styles.role}>{item.role}{item.roleSource === 'auto' ? ' · 自动' : ''}{parent ? ' · ' + parent.title : ''}</Text>
        {item.core && <Text style={styles.small}>核心段 {item.core}</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={'课后体感 ' + item.title}
        onPress={() => open({ type: 'activityFeedback', activity: item })}>
        <Text style={styles.link}>{item.feedback?.effort != null ? '体感 RPE ' + item.feedback.effort + '/10' : item.feedback ? '已填体感' : '填写课后体感'}</Text>
      </Pressable>
      </View>
    );
  }

  function planContent() {
    return (
      <View style={styles.column}>
        <View style={styles.pageHeading}>
          <View><Text style={styles.date}>训练周期 · {state.weeks} 周</Text><Text accessibilityRole="header" style={styles.heading}>课表</Text></View>
          <View style={styles.actions}>
            <Action label="设置周期" secondary onPress={() => open({ type: 'cycle' })} />
            <Action label="识别导入" icon="file-import-outline" onPress={() => open({ type: 'planImport' })} />
          </View>
        </View>
        <View ref={planRef}>
        <Card>
          <View style={styles.actions}><Action label={syncing ? '同步中…' : '立即同步佳明'} icon="sync" secondary disabled={syncing} onPress={startGarminSync} /></View>
          <View style={styles.rowBetween}>
            <Action label="上一周" secondary disabled={displayedWeek === 0} onPress={() => setWeek(displayedWeek - 1)} />
            <View style={styles.weekCenter}><Text style={styles.cardTitle}>第 {displayedWeek + 1} 周</Text><Text style={styles.small}>{first.slice(5)} 至 {days[6].slice(5)}</Text></View>
            <Action label="下一周" secondary disabled={displayedWeek + 1 >= state.weeks} onPress={() => setWeek(displayedWeek + 1)} />
          </View>
          <Text style={styles.body}>本周已记录 {weekActivities.length} 条活动 · {weekActivities.reduce((sum, item) => sum + item.km, 0).toFixed(1)} 公里</Text>
          <View style={[styles.splitRow, styles.tableHeader]}>
            <Text style={styles.planLabel}>计划</Text><Text style={styles.planLabel}>实际执行</Text><Text style={styles.planLabel}>训练评估</Text>
          </View>
          {days.map((day) => {
            const plan = state.plan.filter((entry) => entry.date === day);
            const activities = activitiesInUse.filter((item) => item.date === day);
            const input = trainingReviewInput(day, plan, activities);
            const review = activeReview(state, day);
            const eligible = canReviewTraining(input);
            const stale = review && review.signature !== JSON.stringify(input);
            const { planned, compared, deltaMinutes } = trainingComparison(input);
            const minutes = (value: number) => Math.round(value * 10) / 10 + ' 分钟';
            return (
              <View key={day} style={[styles.day, day === date && styles.currentDay]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>{dateLabel(day)}{day === date ? ' · 今天' : ''}{periodForDate(state, day) ? ' · ' + periodForDate(state, day)!.name : ''}</Text>
                  <View style={styles.actions}>
                    <Pressable accessibilityRole="button" accessibilityLabel={'日程 ' + dateLabel(day)} onPress={() => open({ type: 'schedule', date: day })}>
                      <Text style={styles.link}>日程</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={'添加训练 ' + dateLabel(day)} onPress={() => open({ type: 'workout', date: day })}>
                      <Text style={styles.link}>＋ 添加训练</Text>
                    </Pressable>
                  </View>
                </View>
                <View style={styles.splitRow}>
                  <View style={styles.cell}>
                    {plan.length === 0 && <Text style={styles.small}>未安排</Text>}
                    {plan.map((entry) => {
                      const latest = entry.changes.at(-1);
                      return <View key={entry.id} style={styles.planItem}>
                        <Text style={styles.activityName}>{entry.current ? workoutLabel(entry.current) : latest?.action === '改期' ? '已改至 ' + latest.targetDate?.slice(5) : '已取消'}</Text>
                        {entry.current?.detail && <Text style={styles.small}>{entry.current.detail}</Text>}
                        {entry.movedFrom && <Text style={styles.small}>从 {entry.movedFrom.slice(5)} 调入</Text>}
                        {latest && <Text style={styles.small}>原课 {workoutLabel(entry.original)} · {latest.reason}</Text>}
                        {entry.current && <Pressable accessibilityRole="button" accessibilityLabel={'调整 ' + workoutLabel(entry.current)} onPress={() => open({ type: 'workout', date: day, entry })}>
                          <Text style={styles.link}>调整</Text>
                        </Pressable>}
                      </View>;
                    })}
                  </View>
                  <View style={styles.cell}>
                    {activities.length > 0 ? activities.map(activityItem) : <Text style={styles.small}>
                      {state.skipped.includes(day) ? '已标记跳过' : day > date ? '待执行' : plan.some((entry) => entry.current && entry.current.type !== '休息') ? '待同步' : '无活动'}
                    </Text>}
                    {activities.length === 0 && day <= date && plan.some((entry) => entry.current && entry.current.type !== '休息') &&
                      <Pressable accessibilityRole="button" onPress={() => update((current) => ({
                        ...current, skipped: current.skipped.includes(day) ? current.skipped.filter((item) => item !== day) : [...current.skipped, day],
                      }), state.skipped.includes(day) ? '已恢复为待同步。' : '已标记跳过。')}>
                        <Text style={styles.link}>{state.skipped.includes(day) ? '撤销跳过' : '标记跳过'}</Text>
                      </Pressable>}
                    {day <= date && activities.some((item) => item.role === '待归类' && item.roleSource !== 'manual') &&
                      <Pressable accessibilityRole="button" accessibilityLabel={'自动归类 ' + dateLabel(day)}
                        onPress={() => update((current) => autoClassifyDay(current, day).state, '已检查自动归类，待确认的活动可手动调整。')}>
                        <Text style={styles.link}>自动归类</Text>
                      </Pressable>}
                    {day <= date && <Pressable accessibilityRole="button" accessibilityLabel={'补记活动 ' + dateLabel(day)}
                      onPress={() => open({ type: 'log', date: day })}><Text style={styles.link}>＋ 补记活动</Text></Pressable>}
                  </View>
                  <View style={styles.cell}>
                    {eligible && <Text style={styles.small}>
                      {planned === null ? '计划时长未设' : '计划 ' + minutes(planned)} · {compared && input.plan.length === 1 ? '主课及热身冷身 ' + minutes(compared.minutes) : '实际总量 ' + minutes(input.total.minutes)}
                    </Text>}
                    {deltaMinutes !== null && <Text style={styles.small}>{deltaMinutes === 0 ? '与计划一致' :
                      (deltaMinutes > 0 ? '比计划多 ' : '比计划少 ') + minutes(Math.abs(deltaMinutes))}</Text>}
                    {eligible && review && !stale && <Text numberOfLines={3} style={styles.small}>{review.review.summary}</Text>}
                    {eligible && (stale || !review) && <Text style={styles.small}>{stale ? '待重新评估' : '待评估'}</Text>}
                    {activities.length ? <Pressable accessibilityRole="button"
                      accessibilityLabel={(review ? '查看训练评估 ' : eligible ? '评估训练 ' : '查看训练数据 ') + dateLabel(day)}
                      onPress={() => open({ type: 'review', date: day })}>
                      <Text style={styles.link}>{review ? '查看评估' : eligible ? '评估训练' : '查看数据'}</Text>
                    </Pressable> : <Text style={styles.small}>暂无活动</Text>}
                  </View>
                </View>
              </View>
            );
          })}
        </Card>
        </View>
      </View>
    );
  }

  function profileContent() {
    return (
      <View style={styles.column}>
        <View style={styles.pageHeading}><Text accessibilityRole="header" style={styles.heading}>我的</Text></View>
        <Card>
          <View style={styles.tip}><Icon name="watch-variant" size={23} /><View style={styles.tipText}>
            <Text style={styles.cardTitle}>佳明中国区</Text><Text style={styles.body}>{garmin
              ? '已连接。回到 App 时自动检查更新。'
              : '连接后同步睡眠、夜间 HRV、静息心率和训练记录。'}</Text>
          </View></View>
          {garmin && <Text style={styles.small}>最近同步 · {garmin.date} {garminTime}</Text>}
          <View style={styles.actions}>
            <Action label={garmin ? '管理佳明连接' : '连接佳明'} disabled={syncing} onPress={() => open({ type: 'garmin' })} />
              <Action label="同步历史活动" icon="history" secondary onPress={() => open({ type: 'history' })} />
              <Action label="导入训练记录" icon="file-import-outline" secondary onPress={() => open({ type: 'recordImport' })} />
            {garmin && <Action label={syncing ? '同步中…' : '立即同步佳明'} icon="sync" secondary disabled={syncing} onPress={startGarminSync} />}
          </View>
        </Card>
        <Card>
          <View style={styles.tip}><Icon name="account-heart-outline" size={23} /><View style={styles.tipText}>
            <Text style={styles.cardTitle}>个人信息与热量</Text><Text style={styles.body}>{state.profile
              ? state.profile.heightCm + ' 厘米 · ' + state.profile.weightKg + ' 公斤 · 目标' + state.profile.goal
              : '填写身高体重后，可计算基础代谢、每日热量预算和运动消耗。'}</Text>
          </View></View>
          <View style={styles.actions}><Action label={state.profile ? '修改个人信息' : '填写个人信息'} onPress={() => open({ type: 'profile' })} /></View>
        </Card>
        <View ref={mySyncRef}><Card>
          <View style={styles.tip}><Icon name="sync" size={23} /><View style={styles.tipText}>
            <Text style={styles.cardTitle}>设备同步</Text><Text style={styles.body}>手机和电脑连同一个 Wi-Fi，输入 6 位配对码即可双向合并训练记录、打卡、笔记和饮食。</Text>
          </View></View>
          <View style={styles.actions}><Action label="同步手机与电脑" onPress={() => open({ type: 'sync' })} /></View>
        </Card></View>
        <Card>
          <View style={styles.tip}><Icon name="flask-outline" size={23} /><View style={styles.tipText}>
            <Text style={styles.cardTitle}>演示与重置</Text><Text style={styles.body}>{state.demoMode
              ? '当前是比赛演示数据：课表、训练、评估、热量都是示例，不会覆盖你自己的记录。退出演示即可回到真实数据。（2026 Qoder 高校创造力大赛演示版）'
              : '想给同学演示时，可以一键载入示例数据（不会影响你导入前的备份）。'}</Text>
          </View></View>
          <View style={styles.actions}>
            {state.demoSession && <Action label="退出演示（回到我的数据）" onPress={() => void exitDemo()} />}
            <Action label={state.demoMode ? '重新载入演示数据' : '载入演示数据'} secondary onPress={() => setState(buildDemoState(date))} />
            <Action label="查看使用引导" secondary onPress={() => setState((current) => ({ ...current, guideDone: false }))} />
            <Action label="查看欢迎页" secondary onPress={() => setState((current) => ({ ...current, onboarded: false }))} />
          </View>
        </Card>
        <Card>
          <View style={styles.tip}><Icon name="creation-outline" size={23} /><View style={styles.tipText}>
            <Text style={styles.cardTitle}>AI 接口</Text><Text style={styles.body}>配置模型和 API 密钥，用于课表、训练和心情回应。</Text>
          </View></View>
          <View style={styles.actions}><Action label="设置 AI 接口" onPress={() => open({ type: 'aiSettings' })} /></View>
        </Card>
        <Card>
          <View style={styles.tip}><Icon name="weather-partly-cloudy" size={23} /><View style={styles.tipText}>
            <Text style={styles.cardTitle}>环境温湿度估计</Text><Text style={styles.body}>
              {state.weatherEnabled === false
                ? '已关闭：同步活动明细时不会把活动起点发给第三方天气服务。'
                : '开启时，同步明细会把取整到约 1 公里的活动起点和开跑时间发给 Open-Meteo，查询当时的温湿度。'}
            </Text>
          </View></View>
          <View style={styles.actions}>
            <Action label={state.weatherEnabled === false ? '开启天气估计' : '关闭天气估计'} secondary
              onPress={() => update((current) => ({ ...current, weatherEnabled: current.weatherEnabled === false }),
                state.weatherEnabled === false ? '已开启环境温湿度估计。' : '已关闭环境温湿度估计。')} />
          </View>
        </Card>
        {state.demoSession && <Card>
          <View style={styles.tip}><Icon name="watch-variant" size={23} /><View style={styles.tipText}>
            <Text style={styles.cardTitle}>佳明同步演示</Text><Text style={styles.body}>这里用模拟跑步记录体验同步、去重和归类。</Text>
          </View></View>
          <Text style={styles.small}>最近演示同步 · {syncText}</Text>
          <View style={styles.actions}><Action label="同步演示跑步" icon="sync" onPress={syncDemo} />
            <Action label={state.demoMetrics ? '模拟数据缺失' : '恢复演示指标'} secondary onPress={() => update((current) => ({
              ...current, demoMetrics: !current.demoMetrics,
            }), state.demoMetrics ? '已切换到缺失指标场景。' : '已恢复演示指标。')} />
          </View>
        </Card>}
        <Text style={styles.version}>交我跑 {appVersionLabel} · 数据保存在本机</Text>
      </View>
    );
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined' && /[?&]qr=demo/.test(window.location.search)) {
    const demoLink = 'http://10.181.114.174:8093/sync/pair?code=123456';
    return (
      <View style={styles.shell}>
        <StatusBar style="dark" />
        <View style={styles.centerPanel}>
          <Text style={styles.cardTitle}>配对二维码自检</Text>
          <Text style={styles.small}>{demoLink}</Text>
          <QrCode text={demoLink} size={220} />
          <Text style={styles.small}>用手机相机扫一下：应打开「交我跑 · 设备配对」页并显示配对码 123456</Text>
        </View>
      </View>
    );
  }

  if (ready && !state.onboarded) {
    return (
      <View style={styles.shell}>
        <StatusBar style="dark" />
        <WelcomeScreen
          onDemo={() => { setState(buildDemoState(date)); setTab('今天'); }}
          onFresh={() => setState({ ...initialState(date), onboarded: true })}
        />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.shell}>
      <StatusBar style="dark" />
      <View style={styles.top}>
        <View style={styles.topInner}>
          <View style={styles.brand}>
            <Image source={require('./assets/icon.png')} style={styles.mark} accessible={false} />
            <Text style={styles.brandText}>交我跑</Text>
          </View>
          {wide && <Navigation current={tab} onSelect={selectTab} />}
        </View>
      </View>
      <View style={styles.viewport}>
        {width >= 1120 && tab === '今天' ? <SiyuanCampusBackdrop /> : <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={require('./assets/campus-siyuan.png')} accessible={false} resizeMode="cover"
            style={[styles.campusPrint, !wide && styles.campusPrintNarrow]} />
        </View>}
        <ScrollView key={tab} ref={guideScrollRef} style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled"
          onScroll={(event) => { guideScrollY.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={16}>
          <View style={[styles.content, width >= 1120 && tab === '今天' && styles.contentWithArtwork]}>
            {storageError && <Text accessibilityRole="alert" style={styles.notice}>本地存储不可用，本次修改可能无法保留。</Text>}
            {notice !== '' && !sheet && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
            {ready ? tab === '今天' ? todayContent() : tab === '课表' ? planContent() : tab === '记录' ? recordsContent() : profileContent() : <Text style={styles.body}>正在加载课表…</Text>}
          </View>
        </ScrollView>
      </View>
      {!wide && <View style={styles.bottom}><Navigation current={tab} onSelect={selectTab} mobile /></View>}
      {ready && state.onboarded && !state.guideDone && !(Platform.OS === 'web' && typeof window !== 'undefined' && /[?&]guide=0/.test(window.location.search)) && (
        <GuidedTour
          steps={tourSteps}
          initialIndex={Platform.OS === 'web' && typeof window !== 'undefined'
            ? Math.max(0, Math.min(tourSteps.length - 1, (Number((/[?&]tour=(\d+)/.exec(window.location.search) ?? [])[1]) || 0) - 1))
            : 0}
          onEnterStep={(stepIndex) => setTab(tourSteps[stepIndex].tab)}
          onEnsureVisible={(windowY) => {
            const target = Math.max(0, guideScrollY.current + windowY - 170);
            guideScrollRef.current?.scrollTo({ y: target, animated: true });
          }}
          onDone={() => setState((current) => ({ ...current, guideDone: true }))}
        />
      )}
      {sheet?.type === 'aiSettings' && <AiSettings onClose={closeSheet} />}
      {sheet?.type === 'coach' && <CoachDialog day={coaching} context={coachContext} onSave={saveCoaching} onClose={closeSheet} />}
      {sheet?.type === 'garmin' && <GarminSetup date={date} latest={garmin} onSync={saveGarmin} onDisconnect={disconnectGarmin} onClose={closeSheet} />}
      {sheet?.type === 'history' && <HistorySync today={date} onDone={saveHistory} onClose={closeSheet} />}
      {sheet?.type === 'periods' && <PeriodEditor periods={state.periods ?? []} today={date} onSave={savePeriods} onClose={closeSheet} />}
      {sheet?.type === 'sync' && <SyncDialog role={Platform.OS === 'web' ? 'desktop' : 'mobile'} state={state}
        onMerged={(merged, message) => { setState(() => merged); setSheet(null); setNotice(message); }}
        onClose={closeSheet} />}
      {sheet?.type === 'profile' && <ProfileEditor profile={state.profile} onSave={saveProfile} onClose={closeSheet} />}
      {sheet?.type === 'intake' && <IntakeDialog entries={state.intake ?? []} favorites={state.foodFavorites} onAdd={addIntake} onDelete={deleteIntake} onFavoritesChange={setFoodFavorites} onClose={closeSheet} />}
      {sheet?.type === 'water' && <WaterDialog entries={state.water ?? []} goal={waterGoalMl(state.profile)}
        onAdd={addWater} onDelete={deleteWater} onClose={closeSheet} />}
      {sheet?.type === 'noteEdit' && <NoteEditor note={sheet.note} today={date}
        onSave={(note) => saveNote(note)} onDelete={(id) => deleteNote(id)} onClose={closeSheet} />}
      {sheet?.type === 'recordImport' && <RecordImport state={state} onClose={closeSheet} onDone={(result) => {
        setState(() => result.state);
        setSheet(null);
        setNotice('已导入 ' + result.added + ' 条活动' + (result.plansAdded ? '、' + result.plansAdded + ' 条计划' : '') + (result.notesAdded ? '、' + result.notesAdded + ' 条笔记' : '') + (result.duplicates ? '，跳过 ' + result.duplicates + ' 条重复' : '') + (result.errors.length ? '，' + result.errors.length + ' 行有问题' : '') + '。');
      }} />}
      {sheet?.type === 'planImport' && <PlanImport startDate={weekStart(state.cycleStart)}
        existingPlan={state.plan.filter((entry) => entry.current)} hasDemo={state.plan.some(isDefaultDemoPlan)}
        onClose={closeSheet} onImport={saveImportedPlan} />}
      {sheet?.type === 'review' && <TrainingReviewDialog input={trainingReviewInput(sheet.date, state.plan, reviewActivities)}
        activities={reviewActivities} onFeedback={(activity) => open({ type: 'activityFeedback', activity, returnToReview: sheet.date })}
        onClassify={(activity) => open({ type: 'classify', activity, returnToReview: sheet.date })}
        saved={activeReview(state, sheet.date)} onSave={(review) => saveReview(sheet.date, review)} onClose={closeSheet}
        onLoadDetails={!state.demoSession && reviewActivities.some((item) => activitySource(item.id) === '佳明') ? () => syncReviewDetails(sheet.date) : undefined} />}
      {sheet?.type === 'activityFeedback' && <ActivityFeedbackDialog activity={sheet.activity}
        onClose={() => finishFeedback(sheet)} onSave={(feedback) => finishFeedback(sheet, feedback, true)} />}
      {sheet?.type === 'schedule' && <ScheduleEditor initialDay={sheet.date} book={book} onUpdate={saveSchedule} onClose={closeSheet} />}
      {sheet && sheet.type !== 'aiSettings' && sheet.type !== 'planImport' && sheet.type !== 'review' && sheet.type !== 'schedule' && sheet.type !== 'garmin' && sheet.type !== 'coach' && sheet.type !== 'activityFeedback' && sheet.type !== 'history' && sheet.type !== 'periods' && sheet.type !== 'recordImport' && sheet.type !== 'noteEdit' && sheet.type !== 'profile' && sheet.type !== 'intake' && sheet.type !== 'water' && sheet.type !== 'sync' &&
        <Editor sheet={sheet} state={state} date={date} notice={notice} onSave={update}
          onClose={() => { if (sheet.type === 'classify' && sheet.returnToReview) open({ type: 'review', date: sheet.returnToReview }); else closeSheet(); }} />}
    </SafeAreaView>
  );
}

function Navigation({ current, onSelect, mobile = false }: { current: Tab; onSelect: (tab: Tab) => void; mobile?: boolean }) {
  return (
    <View accessibilityRole="tablist" style={[styles.nav, mobile && styles.mobileNav]}>
      {tabs.map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={tab} accessibilityState={{ selected: current === tab }}
        onPress={() => onSelect(tab)} style={[styles.navItem, mobile && styles.navMobileItem, current === tab && styles.navActive]}>
        <Icon name={tabIcons[tab]} size={19} color={current === tab ? accent : muted} />
        <Text style={[styles.navLabel, current === tab && styles.activeText]}>{tab}</Text>
      </Pressable>)}
    </View>
  );
}

function Editor({ sheet, state, date, notice, onSave, onClose }: {
  sheet: EditorSheet; state: CoachState; date: string; notice: string;
  onSave: (transform: (current: CoachState) => CoachState, message: string) => void; onClose: () => void;
}) {
  const entry = sheet.type === 'workout' ? sheet.entry : undefined;
  const [form, setForm] = useState<CheckIn>(state.checkIns[date] ?? defaultCheckIn);
  const [expandedSymptoms, setExpandedSymptoms] = useState(form.symptoms.some((symptom) => moreSymptoms.some((item) => item === symptom)));
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [minutes, setMinutes] = useState(String(entry?.current?.minutes ?? (sheet.type === 'checkin' ? form.minutes : 40)));
  const [type, setType] = useState<WorkoutType>(entry?.current?.type ?? '轻松跑');
  const [detail, setDetail] = useState(entry?.current?.detail ?? '');
  const [activityName, setActivityName] = useState('');
  const [distance, setDistance] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [action, setAction] = useState<ChangeAction>('换课');
  const [notation, setNotation] = useState('');
  const [notationHint, setNotationHint] = useState('');
  const [reason, setReason] = useState<ChangeReason>('日程冲突');
  const [target, setTarget] = useState(sheet.type === 'workout' ? addDays(sheet.date, 1) : state.cycleStart);
  const [weeks, setWeeks] = useState(String(state.weeks));
  const [activityRole, setActivityRole] = useState<Role>(sheet.type === 'classify' ? sheet.activity.role : '待归类');
  const [parentId, setParentId] = useState(sheet.type === 'classify' ? sheet.activity.parentId ?? '' : '');
  const [error, setError] = useState('');
  const title = sheet.type === 'checkin' ? '晨间打卡' : sheet.type === 'cycle' ? '训练周期' : sheet.type === 'classify' ? '确认活动归属' :
    sheet.type === 'log' ? '补记活动' : entry ? '调整训练' : '添加训练';

  function applyNotationText(text: string) {
    setNotation(text);
    const parsed = parseNotationBlock(text);
    if (!parsed) {
      setNotationHint(text.trim() ? '没认出来，可参考：10km easy @5′30″ / 3×2km LT2 @4′25″ w/1km jog' : '');
      return;
    }
    const label = formatNotation(parsed);
    const minutesFromPace = parsed.paceSecPerKm && parsed.distanceKm ? Math.round(parsed.distanceKm * parsed.paceSecPerKm / 60) : undefined;
    const repKm = parsed.intervals ? (parsed.intervals.distanceKm ?? (parsed.intervals.meters ?? 0) / 1000) * parsed.intervals.reps : undefined;
    const minutesFromIntervals = repKm && parsed.paceSecPerKm ? Math.round(repKm * parsed.paceSecPerKm / 60) : undefined;
    const total = parsed.totalKm ?? parsed.distanceKm;
    if (!activityName.trim()) setActivityName(workoutTypeOf(parsed));
    if (total) setDistance(String(total));
    const minutesValue = parsed.minutes ?? minutesFromPace ?? minutesFromIntervals;
    if (minutesValue) setMinutes(String(Math.round(minutesValue)));
    setDetail(label);
    setNotationHint('已识别：' + label);
  }

  function changeSymptom(item: Symptom) {
    const selected = item === '无不适' ? [] : form.symptoms.includes(item)
      ? form.symptoms.filter((value) => value !== item && value !== '无不适')
      : [...form.symptoms.filter((value) => value !== '无不适'), item];
    setForm({ ...form, symptoms: selected.length ? selected : ['无不适'], customSymptom: item === '无不适' ? '' : form.customSymptom });
  }

  async function generateReply() {
    const mood = form.mood.trim();
    const note = (form.note ?? '').trim();
    setReplyBusy(true);
    setReplyError('');
    try {
      const text = await requestMoodReply(mood, note);
      setForm((current) => ({ ...current, moodReply: { text, mood, note } }));
    } catch (error) { setReplyError(errorMessage(error)); }
    finally { setReplyBusy(false); }
  }

  function submit() {
    setError('');
    const amount = Number(minutes);
    if (sheet.type === 'checkin') {
      if (!minutes.trim() || !Number.isInteger(amount) || amount < 0 || amount > 1440) return setError('请输入 0 至 1440 的整数分钟。');
      onSave((current) => ({ ...current, checkIns: { ...current.checkIns, [date]: { ...form, minutes: amount, timeEstimated: false } } }), '打卡已保存，今天的建议已更新。');
    } else if (sheet.type === 'cycle') {
      const count = Number(weeks);
      if (!dateIsValid(target) || !Number.isInteger(count) || count < 1 || count > 52) return setError('请输入有效日期及 1 至 52 周。');
      onSave((current) => ({ ...current, cycleStart: target, weeks: count }), '周期已更新，原有训练记录已保留。');
    } else if (sheet.type === 'classify') {
      const activityId = sheet.activity.id;
      onSave((current) => classifyActivity(current, activityId, activityRole, parentId), '活动归属已保存。');
    } else if (sheet.type === 'log') {
      const logDay = sheet.date;
      const km = Number(distance);
      const averageHr = heartRate.trim() ? Number(heartRate) : undefined;
      if (!activityName.trim() || !Number.isInteger(amount) || amount <= 0 || amount > 1440 || !Number.isFinite(km) || km < 0) {
        return setError('请填写活动名称、有效时长和非负里程。');
      }
      if (averageHr !== undefined && (!Number.isInteger(averageHr) || averageHr <= 0 || averageHr > 300)) {
        return setError('请填写有效的平均心率（次/分）。');
      }
      const activity: Activity = {
        id: 'manual-' + Date.now(), date: sheet.date, time: '手动补记', title: activityName.trim(),
        minutes: amount, km, averageHr, role: '待归类', core: detail.trim() || undefined,
        detail: notation.trim() ? { notation: formatNotation(parseNotationBlock(notation) ?? { kind: 'distance', intensity: 'easy' }) } : undefined,
      };
      onSave((current) => autoClassifyDay({
        ...current, activities: [...current.activities, activity], skipped: current.skipped.filter((day) => day !== logDay),
      }, logDay).state, '活动已补记，并按心率/配速自动归类。');
    } else {
      const day = sheet.date;
      const replace = !entry || !['取消', '改期'].includes(action);
      const targetType = action === '缩短' && entry?.current ? entry.current.type : type;
      if (replace && targetType !== '休息' && (!Number.isInteger(amount) || amount < 0 || amount > 1440 || (!amount && !detail.trim()))) {
        return setError('请填写训练时长或具体训练内容。');
      }
      if (entry?.current && action === '缩短' && (!amount || amount >= entry.current.minutes)) return setError('请输入比原课更短的训练时长。');
      const workout = { type: targetType, minutes: targetType === '休息' ? 0 : amount, detail: detail.trim() || undefined };
      onSave((current) => {
        if (entry) return autoClassifyDates(changePlan(current, entry.id, action, reason, replace ? workout : undefined,
          action === '改期' ? target : undefined), action === '改期' ? [day, target] : [day]).state;
        if (!cycleContains(current, day)) throw new Error('日期不在当前周期内，请先调整周期。');
        return autoClassifyDay({ ...current, plan: [...current.plan, makeEntry(day, workout)] }, day).state;
      }, entry ? '调整已保存。' : '训练已加入课表。');
    }
  }

  const needsParent = activityRole === '热身' || activityRole === '冷身';
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modal}>
          <View style={styles.rowBetween}>
            <Text accessibilityRole="header" style={styles.modalHeading}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭" onPress={onClose} hitSlop={10}><Icon name="close" size={24} /></Pressable>
          </View>
          <ScrollView style={styles.editorScroll} contentContainerStyle={styles.editorFields} keyboardShouldPersistTaps="handled">
            {sheet.type === 'checkin' && <>
              <Text style={styles.label}>起床体感</Text>
              <Options values={sensations} selected={[form.sensation]} onPress={(item) => setForm({ ...form, sensation: item })} />
              <Text style={styles.label}>有没有不适</Text>
              <Options< Symptom > values={expandedSymptoms ? [...commonSymptoms, ...moreSymptoms] : commonSymptoms}
                selected={form.customSymptom?.trim() ? form.symptoms.filter((item) => item !== '无不适') : form.symptoms}
                onPress={changeSymptom} />
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: expandedSymptoms }} onPress={() => setExpandedSymptoms(!expandedSymptoms)}>
                <Text style={styles.link}>{expandedSymptoms ? '收起其他选项' : '更多不适选项'}</Text>
              </Pressable>
              <Input label="其他不适（选填）" value={form.customSymptom ?? ''} maxLength={120}
                onChangeText={(customSymptom) => setForm({ ...form, customSymptom })} placeholder="例如右小腿跑起来痛" />
              <Input label="今天能训练多久（分钟）" value={minutes} onChangeText={setMinutes} numeric />
              <Input label="工作安排（选填）" value={form.schedule} onChangeText={(schedule) => setForm({ ...form, schedule })} placeholder="例如加班、出差" />
              <Input label="心情（选填）" value={form.mood} onChangeText={(mood) => setForm({ ...form, mood })} placeholder="例如有点烦躁" maxLength={80} />
              <Input label="备注（选填）" value={form.note ?? ''} onChangeText={(note) => setForm({ ...form, note })}
                placeholder="今天有什么想记下来？" maxLength={600} multiline />
              <Action label={replyBusy ? '正在生成回应…' : '生成心情回应'} onPress={generateReply} secondary
                disabled={replyBusy || (!form.mood.trim() && !form.note?.trim())} />
              <Text style={styles.small}>点生成会把这两项发送给已配置的 AI 服务。</Text>
              {form.moodReply && form.moodReply.mood === form.mood.trim() && form.moodReply.note === (form.note ?? '').trim() &&
                <Text style={styles.notice}>{form.moodReply.text}</Text>}
              {replyError !== '' && <Text accessibilityRole="alert" style={styles.notice}>{replyError}</Text>}
            </>}
            {sheet.type === 'cycle' && <>
              <Text style={styles.body}>设置想查看的训练周期，已安排的课和历史记录会保留。</Text>
              <Input label="开始日期" placeholder="YYYY-MM-DD" value={target} onChangeText={setTarget} />
              <Input label="周期周数" value={weeks} onChangeText={setWeeks} numeric />
            </>}
            {sheet.type === 'workout' && <>
              <Text style={styles.body}>{dateLabel(sheet.date)}{entry?.current ? ' · 当前 ' + workoutLabel(entry.current) : ''}</Text>
              {entry && <>
                <Text style={styles.label}>调整动作</Text>
                <Options values={changeActions} selected={[action]} onPress={(item) => {
                  setAction(item);
                  if (item === '降强度') setType('轻松跑');
                  if (item === '降强度' || item === '缩短') setDetail('');
                }} />
                <Text style={styles.label}>调整原因</Text>
                <Options values={changeReasons} selected={[reason]} onPress={setReason} />
              </>}
              {(!entry || action === '换课' || action === '降强度') && <>
                <Text style={styles.label}>训练类型</Text>
                <Options<WorkoutType> values={action === '降强度' && entry ? ['轻松跑', '休息'] : workoutTypes} selected={[type]} onPress={setType} />
              </>}
              {(!entry || !['取消', '改期'].includes(action)) && (type !== '休息' || action === '缩短') && <>
                <Input label="训练分钟数" value={minutes} onChangeText={setMinutes} numeric />
                <Input label="训练内容（选填）" value={detail} onChangeText={setDetail} placeholder="例如 6 × 800 米" />
              </>}
              {entry && action === '改期' && <Input label="新日期" placeholder="YYYY-MM-DD" value={target} onChangeText={setTarget} />}
            </>}
            {sheet.type === 'log' && <>
              <Text style={styles.body}>{dateLabel(sheet.date)}</Text>
              <Input label="训练记录简写（可粘贴，自动填下面各项）" value={notation} onChangeText={applyNotationText}
        placeholder="例如 3×2km LT2 @4′25″ w/1km jog" />
      {notationHint !== '' && <Text style={styles.small}>{notationHint}</Text>}
      <Input label="活动名称" value={activityName} onChangeText={setActivityName} placeholder="例如 轻松跑" />
              <Input label="训练分钟数" value={minutes} onChangeText={setMinutes} numeric />
              <Input label="里程（公里，选填）" value={distance} onChangeText={setDistance} placeholder="例如 7.2" />
              <Input label="平均心率（次/分，选填）" value={heartRate} onChangeText={setHeartRate} numeric />
              <Input label="核心训练段（选填）" value={detail} onChangeText={setDetail} placeholder="例如 5 × 800 米" />
            </>}
            {sheet.type === 'classify' && <>
              <Text style={styles.body}>{sheet.activity.title} · {sheet.activity.minutes} 分钟 · {sheet.activity.km.toFixed(1)} 公里</Text>
              <Options values={roles} selected={[activityRole]} onPress={setActivityRole} />
              {needsParent && <><Text style={styles.label}>属于哪节训练</Text>
                {visibleActivities(state).filter((item) => item.date === sheet.activity.date && item.id !== sheet.activity.id && ['主课', '次课'].includes(item.role))
                  .map((item) => <Pressable accessibilityRole="button" accessibilityState={{ selected: parentId === item.id }} key={item.id}
                    style={[styles.option, parentId === item.id && styles.activeOption]} onPress={() => setParentId(item.id)}>
                    <Text style={styles.optionText}>{item.role} · {item.title}</Text>
                  </Pressable>)}
                {!visibleActivities(state).some((item) => item.date === sheet.activity.date && item.id !== sheet.activity.id && ['主课', '次课'].includes(item.role)) &&
                  <Text style={styles.small}>请先把其中一条活动标记为主课或次课。</Text>}
              </>}
            </>}
            {(error || notice) !== '' && <Text accessibilityRole="alert" style={styles.notice}>{error || notice}</Text>}
          </ScrollView>
          <Action label={sheet.type === 'checkin' ? '保存并更新建议' : '确认保存'} disabled={replyBusy} onPress={submit} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: paper },
  top: { backgroundColor: '#FFFCF7', borderBottomWidth: 1, borderColor: border },
  topInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 11, gap: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  mark: { width: 36, height: 36, borderRadius: 10 },
  brandText: { fontFamily: displayFont, fontSize: 20, color: ink, letterSpacing: 1.2 },
  viewport: { flex: 1, overflow: 'hidden' },
  campusPrint: { position: 'absolute', right: 0, top: 0, width: '100%', height: '100%', opacity: 0.5 },
  campusPrintNarrow: { width: '185%', left: '-42%', opacity: 0.32 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  todayHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  version: { textAlign: 'center', color: brandTheme.hint, fontSize: 12, marginTop: 6, marginBottom: 4 },
  content: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 22, gap: 12 },
  contentWithArtwork: { paddingLeft: 130, paddingRight: 40 },
  pageHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', minHeight: 74, gap: 8 },
  date: { color: accent, fontSize: 13, fontWeight: '700', marginBottom: 3 },
  heading: { fontFamily: displayFont, color: ink, fontSize: 36, letterSpacing: 1.5 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: tint, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7 },
  pillText: { fontSize: 12, fontWeight: '700', color: accent },
  pageGrid: { gap: 10 },
  pageGridWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  column: { gap: 10, minWidth: 0 },
  mainColumn: { flex: 1.15 },
  sideColumn: { flex: 1 },
  wideColumn: { flex: 1, minWidth: 0 },
  hero: { backgroundColor: brandTheme.wash, borderRadius: 15, padding: 19, gap: 8 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroLabel: { color: brandTheme.onWashAccent, fontSize: 13, fontWeight: '700' },
  heroTitle: { fontFamily: displayFont, color: '#FFFCF7', fontSize: 27, lineHeight: 36 },
  heroReason: { color: brandTheme.onWash, fontSize: 15, lineHeight: 23 },
  heroDivider: { height: 1, backgroundColor: brandTheme.washDivider, marginVertical: 3 },
  heroPlan: { color: brandTheme.onWash, fontSize: 13, fontWeight: '600', lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 43, borderRadius: 10, backgroundColor: accent, minWidth: 72, paddingHorizontal: 13, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionSecondary: { borderColor: brandTheme.controlBorder, borderWidth: 1, backgroundColor: '#fff' },
  actionLabel: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryLabel: { color: accent },
  dim: { opacity: 0.48 },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: border, backgroundColor: 'rgba(255,252,247,0.95)', gap: 9 },
  cardTitle: { fontFamily: displayFont, color: ink, fontSize: 17 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  metricGrid: { flexDirection: 'row', gap: 6 },
  metric: { flex: 1, paddingVertical: 10, paddingHorizontal: 7, gap: 4, backgroundColor: brandTheme.soft, borderRadius: 10 },
  metricValue: { color: ink, fontWeight: '800', fontSize: 15 },
  small: { color: muted, fontSize: 12, lineHeight: 18 },
  body: { color: muted, fontSize: 14, lineHeight: 21 },
  label: { color: ink, fontSize: 14, fontWeight: '700' },
  textButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
  link: { color: accent, fontWeight: '700', fontSize: 13, paddingVertical: 3 },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  tipText: { flex: 1, gap: 3 },
  rule: { height: 1, backgroundColor: border },
  nav: { flexDirection: 'row', gap: 5 },
  mobileNav: { justifyContent: 'space-between', paddingHorizontal: 15 },
  navItem: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, paddingHorizontal: 15, borderRadius: 10, minHeight: 44 },
  navMobileItem: { flex: 1 },
  navActive: { backgroundColor: tint },
  navLabel: { color: muted, fontSize: 14, fontWeight: '700' },
  bottom: { backgroundColor: '#FFFCF7', borderTopWidth: 1, borderColor: border, paddingVertical: 6 },
  weekCenter: { alignItems: 'center' },
  splitRow: { flexDirection: 'row', gap: 8 },
  tableHeader: { paddingVertical: 9, borderTopWidth: 1, borderColor: border },
  planLabel: { flex: 1, color: muted, fontSize: 13, fontWeight: '700' },
  cell: { flex: 1, minWidth: 0, gap: 6 },
  day: { borderTopWidth: 1, borderColor: border, paddingTop: 10, gap: 8 },
  currentDay: { borderColor: brandTheme.selectedBorder },
  planItem: { gap: 3, paddingBottom: 6 },
  activity: { padding: 7, gap: 2, backgroundColor: brandTheme.soft, borderRadius: 8 },
  activityName: { color: ink, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  role: { color: accent, fontSize: 12, fontWeight: '700' },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: brandTheme.scrim, padding: 14 },
  modal: { width: '100%', maxWidth: 520, maxHeight: '90%', borderRadius: 17, backgroundColor: '#fff', padding: 16, gap: 11 },
  modalHeading: { fontFamily: displayFont, color: ink, fontSize: 23 },
  editorScroll: { flexShrink: 1, flexGrow: 0 },
  editorFields: { gap: 9, paddingBottom: 3 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: { borderColor: border, borderWidth: 1, backgroundColor: '#fff', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 9 },
  activeOption: { backgroundColor: tint, borderColor: brandTheme.selectedBorder },
  optionText: { color: ink, fontSize: 14 },
  activeText: { color: accent, fontWeight: '800' },
  field: { gap: 4 },
  input: { borderColor: border, borderWidth: 1, borderRadius: 8, minHeight: 41, paddingHorizontal: 9, paddingVertical: 7, color: ink, fontSize: 16 },
  multiline: { minHeight: 74, textAlignVertical: 'top' },
  centerPanel: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  notice: { backgroundColor: tint, color: ink, borderRadius: 8, padding: 10, fontSize: 13, lineHeight: 19 },
});
