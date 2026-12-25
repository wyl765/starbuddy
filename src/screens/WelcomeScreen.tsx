import React, { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, Card, Field, Txt, common } from '../components/ui';
import { CompanionArt } from '../components/CompanionArt';
import { taskMeta, theme } from '../theme';
import { collections, defaultExperience } from '../collections';
import { createOnboardingData, defaultHabits, habits, wishes } from '../onboarding';
import type { AppData } from '../types';
import { ExperienceChoices } from '../components/ExperienceEditor';

type Props = {
  onStart: (data: AppData, quick: boolean) => Promise<void>;
  onImport: () => void;
  busy: boolean;
};

export default function WelcomeScreen({ onStart, onImport, busy }: Props) {
  const [childName, setChildName] = useState('');
  const [experience, setExperience] = useState(defaultExperience);
  const [planning, setPlanning] = useState(false);
  const [habitIds, setHabitIds] = useState(defaultHabits);
  const [wishId, setWishId] = useState(wishes[0].id);
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState('3');
  const item = collections[experience.collection];
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const disabled = busy || saving;

  function next() {
    Keyboard.dismiss();
    if (!childName.trim()) return setError('请填写孩子的名字或昵称。');
    setError('');
    setPlanning(true);
  }

  async function start(quick: boolean) {
    if (busy || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    Keyboard.dismiss();
    try {
      const data = createOnboardingData(childName, experience, quick ? undefined : { habitIds, wishId, title, cost });
      await onStart(data, quick);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : '暂时没能保存，请再试一次。你的填写内容还在。');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return <SafeAreaView style={styles.root}>
    <StatusBar style="dark" />
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView key={String(planning)} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <View style={styles.row}>
            <CompanionArt kind={experience.collection} size={54} />
            <View style={{ flex: 1 }}>
              <Txt size={12} color={theme.purpleDark} weight="700">{planning ? '2 / 3 · 定计划' : '1 / 3 · 认识星伴'}</Txt>
              <Txt size={22} weight="800">{planning ? '从小习惯开始' : '欢迎来到星伴'}</Txt>
            </View>
            {planning && <Button label="上一步" variant="ghost" disabled={disabled} style={styles.link} onPress={() => { setError(''); setPlanning(false); }} />}
          </View>
          {!planning ? <>
            <View style={[styles.row, styles.loop]}>
              <Txt size={12} weight="700">✓ 每天必做打卡</Txt>
              <Txt color={theme.purpleDark}>→</Txt>
              <Txt size={12} weight="700" style={{ textAlign: 'center' }}>攒{item.name}{'\n'}伙伴升级</Txt>
              <Txt color={theme.purpleDark}>→</Txt>
              <Txt size={12} weight="700">礼品屋兑心愿</Txt>
            </View>
            <View pointerEvents={disabled ? 'none' : 'auto'}>
            <Field label="孩子的名字或昵称" value={childName} onChangeText={(value) => { setChildName(value); setError(''); }} placeholder="怎样称呼你？" maxLength={20} />
            </View>
            <Txt size={12} color={theme.muted}>昵称 1–20 个字，随时可改。成长记录只保存在本机。</Txt>
            <ExperienceChoices value={experience} onChange={setExperience} disabled={disabled} />
          </> : <>
            <Txt weight="700">每天必做 · 已选 {habitIds.length} 项</Txt>
            <View style={styles.grid}>{habits.map(habit => {
              const checked = habitIds.includes(habit.id);
              const duration = habit.minutes ? `${habit.minutes} 分钟` : '';
              return <Pressable key={habit.id} accessibilityRole="checkbox" accessibilityLabel={[habit.title, duration].filter(Boolean).join(' ')}
                accessibilityState={{ checked, disabled }} aria-checked={checked} disabled={disabled}
                style={[styles.tile, checked && styles.selected]} onPress={() => {
                  setError('');
                  setHabitIds(ids => checked ? ids.filter(id => id !== habit.id) : [...ids, habit.id]);
                }}>
                <Txt size={18}>{habit.id === 'bag' ? '🎒' : taskMeta[habit.icon].emoji}</Txt>
                <View style={{ flex: 1 }}>
                  <Txt size={13} weight="700">{habit.title}</Txt>
                  {!!duration && <Txt size={11} color={theme.muted}>{duration}</Txt>}
                </View>
                <Txt color={theme.purpleDark}>{checked ? '✓' : '＋'}</Txt>
              </Pressable>;
            })}</View>
            <Txt weight="700">第一个小心愿</Txt>
            <View style={styles.grid}>{[...wishes, { id: 'custom', title: '自定义心愿', cost: 0 }].map(wish => {
              const checked = wishId === wish.id;
              const price = wish.cost ? `${wish.cost} ${item.unit}${item.name}` : '自己定数量';
              return <Pressable key={wish.id} accessibilityRole="radio" accessibilityLabel={`${wish.title} ${price}`}
                accessibilityState={{ checked, disabled }} aria-checked={checked} disabled={disabled}
                style={[styles.tile, checked && styles.selected]} onPress={() => { setWishId(wish.id); setError(''); }}>
                <View style={{ flex: 1 }}>
                  <Txt size={13} weight="700">{wish.title}</Txt>
                  <Txt size={12} color={theme.purpleDark}>{price}</Txt>
                </View>
                {checked && <Txt color={theme.purpleDark}>✓</Txt>}
              </Pressable>;
            })}</View>
            {wishId === 'custom' && <View style={styles.row} pointerEvents={disabled ? 'none' : 'auto'}>
              <View style={{ flex: 1 }}><Field label="心愿名称" value={title} maxLength={30} placeholder="想一起做什么？" onChangeText={value => { setTitle(value); setError(''); }} /></View>
              <View style={{ width: 112 }}><Field label="兑换数量" value={cost} keyboardType="number-pad" placeholder="1–999" onChangeText={value => { setCost(value); setError(''); }} /></View>
            </View>}
          </>}
          {!!error && <View accessibilityRole="alert" style={common.error}><Txt color={theme.red}>{error}</Txt></View>}
          <Button label={saving ? '正在保存…' : planning ? '开启星伴' : '下一步'} onPress={planning ? () => void start(false) : next} disabled={disabled} />
          <View style={[styles.row, { justifyContent: 'space-around' }]}>
            <Button label="快速体验" variant="ghost" style={styles.link} onPress={() => void start(true)} disabled={disabled} />
            <Button label="从备份恢复已有记录" variant="ghost" style={styles.link} onPress={onImport} disabled={disabled} />
          </View>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: 12 },
  card: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 12, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loop: { backgroundColor: theme.yellowLight, borderRadius: 16, padding: 10, justifyContent: 'space-around', gap: 2, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 56, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 2, borderColor: theme.line },
  selected: { backgroundColor: theme.purpleLight, borderColor: theme.purple },
  link: { paddingHorizontal: 5 },
});
