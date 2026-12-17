import React, { useRef, useState } from 'react';
import { sound } from '../chime';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { collectionThemes, collections, getCompanionName } from '../collections';
import { theme } from '../theme';
import type { Experience } from '../types';
import { Collectible, CompanionArt } from './CompanionArt';
import { Button, Field, Toggle, Txt, common } from './ui';

export function ExperienceChoices({ value, onChange, disabled = false }: {
  value: Experience; onChange: (next: Experience) => void; disabled?: boolean;
}) {
  return <View style={{ gap: 10 }}>
    <Txt size={14} weight="700">你想攒什么？</Txt>
    <Txt size={12} color={theme.muted}>只选一个，对应的小伙伴就会来陪你。</Txt>
    <View style={styles.choices}>{collectionThemes.map((kind) => {
      const item = collections[kind];
      const selected = value.collection === kind;
      return <Pressable key={kind} disabled={disabled} accessibilityRole="radio" accessibilityLabel={`收集${item.label}`} aria-checked={selected} accessibilityState={{ checked: selected, disabled }} onPress={() => onChange({ ...value, collection: kind })} style={[styles.choice, { backgroundColor: item.bg, borderColor: selected ? item.accent : 'transparent' }]}>
        <Collectible kind={kind} size={42} /><Txt size={12} weight="700" color={item.color}>{item.label}</Txt><Txt size={10} color={item.color}>{selected ? '✓ 我选这个' : '选这个'}</Txt>
      </Pressable>;
    })}</View>
    <Txt size={12} color={collections[value.collection].color} accessibilityLiveRegion="polite">{getCompanionName(value)}会陪你一起攒{collections[value.collection].name}。</Txt>
  </View>;
}

export default function ExperienceEditor({ initial, balance, onSave }: {
  initial: Experience; balance: number; onSave: (value: Experience) => Promise<void>;
}) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const item = collections[draft.collection];
  const save = async () => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true); setError(''); Keyboard.dismiss();
    try { await onSave({ collection: draft.collection, companionName: draft.companionName.trim(), reduceMotion: draft.reduceMotion }); sound.play('cheer'); }
    catch (e) { setError(e instanceof Error ? e.message : '装扮暂时没有保存，请再试一次。'); }
    finally { pending.current = false; setSaving(false); }
  };
  return <View style={common.stack}>
    <View style={[styles.preview, { backgroundColor: item.bg }]}>
      <CompanionArt kind={draft.collection} size={76} />
      <View style={{ flex: 1, gap: 5 }}><Txt size={16} weight="800" color={item.color}>{getCompanionName(draft)}来啦！</Txt><Txt size={12} color={item.color}>我的{item.container} · {balance} {item.unit}{item.name}</Txt></View>
    </View>
    <ExperienceChoices value={draft} onChange={setDraft} disabled={saving} />
    <View pointerEvents={saving ? 'none' : 'auto'}>
      <Field label="给小伙伴起个名字（选填）" value={draft.companionName} onChangeText={(companionName) => setDraft({ ...draft, companionName })} placeholder={item.companionName} maxLength={12} />
    </View>
    <View style={common.between}>
      <View style={{ flex: 1, gap: 5 }}><Txt weight="700" size={13}>减少动态效果</Txt><Txt size={12} color={theme.muted}>改用静态完成印章，也会尊重设备的减少动态设置。音效可以在伙伴旁单独关闭。</Txt></View>
      <Toggle label="减少动态效果" value={draft.reduceMotion} disabled={saving} onValueChange={(reduceMotion) => setDraft({ ...draft, reduceMotion })} />
    </View>
    <View style={common.hint}><Txt size={12} color={theme.purpleDark}>只换装扮，不改变奖励价值。余额、打卡和兑换记录都保留，历史也会使用你选的主题。</Txt></View>
    {!!error && <View accessibilityRole="alert" style={common.error}><Txt color={theme.red}>{error}</Txt></View>}
    <Button label={saving ? '正在保存…' : '就选这个，出发！'} disabled={saving} icon="check" onPress={() => void save()} />
  </View>;
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { flexBasis: '30%', flexGrow: 1, minWidth: 0, minHeight: 105, borderWidth: 2, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, gap: 3 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20 },
});
