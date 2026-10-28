import React, { useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { createId } from '../engine';
import { rewardMeta, theme } from '../theme';
import type { Reward, RewardIcon } from '../types';
import { Button, Field, Txt } from './ui';

type Props = {
  reward: Reward | null;
  onSave: (reward: Reward) => Promise<void>;
  onClose: () => void;
};

type Errors = Partial<Record<'title' | 'note' | 'cost', string>>;
const ICONS: RewardIcon[] = ['gift', 'toy', 'snack', 'trip', 'book', 'heart'];

export default function RewardEditor(props: Props) {
  return <RewardForm key={props.reward?.id ?? 'new-reward'} {...props} />;
}

function RewardForm({ reward, onSave, onClose }: Props) {
  const [title, setTitle] = useState(reward?.title ?? '');
  const [note, setNote] = useState(reward?.note ?? '');
  const [icon, setIcon] = useState<RewardIcon>(reward?.icon ?? 'gift');
  const [cost, setCost] = useState(String(reward?.cost ?? 10));
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const savingRef = useRef(false);
  const newId = useRef<string | null>(null);
  const meta = rewardMeta[icon];
  const previewCost = /^\d+$/.test(cost.trim()) && Number(cost) >= 1 && Number(cost) <= 999 ? Number(cost) : null;

  function updateField(field: keyof Errors, value: string) {
    if (savingRef.current) return;
    ({ title: setTitle, note: setNote, cost: setCost })[field](value);
    setErrors(current => ({ ...current, [field]: undefined }));
    setMessage(null);
  }

  async function persist(value: Reward) {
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
    const stars = Number(cost.trim());
    if (!title.trim()) nextErrors.title = '请写下一个孩子期待的小心愿。';
    else if (title.trim().length > 30) nextErrors.title = '心愿名称最多 30 个字。';
    if (note.length > 100) nextErrors.note = '心愿说明最多 100 个字。';
    if (!/^\d+$/.test(cost.trim()) || !Number.isInteger(stars) || stars < 1 || stars > 999) {
      nextErrors.cost = '请输入 1～999 的整数。';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setMessage('还有几处需要调整，请查看表单中的提示。');
      return;
    }
    newId.current ??= reward?.id ?? createId();
    void persist({
      id: newId.current,
      title: title.trim(),
      note: note.trim(),
      icon,
      cost: stars,
      archived: reward?.archived ?? false,
    });
  }

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <View style={[styles.heroIcon, { backgroundColor: meta.bg }]}>
          <Txt size={28}>{confirmArchive ? '💌' : meta.emoji}</Txt>
        </View>
        <View style={styles.headingText}>
          <Txt size={21} weight="800">{confirmArchive ? '把这个心愿收起来？' : reward ? '编辑小心愿' : '添加小心愿'}</Txt>
          <Txt size={13} color={theme.muted} style={styles.subtitle}>
            {confirmArchive ? '心愿可以换，已经兑现的快乐会留下。' : '让每一颗星，都有一个期待的方向。'}
          </Txt>
        </View>
      </View>

      {confirmArchive && reward ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
          <View style={styles.archiveCard}>
            <Txt size={17} weight="700">{reward.title}</Txt>
            <Txt size={14} color={theme.muted} style={styles.bodyText}>
              归档后，这个心愿不再出现在可兑换列表中。以前的兑换记录和星星收支都会保留，不会自动退还已兑换的星星。
            </Txt>
            <Txt size={12} color={theme.muted} style={styles.bodyText}>
              这次只进行归档，不会保存尚未提交的编辑内容。
            </Txt>
          </View>
        </ScrollView>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View pointerEvents={saving ? 'none' : 'auto'} style={[styles.form, saving && styles.busy]}>
            <View style={styles.preview}>
              <View style={[styles.previewIcon, { backgroundColor: meta.bg }]}><Txt size={31}>{meta.emoji}</Txt></View>
              <View style={styles.previewText}>
                <Txt size={11} weight="700" color={theme.muted}>孩子的心愿卡</Txt>
                <Txt size={17} weight="800" style={styles.previewTitle}>{title.trim() || '一个值得期待的小心愿'}</Txt>
                {note.trim() ? <Txt size={12} color={theme.muted} style={styles.previewNote}>{note.trim()}</Txt> : null}
                <View style={styles.starBadge}><Txt size={13} weight="700" color={theme.purpleDark}>★  {previewCost ?? '—'} 颗星</Txt></View>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Field label="心愿名称" value={title} onChangeText={value => updateField('title', value)} placeholder="例如：和爸爸妈妈去一次动物园" maxLength={30} />
              <InlineError message={errors.title} />
            </View>
            <View style={styles.fieldGroup}>
              <Field label="心愿说明（选填）" value={note} onChangeText={value => updateField('note', value)} placeholder="例如：选一个晴朗的周末，一起出发" maxLength={100} />
              <InlineError message={errors.note} />
            </View>

            <View style={styles.section}>
              <Txt size={14} weight="700">选一个小图标</Txt>
              <View style={styles.iconGrid}>
                {ICONS.map(value => {
                  const item = rewardMeta[value];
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
                      <Txt size={26}>{item.emoji}</Txt>
                      <Txt size={12} weight={selected ? '700' : '500'} color={selected ? theme.purpleDark : theme.ink}>{item.label}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Field label="兑换需要的星星" value={cost} onChangeText={value => updateField('cost', value)} placeholder="1～999" keyboardType="number-pad" />
              <InlineError message={errors.cost} />
              <Txt size={12} color={theme.muted}>一起商量一个够得着的小目标，比昂贵的奖励更重要。</Txt>
            </View>

            <View style={styles.notice}>
              <Txt size={19}>✨</Txt>
              <View style={styles.noticeText}>
                <Txt size={13} weight="700" color={theme.purpleDark}>陪伴，也是一份好奖励</Txt>
                <Txt size={12} color={theme.muted} style={styles.bodyText}>
                  一次亲子野餐、一个睡前故事，都可以成为心愿。保存心愿不会扣星，兑换时才会扣除。
                </Txt>
              </View>
            </View>

            {reward && (
              <View style={styles.section}>
                <Txt size={12} color={theme.muted}>修改只影响之后的兑换，已经发生的兑换记录保持不变。</Txt>
                <Button
                  label={reward.archived ? '心愿已归档，兑换记录仍保留' : '归档这个心愿'}
                  variant="ghost"
                  icon="archive"
                  disabled={saving || reward.archived}
                  onPress={() => { Keyboard.dismiss(); setMessage(null); setConfirmArchive(true); }}
                  style={styles.archiveButton}
                />
              </View>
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
          onPress={() => { if (confirmArchive && reward) void persist({ ...reward, archived: true }); else save(); }}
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
  preview: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 18, borderRadius: 20, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.line },
  previewIcon: { width: 66, height: 66, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  previewText: { flex: 1, minWidth: 0 },
  previewTitle: { marginTop: 7, lineHeight: 24 },
  previewNote: { marginTop: 5, lineHeight: 18 },
  starBadge: { alignSelf: 'flex-start', marginTop: 12, backgroundColor: theme.purpleLight, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  fieldGroup: { gap: 7 },
  section: { gap: 11 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: { flexBasis: '29%', flexGrow: 1, minWidth: 76, minHeight: 79, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', gap: 5 },
  iconSelected: { borderColor: theme.purple },
  selectionMark: { position: 'absolute', right: 5, top: 5, width: 16, height: 16, borderRadius: 8, backgroundColor: theme.purple, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 15, borderRadius: 17, backgroundColor: theme.purpleLight },
  noticeText: { flex: 1 },
  bodyText: { lineHeight: 21, marginTop: 4 },
  archiveButton: { minHeight: 44, alignSelf: 'flex-start' },
  archiveCard: { padding: 20, gap: 10, borderRadius: 18, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.line },
  errorBanner: { backgroundColor: theme.redLight, padding: 12, borderRadius: 12 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: theme.line },
  cancelButton: { minWidth: 90, minHeight: 48, flexGrow: 1 },
  saveButton: { minWidth: 140, minHeight: 48, flexGrow: 2 },
  busy: { opacity: 0.65 },
  pressed: { opacity: 0.72 },
});
