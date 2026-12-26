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
  kind: 'bonus' | 'rest'; collection: CollectionTheme; initial: string | null; onSave: (reason: string | null, amount: number) => Promise<void>; onClose: () => void;
}) {
  const collectible = collections[collection];
  const [reason, setReason] = useState(initial ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rest = kind === 'rest';
  const [quantity, setQuantity] = useState('1');
  const amount = Number(quantity);
  const valid = /^[1-9]\d?$/.test(quantity);
  const choices = rest ? ['生病了，好好休息', '家庭出行', '今天需要休息', '学校活动'] : ['主动帮做家务', '专注认真', '特别贴心', '进步很大'];
  const submit = async (value: string | null) => {
    if (busy) return;
    if (rest && value !== null && !value.trim()) { setError('写下一句原因，让这一天有迹可循。'); return; }
    setBusy(true); setError('');
    try { await onSave(value === null ? null : value.trim(), amount); onClose(); } catch (e) { setError(e instanceof Error ? e.message : '保存失败，请重试。'); } finally { setBusy(false); }
  };
  return <View style={common.stack}>
    {rest ? <View style={[common.hint, { backgroundColor: theme.greenLight }]}><Txt size={13} color="#608573">整天请假不会奖励或{collectible.deduct}，也会中断连续未完成计数。之前的打卡会保留，取消请假可恢复。</Txt></View> :
      <View style={{ backgroundColor: collectible.bg, padding: 16, borderRadius: 18, gap: 12 }}>
        <Txt weight="700" color={collectible.color}>{collectible.symbol} 这次奖励多少{collectible.name}？</Txt>
        <View style={common.between}>{[1, 2, 3, 5].map(n => <Chip key={n} label={`+${n}`} selected={quantity === String(n)} onPress={() => setQuantity(String(n))} />)}</View>
        <View style={[common.row, { gap: 10, alignItems: 'flex-end' }]}>
          <Button label="−" variant="secondary" disabled={!valid || amount <= 1} onPress={() => setQuantity(String(amount - 1))} />
          <View style={{ flex: 1 }}><Field label={`数量（1–99 ${collectible.unit}）`} keyboardType="number-pad" value={quantity} onChangeText={setQuantity} /></View>
          <Button label="＋" variant="secondary" disabled={!valid || amount >= 99} onPress={() => setQuantity(String(amount + 1))} />
        </View>
        {!valid && <Txt size={12} color={theme.red}>请输入 1–99 的整数</Txt>}
      </View>}
    <View style={common.wrap}>{choices.map((choice) => <Chip key={choice} label={choice} selected={reason === choice} onPress={() => setReason(choice)} />)}</View>
    <Field label={rest ? '休息原因' : '记录今天的闪光时刻'} value={reason} onChangeText={setReason} placeholder={rest ? '也可以写下自己的原因…' : '写下原因，留空则记为「家长表扬」'} maxLength={100} />
    {!!error && <View style={common.error}><Txt color={theme.red} size={13}>{error}</Txt></View>}
    <View style={[common.between, { flexWrap: 'wrap' }]}>{rest && initial ? <Button label="取消请假" variant="danger" disabled={busy} onPress={() => void submit(null)} /> : <View />}<Button label={busy ? '正在保存…' : rest ? '确认休息' : valid ? `奖励 ${amount} ${collectible.unit}${collectible.name}` : '确认奖励'} disabled={busy || !valid} onPress={() => void submit(reason)} /></View>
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
