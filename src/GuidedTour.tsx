import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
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

const EASE_OUT = Easing.bezier(0.22, 0.61, 0.36, 1);
const EASE_IN = Easing.bezier(0.4, 0, 0.7, 0.2);

/**
 * 箭头高亮引导：淡出 → 切页/滚动 → 淡入，并配合气泡缩放、聚光圈呼吸、进度点过渡。
 * Respects the system "reduce motion" setting.
 */
export function GuidedTour({ steps, onDone, initialIndex = 0, onEnterStep, onEnsureVisible }: {
  steps: TourStep[];
  onDone: () => void;
  initialIndex?: number;
  onEnterStep?: (index: number) => void;
  onEnsureVisible?: (windowY: number) => void;
}) {
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(Math.max(0, Math.min(steps.length - 1, initialIndex)));
  const [rect, setRect] = useState<Rect | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  const fade = useRef(new Animated.Value(0)).current;
  const bubbleScale = useRef(new Animated.Value(0.96)).current;
  const bubbleShift = useRef(new Animated.Value(10)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const dot = useRef(new Animated.Value(0)).current;

  const mounted = useRef(false);
  const moveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setReduceMotion(value); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; sub.remove(); };
  }, []);

  // 聚光圈呼吸
  useEffect(() => {
    if (reduceMotion) { glow.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(glow, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow, reduceMotion]);

  const animate = (value: Animated.Value, to: number, duration: number, easing = EASE_OUT) => new Promise<void>((resolve) => {
    if (reduceMotion) { value.setValue(to); resolve(); return; }
    Animated.timing(value, { toValue: to, duration, easing, useNativeDriver: false }).start(() => resolve());
  });

  const enter = async () => {
    if (reduceMotion) { fade.setValue(1); bubbleScale.setValue(1); bubbleShift.setValue(0); return; }
    bubbleScale.setValue(0.97);
    bubbleShift.setValue(12);
    await Promise.all([
      animate(fade, 1, 300, EASE_OUT),
      animate(bubbleScale, 1, 380, EASE_OUT),
      animate(bubbleShift, 0, 380, EASE_OUT),
    ]);
  };

  const leave = async () => {
    if (reduceMotion) { fade.setValue(0); return; }
    await Promise.all([
      animate(fade, 0, 220, EASE_IN),
      animate(bubbleShift, -8, 220, EASE_IN),
    ]);
  };

  useEffect(() => {
    let cancelled = false;
    if (moveTimer.current) clearTimeout(moveTimer.current);
    Animated.timing(dot, { toValue: index, duration: reduceMotion ? 0 : 260, easing: EASE_OUT, useNativeDriver: false }).start();

    const measure = (attempt: number) => {
      if (cancelled) return;
      const node = step.target.current;
      if (!node || typeof node.measureInWindow !== 'function') {
        if (attempt < 5) { moveTimer.current = setTimeout(() => measure(attempt + 1), 160); }
        else { void enter(); }
        return;
      }
      node.measureInWindow((x, y, w, h) => {
        if (cancelled) return;
        if (w <= 0 || h <= 0) {
          if (attempt < 5) { moveTimer.current = setTimeout(() => measure(attempt + 1), 160); }
          else { void enter(); }
          return;
        }
        const viewport = typeof window !== 'undefined' ? window.innerHeight : 900;
        const offscreen = y < 80 || y + h > viewport - 170;
        if (offscreen && attempt === 0 && onEnsureVisible) {
          onEnsureVisible(y);
          moveTimer.current = setTimeout(() => measure(1), 460);
          return;
        }
        setRect({ x, y, width: w, height: h });
        void enter();
      });
    };

    const run = async () => {
      if (mounted.current) await leave();
      if (cancelled) return;
      mounted.current = true;
      onEnterStep?.(index);
      setRect(null);
      moveTimer.current = setTimeout(() => measure(0), reduceMotion ? 60 : 260);
    };
    void run();
    return () => { cancelled = true; if (moveTimer.current) clearTimeout(moveTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, reduceMotion]);

  const pad = 12;
  const bubbleWidth = Math.min(380, width - 28);
  const highlight = rect ? {
    left: Math.max(4, rect.x - 6),
    top: Math.max(4, rect.y - 6),
    width: Math.min(width - 8, rect.width + 12),
    height: Math.min(height - 8, rect.height + 12),
  } : null;

  const bubbleEstimate = 214;
  let bubbleTop = height / 2 - 100;
  let arrowTop = -1;
  let arrowAbove = false;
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
      arrowAbove = true;
    }
  }
  const bubbleLeft = highlight
    ? Math.max(14, Math.min(width - bubbleWidth - 14, highlight.left + highlight.width / 2 - bubbleWidth / 2))
    : (width - bubbleWidth) / 2;
  const arrowLeft = highlight
    ? Math.max(24, Math.min(width - 32, highlight.left + highlight.width / 2 - 10))
    : width / 2 - 10;

  const goNext = () => { if (last) onDone(); else setIndex(index + 1); };
  const goPrev = () => { if (index > 0) setIndex(index - 1); };

  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] });
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] });

  return (
    <Modal visible transparent animationType="none" onRequestClose={onDone}>
      <View style={StyleSheet.absoluteFill}>
        {/* 遮罩 + 高亮 */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          {highlight ? <>
            <View style={[styles.mask, { left: 0, top: 0, right: 0, height: highlight.top }]} />
            <View style={[styles.mask, { left: 0, top: highlight.top + highlight.height, right: 0, bottom: 0 }]} />
            <View style={[styles.mask, { left: 0, top: highlight.top, width: highlight.left, height: highlight.height }]} />
            <View style={[styles.mask, { left: highlight.left + highlight.width, top: highlight.top, right: 0, height: highlight.height }]} />
            <Animated.View pointerEvents="none" style={[styles.glow, highlight, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
            <View pointerEvents="none" style={[styles.spotlight, highlight]} />
          </> : <View style={[styles.mask, StyleSheet.absoluteFill]} />}
        </Animated.View>

        {/* 箭头 + 气泡（独立淡入缩放，位置不随遮罩抖动） */}
        {highlight && <Animated.View style={[styles.arrow, {
          left: arrowLeft, top: arrowTop, opacity: fade,
          transform: [{ rotate: '45deg' }, { translateY: bubbleShift.interpolate({ inputRange: [-12, 0, 12], outputRange: [4, 0, -4] }) }],
        }]} />}
        <Animated.View style={[styles.bubble, {
          top: bubbleTop, left: bubbleLeft, width: bubbleWidth,
          opacity: fade,
          transform: [{ scale: bubbleScale }, { translateY: bubbleShift }],
        }]}>
          <View style={styles.bubbleHead}>
            <View style={styles.counter}><Text style={styles.counterText}>{String(index + 1).padStart(2, '0')}</Text><Text style={styles.counterTotal}> / {String(steps.length).padStart(2, '0')}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="跳过引导" onPress={onDone} hitSlop={12}
              style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}>
              <Text style={styles.skip}>跳过</Text>
            </Pressable>
          </View>

          <View style={styles.titleRow}>
            <MaterialCommunityIcons name="gesture-tap" size={18} color={brandTheme.accent} />
            <Text style={styles.title}>{step.title}</Text>
          </View>
          <Text style={styles.body}>{step.body}</Text>

          <View style={styles.footer}>
            <View style={styles.dots}>
              {steps.map((item, i) => <View key={item.title} style={[styles.dot, i === index && styles.dotActive]} />)}
            </View>
            <View style={styles.btns}>
              {index > 0 && <Pressable accessibilityRole="button" onPress={goPrev}
                style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}>
                <Text style={styles.btnGhostText}>上一步</Text></Pressable>}
              <Pressable accessibilityRole="button" onPress={goNext}
                style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed && styles.pressed]}>
                <Text style={styles.btnPrimaryText}>{last ? '开始使用' : '下一步'}</Text>
                <MaterialCommunityIcons name={last ? 'check' : 'chevron-right'} size={17} color="#fff" />
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  mask: { position: 'absolute', backgroundColor: 'rgba(22, 33, 39, 0.66)' },
  glow: { position: 'absolute', borderRadius: 20, borderWidth: 10, borderColor: brandTheme.accent },
  spotlight: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.92)', borderRadius: 14 },
  arrow: { position: 'absolute', width: 18, height: 18, backgroundColor: 'white', borderRadius: 3, zIndex: 3,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  bubble: { position: 'absolute', backgroundColor: 'white', borderRadius: 20, padding: 18, gap: 10,
    shadowColor: '#162f29', shadowOpacity: 0.18, shadowRadius: 28, shadowOffset: { width: 0, height: 14 }, elevation: 12, zIndex: 4 },
  bubbleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { flexDirection: 'row', alignItems: 'baseline' },
  counterText: { fontSize: 13, fontWeight: '800', color: brandTheme.accent, letterSpacing: 1 },
  counterTotal: { fontSize: 11, color: brandTheme.hint, letterSpacing: 0.5 },
  skipBtn: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  skip: { fontSize: 12.5, color: brandTheme.muted, letterSpacing: 0.5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 },
  title: { fontFamily: displayFont, fontSize: 21, lineHeight: 29, color: brandTheme.ink, flexShrink: 1, letterSpacing: 0.2 },
  body: { fontSize: 14, lineHeight: 23, color: brandTheme.bodyInk },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(36,55,71,0.18)' },
  dotActive: { width: 18, backgroundColor: brandTheme.accent },
  btns: { flexDirection: 'row', gap: 8 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 11 },
  btnPrimary: { backgroundColor: brandTheme.accent, shadowColor: brandTheme.accent, shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
  btnPrimaryText: { color: '#fff', fontSize: 14.5, fontWeight: '800', letterSpacing: 0.3 },
  btnGhost: { borderWidth: 1, borderColor: brandTheme.controlBorder, backgroundColor: 'white' },
  btnGhostText: { color: brandTheme.accent, fontSize: 14.5, fontWeight: '700' },
  pressed: { opacity: 0.72 },
});
