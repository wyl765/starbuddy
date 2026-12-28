import { isEnglish, protectedStreak, restLabel, t } from '../i18n';
import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { addDays, dayBonuses, getProgress, getToday, summarizeDay } from '../engine';
import { rewardMeta, taskMeta, theme } from '../theme';
import type { AppData, Bonus, DayTask } from '../types';
import { FocusTimer } from '../components/FocusTimer';
import { TaskSpeech } from '../components/TaskSpeech';
import { timerTarget } from '../countdown';
import { Button, Card, Icon, IconButton, Txt, common } from '../components/ui';
import { getCollection, getExperience } from '../collections';
import type { CompletionFeedback } from '../completion';
import { Collectible, CollectionScene } from '../components/CompanionArt';
import { CompanionPanel, TaskPulse } from '../components/CompletionFeedback';
import type { SaveBook } from '../components/StickerAlbum';

interface Props {
  speechEnabled?: boolean;
  saveBook: SaveBook;
  onMute: (muted: boolean) => void;
  guide?: React.ReactNode;
  data: AppData;
  date: string;
  onDate: (date: string) => void;
  onToggle: (id: string) => void;
  onExcuse: (id: string) => void;
  onUndoBonus: (date: string, bonus: Bonus) => void;
  onBonus: () => void;
  onRest: () => void;
  onRewards: () => void;
  onManage: () => void;
  onHistory: () => void;
  parent: boolean;
  saving: boolean;
  reducedMotion: boolean;
  feedback: CompletionFeedback | null;
  onCustomize: () => void;
}

export default function TodayScreen({ speechEnabled = true, saveBook, onMute, guide, data, date, onDate, onToggle, onExcuse, onUndoBonus, onBonus, onRest, onRewards, onManage, onHistory, parent, saving, reducedMotion, feedback, onCustomize }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const smallPhone = width < 380;
  const twoColumns = width >= 1120;
  const today = getToday();
  const day = data.days[date];
  const progress = getProgress(data, today);
  const isToday = date === today;
  const activeIds = new Set(data.tasks.filter(t => !t.archived).map(t => t.id));
  const tasks = isToday ? day.tasks.filter(t => activeIds.has(t.id)) : day.tasks;
  const summary = summarizeDay(day, today);
  const plan = isToday ? summarizeDay({ ...day, tasks }, today) : summary;
  const collection = getCollection(data);
  const experience = getExperience(data);
  const dateObject = new Date(`${date}T12:00:00`);
  const weekStart = addDays(date, -((dateObject.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const goal = data.rewards.find((r) => r.id === data.settings.goalRewardId && !r.archived) ?? data.rewards.find((r) => !r.archived);
  const { completedCount: done, requiredCount: all, optionalCount, optionalDone } = plan;
  const [selected, select] = React.useState<DayTask | null>(null);
  const target = isToday && timerTarget(day, selected);
  const goalPercent = goal ? Math.min(1, progress.balance / goal.cost) : 0;
  const weekday = ['日', '一', '二', '三', '四', '五', '六'][dateObject.getDay()];
  const english = isEnglish();
  const weekdays = english ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['一', '二', '三', '四', '五', '六', '日'];
  const month = english ? dateObject.toLocaleDateString('en-US', { month: 'short' }) : `${dateObject.getMonth() + 1}月`;
  const dateLabel = english ? `${weekdays[(dateObject.getDay() + 6) % 7]}, ${month} ${dateObject.getDate()}`
    : smallPhone ? `${dateObject.getMonth() + 1}/${dateObject.getDate()} 周${weekday}` : `${month}${dateObject.getDate()}日 · 星期${weekday}`;
  const itemName = (count: number) => english && count === 1 ? collection.shortName.toLowerCase() : collection.name;
  return <View style={{ gap: compact ? 16 : 24 }}>
    {target && <FocusTimer task={target} experience={experience} reduced={reducedMotion} saving={saving}
      close={() => select(null)} complete={() => { select(null); onToggle(target.id); }}/>}
    <View style={[common.between, { flexWrap: 'wrap' }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={smallPhone ? 22 : compact ? 25 : 28} weight="800">{isToday ? t(`你好，${data.childName}`, `Hi, ${data.childName}`) : t('回看成长的这一天', 'Looking back')} <Txt size={smallPhone ? 21 : 25}>👋</Txt></Txt>
        {(!compact || !isToday) && <Txt color={theme.muted} size={13} style={{ marginTop: 6 }}>{isToday ? t('每一个小小的坚持，都在让你闪闪发光。', 'Every little habit helps you shine.') : t(`可以补打卡，也可以由家长修正记录。${collection.name}会自动重新计算。`, `Add missed tasks or ask a parent to correct this day. Your ${collection.name} update automatically.`)}</Txt>}
      </View>
      <Pressable onPress={onHistory} accessibilityRole="button" accessibilityLabel={t('打开成长日历', 'Open growth calendar')} style={[styles.dateLabel, smallPhone && { paddingHorizontal: 9 }]}>{!smallPhone && <Icon name="calendar" size={15} />}<Txt color="#7B8195" size={smallPhone ? 11 : 12}>{dateLabel}</Txt></Pressable>
    </View>

    <View style={{ flexDirection: twoColumns ? 'row' : 'column', gap: 24, alignItems: 'stretch' }}>
      <View style={{ flex: twoColumns ? 1 : undefined, gap: compact ? 14 : 22 }}>
        <CompanionPanel data={data} saveBook={saveBook} onMute={onMute} progress={progress} remaining={goal ? goal.cost - progress.balance : undefined} onRewards={onRewards} experience={experience} feedback={feedback} reduced={reducedMotion} onCustomize={onCustomize} resting={!!day.restReason} />
        {guide}
        <Card style={guide ? { padding: 9, borderWidth: 2, borderColor: theme.purple } : { padding: 0, borderWidth: 0, backgroundColor: 'transparent', boxShadow:'none' }}>
          <View style={[common.between, { marginBottom: 5 }]}>
            <Txt size={18} weight="800">{isToday ? t('今日小任务', 'Today’s tasks') : t('这一天的任务', 'Tasks that day')}</Txt>
            <IconButton icon="sliders" label={t('管理任务', 'Manage tasks')} onPress={onManage} />
          </View>
          <Txt size={13} weight="700" color={theme.purpleDark}>{day.restReason ? t('整天请假 · 不发奖励，也不扣除', 'Rest day · No rewards or deductions') : !all
            ? summary.baseStars ? t('今日已获基础奖励', 'Daily reward earned') : t(`${plan.excusedCount ? '必做全请假' : '自由日'} · 不发基础奖励，也不扣除`, `${plan.excusedCount ? 'All required tasks excused' : 'Free day'} · No daily reward or deductions`)
            : t(`${isToday ? '今日' : '当日'}必做 ${done}/${all} · ${summary.allComplete ? '已获基础奖励' : '全部完成得'} 1 ${collection.unit}${collection.name}`, `Required ${done}/${all} · ${summary.allComplete ? 'Earned' : 'Finish all for'} 1 ${itemName(1)}`)}</Txt>
          {!!optionalCount && <Txt size={12} color={theme.muted} style={{ marginTop: 4 }}>{t(`额外挑战 ${optionalDone}/${optionalCount} · 自愿参加`, `Optional challenges ${optionalDone}/${optionalCount}`)}</Txt>}
          {day.restReason && <View style={[common.hint, { backgroundColor: theme.greenLight, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <Txt size={26}>🌙</Txt>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={14} weight="700" color="#28594D">{isToday ? protectedStreak(progress.streak) : t('休息日', 'Rest day')}</Txt>
              <Txt size={12} color="#426B5C">{restLabel(day.restReason)} · {t('放慢脚步也没关系', 'It’s okay to slow down')}</Txt>
            </View>
          </View>}
          {!!all && !day.restReason && <View accessibilityRole="progressbar" accessibilityLabel={isToday?t('今日能量', 'Today’s energy'):t('当日能量', 'Energy that day')} aria-valuemin={0} aria-valuemax={all} aria-valuenow={done} accessibilityValue={{min:0,max:all,now:done}} style={{flexDirection:'row',gap:5,marginVertical:10}}>
            {Array.from({length:all},(_,index)=><View key={index} style={{flex:1,height:9,borderRadius:5,backgroundColor:index<done?'#18b69c':'#d9e0f4'}}/>)}
          </View>}
          <View style={{ gap: 7 }}>
            {isToday && !activeIds.size && <Txt color={theme.muted}>{t('还没有小任务，去家长设置加一个吧。', 'Add your first task in parent settings.')}</Txt>}
            {tasks.map(task => {
              const complete = day.completedIds.includes(task.id);
              const excused = day.excusedIds.includes(task.id);
              const meta = taskMeta[task.icon];
              const note = task.note || t(meta.label + '好习惯，每天一点点', `${meta.label} · One step at a time`);
              const icon = <View style={[styles.taskIcon, english && width < 450 && { width: 40, height: 40 }, { backgroundColor: meta.bg }]}><Txt size={25}>{meta.emoji}</Txt></View>;
              return <TaskPulse key={task.id} event={feedback?.taskId === task.id ? feedback.id : 0} reduced={reducedMotion}><View style={[styles.task, (smallPhone || parent || (english && width < 450)) && { gap: 5, paddingHorizontal: 6 }, complete && { backgroundColor: '#ecfff7', borderColor:'#98decb' }]}>
                {speechEnabled ? <TaskSpeech key={date} id={task.id} title={task.title} note={note}>{icon}</TaskSpeech> : icon}
                <Pressable style={{ flex: 1, gap: 4, paddingVertical: 6, minHeight: 52 }} disabled={saving || !!day.restReason || excused} onPress={() => onToggle(task.id)} accessibilityRole="checkbox" accessibilityLabel={`${task.title}${task.minutes ? t(` ${task.minutes}分钟`, `, ${task.minutes} ${task.minutes === 1 ? 'minute' : 'minutes'}`) : ''}`} accessibilityState={{ checked: complete, disabled: saving || !!day.restReason || excused }}>
                  <View style={[common.row, { gap: 8, flexWrap: 'wrap' }]}><Txt weight="700" size={15} color={complete ? collection.color : theme.ink}>{task.title}</Txt>{!task.required && <Txt size={10} color={theme.purple}>{t('选做', 'Optional')}</Txt>}{excused && <Txt size={11} color={theme.green}>{t('已请假', 'Excused')}</Txt>}</View>
                  <View style={[common.row, { gap: 8, flexWrap: 'wrap' }]}>{task.minutes > 0 && <View style={[common.row, { gap: 4 }]}><Icon name="clock" size={11} color={theme.subtle} /><Txt size={11} color={theme.muted}>{task.minutes} {t('分钟', 'min')}</Txt></View>}<Txt size={11} color={theme.muted}>{note}</Txt></View>
                </Pressable>
                {isToday && task.minutes > 0 && !complete && !excused && !day.restReason &&
                  <Pressable accessibilityRole="button" accessibilityLabel={t(`计时：${task.title}`, `Timer: ${task.title}`)} disabled={saving} onPress={() => select(task)}
                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 7, backgroundColor: '#DDF8F1', borderRadius: 15 }}>
                    <Txt numberOfLines={1} size={13} weight="800" color="#126957">⏱ {t('计时', 'Timer')}</Txt>
                  </Pressable>}
                {parent && !day.restReason && <IconButton icon={excused ? 'rotate-ccw' : 'coffee'} label={excused ? t(`取消${task.title}请假`, `Undo excuse for ${task.title}`) : t(`为${task.title}请假`, `Excuse ${task.title}`)} onPress={() => onExcuse(task.id)} />}
                <Pressable onPress={() => onToggle(task.id)} disabled={saving || !!day.restReason || excused} accessibilityRole="button" accessibilityLabel={`${complete ? t('取消完成', 'Undo completion: ') : t('完成', 'Complete: ')}${task.title}`} accessibilityState={{ disabled: saving || !!day.restReason || excused }} style={({pressed})=>[styles.checkTarget,pressed && !reducedMotion && {transform:[{scale:.92},{translateY:3}]}]}>
                  <View style={[styles.checkbox, complete && { backgroundColor:'#15866e', boxShadow:'0 3px 0 #0a6756' }, (excused || !!day.restReason) && { backgroundColor: '#F2F3F7' }]}><Icon name={excused?'minus':'check'} size={24} color={excused || day.restReason ? theme.muted : 'white'}/></View>
                  <Txt size={10} weight="700" color={complete ? collection.color : theme.purpleDark}>{complete ? t('完成啦', 'Done!') : excused || day.restReason ? t('休息中', 'Resting') : t('我完成啦', 'I did it!')}</Txt>
                </Pressable>
              </View></TaskPulse>;
            })}
          </View>
          <View style={[styles.taskFooter, { marginTop: 14 }]}>
            <View style={[common.row, { gap: 7, flex: 1 }]}><Collectible kind={experience.collection} size={22} /><Txt size={12} color={collection.color} style={{ flex: 1 }}>{summary.baseStars ? t(`奖励已收入${collection.container}`, `Added to your ${collection.container}`) : t('每一次努力，都会被看见', 'Every effort counts')}</Txt></View>
            <Txt color={summary.baseStars ? collection.color : theme.subtle} size={12}>{summary.baseStars ? `+1 ${itemName(1)}` : t('加油呀', 'Keep going!')}</Txt>
          </View>
        </Card>

        <Card style={{ padding: compact ? 14 : 18 }}>
          <View style={[common.between, { marginBottom: 10 }]}>
            <View style={common.row}><IconButton icon="chevron-left" label={t('上一周', 'Previous week')} disabled={addDays(weekStart, -1) < data.startedOn} onPress={() => onDate(addDays(date, -7) < data.startedOn ? data.startedOn : addDays(date, -7))} /><Txt weight="600" size={13}>{t(`${dateObject.getFullYear()}年 ${month}`, `${month} ${dateObject.getFullYear()}`)}</Txt><IconButton icon="chevron-right" label={t('下一周', 'Next week')} disabled={addDays(weekStart, 7) > today} onPress={() => onDate(addDays(date, 7) > today ? today : addDays(date, 7))} /></View>
            <Pressable onPress={() => isToday ? onHistory() : onDate(today)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}><Txt size={12} color={theme.purple}>{isToday ? t('查看日历', 'Calendar') : t('回到今天', 'Today')} <Icon name="arrow-right" size={12} color={theme.purple} /></Txt></Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: compact ? 3 : 8 }}>
            {week.map((d, index) => {
              const active = d === date;
              const disabled = d > today || d < data.startedOn;
              const s = data.days[d] ? summarizeDay(data.days[d], today) : null;
              return <Pressable key={d} disabled={disabled} onPress={() => onDate(d)} accessibilityRole="button" accessibilityLabel={`${d}${active ? t(' 已选择', ', selected') : ''}`} style={[styles.day, active && styles.dayActive, { opacity: disabled ? 0.3 : 1 }]}>
                <Txt size={11} color={active ? '#EAE5FC' : theme.muted}>{weekdays[index]}</Txt>
                <Txt weight="700" size={19} color={active ? 'white' : theme.ink}>{Number(d.slice(8))}</Txt>
                <Txt size={12} color={active ? '#FBE2A0' : s?.earned ? collection.color : theme.subtle}>{s?.earned ? `+${s.earned}` : s?.status === 'rest' ? '☁' : d === today ? t('今天', 'Today') : '·'}</Txt>
              </Pressable>;
            })}
          </View>
        </Card>

        {!day.restReason && <Pressable onPress={onBonus} accessibilityRole="button" accessibilityLabel={t('额外奖励', 'Bonus reward')} style={({ pressed }) => [styles.bonus, { opacity: pressed ? 0.7 : 1, backgroundColor: collection.bg, borderColor: collection.line }]}>
          <View style={styles.bonusIcon}><Txt size={23}>✨</Txt></View>
          <View style={{ flex: 1, gap: 4 }}><Txt size={14} weight="700" color={collection.color}>{t('额外奖励', 'Bonus reward')}</Txt><Txt size={12} color={collection.color}>{t('记下闪光时刻，每一笔都算数', 'Celebrate a special moment')}</Txt></View>
          <View style={[styles.bonusBadge, { backgroundColor: 'white' }]}><Txt color={collection.color} size={12} weight="700">＋ {collection.symbol}</Txt></View>
        </Pressable>}
        {!day.restReason && dayBonuses(day).slice().reverse().map(b => <View key={b.id} style={[common.between, { gap: 10, paddingHorizontal: 12 }]}>
          <Txt size={14} weight="600" color={collection.color} style={{ flex: 1 }}>+{b.amount} {t(collection.unit, itemName(b.amount))} · {b.reason}</Txt>
          {parent && <Button label={t('撤销', 'Undo')} variant="ghost" disabled={saving} onPress={() => onUndoBonus(date, b)} />}
        </View>)}
        <View style={[common.between, { paddingHorizontal: 5, flexWrap: 'wrap' }]}>
          <View style={[common.row, { gap: 6 }]}><Icon name="heart" size={13} color={theme.subtle} /><Txt size={11} color={theme.muted}>{t('状态不好也没关系，照顾自己同样重要。', 'It’s okay to take a break.')}</Txt></View>
          <Pressable onPress={onRest} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><Txt size={12} color={theme.purple}>{day.restReason ? t('管理休息日', 'Edit rest day') : t('请个假，休息一下', 'Take a rest day')} →</Txt></Pressable>
        </View>
      </View>

      <View style={{ width: twoColumns ? 294 : undefined, gap: 20 }}>
        <Card style={{ padding: 22, backgroundColor: collection.bg, borderColor: collection.line }}>
          <View style={[common.between, { flexWrap: 'wrap' }]}><Txt size={16} weight="800" color={collection.color}>{t('我的', 'My ')}{collection.container}</Txt><Txt size={10} color={collection.color}>{t('一点一滴，慢慢积攒', 'One at a time')}</Txt></View>
          <View testID="collection-scene" style={{ alignItems: 'center', paddingTop: 6 }}><CollectionScene kind={experience.collection} balance={progress.balance} size={twoColumns ? 236 : Math.min(280, width - 88)} /></View>
          <View style={{ alignItems: 'center', gap: 3 }}>
            <Txt testID="collection-balance" size={34} weight="800" color={collection.color}>{progress.balance} <Txt size={13} color={collection.color}>{collection.unit}{itemName(progress.balance)}</Txt></Txt>
            <Txt size={11} color={collection.color}>{progress.balance === 0 ? t(`空空的${collection.container}，等着第一份努力。`, `Your ${collection.container} is ready for its first ${itemName(1)}!`) : progress.balance > 12 ? t(`画面展示 12 ${collection.unit}，还珍藏着 ${progress.balance - 12} ${collection.unit}。`, `Showing 12, with ${progress.balance - 12} more tucked away.`) : t('每一份收获，都藏着一个努力的你。', 'You worked hard for each one!')}</Txt>
          </View>
          <View style={[common.divider, { backgroundColor: collection.line }]} />
          <View style={common.between}><Txt size={12} color={collection.color}>{isToday ? t('今日收获', 'Earned today') : t('当日收获', 'Earned that day')}</Txt><View style={[common.row, { gap: 6 }]}><Collectible kind={experience.collection} size={24} /><Txt weight="700" color={collection.color}>+{summary.earned} {t(collection.unit, itemName(summary.earned))}</Txt></View></View>
          <Button label={t('去礼品屋看看', 'Visit the shop')} icon="gift" onPress={onRewards} variant="ghost" style={{ backgroundColor: '#FFFFFFB3', marginTop: 16 }} />
        </Card>

        <Card style={{ padding: 21 }}>
          <View style={common.between}><Txt size={14} weight="700">{t('下一个小心愿', 'My next wish')}</Txt><Icon name="flag" size={16} color={theme.purple} /></View>
          {goal ? <>
            <View style={[common.row, { gap: 13, marginTop: 20 }]}><View style={[styles.goalIcon, { backgroundColor: rewardMeta[goal.icon].bg }]}><Txt size={29}>{rewardMeta[goal.icon].emoji}</Txt></View><View style={{ flex: 1 }}><Txt size={14} weight="700">{goal.title}</Txt><Txt size={11} color={theme.muted} style={{ marginTop: 3 }}>{t(`${goal.cost} ${collection.unit}${collection.name}就能兑换`, `Redeem for ${goal.cost} ${itemName(goal.cost)}`)}</Txt></View></View>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${goalPercent * 100}%` }]} /></View>
            <View style={common.between}><Txt size={11} color={theme.muted}>{progress.balance} / {goal.cost} {collection.symbol}</Txt><Txt size={11} color={theme.purple}>{progress.balance >= goal.cost ? t('可以实现愿望啦！', 'Ready to redeem!') : t(`还差 ${goal.cost - progress.balance} ${collection.unit}`, `${goal.cost - progress.balance} to go`)}</Txt></View>
          </> : <Txt color={theme.muted} size={12} style={{ marginTop: 15 }}>{t('在礼品屋添加第一个心愿吧。', 'Choose your first wish in the shop.')}</Txt>}
        </Card>
        <Card style={{ padding: 21 }}>
          <View style={[common.row, { gap: 13 }]}><View style={[styles.goalIcon, { backgroundColor: '#F0F6ED' }]}><Txt size={27}>🌱</Txt></View><View><Txt size={13} weight="700">{t('好习惯，正在发芽', 'Good habits are growing')}</Txt><Txt size={11} color={theme.muted} style={{ marginTop: 4 }}>{t('已经认真完成了', 'Completed')} <Txt color={theme.green} weight="700" size={13}>{progress.completedDays}</Txt> {t('天', progress.completedDays === 1 ? 'day' : 'days')}</Txt></View></View>
          <View style={[common.divider, { marginVertical: 16 }]} />
          <Txt size={11} color={theme.muted} style={{ lineHeight: 20 }}>{t('不必每天都完美。\n重要的是，我们一直在慢慢变好。', 'You don’t have to be perfect.\nWhat matters is growing a little at a time.')}</Txt>
        </Card>
        <View style={[common.row, { gap: 6, justifyContent: 'center', paddingVertical: 2 }]}><Icon name="shield" size={12} color={theme.subtle} /><Txt size={10} color={theme.subtle}>{t('只在这台设备上，安心记录成长', 'Your records stay on this device')}</Txt></View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  dateLabel: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, backgroundColor: '#EEEFF5', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10 },
  day: { flex: 1, minHeight: 88, borderRadius: 15, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dayActive: { backgroundColor: theme.purple },
  task: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 84, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 22, marginVertical: 3, backgroundColor:'white', borderWidth:1, borderColor:'#dfe5f5',boxShadow:'0 4px 0 #dce3f5' },
  taskIcon: { width: 50, height: 50, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  checkTarget: { width: 54, minHeight: 60, gap: 3, alignItems: 'center', justifyContent: 'center' },
  checkbox: { width: 43, height: 37, borderRadius: 15, backgroundColor:theme.purple, boxShadow:'0 3px 0 #483baf', alignItems: 'center', justifyContent: 'center' },
  taskFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13, borderRadius: 12, backgroundColor: '#FCFAF5' },
  bonus: { backgroundColor: '#FFFCF4', borderRadius: 18, borderWidth: 1, borderColor: '#F0E2BB', borderStyle: 'dashed', padding: 17, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bonusIcon: { height: 44, width: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF5D9' },
  bonusBadge: { backgroundColor: '#FAEFCE', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  goalIcon: { height: 55, width: 55, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 6, borderRadius: 4, backgroundColor: '#F0EDF7', overflow: 'hidden', marginTop: 19, marginBottom: 9 },
  progressFill: { height: 6, borderRadius: 4, backgroundColor: '#B3A2E3' },
});
