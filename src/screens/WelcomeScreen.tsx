import React, { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, Card, Field, Txt, common } from '../components/ui';
import { StarBuddy } from '../components/Sky';
import { theme } from '../theme';
import { defaultExperience } from '../collections';
import type { Experience } from '../types';
import { ExperienceChoices } from '../components/ExperienceEditor';

type Props = {
  onStart: (childName: string, experience: Experience) => Promise<void>;
  onImport: () => void;
  busy: boolean;
};

export default function WelcomeScreen({ onStart, onImport, busy }: Props) {
  const [childName, setChildName] = useState('');
  const [experience, setExperience] = useState(defaultExperience);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const disabled = busy || saving;

  async function start() {
    if (busy || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    Keyboard.dismiss();
    try {
      await onStart(childName, experience);
    } catch (e) {
      setError(e instanceof Error ? e.message : '暂时没能保存，请再试一次。你的填写内容还在。');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return <SafeAreaView style={styles.root}>
    <StatusBar style="dark" />
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <View style={styles.mark}><StarBuddy size={60} /></View>
          <Txt size={26} weight="800">欢迎来到星伴</Txt>
          <Txt color={theme.muted}>先认识一下这位小小成长家，让每一天的鼓励都属于你。</Txt>
          <View pointerEvents={disabled ? 'none' : 'auto'}>
            <Field label="孩子的名字或昵称" value={childName} onChangeText={(value) => { setChildName(value); setError(''); }} placeholder="怎样称呼你？" maxLength={20} />
          </View>
          <Txt size={12} color={theme.muted}>不必使用真实姓名，1–20 个字的昵称就很好。昵称和成长记录只保存在本机，以后也可以在家长设置里修改。</Txt>
          <ExperienceChoices value={experience} onChange={setExperience} disabled={disabled} />
          <Txt size={12} color={theme.muted}>先选一个喜欢的，之后随时可以在首页“装扮”里更换。</Txt>
          {!!error && <View accessibilityRole="alert" style={common.error}><Txt color={theme.red}>{error}</Txt></View>}
          <Button label={saving ? '正在保存…' : '开始我的成长旅程'} onPress={() => void start()} disabled={disabled} />
          <Button label="从备份恢复已有记录" variant="ghost" onPress={onImport} disabled={disabled} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 20 },
  mark: { width: 64, height: 64, borderRadius: 22, backgroundColor: theme.purpleLight, alignItems: 'center', justifyContent: 'center' },
});
