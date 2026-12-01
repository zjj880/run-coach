import { StyleSheet, Text, View } from 'react-native';
import { brandTheme } from './brandTheme';
import { weekStart, type CoachState } from './training';
import { recentWeeks, weekSummary } from './weekly';

const chartHeight = 56;

/**
 * 「本周训练」卡片：计划/实际分钟、完成率进度条、里程，以及最近 6 周里程柱状图。
 * 纯 View 绘制，不依赖图表库；样式与 CalorieCards 的 card 保持一致。
 */
export function WeeklyCard({ state, date }: { state: CoachState; date: string }) {
  const summary = weekSummary(state, date);
  const trend = recentWeeks(state, date, 6);
  const currentStart = weekStart(date);
  const maxKm = Math.max(...trend.map((point) => point.km), 0);
  const progress = Math.min(1, summary.completionRate);
  const done = summary.completionRate >= 1;
  const percent = Math.round(summary.completionRate * 100);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>本周训练</Text>
      <Text style={styles.line}>本周计划 {Math.round(summary.plannedMinutes)} 分钟 · 实际 {Math.round(summary.actualMinutes)} 分钟</Text>
      <View style={styles.rateRow}>
        <Text style={styles.line}>完成率 {percent}%</Text>
        <Text style={styles.tiny}>{summary.doneDays} / {summary.plannedDays} 天</Text>
      </View>
      <View style={styles.track}><View style={[styles.fill, { width: Math.round(progress * 100) + '%' }, done && styles.fillDone]} /></View>
      <Text style={styles.line}>里程 {summary.km} 公里</Text>
      <View style={styles.chart}>
        {trend.map((point) => {
          const current = point.weekStart === currentStart;
          const height = maxKm > 0 ? Math.max(2, Math.round((point.km / maxKm) * chartHeight)) : 2;
          const weekLabel = point.weekStart.slice(5).replace('-', '/');
          return (
            <View key={point.weekStart} style={styles.barColumn}>
              <Text style={[styles.barValue, current && styles.chartCurrent]}>{point.km}</Text>
              <View accessibilityLabel={weekLabel + ' 当周 ' + point.km + ' 公里'}
                style={[styles.bar, { height }, current ? styles.barCurrent : styles.barPast]} />
              <Text style={[styles.barLabel, current && styles.chartCurrent]}>{weekLabel}</Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.tiny}>近 6 周里程（公里），最后一周为本周</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: 'white', borderWidth: 1, borderColor: brandTheme.border, borderRadius: 14, padding: 13, gap: 5 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: brandTheme.ink },
  line: { fontSize: 13, lineHeight: 19, color: brandTheme.ink },
  tiny: { fontSize: 11, color: brandTheme.hint, lineHeight: 16 },
  rateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: brandTheme.soft, overflow: 'hidden', marginTop: 2 },
  fill: { height: 8, backgroundColor: brandTheme.accent },
  fillDone: { backgroundColor: '#3E8E7E' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: chartHeight + 36, marginTop: 6 },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '100%', maxWidth: 26, borderRadius: 4 },
  barCurrent: { backgroundColor: brandTheme.accent },
  barPast: { backgroundColor: brandTheme.border },
  barLabel: { fontSize: 10, color: brandTheme.hint, lineHeight: 14 },
  barValue: { fontSize: 11, lineHeight: 14, color: brandTheme.ink, fontWeight: '700', fontVariant: ['tabular-nums'] },
  chartCurrent: { color: brandTheme.accent, fontWeight: '800' },
});
