import React, { useRef, useState } from 'react';
import { t } from '../i18n';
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
    try { await onConfirm(); onClose(); } catch (e) { setError(e instanceof Error ? e.message : t('操作未完成，请重试。', 'Something went wrong. Try again.')); } finally { pending.current = false; setBusy(false); }
  };
  return <View style={common.stack}>
    <Txt color={theme.muted} style={{ lineHeight: 24 }}>{description}</Txt>
    {!!error && <View style={common.error}><Txt color={theme.red} size={13}>{error}</Txt></View>}
    <View style={[common.row, { justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }]}><Button label={t('先等等', 'Not now')} variant="ghost" onPress={onClose} disabled={busy} /><Button label={busy ? t('正在保存…', 'Saving…') : confirmLabel} onPress={() => void submit()} disabled={busy} variant={danger ? 'danger' : 'primary'} /></View>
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
  const choices = rest ? [t('生病了，好好休息', 'Feeling sick'), t('家庭出行', 'Family trip'), t('今天需要休息', 'Needed a break'), t('学校活动', 'School event')] : [t('主动帮做家务', 'Helped with chores'), t('专注认真', 'Stayed focused'), t('特别贴心', 'Showed kindness'), t('进步很大', 'Made great progress')];
  const submit = async (value: string | null) => {
    if (busy) return;
    if (rest && value !== null && !value.trim()) { setError(t('写下一句原因，让这一天有迹可循。', 'Add a reason for this rest day.')); return; }
    setBusy(true); setError('');
    try { await onSave(value === null ? null : value.trim(), amount); onClose(); } catch (e) { setError(e instanceof Error ? e.message : t('保存失败，请重试。', 'Couldn’t save. Try again.')); } finally { setBusy(false); }
  };
  return <View style={common.stack}>
    {rest ? <View style={[common.hint, { backgroundColor: theme.greenLight }]}><Txt size={13} color="#608573">{t(`整天请假不会奖励或${collectible.deduct}，也会中断连续未完成计数。之前的打卡会保留，取消请假可恢复。`, 'No rewards or deductions today. Rest resets the missed-day count. Undo this rest day to restore earlier check-ins.')}</Txt></View> :
      <View style={{ backgroundColor: collectible.bg, padding: 16, borderRadius: 18, gap: 12 }}>
        <Txt weight="700" color={collectible.color}>{t(`${collectible.symbol} 这次奖励多少${collectible.name}？`, `${collectible.symbol} How many ${collectible.name}?`)}</Txt>
        <View style={common.between}>{[1, 2, 3, 5].map(n => <Chip key={n} label={`+${n}`} selected={quantity === String(n)} onPress={() => setQuantity(String(n))} />)}</View>
        <View style={[common.row, { gap: 10, alignItems: 'flex-end' }]}>
          <Button label="−" accessibilityLabel={t('减少奖励数量', 'Decrease bonus')} variant="secondary" disabled={!valid || amount <= 1} onPress={() => setQuantity(String(amount - 1))} />
          <View style={{ flex: 1 }}><Field label={t(`数量（1–99 ${collectible.unit}）`, 'Amount (1–99)')} keyboardType="number-pad" value={quantity} onChangeText={setQuantity} /></View>
          <Button label="＋" accessibilityLabel={t('增加奖励数量', 'Increase bonus')} variant="secondary" disabled={!valid || amount >= 99} onPress={() => setQuantity(String(amount + 1))} />
        </View>
        {!valid && <Txt size={12} color={theme.red}>{t('请输入 1–99 的整数', 'Enter a whole number from 1 to 99.')}</Txt>}
      </View>}
    <View style={common.wrap}>{choices.map((choice) => <Chip key={choice} label={choice} selected={reason === choice} onPress={() => setReason(choice)} />)}</View>
    <Field label={rest ? t('休息原因', 'Reason for resting') : t('记录今天的闪光时刻', 'What went well today?')} value={reason} onChangeText={setReason} placeholder={rest ? t('也可以写下自己的原因…', 'Or write your own reason…') : t('写下原因，留空则记为「家长表扬」', 'Leave blank for “Parent bonus”')} maxLength={100} />
    {!!error && <View style={common.error}><Txt color={theme.red} size={13}>{error}</Txt></View>}
    <View style={[common.between, { flexWrap: 'wrap' }]}>{rest && initial ? <Button label={t('取消请假', 'Undo rest day')} variant="danger" disabled={busy} onPress={() => void submit(null)} /> : <View />}<Button label={busy ? t('正在保存…', 'Saving…') : rest ? t('确认休息', 'Rest today') : valid ? t(`奖励 ${amount} ${collectible.unit}${collectible.name}`, `Give ${amount} ${amount === 1 ? collectible.shortName.toLowerCase() : collectible.name}`) : t('确认奖励', 'Give reward')} disabled={busy || !valid} onPress={() => void submit(reason)} /></View>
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
    if (Date.now() < blockedUntil) { setError(t('尝试次数较多，请等 30 秒后再试。', 'Too many tries. Wait 30 seconds and try again.')); return; }
    if (pinHash && !/^\d{4}$/.test(pin)) { setError(t('请输入 4 位数字密码。', 'Enter your 4-digit PIN.')); return; }
    setBusy(true); setError('');
    try {
      if (pinHash && await hashPin(pin) !== pinHash) {
        const n = attempts + 1; setAttempts(n);
        if (n % 5 === 0) setBlockedUntil(Date.now() + 30_000);
        throw new Error(t('密码不正确，请再试一次。', 'Incorrect PIN. Try again.'));
      }
      onUnlock();
    } catch (e) { setError(e instanceof Error ? e.message : t('无法验证密码，请重试。', 'Couldn’t verify the PIN. Try again.')); } finally { setBusy(false); }
  };
  return <View style={common.stack}>
    <Txt size={40} style={{ textAlign: 'center' }}>🔐</Txt>
    <Txt size={14} color={theme.muted} style={{ textAlign: 'center' }}>{pinHash ? t('这一步需要家长来帮忙。请输入 4 位家长密码。', 'Ask a parent to enter their 4-digit PIN.') : t('这里可以管理任务、规则和奖励。\n还未设置密码，请由家长确认进入，再设置保护密码。', 'Parents manage tasks, rules and rewards here.\nNo PIN yet. A parent should continue and set one up.')}</Txt>
    {pinHash && <PinInput label={t('家长密码', 'Parent PIN')} value={pin} onChangeText={(value) => { setPin(value); setError(''); }} disabled={busy} onSubmit={() => void submit()} />}
    {!!error && <View style={common.error}><Txt size={13} color={theme.red}>{error}</Txt></View>}
    <Button label={busy ? t('正在验证…', 'Checking…') : pinHash ? t('解锁家长模式', 'Unlock parent mode') : t('我是家长，确认进入', 'I’m a parent. Continue')} onPress={() => void submit()} disabled={busy} icon="unlock" />
    <Txt size={11} color={theme.subtle} style={{ textAlign: 'center' }}>{t('切到后台或 5 分钟后将自动锁定。', 'Locks after 5 minutes or when you leave the app.')}</Txt>
  </View>;
}

export function PinForm({ onSave, onClose }: { onSave: (hash: string) => Promise<void>; onClose: () => void }) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    if (!/^\d{4}$/.test(pin)) { setError(t('请设置 4 位数字密码。', 'Choose a 4-digit PIN.')); return; }
    if (confirm !== pin) { setError(t('两次密码不一致，请检查。', 'The PINs don’t match. Try again.')); return; }
    setBusy(true); setError('');
    try { await onSave(await hashPin(pin)); onClose(); } catch (e) { setError(e instanceof Error ? e.message : t('密码保存失败。', 'Couldn’t save the PIN.')); } finally { setBusy(false); }
  };
  return <View style={common.stack}>
    <Txt color={theme.muted} size={13}>{t('设置只有家长知道的密码，防止孩子误改规则。请记住密码，本地应用无法通过云端找回。密码保护不等于备份加密。', 'Choose a PIN only parents know to protect your settings. Keep it safe: there’s no cloud recovery. A PIN doesn’t encrypt backups.')}</Txt>
    <PinInput label={t('新密码', 'New PIN')} value={pin} onChangeText={(value) => { setPin(value); setError(''); }} disabled={busy} />
    <PinInput label={t('再次输入密码', 'Confirm PIN')} value={confirm} onChangeText={(value) => { setConfirm(value); setError(''); }} disabled={busy} onSubmit={() => void submit()} />
    {!!error && <View style={common.error}><Txt color={theme.red} size={13}>{error}</Txt></View>}
    <Button label={busy ? t('正在保存…', 'Saving…') : t('保存家长密码', 'Save parent PIN')} onPress={() => void submit()} disabled={busy} />
  </View>;
}
