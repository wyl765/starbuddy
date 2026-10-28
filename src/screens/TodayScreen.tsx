import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { addDays, getProgress, getToday, summarizeDay } from '../engine';
import { rewardMeta, taskMeta, theme } from '../theme';
import type { AppData } from '../types';
import { Button, Card, Icon, IconButton, Txt, common } from '../components/ui';
import { StarScene } from '../components/StarScene';

interface Props {
  data: AppData;
  date: string;
  onDate: (date: string) => void;
  onToggle: (id: string) => void;
  onExcuse: (id: string) => void;
  onBonus: () => void;
  onRest: () => void;
  onRewards: () => void;
  onManage: () => void;
  onHistory: () => void;
  parent: boolean;
}

export default function TodayScreen({ data, date, onDate, onToggle, onExcuse, onBonus, onRest, onRewards, onManage, onHistory, parent }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const twoColumns = width >= 1120;
  const today = getToday();
  const day = data.days[date];
  const progress = getProgress(data, today);
  const summary = summarizeDay(day, today);
  const dateObject = new Date(`${date}T12:00:00`);
  const weekStart = addDays(date, -((dateObject.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const goal = data.rewards.find((r) => r.id === data.settings.goalRewardId && !r.archived) ?? data.rewards.find((r) => !r.archived);
  const done = day.completedIds.length;
  const all = day.tasks.length;
  const isToday = date === today;
  const goalPercent = goal ? Math.min(1, progress.balance / goal.cost) : 0;
  const weekday = ['日', '一', '二', '三', '四', '五', '六'][dateObject.getDay()];
  return <View style={{ gap: 24 }}>
    <View style={[common.between, { flexWrap: 'wrap' }]}>
      <View>
        <Txt size={compact ? 25 : 28} weight="800">{isToday ? `你好，${data.childName}` : '回看成长的这一天'} <Txt size={25}>👋</Txt></Txt>
        <Txt color={theme.muted} size={13} style={{ marginTop: 6 }}>{isToday ? '每一个小小的坚持，都在让你闪闪发光。' : '可以补打卡，也可以由家长修正记录。星星会自动重新计算。'}</Txt>
      </View>
      <View style={styles.dateLabel}><Icon name="calendar" size={15} /><Txt color="#7B8195" size={12}>{dateObject.getMonth() + 1}月{dateObject.getDate()}日 · 星期{weekday}</Txt></View>
    </View>

    <View style={[styles.hero, compact && { padding: 22, minHeight: 205 }]}>
      <View style={{ flex: 1, zIndex: 1 }}>
        <View style={common.row}><View style={styles.heroDot} /><Txt color={theme.purpleDark} size={11} weight="700" style={{ letterSpacing: 2 }}>LITTLE STEPS, BIG DREAMS</Txt></View>
        <Txt size={compact ? 24 : 30} weight="800" color="#514771" style={{ marginTop: 13, lineHeight: compact ? 37 : 45 }}>{summary.allComplete ? '今天的你，\n又比昨天更棒了一点。' : '把小小的坚持，\n变成闪亮的星星。'}</Txt>
        <Txt color="#9387AE" size={12} style={{ marginTop: 12 }}>{summary.allComplete ? '任务完成啦！你的努力值得一颗小星星。' : '不着急，一件一件来。今天也一起加油吧！'}</Txt>
      </View>
      {!compact && <View style={{ marginRight: 6 }}><StarScene size={245} /></View>}
      {compact && <View style={{ position: 'absolute', right: -40, bottom: -8, opacity: 0.3 }}><StarScene size={210} /></View>}
    </View>

    <View style={{ flexDirection: twoColumns ? 'row' : 'column', gap: 24, alignItems: 'stretch' }}>
      <View style={{ flex: twoColumns ? 1 : undefined, gap: 22 }}>
        <Card style={{ padding: compact ? 14 : 18 }}>
          <View style={[common.between, { marginBottom: 10 }]}>
            <View style={common.row}><IconButton icon="chevron-left" label="上一周" disabled={addDays(weekStart, -1) < data.startedOn} onPress={() => onDate(addDays(date, -7) < data.startedOn ? data.startedOn : addDays(date, -7))} /><Txt weight="600" size={13}>{dateObject.getFullYear()}年 {dateObject.getMonth() + 1}月</Txt><IconButton icon="chevron-right" label="下一周" disabled={addDays(weekStart, 7) > today} onPress={() => onDate(addDays(date, 7) > today ? today : addDays(date, 7))} /></View>
            <Pressable onPress={() => isToday ? onHistory() : onDate(today)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}><Txt size={12} color={theme.purple}>{isToday ? '查看日历' : '回到今天'} <Icon name="arrow-right" size={12} color={theme.purple} /></Txt></Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: compact ? 3 : 8 }}>
            {week.map((d, index) => {
              const active = d === date;
              const disabled = d > today || d < data.startedOn;
              const s = data.days[d] ? summarizeDay(data.days[d], today) : null;
              return <Pressable key={d} disabled={disabled} onPress={() => onDate(d)} accessibilityRole="button" accessibilityLabel={`${d}${active ? ' 已选择' : ''}`} style={[styles.day, active && styles.dayActive, { opacity: disabled ? 0.3 : 1 }]}>
                <Txt size={11} color={active ? '#EAE5FC' : theme.muted}>{['一', '二', '三', '四', '五', '六', '日'][index]}</Txt>
                <Txt weight="700" size={19} color={active ? 'white' : theme.ink}>{Number(d.slice(8))}</Txt>
                <Txt size={12} color={active ? '#FBE2A0' : s?.earned ? theme.yellow : theme.subtle}>{s?.earned ? '★'.repeat(s.earned) : s?.status === 'rest' ? '☁' : d === today ? '今天' : '·'}</Txt>
              </Pressable>;
            })}
          </View>
        </Card>

        <Card style={{ padding: compact ? 18 : 24 }}>
          <View style={[common.between, { marginBottom: 5 }]}>
            <View style={[common.row, { gap: 9 }]}><Txt size={18} weight="800">{isToday ? '今日小任务' : '这一天的任务'}</Txt><View style={styles.counter}><Txt size={11} color={theme.purple} weight="700">{done}/{all}</Txt></View></View>
            <IconButton icon="sliders" label="管理任务" onPress={onManage} />
          </View>
          <Txt size={12} color={theme.muted}>{day.restReason ? '好好休息，也是成长的一部分。' : all === 0 ? '今天没有安排任务，享受自由时光吧。' : summary.allComplete ? '全部必做任务已完成，真为你骄傲！' : '完成全部必做任务，就能收获 1 颗星星。'}</Txt>
          {day.restReason && <View style={[common.hint, { marginTop: 16, flexDirection: 'row', gap: 10 }]}><Txt>☁️</Txt><Txt size={13} color={theme.purpleDark} style={{ flex: 1 }}>休息日 · {day.restReason}{'\n'}这一天不计入连续未完成，也不会扣星。</Txt></View>}
          <View style={{ marginTop: 10 }}>
            {day.tasks.map((task, index) => {
              const complete = day.completedIds.includes(task.id);
              const excused = day.excusedIds.includes(task.id);
              const meta = taskMeta[task.icon];
              return <View key={task.id} style={[styles.task, index < day.tasks.length - 1 && { borderBottomWidth: 1, borderBottomColor: '#F2F3F8' }]}>
                <View style={[styles.taskIcon, { backgroundColor: meta.bg }]}><Txt size={25}>{meta.emoji}</Txt></View>
                <Pressable style={{ flex: 1, gap: 4, paddingVertical: 6, minHeight: 52 }} disabled={!!day.restReason || excused} onPress={() => onToggle(task.id)} accessibilityRole="checkbox" accessibilityLabel={`${task.title}${task.minutes ? ` ${task.minutes}分钟` : ''}`} accessibilityState={{ checked: complete, disabled: !!day.restReason || excused }}>
                  <View style={[common.row, { gap: 8, flexWrap: 'wrap' }]}><Txt weight="600" size={15} color={complete ? '#98A1AF' : theme.ink} style={complete ? { textDecorationLine: 'line-through' } : undefined}>{task.title}</Txt>{!task.required && <Txt size={10} color={theme.purple}>选做</Txt>}{excused && <Txt size={11} color={theme.green}>已请假</Txt>}</View>
                  <View style={[common.row, { gap: 8, flexWrap: 'wrap' }]}>{task.minutes > 0 && <View style={[common.row, { gap: 4 }]}><Icon name="clock" size={11} color={theme.subtle} /><Txt size={11} color={theme.muted}>{task.minutes} 分钟</Txt></View>}<Txt size={11} color={theme.muted}>{task.note || meta.label + '好习惯，每天一点点'}</Txt></View>
                </Pressable>
                {parent && !day.restReason && <IconButton icon={excused ? 'rotate-ccw' : 'coffee'} label={excused ? `取消${task.title}请假` : `为${task.title}请假`} onPress={() => onExcuse(task.id)} />}
                <Pressable onPress={() => onToggle(task.id)} disabled={!!day.restReason || excused} accessibilityRole="button" accessibilityLabel={`${complete ? '取消完成' : '完成'}${task.title}`} style={styles.checkTarget}>
                  <View style={[styles.checkbox, complete && { backgroundColor: theme.green, borderColor: theme.green }, (excused || !!day.restReason) && { backgroundColor: '#F2F3F7', borderColor: '#E8EAF1' }]}>{complete ? <Icon name="check" size={17} color="white" /> : excused ? <Icon name="minus" size={16} color={theme.muted} /> : null}</View>
                </Pressable>
              </View>;
            })}
          </View>
          <View style={[styles.taskFooter, { marginTop: 14 }]}>
            <View style={[common.row, { gap: 7 }]}><Txt size={16} color={theme.yellow}>★</Txt><Txt size={12} color="#9E8E64">{summary.baseStars ? '完成星星已收入星星罐' : '每一次努力，都会被看见'}</Txt></View>
            <Txt color={summary.baseStars ? theme.green : theme.subtle} size={12}>{summary.baseStars ? '+1 星星' : '加油呀'}</Txt>
          </View>
        </Card>

        <Pressable onPress={onBonus} accessibilityRole="button" accessibilityLabel={day.bonusReason ? '查看或撤回额外奖励' : '奖励一颗额外星星'} style={({ pressed }) => [styles.bonus, { opacity: pressed ? 0.7 : 1 }]}>
          <View style={styles.bonusIcon}><Txt size={23}>✨</Txt></View>
          <View style={{ flex: 1, gap: 4 }}><Txt size={14} weight="700" color="#A78A4B">{day.bonusReason ? '今天有一份特别的闪光' : '今天还有什么闪光时刻？'}</Txt><Txt size={12} color="#B5A27A">{day.bonusReason ?? '主动帮忙、特别认真……让家长再奖励一颗星。'}</Txt></View>
          <View style={styles.bonusBadge}><Txt color="#B99850" size={12} weight="700">{day.bonusReason ? '+1 ★' : '+1 ☆'}</Txt></View>
        </Pressable>
        <View style={[common.between, { paddingHorizontal: 5, flexWrap: 'wrap' }]}>
          <View style={[common.row, { gap: 6 }]}><Icon name="heart" size={13} color={theme.subtle} /><Txt size={11} color={theme.muted}>状态不好也没关系，照顾自己同样重要。</Txt></View>
          <Pressable onPress={onRest} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><Txt size={12} color={theme.purple}>{day.restReason ? '管理休息日' : '请个假，休息一下'} →</Txt></Pressable>
        </View>
      </View>

      <View style={{ width: twoColumns ? 294 : undefined, gap: 20 }}>
        <Card style={styles.starCard}>
          <View style={common.between}><Txt size={14} weight="700" color="#A18956">我的星星罐</Txt><View style={styles.tinyBadge}><Txt size={10} color="#B69C66">一点一滴，慢慢积攒</Txt></View></View>
          <View style={[common.row, { gap: 12, marginTop: 15, marginBottom: 4 }]}><Txt size={47} color="#EFC15D">★</Txt><Txt size={51} weight="800" color="#755C3F" style={{ lineHeight: 65 }}>{progress.balance}</Txt><Txt color="#AC987A" size={12} style={{ alignSelf: 'flex-end', marginBottom: 14 }}>颗星星</Txt></View>
          <Txt size={11} color="#B09D7C">每一颗，都藏着一个努力的你。</Txt>
          <View style={[common.divider, { backgroundColor: '#F1E8D4' }]} />
          <View style={common.between}><Txt size={12} color="#9B8868">{isToday ? '今日收获' : '当日收获'}</Txt><View style={[common.row, { gap: 6 }]}>{[0, 1].map((n) => <Txt key={n} size={22} color={n < summary.earned ? '#EAB54A' : '#E5DCC9'}>{n < summary.earned ? '★' : '☆'}</Txt>)}<Txt size={11} color="#AD9C7D" style={{ marginLeft: 4 }}>{summary.earned} / 2</Txt></View></View>
          <Button label="去礼品屋看看" icon="gift" onPress={onRewards} variant="ghost" style={{ backgroundColor: '#F3E9CE', marginTop: 16 }} />
        </Card>

        <Card style={{ padding: 21 }}>
          <View style={common.between}><Txt size={14} weight="700">下一个小心愿</Txt><Icon name="flag" size={16} color={theme.purple} /></View>
          {goal ? <>
            <View style={[common.row, { gap: 13, marginTop: 20 }]}><View style={[styles.goalIcon, { backgroundColor: rewardMeta[goal.icon].bg }]}><Txt size={29}>{rewardMeta[goal.icon].emoji}</Txt></View><View style={{ flex: 1 }}><Txt size={14} weight="700">{goal.title}</Txt><Txt size={11} color={theme.muted} style={{ marginTop: 3 }}>{goal.cost} 颗星星就能兑换</Txt></View></View>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${goalPercent * 100}%` }]} /></View>
            <View style={common.between}><Txt size={11} color={theme.muted}>{progress.balance} / {goal.cost} ★</Txt><Txt size={11} color={theme.purple}>{progress.balance >= goal.cost ? '可以实现愿望啦！' : `还差 ${goal.cost - progress.balance} 颗`}</Txt></View>
          </> : <Txt color={theme.muted} size={12} style={{ marginTop: 15 }}>在礼品屋添加第一个心愿吧。</Txt>}
        </Card>
        <Card style={{ padding: 21 }}>
          <View style={[common.row, { gap: 13 }]}><View style={[styles.goalIcon, { backgroundColor: '#F0F6ED' }]}><Txt size={27}>🌱</Txt></View><View><Txt size={13} weight="700">好习惯，正在发芽</Txt><Txt size={11} color={theme.muted} style={{ marginTop: 4 }}>已经认真完成了 <Txt color={theme.green} weight="700" size={13}>{progress.completedDays}</Txt> 天</Txt></View></View>
          <View style={[common.divider, { marginVertical: 16 }]} />
          <Txt size={11} color={theme.muted} style={{ lineHeight: 20 }}>不必每天都完美。{'\n'}重要的是，我们一直在慢慢变好。</Txt>
        </Card>
        <View style={[common.row, { gap: 6, justifyContent: 'center', paddingVertical: 2 }]}><Icon name="shield" size={12} color={theme.subtle} /><Txt size={10} color={theme.subtle}>只在这台设备上，安心记录成长</Txt></View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  dateLabel: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EEEFF5', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10 },
  hero: { borderRadius: 24, backgroundColor: '#EEE9FA', minHeight: 238, paddingHorizontal: 32, paddingVertical: 23, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#A18AD4', marginRight: 7 },
  day: { flex: 1, minHeight: 88, borderRadius: 15, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dayActive: { backgroundColor: theme.purple },
  counter: { backgroundColor: theme.purpleLight, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 7 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 92, paddingVertical: 14 },
  taskIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  checkTarget: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  checkbox: { width: 27, height: 27, borderRadius: 10, borderWidth: 1.5, borderColor: '#DFE3EC', alignItems: 'center', justifyContent: 'center' },
  taskFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13, borderRadius: 12, backgroundColor: '#FCFAF5' },
  bonus: { backgroundColor: '#FFFCF4', borderRadius: 18, borderWidth: 1, borderColor: '#F0E2BB', borderStyle: 'dashed', padding: 17, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bonusIcon: { height: 44, width: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF5D9' },
  bonusBadge: { backgroundColor: '#FAEFCE', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  starCard: { backgroundColor: '#FFF9EA', borderColor: '#F4ECD9', padding: 23 },
  tinyBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#F7EED8' },
  goalIcon: { height: 55, width: 55, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 6, borderRadius: 4, backgroundColor: '#F0EDF7', overflow: 'hidden', marginTop: 19, marginBottom: 9 },
  progressFill: { height: 6, borderRadius: 4, backgroundColor: '#B3A2E3' },
});
