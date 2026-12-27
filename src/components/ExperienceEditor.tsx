import React, { useRef, useState } from 'react';
import { t } from '../i18n';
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
    <Txt size={14} weight="700">{t('你想攒什么？', 'What would you like to collect?')}</Txt>
    <Txt size={12} color={theme.muted}>{t('只选一个，对应的小伙伴就会来陪你。', 'Pick one to meet your buddy.')}</Txt>
    <View style={styles.choices}>{collectionThemes.map((kind) => {
      const item = collections[kind];
      const selected = value.collection === kind;
      return <Pressable key={kind} disabled={disabled} accessibilityRole="radio" accessibilityLabel={t(`收集${item.label}`, `Collect ${item.name}`)} aria-checked={selected} accessibilityState={{ checked: selected, disabled }} onPress={() => onChange({ ...value, collection: kind })} style={[styles.choice, { backgroundColor: item.bg, borderColor: selected ? item.accent : 'transparent' }]}>
        <Collectible kind={kind} size={42} /><Txt size={12} weight="700" color={item.color}>{item.label}</Txt><Txt size={10} color={item.color}>{selected ? t('✓ 我选这个', '✓ Selected') : t('选这个', 'Choose')}</Txt>
      </Pressable>;
    })}</View>
    <Txt size={12} color={collections[value.collection].color} accessibilityLiveRegion="polite">{t(`${getCompanionName(value)}会陪你一起攒${collections[value.collection].name}。`, `${getCompanionName(value)} will help you collect ${collections[value.collection].name}.`)}</Txt>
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
    catch (e) { setError(e instanceof Error ? e.message : t('装扮暂时没有保存，请再试一次。', 'Couldn’t save your theme. Try again.')); }
    finally { pending.current = false; setSaving(false); }
  };
  return <View style={common.stack}>
    <View style={[styles.preview, { backgroundColor: item.bg }]}>
      <CompanionArt kind={draft.collection} size={76} />
      <View style={{ flex: 1, gap: 5 }}><Txt size={16} weight="800" color={item.color}>{t(`${getCompanionName(draft)}来啦！`, `Here’s ${getCompanionName(draft)}!`)}</Txt><Txt size={12} color={item.color}>{t(`我的${item.container} · ${balance} ${item.unit}${item.name}`, `${item.container} · ${balance} ${balance === 1 ? item.shortName.toLowerCase() : item.name}`)}</Txt></View>
    </View>
    <ExperienceChoices value={draft} onChange={setDraft} disabled={saving} />
    <View pointerEvents={saving ? 'none' : 'auto'}>
      <Field label={t('给小伙伴起个名字（选填）', 'Buddy name (optional)')} value={draft.companionName} onChangeText={(companionName) => setDraft({ ...draft, companionName })} placeholder={item.companionName} maxLength={12} />
    </View>
    <View style={common.between}>
      <View style={{ flex: 1, gap: 5 }}><Txt weight="700" size={13}>{t('减少动态效果', 'Reduce motion')}</Txt><Txt size={12} color={theme.muted}>{t('改用静态完成印章，也会尊重设备的减少动态设置。音效可以在伙伴旁单独关闭。', 'Show a stamp instead of an animation. Your device’s motion settings also apply. Turn sound off next to your buddy.')}</Txt></View>
      <Toggle label={t('减少动态效果', 'Reduce motion')} value={draft.reduceMotion} disabled={saving} onValueChange={(reduceMotion) => setDraft({ ...draft, reduceMotion })} />
    </View>
    <View style={common.hint}><Txt size={12} color={theme.purpleDark}>{t('只换装扮，不改变奖励价值。余额、打卡和兑换记录都保留，历史也会使用你选的主题。', 'Only the theme changes, including in your history. Reward values, your balance, check-ins and redemptions stay the same.')}</Txt></View>
    {!!error && <View accessibilityRole="alert" style={common.error}><Txt color={theme.red}>{error}</Txt></View>}
    <Button label={saving ? t('正在保存…', 'Saving…') : t('就选这个，出发！', 'Use this theme')} disabled={saving} icon="check" onPress={() => void save()} />
  </View>;
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { flexBasis: '30%', flexGrow: 1, minWidth: 0, minHeight: 105, borderWidth: 2, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, gap: 3 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20 },
});
