import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { collections, defaultExperience } from '../collections';
import { createId, getProgress, getToday, summarizeDay } from '../engine';
import { childData, toChild } from '../migration';
import { createOnboardingData, defaultHabits, habits, wishes } from '../onboarding';
import { taskMeta, theme } from '../theme';
import type { ChildProfile, FamilyData } from '../types';
import { ConfirmForm, ParentGate } from './ActionForms';
import { CompanionArt } from './CompanionArt';
import { ExperienceChoices } from './ExperienceEditor';
import { Button, Card, Chip, Field, Icon, IconButton, Sheet, Txt, common } from './ui';

export type FamilyProps = {
  family: FamilyData;
  updateFamily: (mutate: (f: FamilyData) => FamilyData) => Promise<void>;
};

function ChildRow({ family, child, onSwitch, busy }: {
  family: FamilyData; child: ChildProfile; onSwitch: (id: string) => void; busy: boolean;
}) {
  const active = child.id === family.activeChildId;
  const kind = child.settings.experience?.collection ?? defaultExperience.collection;
  const item = collections[kind];
  const today = getToday();
  const balance = useMemo(() => getProgress(childData(family, child.id), today).balance, [family, child.id, today]);
  const summary = child.days[today] && summarizeDay(child.days[today], today);
  const progress = !summary ? '待更新' : summary.status === 'rest' ? '休息' : `${summary.completedCount}/${summary.requiredCount}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={active ? `当前孩子${child.childName}` : `切换到${child.childName}`}
    accessibilityState={{ selected: active, disabled: busy || active }} disabled={busy || active}
    onPress={() => onSwitch(child.id)} style={[common.row, styles.child]}>
    <View style={[styles.avatar, { backgroundColor: item.bg }]}><CompanionArt kind={kind} size={40} /></View>
    <View style={{ flex: 1 }}>
      <View style={[common.row, { gap: 4 }]}>
        <Txt style={{ flex: 1 }} numberOfLines={1} weight="700">{child.childName}</Txt>
        <View style={[common.row, styles.tag, { backgroundColor: active ? theme.greenLight : theme.purpleLight }]}>
          <Icon name={active ? 'check' : 'repeat'} size={13} color={active ? theme.green : theme.purpleDark} />
          <Txt size={12} weight="700" color={active ? theme.green : theme.purpleDark}>{active ? '当前' : '切换'}</Txt>
        </View>
      </View>
      <Txt size={12} color={item.color}>{item.label} · 余额 {balance} {item.unit}</Txt>
      <Txt size={12} color={theme.muted}>今日必做 {progress}</Txt>
    </View>
  </Pressable>;
}

export function ChildSwitcher({ family, onSwitch, busy }: {
  family: FamilyData; onSwitch: (id: string) => void; busy: boolean;
}) {
  if (family.children.length < 2) return null;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }}
    contentContainerStyle={{ gap: 8, paddingHorizontal: 15, paddingVertical: 4 }}>
    {family.children.map(child => {
      const active = child.id === family.activeChildId;
      const kind = child.settings.experience?.collection ?? defaultExperience.collection;
      return <Pressable key={child.id} accessibilityRole="button" accessibilityLabel={`切换到${child.childName}`}
        accessibilityState={{ selected: active, disabled: busy || active }} disabled={busy || active}
        onPress={() => onSwitch(child.id)} style={[common.row, styles.switcher, active && styles.selected]}>
        <CompanionArt kind={kind} size={32} />
        <Txt size={13} weight="700" color={active ? theme.purpleDark : theme.ink} numberOfLines={1} style={{ flexShrink: 1 }}>{child.childName}</Txt>
        {active && <Icon name="check-circle" size={15} color={theme.purple} />}
      </Pressable>;
    })}
  </ScrollView>;
}

function ChildEditor({ family, updateFamily, child, onClose, busy }: FamilyProps & {
  child: ChildProfile | null; onClose: () => void; busy: boolean;
}) {
  const [name, setName] = useState(child?.childName ?? '');
  const [draft, setDraft] = useState(child?.settings.experience ?? defaultExperience);
  const [habitIds, setHabits] = useState(defaultHabits);
  const [wishId, setWish] = useState(wishes[0].id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (busy || saving) return;
    const childName = name.trim();
    if (!childName || childName.length > 20) return setError('请填写 1–20 个字的名字或昵称。');
    if (family.children.some(c => c.id !== child?.id && c.childName === childName)) return setError('这个名字已有人使用，请换一个昵称。');
    const experience = { ...draft, companionName: draft.companionName.trim() };
    setSaving(true);
    setError('');
    try {
      if (child) {
        await updateFamily(f => {
          const data = childData(f, child.id);
          const next = toChild({ ...data, childName, settings: { ...data.settings, experience } }, child.id);
          return { ...f, children: f.children.map(c => c.id === child.id ? next : c) };
        });
      } else {
        const next = toChild(createOnboardingData(childName, experience, { habitIds, wishId, title: '', cost: '' }), createId());
        await updateFamily(f => ({ ...f, children: [...f.children, next], activeChildId: next.id }));
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存未完成，请再试一次。');
    } finally {
      setSaving(false);
    }
  };
  return <Sheet title={child ? '编辑孩子' : '添加孩子'} onClose={() => { if (!saving) onClose(); }} reducedMotion>
    <View style={common.stack}>
      <Field label="孩子的名字或昵称" value={name} onChangeText={setName} maxLength={20} />
      <ExperienceChoices value={draft} onChange={setDraft} disabled={saving} />
      <Field label="给小伙伴起个名字（选填）" value={draft.companionName} maxLength={12}
        placeholder={collections[draft.collection].companionName} onChangeText={companionName => setDraft({ ...draft, companionName })} />
      {!child && <>
        <Txt weight="700">每天的习惯 · 至少选一项</Txt>
        <View style={common.wrap}>{habits.map(h => <Chip key={h.id} label={`${taskMeta[h.icon].emoji} ${h.title}`}
          selected={habitIds.includes(h.id)} onPress={() => setHabits(ids => ids.includes(h.id) ? ids.filter(id => id !== h.id) : [...ids, h.id])} />)}</View>
        <Txt weight="700">第一个心愿</Txt>
        <View style={common.wrap}>{wishes.map(w => <Chip key={w.id} label={`${w.title} · ${w.cost}${collections[draft.collection].unit}`}
          selected={wishId === w.id} onPress={() => setWish(w.id)} />)}</View>
        <Txt size={12} color={theme.muted}>添加后自动切换到新档案，打卡和奖励从零开始。</Txt>
      </>}
      {!!error && <Txt accessibilityRole="alert" color={theme.red}>{error}</Txt>}
      <Button label={child ? '保存修改' : '确认添加'} disabled={saving || busy} onPress={() => void save()} />
    </View>
  </Sheet>;
}

function DeleteChild({ family, updateFamily, child, onClose, onPin }: FamilyProps & {
  child: ChildProfile; onClose: () => void; onPin: () => void;
}) {
  const [verified, setVerified] = useState<string | null>(null);
  const pinHash = family.settings.parentPinHash;
  const remove = () => updateFamily(f => {
    if (!verified || verified !== f.settings.parentPinHash) throw new Error('请重新验证家长密码。');
    const children = f.children.filter(c => c.id !== child.id);
    if (!children.length) throw new Error('至少保留一个孩子。');
    return { ...f, children, activeChildId: f.activeChildId === child.id ? children[0].id : f.activeChildId };
  });
  return <Sheet title={`删除「${child.childName}」的档案`} onClose={onClose} reducedMotion>
    {!pinHash ? <View style={common.stack}>
      <Txt>删除档案必须再次验证家长密码。请先设置 4 位 PIN，再重新发起删除。</Txt>
      <Button label="去设置家长密码" onPress={() => { onClose(); onPin(); }} />
    </View> : verified !== pinHash ?
      <ParentGate pinHash={pinHash} onUnlock={() => setVerified(pinHash)} /> :
      <ConfirmForm danger description={`确定永久删除「${child.childName}」的所有任务、打卡、奖励和兑换记录吗？此操作无法撤销。建议先导出完整备份。`}
        confirmLabel="确认删除" onConfirm={remove} onClose={onClose} />}
  </Sheet>;
}

type Dialog = { kind: 'edit'; child: ChildProfile | null } | { kind: 'delete'; child: ChildProfile };

export function FamilyManager({ family, updateFamily, busy, onPin }: FamilyProps & { busy: boolean; onPin: () => void }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [error, setError] = useState('');
  const close = () => setDialog(null);
  const switchTo = async (id: string) => {
    setError('');
    try { await updateFamily(f => ({ ...f, activeChildId: id })); }
    catch (e) { setError(e instanceof Error ? e.message : '切换失败，请重试。'); }
  };
  return <Card style={{ padding: 16 }}>
    <View style={common.between}>
      <Txt size={18} weight="700">孩子管理</Txt>
      <Button label="添加孩子" variant="secondary" icon="plus" disabled={busy} onPress={() => setDialog({ kind: 'edit', child: null })} />
    </View>
    <Txt size={12} color={theme.muted} style={{ marginVertical: 6 }}>{family.children.length === 1
      ? '家里还有二宝？点「添加孩子」创建独立档案。'
      : '任务、打卡和奖励分开记录，家长密码全家共用。'}</Txt>
    {family.children.map(child => <View key={child.id} style={[common.row, styles.row]}>
      <ChildRow family={family} child={child} busy={busy} onSwitch={switchTo} />
      <IconButton label={`编辑${child.childName}`} icon="edit-2" disabled={busy} onPress={() => setDialog({ kind: 'edit', child })} />
      <IconButton label={`删除${child.childName}`} icon="trash-2" color={theme.red} disabled={busy || family.children.length === 1}
        onPress={() => setDialog({ kind: 'delete', child })} />
    </View>)}
    {!!error && <Txt accessibilityRole="alert" color={theme.red}>{error}</Txt>}
    {dialog?.kind === 'edit' && <ChildEditor family={family} updateFamily={updateFamily} child={dialog.child} busy={busy} onClose={close} />}
    {dialog?.kind === 'delete' && <DeleteChild family={family} updateFamily={updateFamily} child={dialog.child} onClose={close} onPin={onPin} />}
  </Card>;
}

const styles = StyleSheet.create({
  switcher: { minHeight: 44, maxWidth: 172, paddingHorizontal: 10, gap: 6, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  selected: { borderColor: theme.purple, backgroundColor: theme.purpleLight },
  child: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 8, paddingVertical: 6 },
  avatar: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tag: { gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12 },
  row: { borderTopWidth: 1, borderColor: theme.line },
});
