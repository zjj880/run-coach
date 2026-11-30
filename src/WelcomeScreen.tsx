import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { brandTheme, displayFont } from './brandTheme';
import { appVersionLabel } from './version';

const features: { icon: string; title: string; text: string }[] = [
  { icon: 'calendar-check-outline', title: '动态课表', text: '按训练周期排课，临时疲劳可缩短、降强度，改课有记录' },
  { icon: 'watch-variant', title: '佳明同步', text: '睡眠 / HRV / 静息心率与训练记录一键同步，自动归类主次课' },
  { icon: 'chart-timeline-variant', title: '训练评估', text: '计划 vs 实际、配速心率、FIT 逐圈曲线，并给出下一步建议' },
  { icon: 'food-apple-outline', title: '热量与喝水', text: '按 BMR + 活动 + 运动消耗算出「今天还能吃多少」' },
  { icon: 'sync', title: '手机 ⇄ 电脑', text: '局域网配对码双向合并，训练数据不再各存一份' },
  { icon: 'account-heart-outline', title: '个人化', text: '身高体重体脂、目标减脂/增肌，按你的身体数据计算' },
];

export function WelcomeScreen({ onDemo, onFresh }: { onDemo: () => void; onFresh: () => void }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.brandRow}>
        <View style={styles.mark}><MaterialCommunityIcons name="run-fast" size={30} color="#fff" /></View>
        <Text style={styles.brand}>交我跑</Text>
      </View>
      <Text style={styles.title}>跑步，交给我来陪</Text>
      <Text style={styles.subtitle}>给校园跑团做的训练助手：课表、佳明数据、训练复盘、热量与喝水，一个 App 管完。</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>比赛演示版</Text>
        <Text style={styles.cardText}>点「一键体验」会载入一套完整的示例数据（4 周课表、18 次训练、训练评估、热量与喝水记录），不需要佳明账号、不需要 AI 密钥，所有页面都能点开看。</Text>
        <Text style={styles.cardHint}>演示数据只在本机，随时可在「我的 → 演示与重置」清空。</Text>
      </View>

      <View style={styles.grid}>
        {features.map((feature) => <View key={feature.title} style={styles.feature}>
          <MaterialCommunityIcons name={feature.icon as never} size={22} color={brandTheme.accent} />
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>{feature.title}</Text>
            <Text style={styles.featureBody}>{feature.text}</Text>
          </View>
        </View>)}
      </View>

      <Pressable accessibilityRole="button" onPress={onDemo} style={styles.primary}>
        <MaterialCommunityIcons name="play-circle-outline" size={22} color="#fff" />
        <Text style={styles.primaryText}>一键体验（演示数据）</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onFresh} style={styles.secondary}>
        <Text style={styles.secondaryText}>从零开始，连接我自己的佳明</Text>
      </Pressable>
      <Text style={styles.footer}>交我跑 {appVersionLabel} · 数据保存在本机 · 不收集个人信息</Text>
      <Text style={styles.contest}>2026 Qoder 高校创造力大赛 · LifeHack 赛道参赛作品</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brandTheme.paper },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 34, paddingBottom: 28, gap: 14 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 44, height: 44, borderRadius: 12, backgroundColor: brandTheme.accent, alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: displayFont, fontSize: 26, color: brandTheme.ink, letterSpacing: 2 },
  title: { fontFamily: displayFont, fontSize: 34, lineHeight: 44, color: brandTheme.ink, marginTop: 6 },
  subtitle: { fontSize: 14, lineHeight: 22, color: brandTheme.muted },
  card: { backgroundColor: 'white', borderWidth: 1, borderColor: brandTheme.border, borderRadius: 14, padding: 14, gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: brandTheme.ink },
  cardText: { fontSize: 13, lineHeight: 21, color: brandTheme.bodyInk },
  cardHint: { fontSize: 12, lineHeight: 18, color: brandTheme.hint },
  grid: { gap: 8 },
  feature: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: 'white', borderWidth: 1, borderColor: brandTheme.border, borderRadius: 12, padding: 12 },
  featureText: { flex: 1, gap: 2 },
  featureTitle: { fontSize: 14, fontWeight: '800', color: brandTheme.ink },
  featureBody: { fontSize: 12.5, lineHeight: 19, color: brandTheme.muted },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: brandTheme.accent, borderRadius: 12, paddingVertical: 14, marginTop: 4 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  secondary: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: brandTheme.controlBorder, borderRadius: 12, paddingVertical: 12, backgroundColor: 'white' },
  secondaryText: { color: brandTheme.accent, fontSize: 14, fontWeight: '700' },
  footer: { textAlign: 'center', fontSize: 11.5, color: brandTheme.hint, marginTop: 6, marginBottom: 10 },
  contest: { textAlign: 'center', fontSize: 10.5, color: brandTheme.hint, marginTop: -6, marginBottom: 10 },
});
