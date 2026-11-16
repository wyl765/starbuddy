import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { hashPin } from '../backup';
import { theme } from '../theme';
import { Button, Chip, Field, Txt, common } from './ui';
import PinInput from './PinInput';
import { collections } from '../collections';
import type { CollectionTheme } from '../types';

export function ConfirmForm({ description, confirmLabel, onConfirm, onClose, danger }: {
  description: string; confirmLabel: string; onConfirm: () => Promise<void>; onClose: () => void; danger?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const submit = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true); setError('');
    try { await onConfirm(); onClose(); } catch (e) { setError(e instanceof Error ? e.message : '操作未完成，请重试。'); } finally { pending.current = false; setBusy(false); }
  };
  return <View style={common.stack}>
    <Txt color={theme.muted} style={{ lineHeight: 24 }}>{description}</Txt>
    {!!error && <View style={common.error}><Txt color={theme.red} size={13}>{error}</Txt></View>}
    <View style={[common.row, { justifyContent: 'flex-end', gap: 8 }]}><Button label="先等等" variant="ghost" onPress={onClose} disabled={busy} /><Button label={busy ? '正在保存…' : confirmLabel} onPress={() => void submit()} disabled={busy} variant={danger ? 'danger' : 'primary'} /></View>
  </View>;
}

export function ReasonForm({ kind, collection, initial, onSave, onClose }: {
  kind: 'bonus' | 'rest'; collection: CollectionTheme; initial: string | null; onSave: (reason: string | null) => Promise<void>; onClose: () => void;
}) {
  const collectible = collections[collection];
  const [reason, setReason] = useState(initial ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rest = kind === 'rest';
  const choices = rest ? ['生病了，好好休息', '家庭出行', '今天需要休息', '学校活动'] : ['主动帮忙做家务', '今天格外认真', '主动帮助别人', '勇敢尝试新事物'];
  const submit = async (value: string | null) => {
    if (busy) return;
    if (value !== null && !value.trim()) { setError('写下一句原因，让这一天有迹可循。'); return; }
    setBusy(true); setError('');
    try { await onSave(value === null ? null : value.trim()); onClose(); } catch (e) { setError(e instanceof Error ? e.message : '保存失败，请重试。'); } finally { setBusy(false); }
  };
  return <View style={common.stack}>
    <View style={[common.hint, { backgroundColor: rest ? theme.greenLight : collectible.bg }]}><Txt size={13} color={rest ? '#608573' : collectible.color}>{rest ? `整天请假不会奖励或${collectible.deduct}，也会中断连续未完成计数。之前的打卡会保留，取消请假可恢复。` : `认真、善良、勇敢，都值得一${collectible.unit}特别的${collectible.name}。每天只能奖励一次，和完成奖励合计最多 2 ${collectible.unit}。`}</Txt></View>
    <View style={common.wrap}>{choices.map((choice) => <Chip key={choice} label={choice} selected={reason === choice} onPress={() => setReason(choice)} />)}</View>
    <Field label={rest ? '休息原因' : '记录今天的闪光时刻'} value={reason} onChangeText={setReason} placeholder="也可以写下自己的原因…" maxLength={100} />
    {!!error && <View style={common.error}><Txt color={theme.red} size={13}>{error}</Txt></View>}
    <View style={[common.between, { flexWrap: 'wrap' }]}>{initial ? <Button label={rest ? '取消请假' : `撤回额外${collectible.name}`} variant="danger" disabled={busy} onPress={() => void submit(null)} /> : <View />}<Button label={busy ? '正在保存…' : rest ? '确认休息' : initial ? '保存记录' : `奖励 1 ${collectible.unit}${collectible.name}`} disabled={busy} onPress={() => void submit(reason)} /></View>
  </View>;
}

export function ParentGate({ pinHash, onUnlock }: { pinHash: string | null; onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const submit = async () => {
    if (busy) return;
    if (Date.now() < blockedUntil) { setError('尝试次数较多，请等 30 秒后再试。'); return; }
    if (pinHash && !/^\d{4}$/.test(pin)) { setError('请输入 4 位数字密码。'); return; }
    setBusy(true); setError('');
    try {
      if (pinHash && await hashPin(pin) !== pinHash) {
        const n = attempts + 1; setAttempts(n);
        if (n % 5 === 0) setBlockedUntil(Date.now() + 30_000);
        throw new Error('密码不正确，请再试一次。');
      }
      onUnlock();
    } catch (e) { setError(e instanceof Error ? e.message : '无法验证密码，请重试。'); } finally { setBusy(false); }
  };
  return <View style={common.stack}>
    <Txt size={40} style={{ textAlign: 'center' }}>🔐</Txt>
    <Txt size={14} color={theme.muted} style={{ textAlign: 'center' }}>{pinHash ? '这一步需要家长来帮忙。请输入 4 位家长密码。' : '这里可以管理任务、规则和奖励。\n还未设置密码，请由家长确认进入，再设置保护密码。'}</Txt>
    {pinHash && <PinInput label="家长密码" value={pin} onChangeText={(value) => { setPin(value); setError(''); }} disabled={busy} onSubmit={() => void submit()} />}
    {!!error && <View style={common.error}><Txt size={13} color={theme.red}>{error}</Txt></View>}
    <Button label={busy ? '正在验证…' : pinHash ? '解锁家长模式' : '我是家长，确认进入'} onPress={() => void submit()} disabled={busy} icon="unlock" />
    <Txt size={11} color={theme.subtle} style={{ textAlign: 'center' }}>切到后台或 5 分钟后将自动锁定。</Txt>
  </View>;
}

export function PinForm({ onSave, onClose }: { onSave: (hash: string) => Promise<void>; onClose: () => void }) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    if (!/^\d{4}$/.test(pin)) { setError('请设置 4 位数字密码。'); return; }
    if (confirm !== pin) { setError('两次密码不一致，请检查。'); return; }
    setBusy(true); setError('');
    try { await onSave(await hashPin(pin)); onClose(); } catch (e) { setError(e instanceof Error ? e.message : '密码保存失败。'); } finally { setBusy(false); }
  };
  return <View style={common.stack}>
    <Txt color={theme.muted} size={13}>设置只有家长知道的密码，防止孩子误改规则。请记住密码，本地应用无法通过云端找回。密码保护不等于备份加密。</Txt>
    <PinInput label="新密码" value={pin} onChangeText={(value) => { setPin(value); setError(''); }} disabled={busy} />
    <PinInput label="再次输入密码" value={confirm} onChangeText={(value) => { setConfirm(value); setError(''); }} disabled={busy} onSubmit={() => void submit()} />
    {!!error && <View style={common.error}><Txt color={theme.red} size={13}>{error}</Txt></View>}
    <Button label={busy ? '正在保存…' : '保存家长密码'} onPress={() => void submit()} disabled={busy} />
  </View>;
}
