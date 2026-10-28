import React, { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { theme } from '../theme';
import type { AppData } from '../types';
import { Button, Field, Txt } from './ui';

type Props = {
  data: AppData;
  onSave: (data: AppData) => Promise<void>;
  onClose: () => void;
};

type Errors = Partial<Record<'childName' | 'afterDays' | 'stars', string>>;

function integerInRange(value: string, minimum: number, maximum: number) {
  if (!/^\d+$/.test(value.trim())) return null;
  const number = Number(value.trim());
  return Number.isInteger(number) && number >= minimum && number <= maximum ? number : null;
}

export default function RulesEditor({ data, onSave, onClose }: Props) {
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
    if (!childName.trim()) nextErrors.childName = '请填写孩子的名字或昵称。';
    else if (childName.trim().length > 20) nextErrors.childName = '名字或昵称最多 20 个字。';
    if (enabled && validDays === null) nextErrors.afterDays = '请输入 2～14 的整数。';
    if (enabled && validStars === null) nextErrors.stars = '请输入 1～10 的整数。';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setMessage('还有几处需要调整，请查看表单中的提示。');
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
        : '暂时没能保存，请再试一次。你的填写内容还在。');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <View style={styles.heroIcon}><Txt size={28}>🌟</Txt></View>
        <View style={styles.headingText}>
          <Txt size={21} weight="800">一起约定成长规则</Txt>
          <Txt size={13} color={theme.muted} style={styles.subtitle}>多一点鼓励，让每一步努力都被看见。</Txt>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View pointerEvents={saving ? 'none' : 'auto'} style={[styles.form, saving && styles.busy]}>
          <View style={styles.fieldGroup}>
            <Field label="孩子的名字或昵称" value={childName} onChangeText={value => updateField('childName', value)} placeholder="怎样称呼这位小小成长家？" maxLength={20} />
            <InlineError message={errors.childName} />
            <Txt size={12} color={theme.muted}>不必使用真实姓名，一个亲切的昵称就很好。</Txt>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <Txt size={15} weight="800">星星怎样获得？</Txt>
              <View style={styles.smallBadge}><Txt size={11} weight="700" color={theme.purpleDark}>每天最多 2 颗</Txt></View>
            </View>
            <View style={styles.earningCard}>
              <View style={styles.ruleRow}>
                <View style={[styles.ruleNumber, { backgroundColor: theme.yellowLight }]}><Txt size={17} weight="800" color="#A77B2E">+1</Txt></View>
                <View style={styles.ruleText}>
                  <Txt size={14} weight="700">完成今天的小约定</Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>完成当天全部必做任务，获得 1 颗星。</Txt>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.ruleRow}>
                <View style={[styles.ruleNumber, { backgroundColor: theme.purpleLight }]}><Txt size={17} weight="800" color={theme.purpleDark}>+1</Txt></View>
                <View style={styles.ruleText}>
                  <Txt size={14} weight="700">为特别的努力鼓掌</Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>家长每天可额外奖励 1 颗星，记下值得表扬的小进步。</Txt>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.restCard}>
            <Txt size={23}>🌿</Txt>
            <View style={styles.ruleText}>
              <Txt size={14} weight="700" color={theme.green}>休息，也是成长的一部分</Txt>
              <Txt size={12} color={theme.muted} style={styles.bodyText}>
                生病时可以设置休息日，当天不扣星。休息会中断连续完成和连续未完成的计数，下一次从头开始。
              </Txt>
            </View>
          </View>

          <View style={styles.penaltyCard}>
            <View style={styles.switchRow}>
              <View style={styles.ruleText}>
                <Txt size={15} weight="800">连续未完成时扣星</Txt>
                <Txt size={12} color={theme.muted} style={styles.bodyText}>可选规则，默认关闭。不扣星也能养成好习惯。</Txt>
              </View>
              <Switch
                value={enabled}
                onValueChange={togglePenalty}
                disabled={saving}
                accessibilityLabel="开启连续未完成扣星规则"
                accessibilityHint="可选，默认关闭。修改从明天起生效，不改变今天和过去的记录。"
                trackColor={{ false: '#DDE0EA', true: theme.purple }}
                thumbColor={theme.surface}
                ios_backgroundColor="#DDE0EA"
                style={styles.switch}
              />
            </View>

            {enabled ? (
              <View style={styles.section}>
                <View style={styles.divider} />
                <View style={styles.numberFields}>
                  <View style={styles.numberField}>
                    <Field label="连续未完成天数" value={afterDays} onChangeText={value => updateField('afterDays', value)} placeholder="2～14 天" keyboardType="number-pad" />
                    <InlineError message={errors.afterDays} />
                    <Txt size={11} color={theme.muted}>至少 2 天，最多 14 天</Txt>
                  </View>
                  <View style={styles.numberField}>
                    <Field label="每次扣除星星" value={stars} onChangeText={value => updateField('stars', value)} placeholder="1～10 颗" keyboardType="number-pad" />
                    <InlineError message={errors.stars} />
                    <Txt size={11} color={theme.muted}>至少 1 颗，最多 10 颗</Txt>
                  </View>
                </View>
                <View style={styles.penaltyPreview} accessibilityLiveRegion="polite">
                  <Txt size={13} weight="700" color={theme.purpleDark}>
                    {validDays !== null && validStars !== null
                      ? `每连续 ${validDays} 天未完成，扣 ${validStars} 颗星`
                      : '填好天数和星星，一起把约定说清楚'}
                  </Txt>
                  <Txt size={12} color={theme.muted} style={styles.bodyText}>
                    连续未完成当天必做任务，每满约定天数扣一次；继续未完成，每再满一个周期再扣一次，不会逐日重复扣除。星星不够时只扣至 0，不会欠星星。
                  </Txt>
                </View>
                <Txt size={12} color={theme.muted} style={styles.bodyText}>建议先和孩子商量好，用温和的小约定代替责备。</Txt>
              </View>
            ) : (
              <View style={styles.offNote}>
                <Txt size={12} color={theme.green} style={styles.bodyText}>未开启 · 未完成任务不会因为这项规则扣星，明天还可以继续努力。</Txt>
              </View>
            )}
          </View>

          <View style={styles.effectiveNotice}>
            <View style={styles.tomorrowBadge}><Txt size={11} weight="700" color={theme.purpleDark}>明天生效</Txt></View>
            <Txt size={12} color={theme.muted} style={styles.bodyText}>
              开启、关闭或调整扣星规则，都从明天开始。今天和过去的每日规则、打卡与星星记录保持不变。
            </Txt>
          </View>
        </View>
      </ScrollView>

      {message && <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBanner}><Txt size={13} color={theme.red}>{message}</Txt></View>}
      <View style={styles.footer}>
        <Button label="取消" variant="ghost" disabled={saving} onPress={onClose} style={styles.cancelButton} />
        <Button label={saving ? '保存中…' : '保存'} icon="check" disabled={saving} onPress={() => { void save(); }} style={styles.saveButton} />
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
  heroIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: theme.yellowLight, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1 },
  subtitle: { marginTop: 5, lineHeight: 20 },
  scroll: { flexGrow: 0, flexShrink: 1 },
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
  switch: { minWidth: 52, minHeight: 44 },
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
