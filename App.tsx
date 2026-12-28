import { displayDate, getLanguage, restLabel, setLanguage, subscribeLanguage, t } from './src/i18n';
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
import { appendMissingHabits } from './src/ageTemplates';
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
setLanguage();

export default function App() {
  const language = React.useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
      document.title = t('星伴 · StarBuddy', 'StarBuddy');
    }
  }, [language]);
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
  const tabs: { id: Tab; label: string; icon: IconName; sub: string }[] = [
    { id: 'today', label: t('今日计划', 'Today'), icon: 'grid', sub: 'TODAY' },
    { id: 'rewards', label: t(`${collection.shortName}礼品屋`, `${collection.shortName} Shop`), icon: 'gift', sub: 'WISHES' },
    { id: 'history', label: t('成长足迹', 'Journey'), icon: 'calendar', sub: 'JOURNEY' },
    { id: 'settings', label: t('家长设置', 'Parents'), icon: 'sliders', sub: 'PARENTS' },
  ];
  const afterUnlock = useRef<(() => void) | null>(null);
  const previousToday = useRef(getToday());
  const parentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { width } = useWindowDimensions();
  const desktop = width >= 900;
  const compactHeader = width < 460 && getLanguage() === 'en';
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
    void store.commit(mutate).then(() => { if (message) showNotice(message); }).catch((e: unknown) => showNotice(e instanceof Error ? e.message : t('保存失败，请重试。', 'Couldn’t save. Please try again.'), true));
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
    const days = Object.keys(incoming.days).length;
    const balance = getProgress(incoming).balance;
    setDialog({
      kind: 'confirm', title: recovery ? t('恢复本机安全副本', 'Restore a local copy') : t('确认导入备份', 'Import this backup?'),
      description: t(`备份包含 ${household.children.length} 个孩子。将载入「${incoming.childName}」的记录：${days} 天打卡、${incoming.tasks.length} 个任务、${balance} ${item.unit}可用${item.name}。\n\n这会替换当前所有数据，不会合并。家长密码也会切换为备份中的密码。建议先导出当前记录。`,
        `Child profiles: ${household.children.length}. For ${incoming.childName}: ${days} ${days === 1 ? 'day' : 'days'} logged, ${incoming.tasks.length} ${incoming.tasks.length === 1 ? 'task' : 'tasks'} and ${balance} ${balance === 1 ? item.shortName.toLowerCase() : item.name} available.\n\nThis replaces all records and the parent PIN. Nothing will be merged. Export your current records first.`),
      label: t('确认替换并导入', 'Replace and import'), danger: true, action: async () => {
        await store.replace(backup);
        setDate(getToday()); setTab('today'); setParent(false);
        showNotice(t('备份已导入，欢迎继续记录成长。', 'Backup restored. Welcome back!'));
      },
    });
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
    catch (e) { showNotice(e instanceof Error ? e.message : t('无法导入备份。', 'Couldn’t import the backup.'), true); }
    finally { setTransferBusy(false); }
  };
  const exportFile = async () => {
    if (!family || transferBusy) return;
    setTransferBusy(true);
    try { const result = await exportBackup(family); showNotice(result === 'downloaded' ? t('备份文件已下载，请妥善保管。', 'Backup downloaded. Keep it somewhere safe.') : t('已打开系统分享，请将文件保存到安全位置。', 'Choose a safe place to save your backup.')); }
    catch (e) { showNotice(e instanceof Error ? e.message : t('无法导出备份。', 'Couldn’t export the backup.'), true); }
    finally { setTransferBusy(false); }
  };
  const recovery = async () => {
    try { const backup = await readRecoveryBackup(); if (!backup) throw new Error(t('没有可恢复的本机副本，请选择之前导出的备份。', 'No local copy found. Choose a backup file instead.')); confirmImport(backup, true); }
    catch (e) { showNotice(e instanceof Error ? e.message : t('无法读取安全副本。', 'Couldn’t read the local copy.'), true); }
  };
  const currency = (amount: number) => amount === 1 ? collection.shortName.toLowerCase() : collection.name;
  const redeem = (reward: Reward) => guard(() => setDialog({ kind: 'confirm', title: t('让小心愿成真', 'Make a wish come true'), description: t(`用 ${reward.cost} ${collection.unit}${collection.name}兑换「${reward.title}」。\n\n确认后会扣除${collection.name}，请家长兑现礼物。误操作可在礼品屋的兑换记录中撤销。`, `Spend ${reward.cost} ${currency(reward.cost)} on “${reward.title}”?\n\nAsk a parent to give you your reward. You can undo this in the shop’s redemption history.`), label: t(`确认兑换 · ${reward.cost} ${collection.symbol}`, `Redeem · ${reward.cost} ${collection.symbol}`), action: async () => { await store.commit((d) => redeemReward(d, reward.id)); showNotice(t('心愿实现啦！记得和家长一起兑现礼物。', 'Wish granted! Time to celebrate together.')); } }));
  const undoBonus = (date: string, bonus: Bonus) => guard(() => setDialog({
    kind: 'confirm', title: t('撤销这笔奖励？', 'Undo this bonus?'), label: t('确认撤销', 'Undo bonus'), danger: true,
    description: t(`${date} · ${bonus.reason}，撤销后将扣回 ${bonus.amount} ${collection.unit}${collection.name}。`, `${displayDate(date)} · ${bonus.reason}\nThis will remove ${bonus.amount} ${currency(bonus.amount)} from your balance.`),
    action: async () => {
      await store.commit(d => removeBonus(d, date, bonus.id));
      showNotice(t('已撤销这笔奖励。', 'Bonus removed.'));
    },
  }));
  const refund = (entry: Redemption) => guard(() => setDialog({ kind: 'confirm', title: t('撤销这次兑换', 'Undo this redemption?'), description: t(`撤销「${entry.title}」的兑换，并退还 ${entry.cost} ${collection.unit}${collection.name}。原始记录会保留。`, `Return ${entry.cost} ${currency(entry.cost)} for “${entry.title}”? You’ll still see the original entry in your history.`), label: t('确认撤销并退还', 'Undo and refund'), action: async () => { await store.commit((d) => refundRedemption(d, entry.id)); showNotice(t(`${collection.name}已经退回。`, 'Refund added to your balance.')); } }));
  const editTask = (task: Task | null) => guard(() => setDialog({ kind: 'task', task }));
  const confirmDeleteTask = (task: Task) => guard(() => setDialog({
    kind: 'confirm', title: t(`删除「${task.title}」？`, `Delete “${task.title}”?`), label: t('确认删除', 'Delete forever'), danger: true,
    description: t(`删除后无法恢复，会从任务列表和今日未完成计划中移除；过去已完成的打卡和获得的${collection.name}会完整保留。`, `This permanently removes the task from your list and today’s unfinished tasks. Your past check-ins and ${collection.name} are safe.`),
    action: async () => {
      await store.commit(d => deleteTask(d, task.id));
      showNotice(t('已删除任务', 'Task deleted.'));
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
      }).catch((e: unknown) => showNotice(e instanceof Error ? e.message : t('保存失败，请重试。', 'Couldn’t save. Please try again.'), true))
        .finally(() => { taskPending.current = false; });
    };
    if (selectedDate !== getToday()) guard(action); else action();
  };

  const dialogView = () => {
    if (!dialog) return null;
    if (dialog.kind === 'confirm') return <Sheet title={dialog.title} onClose={close}><ConfirmForm description={dialog.description} confirmLabel={dialog.label} onConfirm={dialog.action} onClose={close} danger={dialog.danger} /></Sheet>;
    if (!data) return null;
    if (dialog.kind === 'experience') return <Sheet title={t('装扮我的小世界', 'Dress up your world')} subtitle={t('喜欢什么，就选什么。努力的价值不会变。', 'Pick a look you love. You’ll keep everything you’ve earned.')} onClose={close} reducedMotion={reducedMotion}><ExperienceEditor initial={experience} balance={getProgress(data).balance} onSave={async (value) => { await store.commit((d) => ({ ...d, settings: { ...d.settings, experience: value } })); close(); }} /></Sheet>;
    if (dialog.kind === 'gate') return <Sheet title={t('请家长来一下', 'For parents')} onClose={() => { afterUnlock.current = null; close(); }}><ParentGate pinHash={data.settings.parentPinHash} onUnlock={unlock} /></Sheet>;
    if (dialog.kind === 'task') return <Sheet title={dialog.task ? t('调整小任务', 'Edit task') : t('添加一个小任务', 'New task')} subtitle={t('小目标，更容易养成大习惯', 'Small steps build lasting habits.')} onClose={close}><TaskEditor task={dialog.task} collection={experience.collection} onDelete={confirmDeleteTask} onSave={async (task) => { await store.commit((d) => saveTask(d, task)); showNotice(t('任务计划已更新。', 'Tasks updated.')); close(); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'reward') return <Sheet title={dialog.reward ? t('调整小心愿', 'Edit wish') : t('添加一份小心愿', 'New wish')} onClose={close}><RewardEditor reward={dialog.reward} collection={experience.collection} onSave={async (reward) => { await store.commit((d) => saveReward(d, reward)); showNotice(t('心愿已保存。', 'Wish saved.')); close(); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'rules' && family) return <Sheet title={t('我们的小约定', 'Family rules')} onClose={close}><RulesEditor data={data} otherNames={family.children.filter(c => c.id !== family.activeChildId).map(c => c.childName)} onSave={async (next) => { await store.commit((d) => ({ ...d, childName: next.childName, settings: { ...d.settings, penalty: next.settings.penalty } })); showNotice(t(`约定已保存，${collection.deduct}规则从明天开始生效。`, 'Rules saved. Deductions change tomorrow.')); close(); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'pin') return <Sheet title={t('设置家长密码', 'Set parent PIN')} onClose={close}><PinForm onSave={async (hash) => { await store.commit((d) => ({ ...d, settings: { ...d.settings, parentPinHash: hash } })); showNotice(t('家长密码已保存，请妥善记住。', 'PIN saved. Keep it somewhere safe.')); }} onClose={close} /></Sheet>;
    if (dialog.kind === 'bonus' || dialog.kind === 'rest') {
      const day = data.days[dialog.date];
      return <Sheet title={dialog.kind === 'bonus' ? t('记录一个闪光时刻 ✨', 'Celebrate a win ✨') : t('给成长放个小假 ☁️', 'Take a day off ☁️')} subtitle={displayDate(dialog.date)} onClose={close}><ReasonForm kind={dialog.kind} collection={experience.collection} initial={dialog.kind === 'bonus' ? null : day.restReason} onSave={async (reason, amount) => {
        await store.commit((d) => dialog.kind === 'bonus' ? addBonus(d, dialog.date, amount, reason ?? '') : setRestDay(d, dialog.date, reason));
        if (dialog.kind === 'bonus') sound.play('victory');
        showNotice(t('这一天的记录已更新。', 'Day updated.'));
      }} onClose={close} /></Sheet>;
    }
    return null;
  };
  const noticeView = notice && <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: notice.error ? '#FCECEE' : '#EEF7F0', borderColor: notice.error ? '#F0D8DD' : '#DDECE1' }]}><Icon name={notice.error ? 'alert-circle' : 'check-circle'} size={18} color={notice.error ? theme.red : theme.green} /><Txt color={notice.error ? theme.red : '#5D8F73'} size={13} style={{ flex: 1 }}>{notice.message}</Txt><IconButton icon="x" label={t('关闭提示', 'Dismiss')} onPress={() => setNotice(null)} /></View>;

  if (store.loading) return <Loading />;
  if (!data && !store.error) return <><WelcomeScreen onStart={async (initial, quick, language) => {
    setTourStep(0);
    const household = migrate({ ...initial, tourPending: !quick }, sound.isMuted());
    household.settings.language = language;
    await store.replace(household);
  }} onImport={() => void importFile()} busy={transferBusy || store.saving || dialog !== null} />{noticeView}{dialogView()}</>;
  if (!data) return <SafeAreaView style={styles.root}>
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
      <Card style={{ maxWidth: 520, width: '100%', alignSelf: 'center', gap: 17 }}>
        <Txt size={28}>🛟</Txt><Txt size={21} weight="700">{t('记录暂时无法打开', 'Can’t open your records')}</Txt>
        <Txt color={theme.muted}>{store.error}</Txt>
        <Txt size={12} color={theme.muted}>{t('为保护已有数据，我们没有创建空白记录或覆盖原文件。', 'Your original records are safe. Nothing was overwritten.')}</Txt>
        <Button label={t('重新读取', 'Try again')} disabled={transferBusy || store.saving} onPress={() => void store.load()} />
        <Button label={t('从本机安全副本恢复', 'Restore a local copy')} disabled={transferBusy || store.saving} variant="secondary" onPress={() => void recovery()} />
        <Button label={t('导入备份文件', 'Import backup')} disabled={transferBusy || store.saving} variant="ghost" onPress={() => void importFile()} />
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
        <Txt size={22} weight="800" accessibilityRole="alert">{store.capacityWarning ? t('家庭记录已进入只读模式', 'Family records are read-only') : t('设备日期早于已有记录', 'Check your device date')}</Txt>
        <Txt>{store.capacityWarning ?? t('家庭中有晚于设备日期的记录。当前仅可查看，原始记录不会被覆盖。请校准系统日期和时区，星伴会自动恢复。', 'Some records are dated in the future. Check your device’s date and time zone to resume editing. Your records won’t be overwritten.')}</Txt>
        {!!store.capacityWarning && <Txt size={12} color={theme.muted}>{t('备份未加密，请妥善保管。超过 20 年或 5 MiB 的档案暂不能直接导入，请保留本机原件。', 'Keep this unencrypted backup private. Files over 5 MiB or spanning more than 20 years can’t be imported. Keep the original records on this device.')}</Txt>}
        <ChildSwitcher family={{ ...family, activeChildId: viewedId }} busy={transferBusy} onSwitch={setViewChild} />
        <Button label={t('导出完整备份', 'Export full backup')} onPress={() => guard(() => void exportFile())} disabled={transferBusy} />
        <View style={common.between}>
          <IconButton icon="chevron-left" label={t('前一天', 'Previous day')} disabled={index <= 0} onPress={() => setDate(dates[index - 1])} />
          <Txt weight="700">{shown && displayDate(shown)} {t('· 只读', '· Read-only')}</Txt>
          <IconButton icon="chevron-right" label={t('后一天', 'Next day')} disabled={index >= dates.length - 1} onPress={() => setDate(dates[index + 1])} />
        </View>
        {day?.tasks.map(task => <Txt key={task.id}>{day.excusedIds.includes(task.id) ? t('请假', 'Excused') : day.completedIds.includes(task.id) ? t('已完成', 'Done') : t('未完成', 'Not done')} · {task.title}</Txt>)}
        {day?.restReason && <Txt>{t('整天请假：', 'Day off: ')}{restLabel(day.restReason)}</Txt>}
        {day && dayBonuses(day).map(b => <Txt key={b.id}>{t('家长表扬：+', 'Bonus: +')}{b.amount} {getCollection(profile).unit} · {b.reason}</Txt>)}
        {!!store.error && <Txt color={theme.red}>{store.error}</Txt>}
      </Card>
    </ScrollView>{noticeView}{dialog?.kind === 'gate' && dialogView()}</SafeAreaView>;
  }
  const selectedDate = data.days[date] ? date : data.days[getToday()] ? getToday() : data.startedOn;
  const restToday = () => {
    cancelFeedback();
    guard(() => setDialog({ kind: 'rest', date: getToday() }));
  };
  const touring = (data.tourPending || replaying) && tab === 'today' && selectedDate === getToday();
  const target = touring ? [null, 'rewards', 'settings'][tourStep] : null;
  const finishTour = () => {
    setReplaying(false);
    if (data.tourPending) act(d => ({ ...d, tourPending: false }));
  };
  const guide = touring && <View style={styles.guide}>
    <Txt accessibilityLiveRegion="polite" weight="700" color={theme.purpleDark} size={13}>
      {tourStep + 1} / 3　{[
        t(`和孩子一起点一下试试！全部必做打完，就能获得今天的 1 ${collection.unit}${collection.name}。`, `Try a check-in together! Finish all required tasks to earn 1 ${collection.symbol} today.`),
        t(`攒够${collection.name}，来${collection.shortName}礼品屋兑换刚才约好的心愿。贴纸本另算：${stickerRule()}`, `Save up for your wish in the ${collection.shortName} Shop. Stickers are separate. ${stickerRule()}`),
        t('家长设置里可以改任务，今日计划里可以请假、多次奖励。建议顺手设 4 位 PIN，防止孩子误点。', 'Edit tasks in Parents. In Today, excuse a task or give bonuses as often as you like. Set a four-digit PIN to prevent accidental changes.'),
      ][tourStep]}
    </Txt>
    <View style={common.between}>
      <Button label={t('跳过导览', 'Skip tour')} variant="ghost" onPress={finishTour} disabled={store.saving} />
      <Button label={tourStep === 2 ? t('知道啦', 'Got it') : t('下一步', 'Next')} onPress={tourStep === 2 ? finishTour : () => setTourStep(tourStep + 1)} disabled={store.saving} />
    </View>
  </View>;
  return <SafeAreaView style={styles.root} edges={['top', 'left', 'right', 'bottom']}>
    <StatusBar style="dark" />
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {desktop && <View style={styles.sidebar}>
        <View style={styles.brand}><View style={styles.brandMark}><Icon name="star" color="white" size={25} /></View><Txt size={16} weight="800" color="#5F5387">{t('星伴 · StarBuddy', 'StarBuddy')}</Txt></View>
        <Txt size={10} color={theme.subtle} style={{ paddingHorizontal: 18, marginBottom: 15, letterSpacing: 1 }}>{t('每一天，都有小小的进步', 'Small steps, every day')}</Txt>
        <View style={{ gap: 8 }}>{tabs.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: tab === item.id }} onPress={() => navigate(item.id)} style={[styles.navItem, tab === item.id && { backgroundColor: theme.purpleLight }, target === item.id && styles.focus]}><Icon name={item.icon} color={tab === item.id ? theme.purple : '#9C9DB0'} size={19} /><Txt weight={tab === item.id ? '700' : '500'} size={14} color={tab === item.id ? theme.purpleDark : '#85889D'}>{item.label}</Txt>{item.id === 'settings' && !parent && <Icon name="lock" size={11} color={theme.subtle} />}</Pressable>)}</View>
        <View style={{ flex: 1 }} />
        <View style={styles.sidebarQuote}><Txt size={27}>🌷</Txt><Txt size={12} color="#A09AAE" style={{ lineHeight: 23, marginTop: 7 }}>{t('成长不是一场比赛，', 'Growth isn’t a race.')}{'\n'}{t('而是一段温柔的旅程。', 'Enjoy the journey together.')}</Txt></View>
        <View style={[common.row, { gap: 10, paddingHorizontal: 12, marginTop: 28, paddingBottom: 4 }]}><View style={styles.avatar}><CompanionArt kind={experience.collection} size={38} /></View><View style={{ flex: 1 }}><Txt size={12} weight="600">{data.childName}{t('的成长日记', '’s journal')}</Txt><Txt size={10} color={theme.muted}>{parent ? t('家长模式已解锁', 'Parent mode is on') : t('今天也在好好长大', 'Growing every day')}</Txt></View></View>
      </View>}
      <View style={{ flex: 1 }}>
        <View style={[styles.topbar, { paddingHorizontal: desktop ? 36 : width < 370 || compactHeader ? 8 : 20 }]}>
          <View style={[common.row, { gap: compactHeader ? 3 : 6 }]}>{!desktop && <StarBuddy size={compactHeader ? 27 : 34}/>}<Txt size={desktop ? 12 : compactHeader ? 16 : 18} weight={desktop ? '400' : '800'} color={desktop ? theme.muted : theme.purpleDark}>{desktop ? tabs.find((t) => t.id === tab)?.sub + '  /  ' + tabs.find((t) => t.id === tab)?.label : t('星伴', 'StarBuddy')}</Txt></View>
          {tab === 'today' && installButton}
          <View style={[common.row, { gap: desktop ? 20 : 10 }]}>
            <View style={[common.row, { gap: 5 }]}>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: store.saving ? theme.yellow : theme.green }} />
              <Txt size={10} color={theme.muted}>{store.saving ? t('正在保存', 'Saving…') : t('已保存在本机', 'Saved locally')}</Txt>
            </View>
            <Pressable onPress={() => parent ? lock() : guard(() => undefined)} accessibilityRole="button" accessibilityLabel={parent ? t('锁定家长模式', 'Lock parent mode') : t('进入家长模式', 'Enter parent mode')} style={[styles.modePill, compactHeader && { paddingHorizontal: 8 }]}>
              <Icon name={parent ? 'unlock' : 'lock'} size={12} color={theme.purple} />
              <Txt size={11} color={theme.purple}>{parent ? t('家长模式', compactHeader ? 'Parent' : 'Parent mode') : t('孩子模式', 'Kid mode')}</Txt>
            </Pressable>
          </View>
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
            {!!store.error && <View style={[common.error, { marginBottom: 18 }]}><Txt color={theme.red}>{store.error}</Txt><Button label={t('重新读取', 'Try again')} variant="ghost" onPress={() => void store.load()} /></View>}
            {!!store.capacityWarning && <View style={common.hint}><Txt>{store.capacityWarning}</Txt><Button label={t('立即导出备份', 'Back up now')} disabled={transferBusy} variant="ghost" onPress={() => guard(() => void exportFile())} /></View>}
            {tab === 'today' && <TodayScreen speechEnabled={family.settings.speechEnabled} saveBook={store.commit} key={`${store.family?.activeChildId}:${selectedDate}:${store.syncEpoch}`} onMute={muted => {
              if (!muted) sound.unlock(true);
              void store.updateFamily(f => ({ ...f, settings: { ...f.settings, muted } }))
                .then(() => { if (!muted) sound.play('chirp'); }).catch(e => showNotice(e.message, true));
            }} guide={tourStep === 0 && guide} data={data} date={selectedDate} parent={parent} saving={store.saving} reducedMotion={reducedMotion} feedback={feedback?.date === selectedDate ? feedback : null} onCustomize={() => { cancelFeedback(); setDialog({ kind: 'experience' }); }} onDate={(next) => { cancelFeedback(); setDate(next); }} onToggle={(id) => completeTask(id, selectedDate)}
              onExcuse={(id) => guard(() => { cancelFeedback(); act((d) => setTaskExcused(d, selectedDate, id, !d.days[selectedDate].excusedIds.includes(id)), t('单项请假已更新。', 'Task status updated.')); })} onUndoBonus={undoBonus} onBonus={() => { cancelFeedback(); guard(() => setDialog({ kind: 'bonus', date: selectedDate })); }} onRest={() => { cancelFeedback(); guard(() => setDialog({ kind: 'rest', date: selectedDate })); }} onRewards={() => navigate('rewards')} onManage={() => navigate('settings')} onHistory={() => navigate('history')} />}
            {tab === 'rewards' && <RewardsScreen data={data} parent={parent} onEdit={editReward} onRedeem={redeem} onGoal={(id) => act((d) => ({ ...d, settings: { ...d.settings, goalRewardId: id } }), t('小心愿已经设好了，一起加油！', 'Wish set. Let’s go!'))} onRefund={refund} />}
            {tab === 'history' && <HistoryScreen data={data} onRest={restToday} onUndoBonus={parent ? undoBonus : undefined} onSelectDate={(d) => { setDate(d); navigate('today'); }} />}
            {tab === 'settings' && parent && <SettingsScreen onRest={restToday} family={family} updateFamily={store.updateFamily} data={data}
              onAppendTemplate={group => store.commit(current => appendMissingHabits(current, group))} onReplay={() => {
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
