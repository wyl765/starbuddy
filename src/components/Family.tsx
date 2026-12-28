import React, { useMemo, useState } from 'react';
import { t } from '../i18n';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { collections, defaultExperience } from '../collections';
import { createId, getProgress, getToday, summarizeDay } from '../engine';
import { childData, toChild } from '../migration';
import { createOnboardingData } from '../onboarding';
import { AgeField, Suggestions, useAgePlan } from './AgeTemplates';
import { appendMissingHabits } from '../ageTemplates';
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
  const progress = !summary ? t('待更新', 'Pending') : summary.status === 'rest' ? t('休息', 'Rest day') : `${summary.completedCount}/${summary.requiredCount}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={active ? t(`当前孩子${child.childName}`, `Current child: ${child.childName}`) : t(`切换到${child.childName}`, `Switch to ${child.childName}`)}
    accessibilityState={{ selected: active, disabled: busy || active }} disabled={busy || active}
    onPress={() => onSwitch(child.id)} style={[common.row, styles.child]}>
    <View style={[styles.avatar, { backgroundColor: item.bg }]}><CompanionArt kind={kind} size={40} /></View>
    <View style={{ flex: 1 }}>
      <View style={[common.row, { gap: 4 }]}>
        <Txt style={{ flex: 1 }} numberOfLines={1} weight="700">{child.childName}</Txt>
        <View style={[common.row, styles.tag, { backgroundColor: active ? theme.greenLight : theme.purpleLight }]}>
          <Icon name={active ? 'check' : 'repeat'} size={13} color={active ? theme.green : theme.purpleDark} />
          <Txt size={12} weight="700" color={active ? theme.green : theme.purpleDark}>{active ? t('当前', 'Active') : t('切换', 'Switch')}</Txt>
        </View>
      </View>
      <Txt size={12} color={item.color}>{t(`${item.label} · 余额 ${balance} ${item.unit}`, `Balance: ${balance} ${balance === 1 ? item.shortName.toLowerCase() : item.name}`)}</Txt>
      <Txt size={12} color={theme.muted}>{t(`今日必做 ${progress}`, `Required today: ${progress}`)}</Txt>
      {active && <Txt size={12} color={theme.muted}>{t(`从 ${child.startedOn} 开始记录`, `Tracking since ${child.startedOn}`)}</Txt>}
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
      return <Pressable key={child.id} accessibilityRole="button" accessibilityLabel={t(`切换到${child.childName}`, `Switch to ${child.childName}`)}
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
  const { age, field, habits, wishes, habitIds, setHabits, wishId, setWish } = useAgePlan(child?.age);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async (append = false) => {
    if (busy || saving || field.invalid) return;
    const childName = name.trim();
    if (!childName || childName.length > 20) return setError(t('请填写 1–20 个字的名字或昵称。', 'Enter a name or nickname (1–20 characters).'));
    if (family.children.some(c => c.id !== child?.id && c.childName === childName)) return setError(t('这个名字已有人使用，请换一个昵称。', 'That name is taken. Try another nickname.'));
    const experience = { ...draft, companionName: draft.companionName.trim() };
    setSaving(true);
    setError('');
    try {
      if (child) {
        await updateFamily(f => {
          const data = childData(f, child.id);
          const edited = { ...data, childName, settings: { ...data.settings, experience } };
          if (age === undefined) delete edited.age;
          else edited.age = age;
          const next = toChild(append ? appendMissingHabits(edited) : edited, child.id);
          return { ...f, children: f.children.map(c => c.id === child.id ? next : c) };
        });
      } else {
        const next = toChild(createOnboardingData(childName, experience, { age, habitIds, wishId, title: '', cost: '' }), createId());
        await updateFamily(f => ({ ...f, children: [...f.children, next], activeChildId: next.id }));
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('保存未完成，请再试一次。', 'Couldn’t save. Try again.'));
    } finally {
      setSaving(false);
    }
  };
  return <Sheet title={child ? t('编辑孩子', 'Edit child') : t('添加孩子', 'Add child')} onClose={() => { if (!saving) onClose(); }} reducedMotion>
    <View style={common.stack}>
      <Field label={t('孩子的名字或昵称', 'Child’s name or nickname')} value={name} onChangeText={setName} maxLength={20} />
      <AgeField field={field} editing={!!child} disabled={busy || saving} />
      {child && age !== undefined && <Suggestions data={childData(family, child.id)} age={age}
        busy={busy || saving} onAppend={() => save(true)} />}
      <ExperienceChoices value={draft} onChange={setDraft} disabled={saving} />
      <Field label={t('给小伙伴起个名字（选填）', 'Buddy name (optional)')} value={draft.companionName} maxLength={12}
        placeholder={collections[draft.collection].companionName} onChangeText={companionName => setDraft({ ...draft, companionName })} />
      {!child && <>
        <Txt weight="700">{t('每天的习惯 · 至少选一项', 'Daily habits · Pick at least one')}</Txt>
        <View style={common.wrap}>{habits.map(h => <Chip key={h.id} label={`${taskMeta[h.icon].emoji} ${h.title}`}
          selected={habitIds.includes(h.id)} onPress={() => setHabits(ids => ids.includes(h.id) ? ids.filter(id => id !== h.id) : [...ids, h.id])} />)}</View>
        <Txt weight="700">{t('第一个心愿', 'First wish')}</Txt>
        <View style={common.wrap}>{wishes.map(w => <Chip key={w.id} label={`${w.title} · ${w.cost}${collections[draft.collection].unit}`}
          selected={wishId === w.id} onPress={() => setWish(w.id)} />)}</View>
        <Txt size={12} color={theme.muted}>{t('添加后自动切换到新档案，打卡和奖励从零开始。', 'You’ll switch to the new profile. Check-ins and rewards start at zero.')}</Txt>
      </>}
      {!!error && <Txt accessibilityRole="alert" color={theme.red}>{error}</Txt>}
      <Button label={child ? t('保存修改', 'Save changes') : t('确认添加', 'Add child')} disabled={saving || busy || field.invalid} onPress={() => void save()} />
    </View>
  </Sheet>;
}

function DeleteChild({ family, updateFamily, child, onClose, onPin }: FamilyProps & {
  child: ChildProfile; onClose: () => void; onPin: () => void;
}) {
  const [verified, setVerified] = useState<string | null>(null);
  const pinHash = family.settings.parentPinHash;
  const remove = () => updateFamily(f => {
    if (!verified || verified !== f.settings.parentPinHash) throw new Error(t('请重新验证家长密码。', 'Verify your parent PIN again.'));
    const children = f.children.filter(c => c.id !== child.id);
    if (!children.length) throw new Error(t('至少保留一个孩子。', 'Keep at least one child profile.'));
    return { ...f, children, activeChildId: f.activeChildId === child.id ? children[0].id : f.activeChildId };
  });
  return <Sheet title={t(`删除「${child.childName}」的档案`, `Delete the profile for ${child.childName}?`)} onClose={onClose} reducedMotion>
    {!pinHash ? <View style={common.stack}>
      <Txt>{t('删除档案必须再次验证家长密码。请先设置 4 位 PIN，再重新发起删除。', 'Deleting a profile requires your parent PIN. Set a 4-digit PIN first, then try again.')}</Txt>
      <Button label={t('去设置家长密码', 'Set parent PIN')} onPress={() => { onClose(); onPin(); }} />
    </View> : verified !== pinHash ?
      <ParentGate pinHash={pinHash} onUnlock={() => setVerified(pinHash)} /> :
      <ConfirmForm danger description={t(`确定永久删除「${child.childName}」的所有任务、打卡、奖励和兑换记录吗？此操作无法撤销。建议先导出完整备份。`, `Permanently delete all tasks, check-ins, rewards and redemptions for ${child.childName}? This can’t be undone. We recommend exporting a full backup first.`)}
        confirmLabel={t('确认删除', 'Delete profile')} onConfirm={remove} onClose={onClose} />}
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
    catch (e) { setError(e instanceof Error ? e.message : t('切换失败，请重试。', 'Couldn’t switch profiles. Try again.')); }
  };
  return <Card style={{ padding: 16 }}>
    <View style={common.between}>
      <Txt size={18} weight="700">{t('孩子管理', 'Children')}</Txt>
      <Button label={t('添加孩子', 'Add child')} variant="secondary" icon="plus" disabled={busy} onPress={() => setDialog({ kind: 'edit', child: null })} />
    </View>
    <Txt size={12} color={theme.muted} style={{ marginVertical: 6 }}>{family.children.length === 1
      ? t('家里还有二宝？点「添加孩子」创建独立档案。', 'Tap “Add child” to create a separate profile for another child.')
      : t('任务、打卡和奖励分开记录，家长密码全家共用。', 'Each child has separate tasks, check-ins and rewards. The family shares one parent PIN.')}</Txt>
    {family.children.map(child => <View key={child.id} style={[common.row, styles.row]}>
      <ChildRow family={family} child={child} busy={busy} onSwitch={switchTo} />
      <IconButton label={t(`编辑${child.childName}`, `Edit ${child.childName}`)} icon="edit-2" disabled={busy} onPress={() => setDialog({ kind: 'edit', child })} />
      <IconButton label={t(`删除${child.childName}`, `Delete ${child.childName}`)} icon="trash-2" color={theme.red} disabled={busy || family.children.length === 1}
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
