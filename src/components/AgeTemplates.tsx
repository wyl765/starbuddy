import React, { useState } from 'react';
import { View } from 'react-native';
import { ageBand, missingHabits, validAge } from '../ageTemplates';
import { t } from '../i18n';
import { planOptions } from '../onboarding';
import { theme } from '../theme';
import type { AppData } from '../types';
import { Button, Card, Field, Txt } from './ui';

function parseAge(text: string) {
  return /^\d{1,2}$/.test(text) && validAge(Number(text)) ? Number(text) : undefined;
}

export function useAgePlan(initial?: number) {
  const [text, setText] = useState(initial?.toString() ?? '');
  const age = parseAge(text);
  const options = planOptions(age);
  const [habitIds, setHabits] = useState(options.habitIds);
  const [wishId, setWish] = useState(options.wishId);
  const invalid = text !== '' && age === undefined;
  function change(value: string) {
    setText(value);
    const next = parseAge(value);
    if (age !== undefined && next !== undefined && ageBand(age) === ageBand(next)) return;
    const plan = planOptions(next);
    setHabits(plan.habitIds);
    setWish(plan.wishId);
  }
  return { ...options, age, field: { text, change, invalid, age }, habitIds, setHabits, wishId, setWish };
}

function heading(age: number) {
  return t(`为 ${age} 岁推荐`, `Recommended for age ${age}`);
}

export function AgeField({ field, editing = false, disabled }: {
  field: ReturnType<typeof useAgePlan>['field']; editing?: boolean; disabled: boolean;
}) {
  return <View pointerEvents={disabled ? 'none' : 'auto'} style={{ gap: 8 }}>
    <Field label={t('年龄（岁）', 'Age (years)')} keyboardType="number-pad" value={field.text}
      placeholder={t('选填，2～18 岁', 'Optional, 2–18')} onChangeText={field.change} />
    {field.invalid ? <Txt accessibilityRole="alert" color={theme.red}>{t('请输入 2～18 的整数，或留空。', 'Enter a whole number from 2 to 18 or leave blank.')}</Txt>
      : field.age === undefined ? <Txt size={13} color={theme.muted}>{t('填写年龄，获取适合孩子的推荐。', 'Enter an age for personalized suggestions.')}</Txt>
      : !editing && <Txt weight="800" color={theme.purpleDark}>{heading(field.age)}</Txt>}
  </View>;
}

export function Suggestions({ data, age, busy, onAppend, editing = false }: {
  data: AppData; age: number; busy: boolean; onAppend: () => Promise<void>; editing?: boolean;
}) {
  const [error, setError] = useState('');
  const missing = missingHabits(data, age);
  return <View style={{ gap: 9, padding: 14, backgroundColor: theme.purpleLight, borderRadius: 18 }}>
    <Txt weight="800" color={theme.purpleDark}>{heading(age)}</Txt>
    {missing.length ? <>
      <Txt>{missing.map(task => task.title).join(t('、', ' · '))}</Txt>
      <Txt size={12} color={theme.muted}>{t('从今天起添加为每日必做，不改已有任务、心愿和历史。', 'Add daily tasks starting today. Existing tasks, wishes and history stay unchanged.')}</Txt>
      <Button disabled={busy}
        label={editing ? t('保存并追加推荐任务', 'Save and add suggested tasks') : t(`追加 ${age} 岁推荐任务`, `Add tasks for age ${age}`)}
        onPress={() => {
          setError('');
          void onAppend().catch((e: unknown) => setError(e instanceof Error ? e.message : t('添加失败，请重试。', 'Couldn’t add tasks. Try again.')));
        }} />
    </> : <Txt color={theme.green}>{t('没有需要补充的任务。', 'No tasks to add.')}</Txt>}
    {!!error && <Txt accessibilityRole="alert" color={theme.red}>{error}</Txt>}
  </View>;
}

export function TemplateSettings({ data, busy, onAppend }: {
  data: AppData; busy: boolean; onAppend: () => Promise<void>;
}) {
  if (data.age === undefined) return <Card><Txt>{t(`在「编辑孩子」中填写${data.childName}的年龄，即可查看推荐任务。`,
    `Enter ${data.childName}’s age in “Edit child” to see suggested tasks.`)}</Txt></Card>;
  return <Suggestions data={data} age={data.age} busy={busy} onAppend={onAppend} />;
}
