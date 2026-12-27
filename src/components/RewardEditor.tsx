import React, { useRef, useState } from 'react';
import { t } from '../i18n';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { createId } from '../engine';
import { rewardMeta, theme } from '../theme';
import type { CollectionTheme, Reward, RewardIcon } from '../types';
import { collections } from '../collections';
import { Button, Field, Txt } from './ui';

type Props = {
  reward: Reward | null;
  collection: CollectionTheme;
  onSave: (reward: Reward) => Promise<void>;
  onClose: () => void;
};

type Errors = Partial<Record<'title' | 'note' | 'cost', string>>;
const ICONS: RewardIcon[] = ['gift', 'toy', 'snack', 'trip', 'book', 'heart'];

export default function RewardEditor(props: Props) {
  return <RewardForm key={props.reward?.id ?? 'new-reward'} {...props} />;
}

function RewardForm({ reward, collection, onSave, onClose }: Props) {
  const collectible = collections[collection];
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

  function cancel() {
    if (savingRef.current) return;
    if (confirmArchive) {
      setConfirmArchive(false);
      setMessage(null);
    } else {
      onClose();
    }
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
        : t('暂时没能保存，请再试一次。你的填写内容还在。', 'Couldn’t save. Your entries are still here. Try again.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function save() {
    if (savingRef.current) return;
    const nextErrors: Errors = {};
    const stars = Number(cost.trim());
    if (!title.trim()) nextErrors.title = t('请写下一个孩子期待的小心愿。', 'Enter a wish your child looks forward to.');
    else if (title.trim().length > 30) nextErrors.title = t('心愿名称最多 30 个字。', 'Use up to 30 characters for the wish name.');
    if (note.length > 100) nextErrors.note = t('心愿说明最多 100 个字。', 'Use up to 100 characters for the wish note.');
    if (!/^\d+$/.test(cost.trim()) || !Number.isInteger(stars) || stars < 1 || stars > 999) {
      nextErrors.cost = t('请输入 1～999 的整数。', 'Enter a whole number from 1 to 999.');
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setMessage(t('还有几处需要调整，请查看表单中的提示。', 'Check the highlighted fields.'));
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
      {confirmArchive && reward ? (
        <View style={styles.form}>
          <View style={styles.heading}>
            <View style={[styles.heroIcon, { backgroundColor: meta.bg }]}><Txt size={28}>💌</Txt></View>
            <View style={styles.headingText}>
              <Txt size={18} weight="800">{t('把这个心愿收起来？', 'Archive this wish?')}</Txt>
              <Txt size={13} color={theme.muted} style={styles.subtitle}>{t('心愿可以换，已经兑现的快乐会留下。', 'Wishes change. Past rewards stay.')}</Txt>
            </View>
          </View>
          <View style={styles.archiveCard}>
            <Txt size={17} weight="700">{reward.title}</Txt>
            <Txt size={14} color={theme.muted} style={styles.bodyText}>
              {t(`归档后，这个心愿不再出现在可兑换列表中。以前的兑换记录和${collectible.name}收支都会保留，不会自动退还已兑换的${collectible.name}。`, `This wish will no longer be available to redeem. Past redemptions and transactions stay in your history. Spent ${collectible.name} won’t be refunded automatically.`)}
            </Txt>
            <Txt size={12} color={theme.muted} style={styles.bodyText}>
              {t('这次只进行归档，不会保存尚未提交的编辑内容。', 'Archiving won’t save your latest edits.')}
            </Txt>
          </View>
        </View>
      ) : (
          <View pointerEvents={saving ? 'none' : 'auto'} style={[styles.form, saving && styles.busy]}>
            <View style={styles.preview}>
              <View style={[styles.previewIcon, { backgroundColor: meta.bg }]}><Txt size={31}>{meta.emoji}</Txt></View>
              <View style={styles.previewText}>
                <Txt size={11} weight="700" color={theme.muted}>{t('孩子的心愿卡', 'Wish card')}</Txt>
                <Txt size={17} weight="800" style={styles.previewTitle}>{title.trim() || t('一个值得期待的小心愿', 'Something to look forward to')}</Txt>
                {note.trim() ? <Txt size={12} color={theme.muted} style={styles.previewNote}>{note.trim()}</Txt> : null}
                <View style={styles.starBadge}><Txt size={13} weight="700" color={theme.purpleDark}>{collectible.symbol}  {previewCost ?? '—'} {collectible.unit}{previewCost === 1 ? t(collectible.name, collectible.shortName.toLowerCase()) : collectible.name}</Txt></View>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Field label={t('心愿名称', 'Wish name')} value={title} onChangeText={value => updateField('title', value)} placeholder={t('例如：和爸爸妈妈去一次动物园', 'A family trip to the zoo')} maxLength={30} />
              <InlineError message={errors.title} />
            </View>
            <View style={styles.fieldGroup}>
              <Field label={t('心愿说明（选填）', 'Note (optional)')} value={note} onChangeText={value => updateField('note', value)} placeholder={t('例如：选一个晴朗的周末，一起出发', 'Pick a sunny weekend to go together')} maxLength={100} />
              <InlineError message={errors.note} />
            </View>

            <View style={styles.section}>
              <Txt size={14} weight="700">{t('选一个小图标', 'Choose an icon')}</Txt>
              <View style={styles.iconGrid}>
                {ICONS.map(value => {
                  const item = rewardMeta[value];
                  const selected = icon === value;
                  return (
                    <Pressable
                      key={value}
                      disabled={saving}
                      accessibilityRole="radio"
                      accessibilityLabel={t(`${item.label}图标`, `${item.label} icon`)}
                      accessibilityState={{ checked: selected, disabled: saving }}
                      onPress={() => { if (!savingRef.current) setIcon(value); }}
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
              <Field label={t(`兑换需要的${collectible.name}`, `Cost in ${collectible.name}`)} value={cost} onChangeText={value => updateField('cost', value)} placeholder={t('1～999', '1–999')} keyboardType="number-pad" />
              <InlineError message={errors.cost} />
              <Txt size={12} color={theme.muted}>{t('一起商量一个够得着的小目标，比昂贵的奖励更重要。', 'Choose a goal your child can reach. Rewards don’t need to be expensive.')}</Txt>
            </View>

            <View style={styles.notice}>
              <Txt size={19}>✨</Txt>
              <View style={styles.noticeText}>
                <Txt size={13} weight="700" color={theme.purpleDark}>{t('陪伴，也是一份好奖励', 'Time together is a reward, too')}</Txt>
                <Txt size={12} color={theme.muted} style={styles.bodyText}>
                  {t(`一次亲子野餐、一个睡前故事，都可以成为心愿。保存心愿不会${collectible.deduct}，兑换时才会扣除。`, `Try a family picnic or a bedtime story. You only spend ${collectible.name} when you redeem a wish, not when you save it.`)}
                </Txt>
              </View>
            </View>

            {reward && (
              <View style={styles.section}>
                <Txt size={12} color={theme.muted}>
                  {reward.archived
                    ? t('心愿已归档，兑换记录仍保留。恢复会重新启用已保存的心愿，不包含未保存的编辑。', 'Archived. Past redemptions are safe. Restoring uses the last saved version, not your unsaved edits.')
                    : t('修改只影响之后的兑换，已经发生的兑换记录保持不变。', 'Changes apply to future redemptions only. Past redemptions stay the same.')}
                </Txt>
                <Button
                  label={reward.archived ? t('恢复心愿', 'Restore wish') : t('归档这个心愿', 'Archive wish')}
                  variant={reward.archived ? 'secondary' : 'ghost'}
                  icon={reward.archived ? 'rotate-ccw' : 'archive'}
                  disabled={saving}
                  onPress={() => {
                    if (savingRef.current) return;
                    if (reward.archived) {
                      void persist({ ...reward, archived: false });
                    } else {
                      Keyboard.dismiss();
                      setMessage(null);
                      setConfirmArchive(true);
                    }
                  }}
                  style={styles.archiveButton}
                />
              </View>
            )}
          </View>
      )}

      {message && <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBanner}><Txt size={13} color={theme.red}>{message}</Txt></View>}
      <View style={styles.footer}>
        <Button label={confirmArchive ? t('继续编辑', 'Keep editing') : t('取消', 'Cancel')} variant="ghost" disabled={saving} onPress={cancel} style={styles.cancelButton} />
        <Button
          label={saving ? (confirmArchive ? t('归档中…', 'Archiving…') : t('保存中…', 'Saving…')) : confirmArchive ? t('确认归档', 'Archive') : t('保存', 'Save')}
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
  root: { width: '100%', gap: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  heroIcon: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1 },
  subtitle: { marginTop: 5, lineHeight: 20 },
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
