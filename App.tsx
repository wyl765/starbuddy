import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { exportBackup, pickBackup } from './src/backup';
import { readRecoveryBackup } from './src/storage';
import { deleteTask, getProgress, getToday, hasFutureRecords, redeemReward, refundRedemption, saveReward, saveTask, addBonus, dayBonuses, removeBonus, setRestDay, setTaskExcused, toggleTask } from './src/engine';
import { theme } from './src/theme';
import { useAppData } from './src/useAppData';
import { collections, defaultExperience, getCollection, getExperience } from './src/collections';
import { taskCompletion, type CompletionFeedback } from './src/completion';
import { useReducedMotion } from './src/useReducedMotion';
import type { AppData, Bonus, Redemption, Reward, StoredData, Task } from './src/types';
import { childData, migrate } from './src/migration';
import { ChildSwitcher } from './src/components/Family';
import { useInstallButton } from './src/components/InstallButton';
import { Button, Card, Icon, IconButton, Loading, SavingContext, Sheet, Txt, common, type IconName } from './src/components/ui';
import { ConfirmForm, ParentGate, PinForm, ReasonForm } from './src/components/ActionForms';
import TaskEditor from './src/components/TaskEditor';
import RewardEditor from './src/components/RewardEditor';
import RulesEditor from './src/components/RulesEditor';
import TodayScreen from './src/screens/TodayScreen';
import { stickerRule } from './src/stickers';
import RewardsScreen from './src/screens/RewardsScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';
import ExperienceEditor from './src/components/ExperienceEditor';
import { CompanionArt } from './src/components/CompanionArt';
import { DailyHarvest } from './src/components/CompletionFeedback';
import { StarBuddy } from './src/components/Sky';
import { listenForSound, needsSoundGesture, sound } from './src/chime';
import { combo } from './src/soundControl';

type Tab = 'today' | 'rewards' | 'history' | 'settings';
type Dialog = { kind: 'task'; task: Task | null } | { kind: 'reward'; reward: Reward | null } |
  { kind: 'rules' | 'gate' | 'pin' | 'experience' } | { kind: 'bonus' | 'rest'; date: string } |
  { kind: 'confirm'; title: string; description: string; label: string; action: () => Promise<void>; danger?: boolean };
const baseTabs: { id: Tab; label: string; icon: IconName; sub: string }[] = [
  { id: 'today', label: '今日计划', icon: 'grid', sub: 'TODAY' },
  { id: 'rewards', label: '星星礼品屋', icon: 'gift', sub: 'WISHES' },
  { id: 'history', label: '成长足迹', icon: 'calendar', sub: 'JOURNEY' },
  { id: 'settings', label: '家长设置', icon: 'sliders', sub: 'PARENTS' },
];

export default function App() {
  const store = useAppData();
  return <SafeAreaProvider><SavingContext.Provider value={store.saving}><StarApp store={store} /></SavingContext.Provider></SafeAreaProvider>;
}

function StarApp({ store }: { store: ReturnType<typeof useAppData> }) {
  useEffect(listenForSound, []);
  const { data, family } = store;
  const [tab, setTab] = useState<Tab>('today');
  const [tourStep, setTourStep] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [date, setDate] = useState(getToday());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [parent, setParent] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [viewChild, setViewChild] = useState<string | null>(null);
  const pendingImport = useRef<(() => void) | null>(null);
  const [feedback, setFeedback] = useState<CompletionFeedback | null>(null);
  const feedbackGeneration = useRef(0);
  const taskPending = useRef(false);
  const experience = data ? getExperience(data) : defaultExperience;
  const collection = collections[experience.collection];
  const reducedMotion = useReducedMotion(experience.reduceMotion);
  const tabs = baseTabs.map((item) => item.id === 'rewards' ? { ...item, label: `${collection.shortName}礼品屋` } : item);
  const afterUnlock = useRef<(() => void) | null>(null);
  const previousToday = useRef(getToday());
  const parentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { width } = useWindowDimensions();
  const desktop = width >= 900;
  const showNotice = (message: string, error = false) => setNotice({ message, error });
  const installButton = useInstallButton(showNotice, reducedMotion);
  const cancelFeedback = useCallback(() => { feedbackGeneration.current++; setFeedback(null); }, []);
  const close = () => setDialog(null);
  const lock = useCallback(() => {
    cancelFeedback();
    afterUnlock.current = null;
    setParent(false); setDialog(null);
    setTab((t) => t === 'settings' ? 'today' : t);
    if (parentTimer.current) clearTimeout(parentTimer.current);
    parentTimer.current = null;
  }, [cancelFeedback]);
  useEffect(() => {
    if (!store.syncEpoch && !store.readOnly) return;
    lock();
    pendingImport.current = null;
    setReplaying(false);
    setTourStep(0);
  }, [store.syncEpoch, store.readOnly, lock]);
  const unlock = () => {
    if (!afterUnlock.current) return;
    setParent(true); close();
    if (parentTimer.current) clearTimeout(parentTimer.current);
    parentTimer.current = setTimeout(lock, 5 * 60_000);
    afterUnlock.current?.(); afterUnlock.current = null;
  };
  const guard = (action: () => void) => {
    if (parent) action();
    else { afterUnlock.current = action; setDialog({ kind: 'gate' }); }
  };
  const act = (mutate: (data: AppData) => AppData, message?: string) => {
    void store.commit(mutate).then(() => { if (message) showNotice(message); }).catch((e: unknown) => showNotice(e instanceof Error ? e.message : '保存失败，请重试。', true));
  };
  const navigate = (next: Tab) => {
    const change = () => { if (tab !== next) sound.play('tab'); cancelFeedback(); setTab(next); scrollRef.current?.scrollTo({ y: 0, animated: false }); };
    if (next === 'settings') guard(change); else change();
  };
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') lock();
      else {
        const resume = pendingImport.current;
        pendingImport.current = null;
        resume?.();
      }
    });
    const hidden = () => { if (Platform.OS === 'web' && document.hidden) lock(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', hidden);
    return () => { listener.remove(); if (parentTimer.current) clearTimeout(parentTimer.current); if (Platform.OS === 'web') document.removeEventListener('visibilitychange', hidden); };
  }, [lock]);
  useEffect(() => {
    if (!notice || notice.error) return;
    const id = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    const today = getToday();
    if (data && (!data.days[date] || (date === previousToday.current && today !== previousToday.current))) setDate(today);
    previousToday.current = today;
  }, [data, date]);

  const confirmImport = (backup: StoredData, recovery = false) => {
    const household = migrate(backup);
    const incoming = childData(household);
    const item = getCollection(incoming);
    cancelFeedback();
    setDialog({ kind: 'confirm', title: recovery ? '恢复本机安全副本' : '确认导入备份', description: `备份包含 ${household.children.length} 个孩子。将载入「${incoming.childName}」的记录：${Object.keys(incoming.days).length} 天打卡、${incoming.tasks.length} 个任务、${getProgress(incoming).balance} ${item.unit}可用${item.name}。\n\n这会替换当前所有数据，不会合并。家长密码也会切换为备份中的密码。建议先导出当前记录。`, label: '确认替换并导入', danger: true, action: async () => { await store.replace(backup); setDate(getToday()); setTab('today'); setParent(false); showNotice('备份已导入，欢迎继续记录成长。'); } });
  };
  const importFile = async () => {
    if (transferBusy) return;
    setTransferBusy(true);
    try {
      const incoming = await pickBackup();
      if (!incoming) return;
      // The picker may resolve before the foreground event. Never bypass a background lock.
      const resume = () => {
        if (family && !parentTimer.current) {
          afterUnlock.current = () => confirmImport(incoming);
          setDialog({ kind: 'gate' });
        } else confirmImport(incoming);
      };
      if (Platform.OS !== 'web' && AppState.currentState !== 'active') pendingImport.current = resume;
      else resume();
    }
    catch (e) { showNotice(e instanceof Error ? e.message : '无法导入备份。', true); }
    finally { setTransferBusy(false); }
  };
  const exportFile = async () => {
    if (!family || transferBusy) return;
    setTransferBusy(true);
    try { const result = await exportBackup(family); showNotice(result === 'downloaded' ? '备份文件已下载，请妥善保管。' : '已打开系统分享，请将文件保存到安全位置。'); }
    catch (e) { showNotice(e instanceof Error ? e.message : '无法导出备份。', true); }
    finally { setTransferBusy(false); }
  };
  const recovery = async () => {
    try { const backup = await readRecoveryBackup(); if (!backup) throw new Error('没有可恢复的本机副本，请选择之前导出的备份。'); confirmImport(backup, true); }
    catch (e) { showNotice(e instanceof Error ? e.message : '无法读取安全副本。', true); }
  };
  const redeem = (reward: Reward) => guard(() => setDialog({ kind: 'confirm', title: '让小心愿成真', description: `用 ${reward.cost} ${collection.unit}${collection.name}兑换「${reward.title}」。\n\n确认后会扣除${collection.name}，请家长兑现礼物。误操作可在礼品屋的兑换记录中撤销。`, label: `确认兑换 · ${reward.cost} ${collection.symbol}`, action: async () => { await store.commit((d) => redeemReward(d, reward.id)); showNotice('心愿实现啦！记得和家长一起兑现礼物。'); } }));
  const undoBonus = (date: string, bonus: Bonus) => guard(() => setDialog({
    kind: 'confirm', title: '撤销这笔奖励？', label: '确认撤销', danger: true,
    description: `${date} · ${bonus.reason}，撤销后将扣回 ${bonus.amount} ${collection.unit}${collection.name}。`,
    action: async () => {
      await store.commit(d => removeBonus(d, date, bonus.id));
      showNotice('已撤销这笔奖励。');
    },
  }));
  const refund = (entry: Redemption) => guard(() => setDialog({ kind: 'confirm', title: '撤销这次兑换', description: `撤销「${entry.title}」的兑换，并退还 ${entry.cost} ${collection.unit}${collection.name}。原始记录会保留。`, label: '确认撤销并退还', action: async () => { await store.commit((d) => refundRedemption(d, entry.id)); showNotice(`${collection.name}已经退回。`); } }));
  const editTask = (task: Task | null) => guard(() => setDialog({ kind: 'task', task }));
  const confirmDeleteTask = (task: Task) => guard(() => setDialog({
    kind: 'confirm', title: `删除「${task.title}」？`, label: '确认删除', danger: true,
    description: `删除后无法恢复，会从任务列表和今日未完成计划中移除；过去已完成的打卡和获得的${collection.name}会完整保留。`,
    action: async () => {
      await store.commit(d => deleteTask(d, task.id));
      showNotice('已删除任务');
    },
  }));
  const editReward = (reward: Reward | null) => guard(() => setDialog({ kind: 'reward', reward }));
  const completeTask = (taskId: string, selectedDate: string) => {
    const action = () => {
      if (taskPending.current) return;
      sound.unlock();
      // WKWebView may revoke activation before the storage transaction resolves.
      const day = data?.days[selectedDate];
      const immediate = needsSoundGesture() && selectedDate === getToday() && day &&
        !store.readOnly && !day.restReason && !day.excusedIds.includes(taskId);
      if (immediate) sound.play(day.completedIds.includes(taskId) ? 'undo' : combo(day.completedIds.length + 1));
      taskPending.current = true;
      cancelFeedback();
      const generation = feedbackGeneration.current;
      let result: Omit<CompletionFeedback, 'id'> | null = null;
      let count = 0;
      let undone = false;
      void store.commit((current) => {
        const next = toggleTask(current, selectedDate, taskId);
        result = taskCompletion(current, next, selectedDate, taskId);
        count = next.days[selectedDate].completedIds.length;
        undone = count < current.days[selectedDate].completedIds.length;
        return next;
      }).then(() => {
        if (generation !== feedbackGeneration.current || selectedDate !== getToday()) return;
        if (result) {
          setFeedback({ ...result, id: generation });
          if (!immediate) sound.play(combo(count));
        } else if (undone && !immediate) sound.play('undo');
      }).catch((e: unknown) => showNotice(e instanceof Error ? e.message : '保存失败，请重试。', true))
        .finally(() => { taskPending.current = false; });
    };
    if (selectedDate !== getToday()) guard(action); else action();
  };

  const dialogView = () => {
    if (!dialog) return null;
    if (dialog.kind === 'confirm') return <Sheet title={dialog.title} onClose={close}><ConfirmForm description={dialog.description} confirmLabel={dialog.label} onConfirm={dialog.action} onClose={close} danger={dialog.danger} /></Sheet>;
    if (!data) return null;
    if (dialog.kind === 'experience') return <Sheet title="装扮我的小世界" subtitle="喜欢什么，就选什么。努力的价值不会变。" onClose={close} reducedMotion={reducedMotion}><ExperienceEditor initial={experience} balance={getProgress(data).balance} onSave={async (value) => { await store.commit((d) => ({ ...d, settings: { ...d.settings, experience: value } })); close(); }} /></Sheet>;
    if (dialog.kind === 'gate') return <Sheet title="请家长来一下" onClose={() => { afterUnlock.current = null; close(); }}><ParentGate pinHash={data.settings.parentPinHash} onUnlock={unlock} /></Sheet>;
    if (dialog.kind === 'task') return <Sheet title={dialog.task ? '调整小任务' : '添加一个小任务'} subtitle="小目标，更容易养成大习惯" onClose={close}><TaskEditor task={dialog.task} collection={experience.collection} onDelete={confirmDeleteTask} onSave={async (task) => { await store.commit((d) => saveTask(d, task)); showNotice('任务计划已更新。'); close(); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'reward') return <Sheet title={dialog.reward ? '调整小心愿' : '添加一份小心愿'} onClose={close}><RewardEditor reward={dialog.reward} collection={experience.collection} onSave={async (reward) => { await store.commit((d) => saveReward(d, reward)); showNotice('心愿已保存。'); close(); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'rules' && family) return <Sheet title="我们的小约定" onClose={close}><RulesEditor data={data} otherNames={family.children.filter(c => c.id !== family.activeChildId).map(c => c.childName)} onSave={async (next) => { await store.commit((d) => ({ ...d, childName: next.childName, settings: { ...d.settings, penalty: next.settings.penalty } })); showNotice(`约定已保存，${collection.deduct}规则从明天开始生效。`); close(); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'pin') return <Sheet title="设置家长密码" onClose={close}><PinForm onSave={async (hash) => { await store.commit((d) => ({ ...d, settings: { ...d.settings, parentPinHash: hash } })); showNotice('家长密码已保存，请妥善记住。'); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'bonus' || dialog.kind === 'rest') {
      const day = data.days[dialog.date];
      return <Sheet title={dialog.kind === 'bonus' ? '记录一个闪光时刻 ✨' : '给成长放个小假 ☁️'} subtitle={dialog.date} onClose={close}><ReasonForm kind={dialog.kind} collection={experience.collection} initial={dialog.kind === 'bonus' ? null : day.restReason} onSave={async (reason, amount) => {
        await store.commit((d) => dialog.kind === 'bonus' ? addBonus(d, dialog.date, amount, reason ?? '') : setRestDay(d, dialog.date, reason));
        if (dialog.kind === 'bonus') sound.play('victory');
        showNotice('这一天的记录已更新。');
      }} onClose={close} /></Sheet>;
    }
    return null;
  };
  const noticeView = notice && <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: notice.error ? '#FCECEE' : '#EEF7F0', borderColor: notice.error ? '#F0D8DD' : '#DDECE1' }]}><Icon name={notice.error ? 'alert-circle' : 'check-circle'} size={18} color={notice.error ? theme.red : theme.green} /><Txt color={notice.error ? theme.red : '#5D8F73'} size={13} style={{ flex: 1 }}>{notice.message}</Txt><IconButton icon="x" label="关闭提示" onPress={() => setNotice(null)} /></View>;

  if (store.loading) return <Loading />;
  if (!data && !store.error) return <><WelcomeScreen onStart={async (initial, quick) => {
    setTourStep(0);
    await store.replace(migrate({ ...initial, tourPending: !quick }, sound.isMuted()));
  }} onImport={() => void importFile()} busy={transferBusy || store.saving || dialog !== null} />{noticeView}{dialogView()}</>;
  if (!data) return <SafeAreaView style={styles.root}>
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
      <Card style={{ maxWidth: 520, width: '100%', alignSelf: 'center', gap: 17 }}>
        <Txt size={28}>🛟</Txt><Txt size={21} weight="700">记录暂时无法打开</Txt>
        <Txt color={theme.muted}>{store.error}</Txt>
        <Txt size={12} color={theme.muted}>为保护已有数据，我们没有创建空白记录或覆盖原文件。</Txt>
        <Button label="重新读取" disabled={transferBusy || store.saving} onPress={() => void store.load()} />
        <Button label="从本机安全副本恢复" disabled={transferBusy || store.saving} variant="secondary" onPress={() => void recovery()} />
        <Button label="导入备份文件" disabled={transferBusy || store.saving} variant="ghost" onPress={() => void importFile()} />
      </Card>
    </ScrollView>{noticeView}{dialogView()}
  </SafeAreaView>;
  if (!family) return <Loading />;
  if (store.readOnly || hasFutureRecords(data)) {
    const viewedId = family.children.find(c => c.id === viewChild)?.id ?? family.activeChildId;
    const profile = childData(family, viewedId);
    const dates = Object.keys(profile.days).sort();
    const last = dates[dates.length - 1];
    const shown = profile.days[date] ? date : last;
    const index = dates.indexOf(shown);
    const day = profile.days[shown];
    return <SafeAreaView style={styles.root}><ScrollView contentContainerStyle={{ padding: 18 }}>
      <Card style={{ gap: 14, maxWidth: 520, width: '100%', alignSelf: 'center' }}>
        <Txt size={22} weight="800" accessibilityRole="alert">{store.capacityWarning ? '家庭记录已进入只读模式' : '设备日期早于已有记录'}</Txt>
        <Txt>{store.capacityWarning ?? '家庭中有晚于设备日期的记录。当前仅可查看，原始记录不会被覆盖。请校准系统日期和时区，星伴会自动恢复。'}</Txt>
        {!!store.capacityWarning && <Txt size={12} color={theme.muted}>备份未加密，请妥善保管。超过 20 年或 5 MiB 的档案暂不能直接导入，请保留本机原件。</Txt>}
        <ChildSwitcher family={{ ...family, activeChildId: viewedId }} busy={transferBusy} onSwitch={setViewChild} />
        <Button label="导出完整备份" onPress={() => guard(() => void exportFile())} disabled={transferBusy} />
        <View style={common.between}>
          <IconButton icon="chevron-left" label="前一天" disabled={index <= 0} onPress={() => setDate(dates[index - 1])} />
          <Txt weight="700">{shown} · 只读</Txt>
          <IconButton icon="chevron-right" label="后一天" disabled={index >= dates.length - 1} onPress={() => setDate(dates[index + 1])} />
        </View>
        {day?.tasks.map(t => <Txt key={t.id}>{day.excusedIds.includes(t.id) ? '请假' : day.completedIds.includes(t.id) ? '已完成' : '未完成'} · {t.title}</Txt>)}
        {day?.restReason && <Txt>整天请假：{day.restReason}</Txt>}
        {day && dayBonuses(day).map(b => <Txt key={b.id}>家长表扬：+{b.amount} {getCollection(profile).unit} · {b.reason}</Txt>)}
        {!!store.error && <Txt color={theme.red}>{store.error}</Txt>}
      </Card>
    </ScrollView>{noticeView}{dialog?.kind === 'gate' && dialogView()}</SafeAreaView>;
  }
  const selectedDate = data.days[date] ? date : data.days[getToday()] ? getToday() : data.startedOn;
  const touring = (data.tourPending || replaying) && tab === 'today' && selectedDate === getToday();
  const target = touring ? [null, 'rewards', 'settings'][tourStep] : null;
  const finishTour = () => {
    setReplaying(false);
    if (data.tourPending) act(d => ({ ...d, tourPending: false }));
  };
  const guide = touring && <View style={styles.guide}>
    <Txt accessibilityLiveRegion="polite" weight="700" color={theme.purpleDark} size={13}>
      {tourStep + 1} / 3　{[
        `和孩子一起点一下试试！全部必做打完，就能获得今天的 1 ${collection.unit}${collection.name}。`,
        `攒够${collection.name}，来${collection.shortName}礼品屋兑换刚才约好的心愿。贴纸本另算：${stickerRule}`,
        '家长设置里可以改任务，今日计划里可以请假、多次奖励。建议顺手设 4 位 PIN，防止孩子误点。',
      ][tourStep]}
    </Txt>
    <View style={common.between}>
      <Button label="跳过导览" variant="ghost" onPress={finishTour} disabled={store.saving} />
      <Button label={tourStep === 2 ? '知道啦' : '下一步'} onPress={tourStep === 2 ? finishTour : () => setTourStep(tourStep + 1)} disabled={store.saving} />
    </View>
  </View>;
  return <SafeAreaView style={styles.root} edges={['top', 'left', 'right', 'bottom']}>
    <StatusBar style="dark" />
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {desktop && <View style={styles.sidebar}>
        <View style={styles.brand}><View style={styles.brandMark}><Icon name="star" color="white" size={25} /></View><Txt size={16} weight="800" color="#5F5387">星伴 · StarBuddy</Txt></View>
        <Txt size={10} color={theme.subtle} style={{ paddingHorizontal: 18, marginBottom: 15, letterSpacing: 1 }}>每一天，都有小小的进步</Txt>
        <View style={{ gap: 8 }}>{tabs.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: tab === item.id }} onPress={() => navigate(item.id)} style={[styles.navItem, tab === item.id && { backgroundColor: theme.purpleLight }, target === item.id && styles.focus]}><Icon name={item.icon} color={tab === item.id ? theme.purple : '#9C9DB0'} size={19} /><Txt weight={tab === item.id ? '700' : '500'} size={14} color={tab === item.id ? theme.purpleDark : '#85889D'}>{item.label}</Txt>{item.id === 'settings' && !parent && <Icon name="lock" size={11} color={theme.subtle} />}</Pressable>)}</View>
        <View style={{ flex: 1 }} />
        <View style={styles.sidebarQuote}><Txt size={27}>🌷</Txt><Txt size={12} color="#A09AAE" style={{ lineHeight: 23, marginTop: 7 }}>成长不是一场比赛，{'\n'}而是一段温柔的旅程。</Txt></View>
        <View style={[common.row, { gap: 10, paddingHorizontal: 12, marginTop: 28, paddingBottom: 4 }]}><View style={styles.avatar}><CompanionArt kind={experience.collection} size={38} /></View><View style={{ flex: 1 }}><Txt size={12} weight="600">{data.childName}的成长日记</Txt><Txt size={10} color={theme.muted}>{parent ? '家长模式已解锁' : '今天也在好好长大'}</Txt></View></View>
      </View>}
      <View style={{ flex: 1 }}>
        <View style={[styles.topbar, { paddingHorizontal: desktop ? 36 : width < 370 ? 8 : 20 }]}>
          <View style={[common.row, { gap: 6 }]}>{!desktop && <StarBuddy size={34}/>}<Txt size={desktop ? 12 : 18} weight={desktop ? '400' : '800'} color={desktop ? theme.muted : theme.purpleDark}>{desktop ? tabs.find((t) => t.id === tab)?.sub + '  /  ' + tabs.find((t) => t.id === tab)?.label : '星伴'}</Txt></View>
          {tab === 'today' && installButton}
          <View style={[common.row, { gap: desktop ? 20 : 10 }]}><View style={[common.row, { gap: 5 }]}><View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: store.saving ? theme.yellow : theme.green }} /><Txt size={10} color={theme.muted}>{store.saving ? '正在保存' : '已保存在本机'}</Txt></View><Pressable onPress={() => parent ? lock() : guard(() => undefined)} accessibilityRole="button" accessibilityLabel={parent ? '锁定家长模式' : '进入家长模式'} style={styles.modePill}><Icon name={parent ? 'unlock' : 'lock'} size={12} color={theme.purple} /><Txt size={11} color={theme.purple}>{parent ? '家长模式' : '孩子模式'}</Txt></Pressable></View>
        </View>
        {family.children.length > 1 && tab !== 'settings' && <ChildSwitcher family={family} busy={store.saving} onSwitch={id => {
          cancelFeedback();
          setReplaying(false);
          setTourStep(0);
          setNotice(null);
          setDate(getToday());
          scrollRef.current?.scrollTo({ y: 0, animated: false });
          void store.updateFamily(f => ({ ...f, activeChildId: id })).catch(e => showNotice(e.message, true));
        }} />}
        {desktop && target && guide}
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: desktop ? 32 : 15, paddingTop: desktop ? 29 : 10, paddingBottom: 45 }} showsVerticalScrollIndicator={false}>
          <View key={family.activeChildId} style={{ maxWidth: 1240, width: '100%', alignSelf: 'center' }}>
            {!!store.error && <View style={[common.error, { marginBottom: 18 }]}><Txt color={theme.red}>{store.error}</Txt><Button label="重新读取" variant="ghost" onPress={() => void store.load()} /></View>}
            {!!store.capacityWarning && <View style={common.hint}><Txt>{store.capacityWarning}</Txt><Button label="立即导出备份" disabled={transferBusy} variant="ghost" onPress={() => guard(() => void exportFile())} /></View>}
            {tab === 'today' && <TodayScreen saveBook={store.commit} key={`${store.family?.activeChildId}:${selectedDate}:${store.syncEpoch}`} onMute={muted => {
              if (!muted) sound.unlock(true);
              void store.updateFamily(f => ({ ...f, settings: { ...f.settings, muted } }))
                .then(() => { if (!muted) sound.play('chirp'); }).catch(e => showNotice(e.message, true));
            }} guide={tourStep === 0 && guide} data={data} date={selectedDate} parent={parent} saving={store.saving} reducedMotion={reducedMotion} feedback={feedback?.date === selectedDate ? feedback : null} onCustomize={() => { cancelFeedback(); setDialog({ kind: 'experience' }); }} onDate={(next) => { cancelFeedback(); setDate(next); }} onToggle={(id) => completeTask(id, selectedDate)}
              onExcuse={(id) => guard(() => { cancelFeedback(); act((d) => setTaskExcused(d, selectedDate, id, !d.days[selectedDate].excusedIds.includes(id)), '单项请假已更新。'); })} onUndoBonus={undoBonus} onBonus={() => { cancelFeedback(); guard(() => setDialog({ kind: 'bonus', date: selectedDate })); }} onRest={() => { cancelFeedback(); guard(() => setDialog({ kind: 'rest', date: selectedDate })); }} onRewards={() => navigate('rewards')} onManage={() => navigate('settings')} onHistory={() => navigate('history')} />}
            {tab === 'rewards' && <RewardsScreen data={data} parent={parent} onEdit={editReward} onRedeem={redeem} onGoal={(id) => act((d) => ({ ...d, settings: { ...d.settings, goalRewardId: id } }), '小心愿已经设好了，一起加油！')} onRefund={refund} />}
            {tab === 'history' && <HistoryScreen data={data} onUndoBonus={parent ? undoBonus : undefined} onSelectDate={(d) => { setDate(d); navigate('today'); }} />}
            {tab === 'settings' && parent && <SettingsScreen family={family} updateFamily={store.updateFamily} data={data} onReplay={() => {
              lock(); setDate(getToday()); setTourStep(0); setReplaying(true); navigate('today');
            }} onTask={editTask} onDeleteTask={confirmDeleteTask} onRules={() => setDialog({ kind: 'rules' })} onExport={() => void exportFile()} onImport={() => void importFile()} onPin={() => setDialog({ kind: 'pin' })} onLock={lock} busy={transferBusy || store.saving} />}
          </View>
        </ScrollView>
        {!desktop && target && guide}
        {!desktop && <View style={styles.bottomNav}>{tabs.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: tab === item.id }} onPress={() => navigate(item.id)} style={[styles.bottomItem, target === item.id && styles.focus]}><Icon name={item.icon} size={20} color={tab === item.id ? theme.purple : theme.muted} /><Txt size={10} color={tab === item.id ? theme.purple : theme.muted} weight={tab === item.id ? '700' : '400'}>{item.label}</Txt></Pressable>)}</View>}
      </View>
    </View>
    {tab === 'today' && !dialog && feedback?.daily && feedback.date === selectedDate && selectedDate === getToday() && <DailyHarvest key={feedback.id} feedback={feedback} experience={experience} balance={getProgress(data).balance} reduced={reducedMotion} onClose={() => setFeedback(null)} />}
    {noticeView}
    {dialogView()}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  guide: { padding: 13, gap: 8, borderRadius: 20, backgroundColor: '#FFF7DF', borderWidth: 1, borderColor: '#EAC875' },
  focus: { borderWidth: 2, borderColor: theme.purple, backgroundColor: theme.yellowLight, borderRadius: 14 },
  root: { flex: 1, backgroundColor: theme.bg },
  sidebar: { width: 214, backgroundColor: 'white', borderRightWidth: 1, borderColor: theme.line, padding: 18, paddingTop: 34 },
  brand: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 12, marginBottom: 40 },
  brandMark: { width: 43, height: 45, borderRadius: 15, backgroundColor: '#9B8ADB', justifyContent: 'center', alignItems: 'center', transform: [{ rotate: '-7deg' }] },
  navItem: { minHeight: 51, borderRadius: 13, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 13 },
  sidebarQuote: { backgroundColor: '#FAF9FD', borderRadius: 17, padding: 19, marginTop: 35 },
  avatar: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#FAF2E8', alignItems: 'center', justifyContent: 'center' },
  topbar: { minHeight: 59, flexWrap: 'wrap', alignContent: 'center', borderBottomWidth: 1, borderColor: theme.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FCFCFE' },
  modePill: { minHeight: 38, borderRadius: 10, paddingHorizontal: 12, backgroundColor: theme.purpleLight, flexDirection: 'row', gap: 6, alignItems: 'center' },
  bottomNav: { backgroundColor: 'white', borderTopWidth: 1, borderColor: theme.line, flexDirection: 'row', paddingVertical: 8 },
  bottomItem: { flex: 1, minHeight: 49, alignItems: 'center', justifyContent: 'center', gap: 4 },
  notice: { position: 'absolute', top: 78, left: '5%', right: '5%', alignSelf: 'center', maxWidth: 720, borderWidth: 1, borderRadius: 14, paddingLeft: 17, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 100 },
});
