import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
// qrcode 的核心模块没有随包类型声明，这里直接用 expect-error 声明导入
// @ts-expect-error - 子路径没有 .d.ts
import { create } from 'qrcode/lib/core/qrcode';

/**
 * 轻量二维码：直接用 qrcode 的核心模块算出矩阵，用 View 画出来。
 * 不依赖任何原生库，Web / Windows / Android 表现一致。
 */
export function QrCode({ text, size = 160, color = '#243747', background = '#FFFFFF' }: {
  text: string;
  size?: number;
  color?: string;
  background?: string;
}) {
  const matrix = useMemo(() => {
    try {
      const qr = create(text, { errorCorrectionLevel: 'M' });
      return qr.modules;
    } catch {
      return null;
    }
  }, [text]);

  if (!matrix) return null;
  const count = matrix.size;
  const cell = Math.max(2, Math.floor(size / (count + 4)));
  const board = cell * (count + 4);
  const cells = Array.from({ length: count * count }, (_, index) => {
    const on = Boolean(matrix.data[index]);
    return <View key={index} style={{ width: cell, height: cell, backgroundColor: on ? color : 'transparent' }} />;
  });

  return (
    <View style={{ width: board, height: board, backgroundColor: background, padding: cell * 2 }}>
      <View style={styles.grid}>{cells}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
});
