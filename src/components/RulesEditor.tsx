import React, { useRef, useState } from 'react';
import { t } from '../i18n';
import { Keyboard, StyleSheet, View } from 'react-native';
import { theme } from '../theme';
import type { AppData } from '../types';
import { Button, Field, Toggle, Txt } from './ui';
import { getCollection } from '../collections';

type Props = {
  data: AppData;
  otherNames: string[];
  onSave: (data: AppData) => Promise<void>;
  onClose: () => void;
};

type Errors = Partial<Record<'childName' | 'afterDays' | 'stars', string>>;

function integerInRange(value: string, minimum: number, maximum: number) {
  if (!/^\d+$/.test(value.trim())) return null;
  const number = Number(value.trim());
  return Number.isInteger(number) && number >= minimum && number <= maximum ? number : null;
}

export default function RulesEditor({ data, otherNames, onSave, onClose }: Props) {
  const collection = getCollection(data);
  const [childName, setChildName] = useState(data.childName);
  const [enabled, setEnabled] = useState(data.settings.penalty.enabled ?? false);
  const [afterDays, setAfterDays] = useState(String(data.settings.penalty.afterDays ?? 3));
  const [stars, setStars] = useState(String(data.settings.penalty.stars ?? 1));
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const validDays = integerInRange(afterDays, 2, 14);
  const validStars = integerInRange(stars, 1, 10);

  function updateField(field: keyof Errors, value: string) {
    if (savingRef.current) return;
    ({ childName: setChildName, afterDays: setAfterDays, stars: setStars })[field](value);
    setErrors(current => ({ ...current, [field]: undefined }));
    setMessage(null);
  }

  function togglePenalty(value: boolean) {
    if (savingRef.current) return;
    setEnabled(value);
    setErrors(current => ({ childName: current.childName }));
    setMessage(null);
  }

  async function save() {
    if (savingRef.current) return;
    const nextErrors: Errors = {};
    if (!childName.trim()) nextErrors.childName = t('请填写孩子的名字或昵称。', 'Enter your child’s name or nickname.');
    else if (childName.trim().length > 20) nextErrors.childName = t('名字或昵称最多 20 个字。', 'Use up to 20 characters for the name.');
    else if (otherNames.includes(childName.trim())) nextErrors.childName = t('这个名字已有人使用，请换一个昵称。', 'That name is taken. Try another nickname.');
    if (enabled && validDays === null) nextErrors.afterDays = t('请输入 2～14 的整数。', 'Enter a whole number from 2 to 14.');
    if (enabled && validStars === null) nextErrors.stars = t('请输入 1～10 的整数。', 'Enter a whole number from 1 to 10.');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setMessage(t('还有几处需要调整，请查看表单中的提示。', 'Check the highlighted fields.'));
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setMessage(null);
    Keyboard.dismiss();
    const penalty = enabled
      ? { ...data.settings.penalty, enabled: true, afterDays: validDays!, stars: validStars! }
      : { ...data.settings.penalty, enabled: false };
    try {
      await onSave({
        ...data,
        childName: childName.trim(),
        settings: { ...data.settings, penalty },
      });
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

  return (
    <View style={styles.root}>
        <View pointerEvents={saving ? 'none' : 'auto'} style={[styles.form, saving && styles.busy]}>
          <Txt size={13} color={theme.muted}>{t('多一点鼓励，让每一步努力都被看见。', 'Celebrate every step, big or small.')}</Txt>
          <View style={styles.fieldGroup}>
            <Field label={t('孩子的名字或昵称', 'Child’s name or nickname')} value={childName} onChangeText={value => updateField('childName', value)} placeholder={t('怎样称呼这位小小成长家？', 'What should we call them?')} maxLength={20} />
            <InlineError message={errors.childName} />
            <Txt size={12} color={theme.muted}>{t('不必使用真实姓名，一个亲切的昵称就很好。', 'A nickname is fine. No real name needed.')}</Txt>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <Txt size={15} weight="800">{t(`${collection.name}怎样获得？`, `How to earn ${collection.name}`)}</Txt>
              <View style={styles.smallBadge}><Txt size={11} weight="700" color={theme.purpleDark}>{t('逐笔累加', 'Adds up')}</Txt></View>
            </View>
            <View style={styles.earningCard}>
              <View style={styles.ruleRow}>
                <View style={[styles.ruleNumber, { backgroundColor: theme.yellowLight }]}><Txt size={17} weight="800" color="#A77B2E">+1</Txt></View>
                <View style={styles.ruleText}>
                  <Txt size={14} weight="700">{t('完成今天的小约定', 'Finish today’s tasks')}</Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>{t(`完成当天全部必做任务，获得 1 ${collection.unit}${collection.name}。`, `Complete all required tasks for the day to earn 1 ${collection.shortName.toLowerCase()}.`)}</Txt>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.ruleRow}>
                <View style={[styles.ruleNumber, { backgroundColor: theme.purpleLight }]}><Txt size={17} weight="800" color={theme.purpleDark}>＋</Txt></View>
                <View style={styles.ruleText}>
                  <Txt size={14} weight="700">{t('为特别的努力鼓掌', 'Celebrate extra effort')}</Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>{t(`家长可多次奖励，每次 1–99 ${collection.unit}${collection.name}，记下值得表扬的小进步。`, `Parents can give 1–99 ${collection.name} at a time, as often as they like, and note what went well.`)}</Txt>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.restCard}>
            <Txt size={23}>🌿</Txt>
            <View style={styles.ruleText}>
              <Txt size={14} weight="700" color={theme.green}>{t('休息，也是成长的一部分', 'Rest is part of growing')}</Txt>
              <Txt size={12} color={theme.muted} style={styles.bodyText}>
                {t(`休息日不${collection.deduct}，连续坚持天数暂停，连续未完成天数清零。`, `Rest days pause your streak and reset the missed-day count. You won’t lose any ${collection.name}.`)}
              </Txt>
            </View>
          </View>

          <View style={styles.penaltyCard}>
            <View style={styles.switchRow}>
              <View style={styles.ruleText}>
                <Txt size={15} weight="800">{t(`连续未完成时${collection.deduct}`, 'Deductions for missed days')}</Txt>
                <Txt size={12} color={theme.muted} style={styles.bodyText}>{t(`可选规则，默认关闭。不${collection.deduct}也能养成好习惯。`, 'Optional and off by default. You can build habits without deductions.')}</Txt>
              </View>
              <Toggle
                testID="penalty-enabled-switch"
                value={enabled}
                onValueChange={togglePenalty}
                disabled={saving}
                label={t(`开启连续未完成${collection.deduct}规则`, `Deduct ${collection.name} for consecutive missed days`)}
                hint={t('可选，默认关闭。修改从明天起生效，不改变今天和过去的记录。', 'Optional and off by default. Changes start tomorrow and won’t affect today or earlier records.')}
              />
            </View>

            {enabled ? (
              <View style={styles.section}>
                <View style={styles.divider} />
                <View style={styles.numberFields}>
                  <View style={styles.numberField}>
                    <Field label={t('连续未完成天数', 'Days in a row')} value={afterDays} onChangeText={value => updateField('afterDays', value)} placeholder={t('2～14 天', '2–14 days')} keyboardType="number-pad" />
                    <InlineError message={errors.afterDays} />
                    <Txt size={11} color={theme.muted}>{t('至少 2 天，最多 14 天', '2 to 14 days')}</Txt>
                  </View>
                  <View style={styles.numberField}>
                    <Field label={t(`每次扣除${collection.name}`, 'Deduct per cycle')} value={stars} onChangeText={value => updateField('stars', value)} placeholder={t(`1～10 ${collection.unit}`, '1–10')} keyboardType="number-pad" />
                    <InlineError message={errors.stars} />
                    <Txt size={11} color={theme.muted}>{t(`至少 1 ${collection.unit}，最多 10 ${collection.unit}`, `1 to 10 ${collection.name}`)}</Txt>
                  </View>
                </View>
                <View style={styles.penaltyPreview} accessibilityLiveRegion="polite">
                  <Txt size={13} weight="700" color={theme.purpleDark}>
                    {validDays !== null && validStars !== null
                      ? t(`每连续 ${validDays} 天未完成，扣 ${validStars} ${collection.unit}${collection.name}`, `Deduct ${validStars} ${validStars === 1 ? collection.shortName.toLowerCase() : collection.name} for every ${validDays} missed days in a row`)
                      : t(`填好天数和${collection.name}，一起把约定说清楚`, `Enter the number of days and ${collection.name}.`)}
                  </Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>
                    {t(`连续未完成当天必做任务，每满约定天数扣一次；继续未完成，每再满一个周期再扣一次，不会逐日重复扣除。${collection.name}不够时只扣至 0，不会欠${collection.name}。`, 'A day counts as missed if any required task is unfinished. Deductions apply once per full cycle, not every day. Your balance can’t go below zero.')}
                  </Txt>
                </View>
                <Txt size={12} color={theme.muted} style={styles.bodyText}>{t('建议先和孩子商量好，用温和的小约定代替责备。', 'Agree on a small, fair goal with your child first.')}</Txt>
              </View>
            ) : (
              <View style={styles.offNote}>
                <Txt size={12} color={theme.green} style={styles.bodyText}>{t(`未开启 · 保存后，从明天起不因连续未完成${collection.deduct}。每一天都可以重新开始。`, 'Off · Save to stop deductions for missed days starting tomorrow. Every day is a fresh start.')}</Txt>
              </View>
            )}
          </View>

          <View style={styles.effectiveNotice}>
            <View style={styles.tomorrowBadge}><Txt size={11} weight="700" color={theme.purpleDark}>{t('明天生效', 'Starts tomorrow')}</Txt></View>
            <Txt size={12} color={theme.muted} style={styles.bodyText}>
              {t(`开启、关闭或调整${collection.deduct}规则，都从明天开始。今天和过去的每日规则、打卡与${collection.name}记录保持不变。`, `All changes to deductions start tomorrow. Rules, check-ins and ${collection.name} for today and earlier days stay the same.`)}
            </Txt>
          </View>
        </View>

      {message && <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBanner}><Txt size={13} color={theme.red}>{message}</Txt></View>}
      <View style={styles.footer}>
        <Button label={t('取消', 'Cancel')} variant="ghost" disabled={saving} onPress={() => { if (!savingRef.current) onClose(); }} style={styles.cancelButton} />
        <Button label={saving ? t('保存中…', 'Saving…') : t('保存', 'Save')} icon="check" disabled={saving} onPress={() => { void save(); }} style={styles.saveButton} />
      </View>
    </View>
  );
}

function InlineError({ message }: { message?: string }) {
  return message ? <View accessibilityLiveRegion="polite"><Txt size={12} color={theme.red}>{message}</Txt></View> : null;
}

const styles = StyleSheet.create({
  root: { width: '100%', gap: 18 },
  form: { gap: 20, paddingBottom: 2 },
  fieldGroup: { gap: 7 },
  section: { gap: 13 },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  smallBadge: { backgroundColor: theme.purpleLight, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  earningCard: { padding: 16, borderWidth: 1, borderColor: theme.line, borderRadius: 18, gap: 15 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ruleNumber: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  ruleText: { flex: 1 },
  bodyText: { lineHeight: 21, marginTop: 4 },
  divider: { height: 1, backgroundColor: theme.line },
  restCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: theme.greenLight, padding: 16, borderRadius: 18 },
  penaltyCard: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: theme.line, gap: 14, backgroundColor: theme.surface },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  numberFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  numberField: { flex: 1, flexBasis: 120, minWidth: 120, gap: 7 },
  penaltyPreview: { padding: 13, borderRadius: 13, backgroundColor: theme.purpleLight },
  offNote: { backgroundColor: theme.greenLight, padding: 12, paddingTop: 8, borderRadius: 12 },
  effectiveNotice: { gap: 6, paddingHorizontal: 2 },
  tomorrowBadge: { alignSelf: 'flex-start', backgroundColor: theme.purpleLight, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 9 },
  errorBanner: { backgroundColor: theme.redLight, padding: 12, borderRadius: 12 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: theme.line },
  cancelButton: { minWidth: 90, minHeight: 48, flexGrow: 1 },
  saveButton: { minWidth: 140, minHeight: 48, flexGrow: 2 },
  busy: { opacity: 0.65 },
});
