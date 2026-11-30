import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { brandTheme, displayFont } from './brandTheme';

const steps: { icon: string; title: string; body: string; hint: string }[] = [
  {
    icon: 'view-dashboard-outline',
    title: '今天：先看身体，再决定怎么练',
    body: '晨间打卡后，主页会给出今天的训练、休息和饮食建议；下面的「饮食热量」会算出今天还能吃多少千卡，跑完自动增加。',
    hint: '对应页面：今天',
  },
  {
    icon: 'calendar-check-outline',
    title: '课表：计划 / 实际 / 评估 三列对照',
    body: '左边是计划，中间是佳明同步或手动补记的实际训练，右边可以生成 AI 复盘。状态不好时点「调整」，缩短或降强度都会留记录。',
    hint: '对应页面：课表',
  },
  {
    icon: 'chart-timeline-variant',
    title: '记录：所有训练和笔记都在这里',
    body: '按月份、按训练阶段查看历史活动与消耗热量；切到「训练笔记」可以记录力量、跑技、恢复、比赛和学习心得。',
    hint: '对应页面：记录',
  },
  {
    icon: 'sync',
    title: '我的：设备同步与个人信息',
    body: '手机和电脑连同一个 Wi-Fi，用 6 位配对码就能双向合并数据；在这里还能填身高体重体脂，让热量计算更准。',
    hint: '对应页面：我的',
  },
];

export function FeatureGuide({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <View style={styles.head}>
            <Text style={styles.badge}>使用引导 · {index + 1}/{steps.length}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="跳过引导" onPress={onClose} hitSlop={10}>
              <Text style={styles.skip}>跳过</Text>
            </Pressable>
          </View>
          <View style={styles.iconWrap}><MaterialCommunityIcons name={step.icon as never} size={30} color={brandTheme.accent} /></View>
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.body}>{step.body}</Text>
          <View style={styles.hint}><MaterialCommunityIcons name="gesture-tap" size={15} color={brandTheme.hint} /><Text style={styles.hintText}>{step.hint}</Text></View>
          <View style={styles.dots}>{steps.map((item, i) => <View key={item.title} style={[styles.dot, i === index && styles.dotActive]} />)}</View>
          <View style={styles.buttons}>
            {index > 0 && <Pressable accessibilityRole="button" onPress={() => setIndex(index - 1)} style={[styles.btn, styles.btnGhost]}>
              <Text style={styles.btnGhostText}>上一步</Text></Pressable>}
            <Pressable accessibilityRole="button" onPress={() => (last ? onClose() : setIndex(index + 1))} style={[styles.btn, styles.btnPrimary]}>
              <Text style={styles.btnPrimaryText}>{last ? '开始使用' : '下一步'}</Text></Pressable>
          </View>
          <Text style={styles.footNote}>演示数据可以随意点，不会影响真实记录</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: brandTheme.scrim, alignItems: 'center', justifyContent: 'center', padding: 18 },
  panel: { width: '100%', maxWidth: 480, backgroundColor: 'white', borderRadius: 18, padding: 18, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { fontSize: 12, fontWeight: '800', color: brandTheme.accent, letterSpacing: 0.5 },
  skip: { fontSize: 13, color: brandTheme.muted },
  iconWrap: { width: 54, height: 54, borderRadius: 14, backgroundColor: brandTheme.tint, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  title: { fontFamily: displayFont, fontSize: 22, lineHeight: 30, color: brandTheme.ink },
  body: { fontSize: 14, lineHeight: 23, color: brandTheme.bodyInk },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  hintText: { fontSize: 12, color: brandTheme.hint },
  dots: { flexDirection: 'row', gap: 6, marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: brandTheme.border },
  dotActive: { backgroundColor: brandTheme.accent, width: 18 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 6 },
  btn: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11 },
  btnPrimary: { backgroundColor: brandTheme.accent },
  btnPrimaryText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  btnGhost: { borderWidth: 1, borderColor: brandTheme.controlBorder },
  btnGhostText: { color: brandTheme.accent, fontSize: 15, fontWeight: '700' },
  footNote: { fontSize: 11.5, color: brandTheme.hint, textAlign: 'center', marginTop: 2 },
});
