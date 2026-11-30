import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ComponentRef } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { brandTheme, displayFont } from './brandTheme';

export type TourStep = {
  tab: '今天' | '课表' | '记录' | '我的';
  target: React.RefObject<ComponentRef<typeof View> | null>;
  title: string;
  body: string;
  placement: 'top' | 'bottom';
};

type Rect = { x: number; y: number; width: number; height: number };

/** 带箭头的高亮引导：自动切到对应 Tab，把目标控件圈出来并在旁边显示说明。 */
export function GuidedTour({ steps, onDone, initialIndex = 0, onEnterStep, onEnsureVisible }: { steps: TourStep[]; onDone: () => void; initialIndex?: number; onEnterStep?: (index: number) => void; onEnsureVisible?: (windowY: number) => void }) {
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(Math.max(0, Math.min(steps.length - 1, initialIndex)));
  const [rect, setRect] = useState<Rect | null>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  // 切换步骤后：等目标页面渲染完成再量位置
  useEffect(() => {
    onEnterStep?.(index);
    let cancelled = false;
    setRect(null);
    let scrolled = false;

    const measure = (attempt: number) => {
      const node = step.target.current;
      if (!node || typeof node.measureInWindow !== 'function') {
        if (attempt < 3) setTimeout(() => measure(attempt + 1), 220);
        return;
      }
      node.measureInWindow((x, y, w, h) => {
        if (cancelled || w <= 0 || h <= 0) {
          if (attempt < 3) setTimeout(() => measure(attempt + 1), 220);
          return;
        }
        const viewport = typeof window !== 'undefined' ? window.innerHeight : 900;
        const offscreen = y < 80 || y + h > viewport - 170;
        if (offscreen && !scrolled && onEnsureVisible) {
          scrolled = true;
          onEnsureVisible(y);
          setTimeout(() => measure(attempt + 1), 420);
          return;
        }
        setRect({ x, y, width: w, height: h });
      });
    };

    const timer = setTimeout(() => measure(0), 380);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const bubbleWidth = Math.min(360, width - 28);
  const pad = 12;
  const highlight = rect ? {
    left: Math.max(4, rect.x - 6),
    top: Math.max(4, rect.y - 6),
    width: Math.min(width - 8, rect.width + 12),
    height: Math.min(height - 8, rect.height + 12),
  } : null;

  const bubbleEstimate = 196;
  let bubbleTop = height / 2 - 90;
  let arrowTop = -1;
  let arrowBelow = false;
  if (highlight) {
    const spaceBelow = height - (highlight.top + highlight.height) - pad;
    const spaceAbove = highlight.top - pad;
    const putBelow = step.placement === 'bottom' ? spaceBelow >= bubbleEstimate : spaceAbove < bubbleEstimate;
    if (putBelow) {
      bubbleTop = Math.min(height - bubbleEstimate - 12, highlight.top + highlight.height + pad + 12);
      arrowTop = highlight.top + highlight.height + 2;
    } else {
      bubbleTop = Math.max(12, highlight.top - bubbleEstimate - 6);
      arrowTop = highlight.top - 16;
      arrowBelow = true;
    }
  }
  const bubbleLeft = highlight
    ? Math.max(14, Math.min(width - bubbleWidth - 14, highlight.left + highlight.width / 2 - bubbleWidth / 2))
    : (width - bubbleWidth) / 2;
  const arrowLeft = highlight
    ? Math.max(24, Math.min(width - 32, highlight.left + highlight.width / 2 - 10))
    : width / 2 - 10;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone}>
      <View style={styles.root}>
        {/* 遮罩：中间留出高亮区 */}
        {highlight ? <>
          <View style={[styles.mask, { left: 0, top: 0, right: 0, height: highlight.top }]} />
          <View style={[styles.mask, { left: 0, top: highlight.top + highlight.height, right: 0, bottom: 0 }]} />
          <View style={[styles.mask, { left: 0, top: highlight.top, width: highlight.left, height: highlight.height }]} />
          <View style={[styles.mask, { left: highlight.left + highlight.width, top: highlight.top, right: 0, height: highlight.height }]} />
          <View pointerEvents="none" style={[styles.spotlight, highlight]} />
        </> : <View style={[styles.mask, StyleSheet.absoluteFill]} />}

        {/* 箭头 */}
        {highlight && <View style={[styles.arrow, { left: arrowLeft, top: arrowTop }]} />}

        {/* 说明气泡 */}
        <View style={[styles.bubble, { top: bubbleTop, left: bubbleLeft, width: bubbleWidth }]}>
          <View style={styles.bubbleHead}>
            <Text style={styles.badge}>引导 {index + 1}/{steps.length}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="跳过引导" onPress={onDone} hitSlop={10}>
              <Text style={styles.skip}>跳过</Text>
            </Pressable>
          </View>
          <View style={styles.titleRow}>
            <MaterialCommunityIcons name="gesture-tap" size={18} color={brandTheme.accent} />
            <Text style={styles.title}>{step.title}</Text>
          </View>
          <Text style={styles.body}>{step.body}</Text>
          <View style={styles.footer}>
            {index > 0 && <Pressable accessibilityRole="button" onPress={() => setIndex(index - 1)} style={[styles.btn, styles.btnGhost]}>
              <Text style={styles.btnGhostText}>上一步</Text></Pressable>}
            <Pressable accessibilityRole="button" onPress={() => (last ? onDone() : setIndex(index + 1))} style={[styles.btn, styles.btnPrimary]}>
              <Text style={styles.btnPrimaryText}>{last ? '开始使用' : '下一步'}</Text></Pressable>
          </View>
          <Text style={styles.dots}>{steps.map((item, i) => (i === index ? '●' : '○')).join(' ')}</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  mask: { position: 'absolute', backgroundColor: 'rgba(24, 36, 42, 0.62)' },
  spotlight: { position: 'absolute', borderWidth: 2, borderColor: brandTheme.accent, borderRadius: 14, elevation: 4 },
  arrow: { position: 'absolute', width: 20, height: 20, backgroundColor: 'white', transform: [{ rotate: '45deg' }], borderRadius: 3, zIndex: 3 },
  arrowUp: { transform: [{ rotate: '45deg' }] },
  bubble: { position: 'absolute', backgroundColor: 'white', borderRadius: 16, padding: 14, gap: 8, elevation: 8 },
  bubbleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { fontSize: 12, fontWeight: '800', color: brandTheme.accent, letterSpacing: 0.5 },
  skip: { fontSize: 13, color: brandTheme.muted },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontFamily: displayFont, fontSize: 19, color: brandTheme.ink, flexShrink: 1 },
  body: { fontSize: 13.5, lineHeight: 21, color: brandTheme.bodyInk },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 },
  btn: { borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10 },
  btnPrimary: { backgroundColor: brandTheme.accent },
  btnPrimaryText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  btnGhost: { borderWidth: 1, borderColor: brandTheme.controlBorder },
  btnGhostText: { color: brandTheme.accent, fontSize: 14, fontWeight: '700' },
  dots: { fontSize: 11, color: brandTheme.hint, textAlign: 'right', letterSpacing: 2 },
});
