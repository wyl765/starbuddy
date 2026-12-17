import React from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { getProgress } from '../engine';
import { rewardMeta, theme } from '../theme';
import type { AppData, Redemption, Reward } from '../types';
import { Button, Card, EmptyState, Icon, IconButton, Txt, common } from '../components/ui';
import { getCollection, getExperience } from '../collections';
import { Collectible } from '../components/CompanionArt';
import { Sky } from '../components/Sky';

export default function RewardsScreen({ data, onEdit, onRedeem, onGoal, onRefund, parent }: {
  data: AppData; onEdit: (reward: Reward | null) => void; onRedeem: (reward: Reward) => void; onGoal: (id: string) => void;
  onRefund: (redemption: Redemption) => void; parent: boolean;
}) {
  const { width } = useWindowDimensions();
  const balance = getProgress(data).balance;
  const collection = getCollection(data);
  const experience = getExperience(data);
  const rewards = data.rewards.filter((r) => !r.archived);
  const columns = width > 1250 ? 3 : width > 650 ? 2 : 1;
  return <View style={{ gap: 24 }}>
    <View style={[common.between, { flexWrap: 'wrap' }]}><View><Txt size={28} weight="800">{collection.shortName}礼品屋 <Txt size={25}>🎁</Txt></Txt><Txt color={theme.muted} size={13} style={{ marginTop: 6 }}>用认真积攒的{collection.name}，实现心里的小愿望。</Txt></View><Button label="添加心愿" icon="plus" onPress={() => onEdit(null)} variant="secondary" /></View>
    <Card style={{ backgroundColor: collection.bg, borderColor: collection.line, flexDirection: 'row', alignItems: 'center', gap: 18 }}>
      <Collectible kind={experience.collection} size={46} /><View style={{ flex: 1 }}><Txt size={12} color={collection.color}>可以使用的{collection.name}</Txt><Txt size={32} weight="800" color={collection.color}>{balance} <Txt size={13} color={collection.color}>{collection.unit}</Txt></Txt></View>
      <View style={{ maxWidth: '40%' }}><Txt size={12} color="#AB9268" style={{ textAlign: 'right' }}>礼物是小小的奖励，{'\n'}成长是大大的收获。</Txt></View>
    </Card>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
      {rewards.map((reward) => {
        const meta = rewardMeta[reward.icon];
        const goal = data.settings.goalRewardId === reward.id;
        const enough = balance >= reward.cost;
        return <Card key={reward.id} style={{ width: columns === 1 ? '100%' : columns === 2 ? '48.5%' : '31.8%', flexGrow: 1, padding: 20 }}>
          <View style={common.between}><Pressable onPress={() => onGoal(reward.id)} accessibilityRole="button" accessibilityLabel={`将${reward.title}设为心愿目标`} style={{ minHeight: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name="flag" size={14} color={goal ? theme.purple : theme.subtle} /><Txt size={11} color={goal ? theme.purple : theme.muted}>{goal ? '正在努力的小心愿' : '设为心愿'}</Txt></Pressable><IconButton icon="more-horizontal" label={`编辑${reward.title}`} onPress={() => onEdit(reward)} /></View>
          <View style={{ backgroundColor: meta.bg, height: 155, overflow:'hidden', borderRadius: 17, justifyContent: 'center', alignItems: 'center', marginVertical: 10 }}>
            {goal && <Sky/>}
            <View><Txt size={68}>{meta.emoji}</Txt></View>
          </View>
          {goal && <View style={{ height: 9, borderRadius: 5, backgroundColor: theme.purpleLight, marginVertical: 6 }}>
            <View style={{ height: 9, borderRadius: 5, backgroundColor: theme.purple, width: `${Math.min(100, balance / reward.cost * 100)}%` }}/>
          </View>}
          <Txt size={18} weight="700" style={{ marginTop: 8 }}>{reward.title}</Txt>
          <Txt size={12} color={theme.muted} style={{ marginTop: 6, minHeight: 40 }}>{reward.note || '一份属于你的特别奖励'}</Txt>
          <View style={[common.between, { marginTop: 15 }]}><Txt size={21} weight="800" color={collection.color}>{collection.symbol} {reward.cost}</Txt><Button label={enough ? '兑换心愿' : `还差 ${reward.cost - balance} ${collection.unit}`} onPress={() => onRedeem(reward)} disabled={!enough} variant={enough ? 'primary' : 'secondary'} /></View>
        </Card>;
      })}
    </View>
    {rewards.length === 0 && <Card><EmptyState emoji="🎁" title="第一份心愿，会是什么呢？" description="和孩子一起商量一个有期待、也能实现的小目标。"><Button label="添加第一个心愿" onPress={() => onEdit(null)} /></EmptyState></Card>}
    {parent && data.rewards.some((r) => r.archived) && <Card><Txt size={14} weight="600">已归档的心愿</Txt><View style={[common.wrap, { marginTop: 12 }]}>{data.rewards.filter((r) => r.archived).map((reward) => <Button key={reward.id} label={`${rewardMeta[reward.icon].emoji} ${reward.title}`} variant="ghost" onPress={() => onEdit(reward)} />)}</View></Card>}
    <Card>
      <View style={common.between}><Txt size={18} weight="700">已经实现的小心愿</Txt><Icon name="package" color={theme.purple} size={19} /></View>
      {data.redemptions.length === 0 ? <EmptyState emoji="🎈" title="期待第一次心愿成真" description="兑换后，会在这里留下记录。每一份礼物都能看见努力的痕迹。" /> : [...data.redemptions].reverse().map((entry) => <View key={entry.id} style={[common.between, { paddingTop: 18, marginTop: 18, borderTopWidth: 1, borderColor: theme.line, flexWrap: 'wrap' }]}><View style={[common.row, { gap: 12 }]}><Txt size={30}>{rewardMeta[entry.icon].emoji}</Txt><View><Txt weight="600" size={14}>{entry.title}</Txt><Txt size={11} color={theme.muted}>{entry.date} · {entry.refunded ? `已退回${collection.name}` : '已兑换，请家长兑现礼物'}</Txt></View></View><View style={[common.row, { gap: 8 }]}><Txt size={13} color={entry.refunded ? theme.muted : theme.purple}>{entry.refunded ? '已撤销' : `−${entry.cost} ${collection.symbol}`}</Txt>{parent && !entry.refunded && <Button label="撤销兑换" variant="ghost" onPress={() => onRefund(entry)} />}</View></View>)}
    </Card>
    <Txt color={theme.subtle} size={11} style={{ textAlign: 'center' }}>兑换需要家长确认 · {collection.name}不足不能兑换 · 兑换后可由家长撤销并退还{collection.name}</Txt>
  </View>;
}
