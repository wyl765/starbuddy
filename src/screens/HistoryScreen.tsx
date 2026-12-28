import { isEnglish, restAction, restLabel, t } from '../i18n';
import React, { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { getProgress, getToday, summarizeDay } from '../engine';
import { getCollection, getExperience } from '../collections';
import { Collectible } from '../components/CompanionArt';
import { theme } from '../theme';
import type { AppData, Bonus, LedgerEntry } from '../types';
import { Button, Card, Chip, EmptyState, Icon, IconButton, Txt, common } from '../components/ui';

const kindIcons: Record<LedgerEntry['kind'], 'star' | 'sun' | 'minus-circle' | 'gift' | 'rotate-ccw'> = { daily: 'star', bonus: 'sun', penalty: 'minus-circle', redemption: 'gift', refund: 'rotate-ccw' };

export default function HistoryScreen({ data, onSelectDate, onUndoBonus, onRest }: { data: AppData; onRest: () => void; onUndoBonus?: (date: string, bonus: Bonus) => void; onSelectDate: (date: string) => void }) {
  const today = getToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<'all' | 'earned' | 'spent'>('all');
  const { width } = useWindowDimensions();
  const progress = getProgress(data);
  const collection = getCollection(data);
  const kindNames: Record<LedgerEntry['kind'], string> = {
    daily: t('坚持奖励', 'Daily reward'), bonus: t('闪光奖励', 'Bonus'),
    penalty: t(`约定${collection.deduct}`, 'Deduction'), redemption: t('心愿兑换', 'Redemption'), refund: t('兑换退回', 'Refund'),
  };
  const weekdays = isEnglish() ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : Array.from('一二三四五六日');
  const unit = (amount: number) => t(collection.unit + collection.name, amount === 1 ? collection.shortName.toLowerCase() : collection.name);
  const dateFormat = isEnglish() ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;
  const formatDate = (date: string) => dateFormat?.format(new Date(`${date}T12:00:00`)) ?? date;
  const first = `${month}-01`;
  const firstDate = new Date(`${first}T12:00:00`);
  const offset = (firstDate.getDay() + 6) % 7;
  const count = new Date(firstDate.getFullYear(), firstDate.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((count + offset) / 7) * 7 }, (_, index) => {
    const n = index - offset + 1;
    return n >= 1 && n <= count ? `${month}-${String(n).padStart(2, '0')}` : null;
  });
  const changeMonth = (by: number) => {
    const d = new Date(firstDate.getFullYear(), firstDate.getMonth() + by, 1, 12);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const entries = [...progress.entries].reverse().filter((entry) => entry.date.startsWith(month) && (filter === 'all' || (filter === 'earned' ? entry.amount > 0 : entry.amount < 0)));
  const monthEarned = progress.entries.filter((e) => e.date.startsWith(month) && (e.kind === 'daily' || e.kind === 'bonus')).reduce((n, e) => n + e.amount, 0);
  return <View style={{ gap: 24 }}>
    <View><Txt size={28} weight="800">{t('成长足迹', 'My progress')} <Txt size={25}>🌱</Txt></Txt><Txt size={13} color={theme.muted} style={{ marginTop: 6 }}>{t('那些认真生活的日子，都在这里闪着光。', 'See how your efforts add up, day by day.')}</Txt></View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
      {[{ label: t('累计获得', 'Earned'), value: progress.totalEarned, unit: unit(progress.totalEarned), emoji: collection.symbol, bg: collection.bg }, { label: t('认真完成', 'Completed'), value: progress.completedDays, unit: t('天', progress.completedDays === 1 ? 'day' : 'days'), emoji: '🌱', bg: theme.greenLight }, { label: t('连续坚持', 'Streak'), value: progress.streak, unit: t('个计划日', progress.streak === 1 ? 'scheduled day' : 'scheduled days'), emoji: '🔥', bg: '#FFF0E8' }].map((stat) => <Card key={stat.label} style={{ flex: 1, minWidth: width < 500 ? 90 : 160, padding: width < 500 ? 11 : 22, gap: 6 }}><Txt size={24}>{stat.emoji}</Txt><Txt size={12} color={theme.muted}>{stat.label}</Txt><Txt size={28} weight="800">{stat.value} <Txt size={11} color={theme.muted}>{stat.unit}</Txt></Txt></Card>)}
    </View>
    <Card>
      <View style={[common.between, { marginBottom: 22, flexWrap: 'wrap' }]}><View style={common.row}><IconButton icon="chevron-left" label={t('上个月', 'Previous month')} disabled={month <= data.startedOn.slice(0, 7)} onPress={() => changeMonth(-1)} /><Txt size={18} weight="700">{isEnglish() ? firstDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : `${firstDate.getFullYear()}年 ${firstDate.getMonth() + 1}月`}</Txt><IconButton icon="chevron-right" label={t('下个月', 'Next month')} disabled={month >= today.slice(0, 7)} onPress={() => changeMonth(1)} /></View><Txt size={12} color={theme.purple}>{t('本月', 'Month total')} +{monthEarned} {collection.symbol}</Txt></View>
      <View style={{ flexDirection: 'row', marginBottom: 12 }}>{weekdays.map((d) => <View key={d} style={{ width: `${100 / 7}%`, alignItems: 'center' }}><Txt size={12} color={theme.muted}>{d}</Txt></View>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cells.map((date, i) => {
        const day = date ? data.days[date] : undefined;
        const summary = day ? summarizeDay(day, today) : null;
        const disabled = !date || date < data.startedOn || date > today;
        const resting = summary?.status === 'rest';
        const status = resting ? t(' 休息日', ' Day off') + (day?.restReason ? ` · ${restLabel(day.restReason)}` : '')
          : summary?.allComplete ? t(' 全勤', ' All done') : '';
        return <View key={date ?? `blank-${i}`} style={{ width: `${100 / 7}%`, padding: 3 }}>
          <Pressable accessible={!!date} disabled={disabled} onPress={() => date && onSelectDate(date)} accessibilityRole="button"
            accessibilityLabel={date ? `${formatDate(date)} ${summary?.earned ?? 0}${t('', ' ')}${unit(summary?.earned ?? 0)}${status}` : undefined}
            style={{ height: width < 650 ? 65 : 84, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 13, borderWidth: date === today ? 1 : 0, borderColor: '#BEB0E9', backgroundColor: resting ? theme.greenLight : summary?.allComplete ? collection.bg : '#FAFAFC', opacity: disabled ? 0.3 : 1 }}>
          {date && <><Txt size={14} weight={date === today ? '700' : '400'} color={date === today ? theme.purple : theme.ink}>{Number(date.slice(8))}</Txt><Txt size={resting ? 16 : isEnglish() && width < 500 ? 10 : 12} color={summary?.earned ? collection.color : theme.subtle}>{resting ? '🌙' : summary?.earned ? `+${summary.earned}` : summary?.status === 'missed' ? '·' : date === today ? t('今天', 'Today') : '—'}</Txt></>}
        </Pressable></View>;
      })}</View>
      <View style={[common.wrap, { marginTop: 14, justifyContent: 'center', gap: 12 }]}>
        <Txt size={12} style={{ backgroundColor: collection.bg, padding: 6, borderRadius: 8 }}>{collection.symbol} {t('全勤', 'All done')}</Txt>
        <Txt size={12} style={{ backgroundColor: theme.greenLight, padding: 6, borderRadius: 8 }}>🌙 {t('请假休息', 'Day off')}</Txt>
        <Txt size={12} color={theme.muted}>· {t('未完成', 'Missed')}</Txt>
        <Txt size={11} color={theme.purple}>{t('点击日期可补打卡', 'Tap a date to update check-ins')}</Txt>
      </View>
      <Button label={restAction(!!data.days[today]?.restReason)} variant="secondary" onPress={onRest} style={{ marginTop: 12 }} />
    </Card>
    <Card>
      <View style={[common.between, { flexWrap: 'wrap', marginBottom: 15 }]}><Txt size={18} weight="700">{t(`${collection.name}小账本`, `${collection.shortName} ledger`)}</Txt><View style={common.wrap}><Chip label={t('全部', 'All')} selected={filter === 'all'} onPress={() => setFilter('all')} /><Chip label={t('获得', 'Earned')} selected={filter === 'earned'} onPress={() => setFilter('earned')} /><Chip label={t('使用', 'Spent')} selected={filter === 'spent'} onPress={() => setFilter('spent')} /></View></View>
      {entries.length === 0 ? <EmptyState emoji="📝" title={t('这个月还没有这类记录', 'No matching entries this month')} description={t(`完成任务、获得特别奖励或兑换礼物后，这里会自动记录每一${collection.unit}${collection.name}的来去。`, `Complete tasks, earn bonuses or redeem wishes to see where your ${collection.name} go.`)} /> : entries.map((entry) => (
        <View key={entry.id} style={[common.between, { paddingVertical: 16, borderBottomWidth: 1, borderColor: theme.line }]}>
          <View style={[common.row, { gap: 13, flex: 1 }]}>
            <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: entry.amount > 0 ? collection.bg : theme.purpleLight, alignItems: 'center', justifyContent: 'center' }}>
              {entry.kind === 'daily' ? <Collectible kind={getExperience(data).collection} size={24} /> : <Icon name={kindIcons[entry.kind]} size={18} color={entry.amount > 0 ? collection.color : theme.purple} />}
            </View>
            <View style={{ flex: 1 }}>
              <Txt size={13} weight="600">{entry.title}</Txt>
              <Txt size={11} color={theme.muted} style={{ marginTop: 3 }}>{formatDate(entry.date)} · {kindNames[entry.kind]}</Txt>
            </View>
          </View>
          <Txt size={16} weight="700" color={entry.amount > 0 ? collection.color : theme.purple}>{entry.amount > 0 ? '+' : ''}{entry.amount} {collection.symbol}</Txt>
          {entry.bonus && onUndoBonus && <Button label={t('撤销', 'Undo')} variant="ghost" style={{ paddingHorizontal: 6 }} onPress={() => onUndoBonus(entry.date, entry.bonus!)} />}
        </View>
      ))}
      <Txt size={11} color={theme.subtle} style={{ marginTop: 18 }}>{t(`补打卡或撤回记录会重新计算${collection.name}。休息日暂停坚持天数；连续未完成${collection.deduct}只结算已结束的日期。`, `Updating past check-ins or undoing entries recalculates your ${collection.name}. Days off pause your streak. Deductions for consecutive misses only apply to past days.`)}</Txt>
    </Card>
  </View>;
}
