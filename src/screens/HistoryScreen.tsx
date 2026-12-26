import React, { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { getProgress, getToday, summarizeDay } from '../engine';
import { getCollection, getExperience } from '../collections';
import { Collectible } from '../components/CompanionArt';
import { theme } from '../theme';
import type { AppData, Bonus, LedgerEntry } from '../types';
import { Button, Card, Chip, EmptyState, Icon, IconButton, Txt, common } from '../components/ui';

const kindNames: Record<LedgerEntry['kind'], string> = { daily: '坚持奖励', bonus: '闪光奖励', penalty: '约定扣除', redemption: '心愿兑换', refund: '兑换退回' };
const kindIcons: Record<LedgerEntry['kind'], 'star' | 'sun' | 'minus-circle' | 'gift' | 'rotate-ccw'> = { daily: 'star', bonus: 'sun', penalty: 'minus-circle', redemption: 'gift', refund: 'rotate-ccw' };

export default function HistoryScreen({ data, onSelectDate, onUndoBonus }: { data: AppData; onUndoBonus?: (date: string, bonus: Bonus) => void; onSelectDate: (date: string) => void }) {
  const today = getToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<'all' | 'earned' | 'spent'>('all');
  const { width } = useWindowDimensions();
  const progress = getProgress(data);
  const collection = getCollection(data);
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
    <View><Txt size={28} weight="800">成长足迹 <Txt size={25}>🌱</Txt></Txt><Txt size={13} color={theme.muted} style={{ marginTop: 6 }}>那些认真生活的日子，都在这里闪着光。</Txt></View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
      {[{ label: '累计获得', value: progress.totalEarned, unit: collection.unit + collection.name, emoji: collection.symbol, bg: collection.bg }, { label: '认真完成', value: progress.completedDays, unit: '天', emoji: '🌱', bg: theme.greenLight }, { label: '连续坚持', value: progress.streak, unit: '个计划日', emoji: '🔥', bg: '#FFF0E8' }].map((stat) => <Card key={stat.label} style={{ flex: 1, minWidth: width < 500 ? 90 : 160, padding: width < 500 ? 14 : 22, gap: 6 }}><Txt size={24}>{stat.emoji}</Txt><Txt size={12} color={theme.muted}>{stat.label}</Txt><Txt size={28} weight="800">{stat.value} <Txt size={11} color={theme.muted}>{stat.unit}</Txt></Txt></Card>)}
    </View>
    <Card>
      <View style={[common.between, { marginBottom: 22, flexWrap: 'wrap' }]}><View style={common.row}><IconButton icon="chevron-left" label="上个月" disabled={month <= data.startedOn.slice(0, 7)} onPress={() => changeMonth(-1)} /><Txt size={18} weight="700">{firstDate.getFullYear()}年 {firstDate.getMonth() + 1}月</Txt><IconButton icon="chevron-right" label="下个月" disabled={month >= today.slice(0, 7)} onPress={() => changeMonth(1)} /></View><Txt size={12} color={theme.purple}>本月 +{monthEarned} {collection.symbol}</Txt></View>
      <View style={{ flexDirection: 'row', marginBottom: 12 }}>{['一', '二', '三', '四', '五', '六', '日'].map((d) => <View key={d} style={{ width: `${100 / 7}%`, alignItems: 'center' }}><Txt size={12} color={theme.muted}>{d}</Txt></View>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cells.map((date, i) => {
        const day = date ? data.days[date] : undefined;
        const summary = day ? summarizeDay(day, today) : null;
        const disabled = !date || date < data.startedOn || date > today;
        return <View key={date ?? `blank-${i}`} style={{ width: `${100 / 7}%`, padding: 3 }}><Pressable disabled={disabled} onPress={() => date && onSelectDate(date)} accessibilityRole="button" accessibilityLabel={date ? `${date} ${summary?.earned ?? 0}${collection.unit}${collection.name}${summary?.status === 'rest' ? ' 休息日' : ''}` : undefined} style={{ height: width < 650 ? 65 : 84, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 13, borderWidth: date === today ? 1 : 0, borderColor: '#BEB0E9', backgroundColor: summary?.earned ? collection.bg : summary?.status === 'rest' ? '#F0F6F3' : '#FAFAFC', opacity: disabled ? 0.3 : 1 }}>
          {date && <><Txt size={14} weight={date === today ? '700' : '400'} color={date === today ? theme.purple : theme.ink}>{Number(date.slice(8))}</Txt><Txt size={12} color={summary?.earned ? collection.color : theme.subtle}>{summary?.earned ? `+${summary.earned}` : summary?.status === 'rest' ? '☁' : summary?.status === 'missed' ? '·' : date === today ? '今天' : '—'}</Txt></>}
        </Pressable></View>;
      })}</View>
      <View style={[common.wrap, { marginTop: 20, justifyContent: 'center', gap: 18 }]}><Txt size={11} color={theme.muted}>{collection.symbol} 收获{collection.name}</Txt><Txt size={11} color={theme.muted}>☁ 请假休息</Txt><Txt size={11} color={theme.muted}>· 未完成</Txt><Txt size={11} color={theme.purple}>点击日期可补打卡</Txt></View>
    </Card>
    <Card>
      <View style={[common.between, { flexWrap: 'wrap', marginBottom: 15 }]}><Txt size={18} weight="700">{collection.name}小账本</Txt><View style={common.wrap}><Chip label="全部" selected={filter === 'all'} onPress={() => setFilter('all')} /><Chip label="获得" selected={filter === 'earned'} onPress={() => setFilter('earned')} /><Chip label="使用" selected={filter === 'spent'} onPress={() => setFilter('spent')} /></View></View>
      {entries.length === 0 ? <EmptyState emoji="📝" title="这个月还没有这类记录" description={`完成任务、获得特别奖励或兑换礼物后，这里会自动记录每一${collection.unit}${collection.name}的来去。`} /> : entries.map((entry) => <View key={entry.id} style={[common.between, { paddingVertical: 16, borderBottomWidth: 1, borderColor: theme.line }]}><View style={[common.row, { gap: 13, flex: 1 }]}><View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: entry.amount > 0 ? collection.bg : theme.purpleLight, alignItems: 'center', justifyContent: 'center' }}>{entry.kind === 'daily' ? <Collectible kind={getExperience(data).collection} size={24} /> : <Icon name={kindIcons[entry.kind]} size={18} color={entry.amount > 0 ? collection.color : theme.purple} />}</View><View style={{ flex: 1 }}><Txt size={13} weight="600">{entry.title}</Txt><Txt size={11} color={theme.muted} style={{ marginTop: 3 }}>{entry.date} · {entry.kind === 'penalty' ? `约定${collection.deduct}` : kindNames[entry.kind]}</Txt></View></View><Txt size={16} weight="700" color={entry.amount > 0 ? collection.color : theme.purple}>{entry.amount > 0 ? '+' : ''}{entry.amount} {collection.symbol}</Txt>{entry.bonus && onUndoBonus && <Button label="撤销" variant="ghost" onPress={() => onUndoBonus(entry.date, entry.bonus!)} />}</View>)}
      <Txt size={11} color={theme.subtle} style={{ marginTop: 18 }}>补打卡或撤回记录会重新计算{collection.name}。休息日暂停坚持天数；连续未完成{collection.deduct}只结算已结束的日期。</Txt>
    </Card>
  </View>;
}
