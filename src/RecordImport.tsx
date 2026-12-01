import { brandTheme } from './brandTheme';
import * as DocumentPicker from 'expo-document-picker';
import { File as NativeFile } from 'expo-file-system';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { readClipboardText } from './externalLinks';
import { Button, Dialog, errorMessage, Field } from './AiTools';
import { mergeTrainingFile, parseRecordsCsv, type ParsedRecords } from './importRecords';
import { mapTrainingWorkbook, type PlannedRow } from './xlsxImport';
import { autoClassifyDates } from './autoclassify';
import { ensureCycleCovers, type Activity, type CoachState, type TrainingNote } from './training';

type ImportResult = {
  state: CoachState;
  added: number;
  duplicates: number;
  plansAdded: number;
  notesAdded: number;
  skipped: number;
  errors: string[];
  source: string;
};

export function RecordImport({ state, onDone, onClose }: {
  state: CoachState;
  onDone: (result: ImportResult) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<{ activities: Activity[]; plans: PlannedRow[]; notes: TrainingNote[]; errors: string[]; skipped: number; source: string } | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const merged = useMemo(() => preview ? mergeTrainingFile(state, preview) : null, [state, preview]);

  async function readAsset(asset: { name?: string; size?: number; uri: string; file?: File | null }) {
    const name = asset.name || '';
    const extension = name.toLowerCase().split('.').pop();
    if (extension === 'xlsx') {
      if ((asset.size ?? 0) > 15 * 1024 * 1024) throw new Error('请选择 15 MB 以内的 XLSX 文件。');
      const bytes = Platform.OS === 'web'
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ? new Uint8Array(await ((asset.file ?? await fetch(asset.uri).then((response) => response.blob())) as any).arrayBuffer())
        : await new NativeFile(asset.uri).bytes();
      return { kind: 'xlsx' as const, name, bytes };
    }
    if (extension === 'csv' || extension === 'txt') {
      if ((asset.size ?? 0) > 10 * 1024 * 1024) throw new Error('请选择 10 MB 以内的 CSV 文件。');
      const content = Platform.OS === 'web'
        ? await (asset.file ? asset.file.text() : fetch(asset.uri).then((response) => response.text()))
        : await new NativeFile(asset.uri).text();
      setText(content);
      return { kind: 'csv' as const, name, content };
    }
    throw new Error('请选择 .xlsx、.csv 或 .txt 文件。');
  }

  async function choose() {
    setNotice('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv', 'text/plain', 'application/csv'],
        copyToCacheDirectory: true,
        base64: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      setBusy(true);
      const loaded = await readAsset(asset as unknown as { name?: string; size?: number; uri: string; file?: File | null });
      setFileName(loaded.name);
      if (loaded.kind === 'xlsx') {
        const mapped = mapTrainingWorkbook(loaded.bytes ?? new Uint8Array());
        setPreview({ activities: mapped.activities, plans: mapped.plans, notes: mapped.notes, errors: mapped.errors,
          skipped: mapped.skipped, source: 'XLSX · ' + (mapped.sheetName || '未识别工作表') });
      } else {
        const parsed: ParsedRecords = parseRecordsCsv(loaded.content ?? '');
        setPreview({ activities: parsed.activities, plans: [], notes: [], errors: parsed.errors, skipped: parsed.skipped, source: 'CSV' });
      }
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function pasteCsv() {
    const clipboard = await readClipboardText();
    if (!clipboard) { setNotice('剪贴板里没有文本。可以先把 CSV 内容复制到剪贴板再点这里。'); return; }
    setText(clipboard);
    setFileName('');
    const parsed = parseRecordsCsv(clipboard);
    setPreview({ activities: parsed.activities, plans: [], notes: [], errors: parsed.errors, skipped: parsed.skipped, source: 'CSV（剪贴板）' });
  }
  function analyze() {
    setNotice('');
    const parsed = parseRecordsCsv(text);
    if (!parsed.activities.length && parsed.errors.length) { setNotice(parsed.errors[0]); return; }
    setFileName('');
    setPreview({ activities: parsed.activities, plans: [], notes: [], errors: parsed.errors, skipped: parsed.skipped, source: 'CSV（粘贴）' });
  }

  function commit() {
    if (!preview || !merged) return;
    setBusy(true);
    try {
      const dates = [...merged.added.map((activity) => activity.date), ...merged.addedPlans.map((plan) => plan.date)];
      const classified = autoClassifyDates(merged.state, dates).state;
      onDone({
        state: ensureCycleCovers(classified, dates),
        added: merged.added.length,
        duplicates: merged.duplicates,
        plansAdded: merged.addedPlans.length,
        notesAdded: merged.notesAdded,
        skipped: preview.skipped,
        errors: preview.errors,
        source: preview.source,
      });
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  const newActivities = merged?.added ?? [];
  const dates = newActivities.map((item) => item.date).sort();
  const totalKm = newActivities.reduce((sum, item) => sum + item.km, 0);
  const plansAdded = merged?.addedPlans.length ?? 0;
  const notesAdded = merged?.notesAdded ?? 0;
  const hasNew = newActivities.length > 0 || plansAdded > 0 || notesAdded > 0;

  return <Dialog title="导入训练记录" onClose={onClose} footer={preview ? <>
    <Button label={hasNew ? '确认导入' : '没有可新增内容'} onPress={commit} disabled={busy || !hasNew} />
    <Button secondary label="重新选择" onPress={() => { setPreview(null); setNotice(''); }} />
  </> : <Button label={busy ? '读取中…' : '选择 XLSX / CSV 文件'} onPress={() => void choose()} disabled={busy} />}>
    {!preview ? <>
      <Text style={styles.body}>支持 Excel（.xlsx）和 CSV。Excel 可同时导入历史活动、课表计划和训练笔记。预览会与已有记录及文件内其他行比对，跳过重复内容。文件有开始时间时，也会用于区分同一天的多次训练。</Text>
      <Button secondary label={busy ? '读取中…' : '选择 XLSX / CSV 文件'} onPress={() => void choose()} disabled={busy} />
      {fileName !== '' && <Text style={styles.small}>已选择：{fileName}</Text>}
      <Text style={styles.small}>或粘贴 CSV 内容：</Text>
      <View style={styles.buttons}>
        <Button secondary label="从剪贴板粘贴 CSV" onPress={() => void pasteCsv()} />
      </View>
      <Field label="CSV 内容" value={text} onChangeText={setText} multiline placeholder="日期,公里,分钟,平均心率,标题,训练内容" />
      <View style={styles.buttons}><Button secondary label="解析预览" onPress={analyze} disabled={!text.trim()} /></View>
    </> : <>
      <Text style={styles.label}>解析结果 · {preview.source}</Text>
      <Text style={styles.body}>将新增 {newActivities.length} 条活动 · {plansAdded} 条计划 · {notesAdded} 条笔记
        {merged?.duplicates ? ' · 跳过 ' + merged.duplicates + ' 条重复' : ''}
        {preview.skipped ? ' · ' + preview.skipped + ' 条缺时长' : ''}{preview.errors.length ? ' · ' + preview.errors.length + ' 条问题' : ''}</Text>
      <Text style={styles.small}>新增活动：{dates.length ? dates[0] + ' ~ ' + dates.at(-1) : '—'}
        {'  '}新增里程：{Math.round(totalKm * 10) / 10} 公里</Text>
      {newActivities.slice(0, 4).map((activity) => <View key={activity.id} style={styles.row}>
        <Text style={styles.label}>{activity.date}{activity.time === '导入' ? '' : ' ' + activity.time} · {activity.title}</Text>
        <Text style={styles.small}>{activity.km} 公里{activity.minutes ? ' · ' + activity.minutes + ' 分钟' : ''}{activity.averageHr ? ' · 均心率 ' + activity.averageHr : ''}</Text>
      </View>)}
      {merged && plansAdded > 0 && <Text style={styles.small}>新增计划示例：{merged.addedPlans.slice(0, 2).map((plan) =>
        plan.date + ' ' + plan.type + ' ' + plan.km + ' 公里').join(' · ')}</Text>}
      {preview.errors.slice(0, 3).map((error) => <Text key={error} style={styles.small}>{error}</Text>)}
      <Text style={styles.small}>导入后活动出现在「记录」页，计划写入对应日期课表并自动扩展训练周期。</Text>
    </>}
    {notice !== '' && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
  </Dialog>;
}

const styles = StyleSheet.create({
  body: { fontSize: 13, lineHeight: 20, color: brandTheme.muted },
  label: { color: brandTheme.ink, fontSize: 14, fontWeight: '700' },
  small: { color: brandTheme.muted, fontSize: 12, lineHeight: 18 },
  row: { borderWidth: 1, borderColor: brandTheme.border, borderRadius: 10, padding: 9, gap: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  notice: { backgroundColor: brandTheme.tint, color: brandTheme.ink, fontSize: 13, lineHeight: 19, borderRadius: 8, padding: 10 },
});
