import { isEnglish, setLanguage, t, type LanguageSetting } from '../i18n';
import React, { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, Card, Field, Txt, common } from '../components/ui';
import { CompanionArt } from '../components/CompanionArt';
import { taskMeta, theme } from '../theme';
import { collections, defaultExperience } from '../collections';
import { createOnboardingData } from '../onboarding';
import { AgeCards, useAgePlan } from '../components/AgeTemplates';
import type { AppData } from '../types';
import { ExperienceChoices } from '../components/ExperienceEditor';

type Props = {
  onStart: (data: AppData, quick: boolean, language: LanguageSetting) => Promise<void>;
  onImport: () => void;
  busy: boolean;
};

export default function WelcomeScreen({ onStart, onImport, busy }: Props) {
  const [childName, setChildName] = useState('');
  const [preference, setPreference] = useState<LanguageSetting>('auto');
  const [experience, setExperience] = useState(defaultExperience);
  const [planning, setPlanning] = useState(false);
  const { group, habits, wishes, habitIds, setHabits: setHabitIds, wishId, setWish: setWishId, selectGroup } = useAgePlan();
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState('3');
  const item = collections[experience.collection];
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const disabled = busy || saving;

  function next() {
    Keyboard.dismiss();
    if (!childName.trim()) return setError(t('请填写孩子的名字或昵称。', 'Enter your child’s name or nickname.'));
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
      const data = createOnboardingData(childName, experience, quick ? undefined : { group, habitIds, wishId, title, cost });
      await onStart(data, quick, preference);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('暂时没能保存，请再试一次。你的填写内容还在。', 'Couldn’t save. Your changes are still here. Please try again.'));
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
              <Txt size={12} color={theme.purpleDark} weight="700">{planning ? t('2 / 3 · 定计划', '2 / 3 · Make a plan') : t('1 / 3 · 认识星伴', '1 / 3 · Meet your buddy')}</Txt>
              <Txt size={22} weight="800">{planning ? t('从小习惯开始', 'Pick your habits') : t('欢迎来到星伴', 'Hi, StarBuddy!')}</Txt>
            </View>
            {planning ? <Button label={t('上一步', 'Back')} variant="ghost" disabled={disabled} style={styles.link} onPress={() => { setError(''); setPlanning(false); }} /> :
              <Pressable accessibilityRole="button" accessibilityLabel={t('Switch to English', '切换到中文')} hitSlop={6}
                disabled={disabled} style={styles.language} onPress={() => {
                  const next = isEnglish() ? 'zh' : 'en';
                  setError('');
                  setPreference(next);
                  setLanguage(next);
                }}>
                <Txt size={12} weight="800" color={isEnglish() ? theme.muted : theme.purpleDark}>中文</Txt>
                <Txt size={12} color={theme.subtle}>/</Txt>
                <Txt size={12} weight="800" color={isEnglish() ? theme.purpleDark : theme.muted}>EN</Txt>
              </Pressable>}
          </View>
          {!planning ? <>
            <View style={[styles.row, styles.loop]}>
              <Txt size={12} weight="700">{t('✓ 每天必做打卡', '✓ Check in')}</Txt>
              <Txt color={theme.purpleDark}>→</Txt>
              <Txt size={12} weight="700" style={{ textAlign: 'center' }}>{t('攒', 'Earn ')}{item.name}{'\n'}{t('伙伴升级', 'Level up')}</Txt>
              <Txt color={theme.purpleDark}>→</Txt>
              <Txt size={12} weight="700">{t('礼品屋兑心愿', 'Get rewards')}</Txt>
            </View>
            <View pointerEvents={disabled ? 'none' : 'auto'}>
            <Field label={t('孩子的名字或昵称', 'Child’s name or nickname')} value={childName} onChangeText={(value) => { setChildName(value); setError(''); }} placeholder={t('怎样称呼你？', 'What should we call you?')} maxLength={20} />
            </View>
            <Txt size={12} color={theme.muted}>{t('昵称 1–20 个字，随时可改。成长记录只保存在本机。', 'Use 1–20 characters. You can change it anytime. Records stay on this device.')}</Txt>
            <ExperienceChoices value={experience} onChange={setExperience} disabled={disabled} />
          </> : <>
            <AgeCards scope="welcome" group={group} disabled={disabled} onChange={next => { selectGroup(next); setError(''); }} />
            <Txt weight="700">{t('每天必做 · 已选', 'Daily tasks ·')} {habitIds.length} {t('项', 'selected')}</Txt>
            <View style={styles.grid}>{habits.map(habit => {
              const checked = habitIds.includes(habit.id);
              const duration = habit.minutes ? t(`${habit.minutes} 分钟`, `${habit.minutes} min`) : '';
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
            <Txt weight="700">{t('第一个小心愿', 'Your first wish')}</Txt>
            <View style={styles.grid}>{[...wishes, { id: 'custom', title: t('自定义心愿', 'Custom wish'), cost: 0 }].map(wish => {
              const checked = wishId === wish.id;
              const price = wish.cost ? `${wish.cost} ${item.unit}${item.name}` : t('自己定数量', 'Set your own cost');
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
              <View style={{ flex: 1 }}><Field label={t('心愿名称', 'Wish')} value={title} maxLength={30} placeholder={t('想一起做什么？', 'What would you like?')} onChangeText={value => { setTitle(value); setError(''); }} /></View>
              <View style={{ width: 112 }}><Field label={t('兑换数量', 'Cost')} value={cost} keyboardType="number-pad" placeholder="1–999" onChangeText={value => { setCost(value); setError(''); }} /></View>
            </View>}
          </>}
          {!!error && <View accessibilityRole="alert" style={common.error}><Txt color={theme.red}>{error}</Txt></View>}
          <Button label={saving ? t('正在保存…', 'Saving…') : planning ? t('开启星伴', 'Start StarBuddy') : t('下一步', 'Next')} onPress={planning ? () => void start(false) : next} disabled={disabled} />
          <View style={[styles.row, { justifyContent: 'space-around' }]}>
            <Button label={t('快速体验', 'Quick start')} variant="ghost" style={styles.link} onPress={() => void start(true)} disabled={disabled} />
            <Button label={t('从备份恢复已有记录', 'Restore backup')} variant="ghost" style={styles.link} onPress={onImport} disabled={disabled} />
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
  language: { flexDirection: 'row', gap: 4, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: theme.purpleLight, paddingHorizontal: 10, minHeight: 34, borderRadius: 18 },
});
