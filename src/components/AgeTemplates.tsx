import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ageGroups, ageTemplate, missingHabits, type AgeGroup } from '../ageTemplates';
import { t } from '../i18n';
import { defaultHabits, planOptions, wishes as defaultWishes } from '../onboarding';
import { theme } from '../theme';
import type { AppData } from '../types';
import { Button, Card, Txt } from './ui';

export function useAgePlan() {
  const [group, setGroup] = useState<AgeGroup>();
  const [habitIds, setHabits] = useState(defaultHabits);
  const [wishId, setWish] = useState(defaultWishes[0].id);
  const { habits, wishes } = planOptions(group);
  function selectGroup(next?: AgeGroup) {
    const options = planOptions(next);
    setGroup(next);
    setHabits(options.habitIds);
    setWish(options.wishId);
  }
  return { group, habits, wishes, habitIds, setHabits, wishId, setWish, selectGroup };
}

export function AgeCards({ group, onChange, disabled, scope }: {
  group?: AgeGroup; onChange: (group?: AgeGroup) => void; disabled: boolean; scope: 'welcome' | 'child' | 'settings';
}) {
  return <View style={{ gap: 8 }}>
    <Txt weight="700">{t('分龄推荐', 'Plans by age')}</Txt>
    <View style={styles.row}>
      {ageGroups.map((id, index) => {
        const { emoji, label, ages } = ageTemplate(id);
        const selected = group === id;
        const color = selected ? theme.purpleDark : theme.ink;
        return <Pressable key={id} testID={`${scope}-template-${id}`} accessibilityRole="button"
          accessibilityLabel={`${label} · ${ages}`} accessibilityState={{ selected, disabled }} disabled={disabled}
          onPress={() => onChange(selected ? undefined : id)}
          style={[styles.tile, { backgroundColor: [theme.yellowLight, theme.greenLight, theme.redLight][index] }, selected && styles.selected]}>
          <Txt size={24}>{emoji}</Txt>
          <Txt size={12} weight="800" color={color} style={styles.center}>{label}</Txt>
          <Txt size={11} color={theme.muted}>{ages}</Txt>
          {selected && <Txt style={styles.tick} color={theme.purpleDark} weight="800">✓</Txt>}
        </Pressable>;
      })}
    </View>
    {scope !== 'settings' && <Txt size={12} color={theme.muted}>{group
      ? t('已选好习惯和心愿，可再调整。再点一次恢复默认。', 'Adjust the habits and wish below. Tap again to restore the defaults.')
      : t('选一张卡片，预选适龄习惯和心愿。', 'Pick a card to start with suggested habits and a wish.')}</Txt>}
  </View>;
}

export function TemplateSettings({ data, busy, onAppend }: {
  data: AppData; busy: boolean; onAppend: (group: AgeGroup) => Promise<void>;
}) {
  const [group, setGroup] = useState<AgeGroup>();
  const [error, setError] = useState('');
  const missing = group ? missingHabits(data, group) : [];
  return <Card style={{ gap: 10 }}>
    <AgeCards scope="settings" group={group} disabled={busy} onChange={next => { setGroup(next); setError(''); }} />
    <Txt size={12} color={theme.muted}>{t(`只为${data.childName}补充从今天起的每日必做任务，不改已有任务、心愿或历史。`,
      `Add required daily tasks for ${data.childName} starting today. Existing tasks, wishes and history stay as they are.`)}</Txt>
    {group && (missing.length ? <>
      <Txt size={14}>{missing.map(task => task.title).join(t('、', ' · '))}</Txt>
      <Button disabled={busy} label={t(`添加 ${missing.length} 项推荐任务`, `Add ${missing.length} suggested ${missing.length === 1 ? 'task' : 'tasks'}`)}
        onPress={() => {
          setError('');
          void onAppend(group).catch((e: unknown) => setError(e instanceof Error ? e.message : t('添加失败，请重试。', 'Couldn’t add tasks. Try again.')));
        }} />
    </> : <Txt color={theme.green}>{t('没有需要补充的任务。', 'No tasks to add.')}</Txt>)}
    {!!error && <Txt accessibilityRole="alert" color={theme.red}>{error}</Txt>}
  </Card>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  tile: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  center: { textAlign: 'center' },
  selected: { borderColor: theme.purple, backgroundColor: theme.purpleLight },
  tick: { position: 'absolute', right: 5, top: 3 },
});
