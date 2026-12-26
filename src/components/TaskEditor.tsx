import React, { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { createId } from '../engine';
import { taskMeta, theme } from '../theme';
import type { CollectionTheme, Task, TaskIcon } from '../types';
import { collections } from '../collections';
import { Button, Chip, Field, Toggle, Txt } from './ui';

type Props = {
  task: Task | null;
  collection: CollectionTheme;
  onSave: (task: Task) => Promise<void>;
  onDelete: (task: Task) => void;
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

function TaskForm({ task, collection, onSave, onDelete, onClose }: Props) {
  const collectible = collections[collection];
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

  function cancel() {
    if (savingRef.current) return;
    if (confirmArchive) {
      setConfirmArchive(false);
      setMessage(null);
    } else {
      onClose();
    }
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
      nextErrors.minutes = '请输入 0～240 的整数；填 0 表示不设置时长目标。';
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
      {confirmArchive && task ? (
        <View style={styles.form}>
          <View style={styles.heading}>
            <View style={styles.heroIcon}><Txt size={27}>🌱</Txt></View>
            <View style={styles.headingText}>
              <Txt size={18} weight="800">把这项任务收起来？</Txt>
              <Txt size={13} color={theme.muted} style={styles.subtitle}>习惯可以调整，努力不会被删除。</Txt>
            </View>
          </View>
          <View style={styles.archiveCard}>
            <Txt size={17} weight="700">{task.title}</Txt>
            <Txt size={14} color={theme.muted} style={styles.bodyText}>
              归档后，这项任务会从今天和之后的任务清单中移除。过去的打卡、{collectible.name}和成长记录都会保留。
            </Txt>
            <Txt size={12} color={theme.muted} style={styles.bodyText}>
              这次只进行归档，不会保存尚未提交的编辑内容。
            </Txt>
          </View>
        </View>
      ) : (
          <View pointerEvents={saving ? 'none' : 'auto'} style={[styles.form, saving && styles.busy]}>
            <Txt size={13} color={theme.muted}>从一件小事开始，慢慢养成好习惯。</Txt>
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
                      onPress={() => { if (!savingRef.current) setIcon(value); }}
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
              <Field label="计划时长（分钟）" value={minutes} onChangeText={value => updateField('minutes', value)} placeholder="0～240" keyboardType="number-pad" />
              <InlineError message={errors.minutes} />
              <Txt size={12} color={theme.muted}>设为 0 表示不设置时长目标。时长为计划参考，完成后手动打卡。</Txt>
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <Txt size={14} weight="700">在哪些天进行？</Txt>
                <Txt size={12} color={theme.muted}>可多选</Txt>
              </View>
              <View style={styles.presets}>
                {PRESETS.map(preset => {
                  const selected = weekdays.length === preset.days.length && preset.days.every(day => weekdays.includes(day));
                  return (
                    <Pressable
                      key={preset.label}
                      disabled={saving}
                      onPress={() => selectDays(preset.days)}
                      accessibilityRole="button"
                      accessibilityLabel={`选择${preset.label}`}
                      accessibilityState={{ selected, disabled: saving }}
                      style={styles.preset}
                    >
                      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Chip label={preset.label} selected={selected} /></View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.weekdays}>
                {WEEKDAYS.map(({ day, label }) => {
                  const selected = weekdays.includes(day);
                  return (
                    <View key={day} style={styles.dayCell}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityLabel={label}
                        aria-checked={selected}
                        accessibilityState={{ disabled: saving }}
                        disabled={saving}
                        onPress={() => selectDays(selected ? weekdays.filter(value => value !== day) : [...weekdays, day])}
                        style={({ pressed }) => [styles.day, selected && styles.daySelected, pressed && styles.pressed]}
                      >
                        <Txt size={13} weight={selected ? '700' : '500'} color={selected ? theme.purpleDark : theme.muted}>{label}</Txt>
                        <Txt size={11} color={selected ? theme.purple : theme.subtle}>{selected ? '✓' : '·'}</Txt>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
              <InlineError message={errors.weekdays} />
            </View>

            <View style={styles.requiredCard}>
              <View style={styles.switchRow}>
                <View style={styles.switchText}>
                  <Txt size={14} weight="700">设为必做任务</Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>完成当天全部必做任务，获得 1 {collectible.unit}{collectible.name}。</Txt>
                </View>
                <Toggle
                  testID="task-required-switch"
                  value={required}
                  onValueChange={value => { if (!savingRef.current) setRequired(value); }}
                  disabled={saving}
                  label="设为必做任务"
                  hint={`关闭后成为选做任务，不影响当天的基础${collectible.name}。`}
                />
              </View>
              <Txt size={12} color={theme.purpleDark}>
                {required ? '这项任务会计入当天的必做清单。' : `选做任务不影响当天的基础${collectible.name}，也不会因未完成而${collectible.deduct}。`}
              </Txt>
            </View>

            <View style={styles.notice}>
              <Txt size={12} color={theme.muted} style={styles.bodyText}>
                {task?.archived
                  ? '任务已归档，历史记录仍保留。恢复会重新启用已保存的任务，不包含未保存的编辑。'
                  : '保存后会更新今天和之后的任务；过去的任务与打卡记录不会改变。'}
              </Txt>
            </View>

            {task && (
              <Button
                label={task.archived ? '恢复任务' : '归档这项任务'}
                variant={task.archived ? 'secondary' : 'ghost'}
                icon={task.archived ? 'rotate-ccw' : 'archive'}
                disabled={saving}
                onPress={() => {
                  if (savingRef.current) return;
                  if (task.archived) {
                    void persist({ ...task, archived: false });
                  } else {
                    Keyboard.dismiss();
                    setMessage(null);
                    setConfirmArchive(true);
                  }
                }}
                style={styles.archiveButton}
              />
            )}
            {task && <Button label="删除这项任务" icon="trash-2" variant="danger" disabled={saving}
              onPress={() => { Keyboard.dismiss(); onDelete(task); }} />}
          </View>
      )}

      {message && <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBanner}><Txt size={13} color={theme.red}>{message}</Txt></View>}
      <View style={styles.footer}>
        <Button label={confirmArchive ? '继续编辑' : '取消'} variant="ghost" disabled={saving} onPress={cancel} style={styles.cancelButton} />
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
  root: { width: '100%', gap: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  heroIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: theme.purpleLight, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1 },
  subtitle: { marginTop: 5, lineHeight: 20 },
  form: { gap: 20, paddingBottom: 2 },
  fieldGroup: { gap: 7 },
  section: { gap: 11 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: { flexBasis: '21%', flexGrow: 1, minWidth: 62, minHeight: 76, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', gap: 5 },
  iconSelected: { borderColor: theme.purple },
  selectionMark: { position: 'absolute', right: 4, top: 4, width: 16, height: 16, borderRadius: 8, backgroundColor: theme.purple, alignItems: 'center', justifyContent: 'center' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  weekdays: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, marginHorizontal: -3 },
  dayCell: { width: '25%', paddingHorizontal: 3 },
  day: { minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', gap: 2 },
  daySelected: { borderColor: theme.purple, backgroundColor: theme.purpleLight },
  requiredCard: { padding: 16, borderRadius: 18, backgroundColor: theme.purpleLight, gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchText: { flex: 1 },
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
