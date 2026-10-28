import React, { useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { createId } from '../engine';
import { taskMeta, theme } from '../theme';
import type { Task, TaskIcon } from '../types';
import { Button, Chip, Field, Txt } from './ui';

type Props = {
  task: Task | null;
  onSave: (task: Task) => Promise<void>;
  onClose: () => void;
};

type Errors = Partial<Record<'title' | 'note' | 'minutes' | 'weekdays', string>>;

const WEEKDAYS = [
  { day: 1, label: '周一' },
  { day: 2, label: '周二' },
  { day: 3, label: '周三' },
  { day: 4, label: '周四' },
  { day: 5, label: '周五' },
  { day: 6, label: '周六' },
  { day: 0, label: '周日' },
];
const ALL_DAYS = WEEKDAYS.map(({ day }) => day);
const ICONS: TaskIcon[] = ['book', 'piano', 'english', 'sport', 'art', 'chores', 'sleep', 'custom'];
const PRESETS = [
  { label: '每天', days: ALL_DAYS },
  { label: '工作日', days: [1, 2, 3, 4, 5] },
  { label: '周末', days: [6, 0] },
];

export default function TaskEditor(props: Props) {
  return <TaskForm key={props.task?.id ?? 'new-task'} {...props} />;
}

function TaskForm({ task, onSave, onClose }: Props) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [note, setNote] = useState(task?.note ?? '');
  const [icon, setIcon] = useState<TaskIcon>(task?.icon ?? 'book');
  const [minutes, setMinutes] = useState(String(task?.minutes ?? 15));
  const [weekdays, setWeekdays] = useState(task?.weekdays.slice() ?? ALL_DAYS.slice());
  const [required, setRequired] = useState(task?.required ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const savingRef = useRef(false);
  const newId = useRef<string | null>(null);
  const meta = taskMeta[icon];

  function clearError(field: keyof Errors) {
    setErrors(current => ({ ...current, [field]: undefined }));
    setMessage(null);
  }

  function updateField(field: 'title' | 'note' | 'minutes', value: string) {
    if (savingRef.current) return;
    ({ title: setTitle, note: setNote, minutes: setMinutes })[field](value);
    clearError(field);
  }

  function selectDays(days: number[]) {
    if (savingRef.current) return;
    setWeekdays(ALL_DAYS.filter(day => days.includes(day)));
    clearError('weekdays');
  }

  async function persist(value: Task) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setMessage(null);
    Keyboard.dismiss();
    try {
      await onSave(value);
      onClose();
    } catch (error) {
      setMessage(error instanceof Error && error.message.trim()
        ? error.message
        : '暂时没能保存，请再试一次。你的填写内容还在。');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function save() {
    if (savingRef.current) return;
    const nextErrors: Errors = {};
    const duration = Number(minutes.trim());
    if (!title.trim()) nextErrors.title = '请给这项小任务起个名字。';
    else if (title.trim().length > 30) nextErrors.title = '任务名称最多 30 个字。';
    if (note.length > 100) nextErrors.note = '任务说明最多 100 个字。';
    if (!/^\d+$/.test(minutes.trim()) || !Number.isInteger(duration) || duration > 240) {
      nextErrors.minutes = '请输入 0～240 的整数；填 0 表示不使用计时器。';
    }
    if (!ALL_DAYS.some(day => weekdays.includes(day))) {
      nextErrors.weekdays = '至少选择一天，让小习惯有个约定。';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setMessage('还有几处需要调整，请查看表单中的提示。');
      return;
    }
    newId.current ??= task?.id ?? createId();
    void persist({
      id: newId.current,
      title: title.trim(),
      note: note.trim(),
      icon,
      minutes: duration,
      weekdays: ALL_DAYS.filter(day => weekdays.includes(day)),
      required,
      archived: task?.archived ?? false,
    });
  }

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <View style={[styles.heroIcon, { backgroundColor: confirmArchive ? theme.purpleLight : meta.bg }]}>
          <Txt size={27}>{confirmArchive ? '🌱' : meta.emoji}</Txt>
        </View>
        <View style={styles.headingText}>
          <Txt size={21} weight="800">{confirmArchive ? '把这项任务收起来？' : task ? '编辑小任务' : '添加小任务'}</Txt>
          <Txt size={13} color={theme.muted} style={styles.subtitle}>
            {confirmArchive ? '习惯可以调整，努力不会被删除。' : '从一件小事开始，慢慢养成好习惯。'}
          </Txt>
        </View>
      </View>

      {confirmArchive && task ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
          <View style={styles.archiveCard}>
            <Txt size={17} weight="700">{task.title}</Txt>
            <Txt size={14} color={theme.muted} style={styles.bodyText}>
              归档后，这项任务会从今天和之后的任务清单中移除。过去的打卡、星星和成长记录都会保留。
            </Txt>
            <Txt size={12} color={theme.muted} style={styles.bodyText}>
              这次只进行归档，不会保存尚未提交的编辑内容。
            </Txt>
          </View>
        </ScrollView>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View pointerEvents={saving ? 'none' : 'auto'} style={[styles.form, saving && styles.busy]}>
            <View style={styles.fieldGroup}>
              <Field label="任务名称" value={title} onChangeText={value => updateField('title', value)} placeholder="例如：每天阅读一本绘本" maxLength={30} />
              <InlineError message={errors.title} />
            </View>

            <View style={styles.fieldGroup}>
              <Field label="小提示（选填）" value={note} onChangeText={value => updateField('note', value)} placeholder="例如：读完后，分享一个喜欢的故事" maxLength={100} />
              <InlineError message={errors.note} />
            </View>

            <View style={styles.section}>
              <Txt size={14} weight="700">选一个小图标</Txt>
              <View style={styles.iconGrid}>
                {ICONS.map(value => {
                  const item = taskMeta[value];
                  const selected = icon === value;
                  return (
                    <Pressable
                      key={value}
                      disabled={saving}
                      accessibilityRole="radio"
                      accessibilityLabel={`${item.label}图标`}
                      accessibilityState={{ checked: selected, disabled: saving }}
                      onPress={() => setIcon(value)}
                      style={({ pressed }) => [styles.iconOption, { backgroundColor: item.bg }, selected && styles.iconSelected, pressed && styles.pressed]}
                    >
                      {selected && <View style={styles.selectionMark}><Txt size={10} color={theme.surface} weight="800">✓</Txt></View>}
                      <Txt size={25}>{item.emoji}</Txt>
                      <Txt size={12} weight={selected ? '700' : '500'} color={selected ? theme.purpleDark : theme.ink}>{item.label}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Field label="专注时长（分钟）" value={minutes} onChangeText={value => updateField('minutes', value)} placeholder="0～240" keyboardType="number-pad" />
              <InlineError message={errors.minutes} />
              <Txt size={12} color={theme.muted}>设为 0 就不计时，让孩子按自己的节奏完成。</Txt>
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <Txt size={14} weight="700">在哪些天进行？</Txt>
                <Txt size={12} color={theme.muted}>可多选</Txt>
              </View>
              <View style={styles.presets}>
                {PRESETS.map(preset => (
                  <Chip key={preset.label} label={preset.label} selected={weekdays.length === preset.days.length && preset.days.every(day => weekdays.includes(day))} onPress={() => selectDays(preset.days)} />
                ))}
              </View>
              <View style={styles.weekdays}>
                {WEEKDAYS.map(({ day, label }) => {
                  const selected = weekdays.includes(day);
                  return (
                    <Pressable
                      key={day}
                      accessibilityRole="checkbox"
                      accessibilityLabel={label}
                      accessibilityState={{ checked: selected, disabled: saving }}
                      disabled={saving}
                      onPress={() => selectDays(selected ? weekdays.filter(value => value !== day) : [...weekdays, day])}
                      style={({ pressed }) => [styles.day, selected && styles.daySelected, pressed && styles.pressed]}
                    >
                      <Txt size={13} weight={selected ? '700' : '500'} color={selected ? theme.purpleDark : theme.muted}>{label}</Txt>
                      <Txt size={11} color={selected ? theme.purple : theme.subtle}>{selected ? '✓' : '·'}</Txt>
                    </Pressable>
                  );
                })}
              </View>
              <InlineError message={errors.weekdays} />
            </View>

            <View style={styles.requiredCard}>
              <View style={styles.switchRow}>
                <View style={styles.switchText}>
                  <Txt size={14} weight="700">设为必做任务</Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>完成当天全部必做任务，获得 1 颗星。</Txt>
                </View>
                <Switch
                  value={required}
                  onValueChange={value => { if (!savingRef.current) setRequired(value); }}
                  disabled={saving}
                  accessibilityLabel="设为必做任务"
                  accessibilityHint="关闭后成为选做任务，不影响当天的基础星星。"
                  trackColor={{ false: '#DDE0EA', true: theme.purple }}
                  thumbColor={theme.surface}
                  ios_backgroundColor="#DDE0EA"
                  style={styles.switch}
                />
              </View>
              <Txt size={12} color={theme.purpleDark}>
                {required ? '这项任务会计入当天的必做清单。' : '选做任务不影响当天的基础星星，也不会因未完成而扣星。'}
              </Txt>
            </View>

            <View style={styles.notice}>
              <Txt size={12} color={theme.muted} style={styles.bodyText}>
                保存后会更新今天和之后的任务；过去的任务与打卡记录不会改变。
              </Txt>
            </View>

            {task && (
              <Button
                label={task.archived ? '任务已归档，历史记录仍保留' : '归档这项任务'}
                variant="ghost"
                icon="archive"
                disabled={saving || task.archived}
                onPress={() => { Keyboard.dismiss(); setMessage(null); setConfirmArchive(true); }}
                style={styles.archiveButton}
              />
            )}
          </View>
        </ScrollView>
      )}

      {message && <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBanner}><Txt size={13} color={theme.red}>{message}</Txt></View>}
      <View style={styles.footer}>
        <Button label={confirmArchive ? '继续编辑' : '取消'} variant="ghost" disabled={saving} onPress={() => { if (confirmArchive) { setConfirmArchive(false); setMessage(null); } else onClose(); }} style={styles.cancelButton} />
        <Button
          label={saving ? (confirmArchive ? '归档中…' : '保存中…') : confirmArchive ? '确认归档' : '保存'}
          variant={confirmArchive ? 'danger' : 'primary'}
          icon={confirmArchive ? 'archive' : 'check'}
          disabled={saving}
          onPress={() => { if (confirmArchive && task) void persist({ ...task, archived: true }); else save(); }}
          style={styles.saveButton}
        />
      </View>
    </View>
  );
}

function InlineError({ message }: { message?: string }) {
  return message ? <View accessibilityLiveRegion="polite"><Txt size={12} color={theme.red}>{message}</Txt></View> : null;
}

const styles = StyleSheet.create({
  root: { width: '100%', maxHeight: '100%', flexShrink: 1, gap: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  heroIcon: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1 },
  subtitle: { marginTop: 5, lineHeight: 20 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  form: { gap: 20, paddingBottom: 2 },
  fieldGroup: { gap: 7 },
  section: { gap: 11 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: { flexBasis: '21%', flexGrow: 1, minWidth: 62, minHeight: 76, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', gap: 5 },
  iconSelected: { borderColor: theme.purple },
  selectionMark: { position: 'absolute', right: 4, top: 4, width: 16, height: 16, borderRadius: 8, backgroundColor: theme.purple, alignItems: 'center', justifyContent: 'center' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  weekdays: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: { flex: 1, flexBasis: 44, minWidth: 44, minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', gap: 2 },
  daySelected: { borderColor: theme.purple, backgroundColor: theme.purpleLight },
  requiredCard: { padding: 16, borderRadius: 18, backgroundColor: theme.purpleLight, gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchText: { flex: 1 },
  switch: { minWidth: 52, minHeight: 44 },
  bodyText: { lineHeight: 21, marginTop: 4 },
  notice: { paddingHorizontal: 2 },
  archiveButton: { minHeight: 44, alignSelf: 'flex-start' },
  archiveCard: { padding: 20, gap: 10, borderRadius: 18, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.line },
  errorBanner: { backgroundColor: theme.redLight, padding: 12, borderRadius: 12 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: theme.line },
  cancelButton: { minWidth: 90, minHeight: 48, flexGrow: 1 },
  saveButton: { minWidth: 140, minHeight: 48, flexGrow: 2 },
  busy: { opacity: 0.65 },
  pressed: { opacity: 0.72 },
});
