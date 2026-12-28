import { restCode, t } from './i18n';
import type { AppData, DayRecord, DaySummary, DayTask, LedgerEntry, Progress, Redemption, Reward, Task } from './types';
import { getCollection } from './collections';

import { drawSticker, emptyBook, resetPositions } from './stickers';
import { byteLength, historyCutoff, MAX_HISTORY_DAYS } from './storageLimits';

export function getToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
function parseDate(date: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(t('日期格式无效。', 'Invalid date format.'));
  const value = new Date(`${date}T12:00:00`);
  if (!Number.isFinite(value.getTime()) || getToday(value) !== date) throw new Error(t('日期无效。', 'Invalid date.'));
  return value;
}
export function addDays(date: string, count: number): string {
  const value = parseDate(date);
  value.setDate(value.getDate() + count);
  return getToday(value);
}
export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}-${Math.random().toString(36).slice(2, 7)}`;
}
function snapshot(task: Task): DayTask {
  const { id, title, note, icon, minutes, required } = task;
  return { id, title, note, icon, minutes, required };
}
function plannedTasks(data: AppData, date: string): DayTask[] {
  const weekday = parseDate(date).getDay();
  return data.tasks.filter((t) => !t.archived && t.weekdays.includes(weekday)).map(snapshot);
}
export function createInitialData(childName: string, today = getToday()): AppData {
  const name = childName.trim();
  if (!name) throw new Error(t('请填写孩子的名字或昵称。', 'Enter your child’s name or nickname.'));
  if (name.length > 20) throw new Error(t('名字或昵称最多 20 个字。', 'Use up to 20 characters for the name.'));
  const weekdays = [1, 2, 3, 4, 5, 6, 0];
  const tasks: Task[] = [
    { id: 'reading', title: t('阅读时光', 'Reading time'), note: t('在书里，发现一个新世界', 'Discover a new world in a book.'), icon: 'book', minutes: 30, weekdays, required: true, archived: false },
    { id: 'piano', title: t('练习钢琴', 'Piano practice'), note: t('让小小的音符跳起舞', 'Make those notes dance!'), icon: 'piano', minutes: 20, weekdays, required: true, archived: false },
    { id: 'english', title: t('英语小课堂', 'English time'), note: t('每天进步一点点', 'Learn a little more every day.'), icon: 'english', minutes: 15, weekdays, required: true, archived: false },
    { id: 'exercise', title: t('快乐运动', 'Get moving'), note: t('动一动，能量满满', 'Move your body and feel energized.'), icon: 'sport', minutes: 30, weekdays, required: true, archived: false },
  ];
  return reconcile({
    schemaVersion: 1, childName: name, startedOn: today, tasks, days: {}, stickerBook: emptyBook(),
    rewards: [
      { id: 'blind-box', title: t('一个惊喜盲盒', 'Mystery box'), note: t('打开一份未知的小惊喜', 'Open a little surprise.'), icon: 'gift', cost: 8, archived: false },
      { id: 'favorite-toy', title: t('心爱的玩具', 'Favorite toy'), note: t('那个一直想带回家的小伙伴', 'Bring home that toy you’ve been wishing for.'), icon: 'toy', cost: 15, archived: false },
      { id: 'sweet-treat', title: t('一份美味点心', 'Sweet treat'), note: t('一起享受甜甜的亲子时光', 'Share something delicious together.'), icon: 'snack', cost: 5, archived: false },
    ],
    redemptions: [],
    settings: { penalty: { enabled: false, afterDays: 2, stars: 1 }, parentPinHash: null, goalRewardId: 'blind-box' },
  }, today);
}
export function hasFutureRecords(data: AppData, today = getToday()): boolean {
  return data.startedOn > today || Object.keys(data.days).some((date) => date > today);
}
function newDay(data: AppData, date: string, tasks: DayTask[]): DayRecord {
  return { date, tasks, completedIds: [], excusedIds: [], restReason: null, bonusReason: null, penaltyRule: { ...data.settings.penalty } };
}

/** Project missing snapshots without allocating years of copies of each task. */
export function missingDayBytes(data: AppData, today: string, budget: number) {
  if (data.startedOn < historyCutoff(today)) return Infinity;
  const count = Object.keys(data.days).length;
  if (count === (Date.parse(today) - Date.parse(data.startedOn)) / 86_400_000 + 1) return 0;
  const sizes = new Map<number, number>();
  let bytes = count ? 0 : -1;
  for (let date = data.startedOn; date <= today; date = addDays(date, 1)) {
    if (!data.days[date]) {
      const weekday = parseDate(date).getDay();
      let size = sizes.get(weekday);
      if (size === undefined) {
        size = byteLength(JSON.stringify({ [date]: newDay(data, date, plannedTasks(data, date)) })) - 1;
        sizes.set(weekday, size);
      }
      bytes += size;
      if (bytes > budget) return bytes;
    }
    if (date === today) break;
  }
  return Math.max(0, bytes);
}

export function reconcile(data: AppData, today = getToday()): AppData {
  return fillDays(data, today);
}

function fillDays(data: AppData, today: string, ledgerDates?: string[]): AppData {
  parseDate(data.startedOn); parseDate(today);
  if (hasFutureRecords(data, today)) throw new Error(t('设备日期早于已有记录，请检查系统日期后重试。', 'Your records include future dates. Check your device date and try again.'));
  const ledgerTasks = ledgerDates && new Map<number, DayTask[]>();
  let date = data.startedOn;
  let days = data.days;
  let count = 0;
  while (date <= today) {
    if (++count > MAX_HISTORY_DAYS) throw new Error(t('记录时间跨度过大，请检查设备日期。', 'These records span too many years. Check your device date.'));
    ledgerDates?.push(date);
    if (!days[date]) {
      if (days === data.days) days = { ...days };
      const weekday = parseDate(date).getDay();
      const tasks = ledgerTasks?.get(weekday) ?? plannedTasks(data, date);
      ledgerTasks?.set(weekday, tasks);
      days[date] = newDay(data, date, tasks);
    }
    if (date === today) break;
    date = addDays(date, 1);
  }
  return days === data.days ? data : { ...data, days };
}
export function dayBonuses(day: DayRecord) {
  if (day.bonuses) return day.bonuses;
  return day.bonusReason?.trim()
    ? [{ id: 'legacy', amount: 1, reason: day.bonusReason, createdAt: `${day.date}T00:00:00Z` }]
    : [];
}
export function summarizeDay(day: DayRecord, today = getToday()): DaySummary {
  const active = day.tasks.filter(t => !day.restReason && !day.excusedIds.includes(t.id));
  const required = active.filter(t => t.required);
  const optional = active.filter(t => !t.required);
  const completed = (task: DayTask) => day.completedIds.includes(task.id);
  const completedCount = required.filter(completed).length;
  const excusedCount = day.tasks.filter(t => t.required).length - required.length;
  const allComplete = required.length > 0 && completedCount === required.length;
  const exempt = !required.length && excusedCount > 0;
  const baseStars = allComplete ? 1 : 0;
  const bonusStars = day.restReason ? 0 : dayBonuses(day).reduce((sum, item) => sum + item.amount, 0);
  return {
    optionalCount: optional.length, optionalDone: optional.filter(completed).length,
    requiredCount: required.length, completedCount, excusedCount, allComplete, baseStars, bonusStars, earned: baseStars + bonusStars,
    status: day.restReason || exempt ? 'rest' : !required.length ? 'unscheduled' : allComplete ? 'complete' : day.date < today ? 'missed' : 'pending',
  };
}
export function packProgress(data: AppData, today = getToday()) {
  let totalCompletedTasks = 0, totalPerfectDays = 0;
  for (const day of Object.values(data.days)) {
    if (day.date > today) continue;
    const summary = summarizeDay(day, today);
    totalCompletedTasks += summary.completedCount + summary.optionalDone;
    if (summary.allComplete) totalPerfectDays++;
  }
  const earnedPacks = 1 + Math.floor(totalCompletedTasks / 10) + Math.floor(totalPerfectDays / 3);
  const availablePacks = Math.max(0, earnedPacks - (data.stickerBook?.openedCount ?? 0));
  return { totalCompletedTasks, totalPerfectDays, earnedPacks, availablePacks };
}

export function openPack(data: AppData, random = Math.random) {
  const book = data.stickerBook ?? emptyBook();
  if (!packProgress(data).availablePacks) throw new Error(t('还没有可拆的盲盒。', 'No boxes to open yet.'));
  const { id } = drawSticker(book, random);
  return { ...data, stickerBook: { ...book, openedCount: book.openedCount + 1,
    unlockedIds: [...book.unlockedIds, id], lastOpenedId: id } };
}

export function toggleSticker(data: AppData, id: string) {
  const book = data.stickerBook;
  if (!book?.unlockedIds.includes(id)) throw new Error(t('还没有收集到这张贴纸。', 'You haven’t collected this sticker yet.'));
  const equippedIds = book.equippedIds.includes(id)
    ? book.equippedIds.filter(item => item !== id) : [...book.equippedIds, id];
  if (equippedIds.length > 3) throw new Error(t('首页最多贴 3 张，先取下一张吧。', 'You can display three stickers. Take one off first.'));
  const next = { ...book, equippedIds };
  if (book.positions?.[id]) {
    const positions = { ...book.positions };
    delete positions[id];
    return { ...data, stickerBook: Object.keys(positions).length ? { ...next, positions } : resetPositions(next) };
  }
  return { ...data, stickerBook: next };
}

function indexTransactions(redemptions: Redemption[]) {
  const purchases = new Map<string, Redemption[]>();
  const refunds = new Map<string, Redemption[]>();
  function append(index: Map<string, Redemption[]>, date: string, item: Redemption) {
    const group = index.get(date);
    if (group) group.push(item);
    else index.set(date, [item]);
  }
  for (const item of redemptions) {
    append(purchases, item.date, item);
    if (item.refunded) append(refunds, item.refundedOn ?? item.date, item);
  }
  // The ledger appends transactions in purchase order, including same-millisecond taps.
  return { purchases, refunds };
}

export function getProgress(input: AppData, today = getToday()): Progress {
  // During a clock rollback, display the ledger as of its last recorded day.
  if (hasFutureRecords(input, today)) today = Object.keys(input.days).reduce((last, d) => d > last ? d : last, input.startedOn);
  // Archives must not invent decades of penalties or allocate unbounded missing days.
  const archive = input.startedOn < historyCutoff(today);
  const dates: string[] = [];
  const data = archive ? input : fillDays(input, today, dates);
  const entries: LedgerEntry[] = [];
  const { purchases, refunds } = indexTransactions(data.redemptions);
  let balance = 0, totalEarned = 0, totalSpent = 0, totalPenalties = 0, completedDays = 0, streak = 0, missed = 0;
  let previousRule = '';
  const add = (entry: LedgerEntry) => { entries.push(entry); balance += entry.amount; };
  const timeline = archive ? Array.from(new Set([...Object.keys(data.days), ...purchases.keys(), ...refunds.keys()])).sort() : dates;
  for (const date of timeline) {
    const day = data.days[date] ?? newDay(data, date, []);
    const summary = summarizeDay(day, today);
    if (summary.baseStars) { add({ id: `daily:${date}`, date, kind: 'daily', title: t('完成全部必做任务', 'All required tasks done'), amount: 1 }); totalEarned++; completedDays++; }
    if (summary.bonusStars) {
      for (const bonus of dayBonuses(day)) {
        add({ id: `bonus:${date}:${bonus.id}`, date, kind: 'bonus', title: bonus.reason, amount: bonus.amount, bonus });
      }
      totalEarned += summary.bonusStars;
    }
    // A missed day settles only after all transactions accepted that day.
    for (const redemption of purchases.get(date) ?? []) {
      add({ id: `redemption:${redemption.id}`, date, kind: 'redemption', title: redemption.title, amount: -redemption.cost });
      totalSpent += redemption.cost;
    }
    for (const redemption of refunds.get(date) ?? []) {
      add({ id: `refund:${redemption.id}`, date, kind: 'refund', title: t(`撤销兑换：${redemption.title}`, `Refund: ${redemption.title}`), amount: redemption.cost });
      totalSpent -= redemption.cost;
    }
    if (summary.status === 'complete') streak++;
    else if (summary.status === 'missed') streak = 0;
    const rule = JSON.stringify(day.penaltyRule);
    if (rule !== previousRule) missed = 0;
    previousRule = rule;
    if (summary.status === 'missed' && day.penaltyRule.enabled) {
      missed++;
      if (missed % day.penaltyRule.afterDays === 0) {
        const amount = Math.min(Math.max(0, balance), day.penaltyRule.stars);
        if (amount > 0) { add({ id: `penalty:${date}`, date, kind: 'penalty', title: t(`连续 ${day.penaltyRule.afterDays} 个计划日未完成`, `Missed ${day.penaltyRule.afterDays} scheduled days in a row`), amount: -amount }); totalPenalties += amount; }
      }
    } else if (summary.status !== 'pending') missed = 0;
  }
  return { balance, totalEarned, totalSpent, totalPenalties, completedDays, streak, entries };
}
export function firstUnfundedDate(data: AppData, progress: Progress): string | null {
  // A refunded purchase may precede a corrected earning; only outstanding costs need funding.
  const cancelled = new Set(data.redemptions.filter(r => r.refunded).map(r => `redemption:${r.id}`));
  let balance = 0;
  for (const entry of progress.entries) {
    if (entry.kind === 'refund' || cancelled.has(entry.id)) continue;
    balance += entry.amount;
    if (balance < 0) return entry.date;
  }
  return null;
}
function safe(next: AppData, today: string): AppData {
  if (firstUnfundedDate(next, getProgress(next, today))) throw new Error(t(`这些${getCollection(next).name}已经兑换过礼物。请先在礼品屋撤销相关兑换，再修改记录。`, `You’ve already spent those ${getCollection(next).name}. Undo the redemption in the shop before editing this record.`));
  return next;
}
function rememberDailyEarning(before: DayRecord, after: DayRecord, today: string): DayRecord {
  // Keep the receipt even after undo/rest/plan edits, so re-earning cannot replay the daily celebration.
  return before.celebratedDaily || summarizeDay(before, today).baseStars || summarizeDay(after, today).baseStars
    ? { ...after, celebratedDaily: true }
    : after;
}
function changeDay(input: AppData, date: string, change: (day: DayRecord) => DayRecord, today: string): AppData {
  if (date > today || date < input.startedOn) throw new Error(t('只能修改开始记录后、今天及以前的日期。', 'Choose a day between your start date and today.'));
  const data = reconcile(input, today);
  const day = data.days[date];
  if (!day) throw new Error(t('没有找到这一天的记录。', 'No record found for this day.'));
  return safe({ ...data, days: { ...data.days, [date]: rememberDailyEarning(day, change(day), today) } }, today);
}
function requireTask(day: DayRecord, id: string) {
  if (!day.tasks.some((task) => task.id === id)) throw new Error(t('这一天没有安排这个任务。', 'This task isn’t scheduled for that day.'));
  if (day.restReason) throw new Error(t('今天是休息日，请先取消整天请假。', 'Cancel the day off first.'));
}
export function toggleTask(data: AppData, date: string, taskId: string, today = getToday()): AppData {
  return changeDay(data, date, (day) => {
    requireTask(day, taskId);
    if (day.excusedIds.includes(taskId)) throw new Error(t('这个任务已请假，请先取消单项请假。', 'Remove the excused status first.'));
    return { ...day, completedIds: day.completedIds.includes(taskId) ? day.completedIds.filter((id) => id !== taskId) : [...day.completedIds, taskId] };
  }, today);
}
export function setTaskExcused(data: AppData, date: string, taskId: string, excused: boolean, today = getToday()): AppData {
  return changeDay(data, date, (day) => {
    requireTask(day, taskId);
    return { ...day, excusedIds: [...day.excusedIds.filter((id) => id !== taskId), ...(excused ? [taskId] : [])], completedIds: excused ? day.completedIds.filter((id) => id !== taskId) : day.completedIds };
  }, today);
}
function reasonText(reason: string | null): string | null {
  if (reason === null) return null;
  if (!reason.trim() || reason.length > 100) throw new Error(t('请填写 1–100 字的原因。', 'Enter a reason in 1–100 characters.'));
  return reason.trim();
}
export function setRestDay(data: AppData, date: string, reason: string | null, today = getToday()): AppData {
  const value = reasonText(reason);
  const next = changeDay(data, date, (day) => ({ ...day, restReason: value }), today);
  const restDays = { ...data.restDays };
  if (value === null) delete restDays[date];
  else restDays[date] = {
    reason: restCode(value) ?? 'rest',
    createdAt: restDays[date]?.createdAt ?? new Date().toISOString(),
  };
  return { ...next, restDays };
}
export function addBonus(data: AppData, date: string, amount: number, reason: string, today = getToday()): AppData {
  if (!Number.isInteger(amount) || amount < 1 || amount > 99) throw new Error(t('奖励数量须为 1–99 的整数。', 'Enter a whole number from 1 to 99.'));
  const value = reasonText(reason.trim() || t('家长表扬', 'Parent bonus'))!;
  return changeDay(data, date, (day) => {
    if (day.restReason) throw new Error(t(`休息日不奖励${getCollection(data).name}，请先取消整天请假。`, 'Cancel the day off before adding a bonus.'));
    const bonus = { id: createId(), amount, reason: value, createdAt: new Date().toISOString() };
    return { ...day, bonusReason: null, bonuses: [...dayBonuses(day), bonus] };
  }, today);
}
export function removeBonus(data: AppData, date: string, id: string, today = getToday()): AppData {
  return changeDay(data, date, (day) => {
    const items = dayBonuses(day);
    const bonuses = items.filter(item => item.id !== id);
    if (items.length === bonuses.length) throw new Error(t('没有找到这笔奖励。', 'Bonus not found.'));
    return { ...day, bonusReason: null, bonuses };
  }, today);
}
export function deleteTask(input: AppData, taskId: string, today = getToday()): AppData {
  const data = reconcile(input, today);
  const tasks = data.tasks.filter(task => task.id !== taskId);
  if (tasks.length === data.tasks.length) throw new Error(t('没有找到这项任务。', 'Task not found.'));
  const next = { ...data, tasks };
  const day = data.days[today];
  // Completed snapshots are receipts, even when the last required task is deleted.
  if (day.completedIds.includes(taskId) || !day.tasks.some(task => task.id === taskId)) return next;
  return changeDay(next, today, current => ({
    ...current,
    tasks: current.tasks.filter(task => task.id !== taskId),
    excusedIds: current.excusedIds.filter(id => id !== taskId),
  }), today);
}
export function saveTask(input: AppData, task: Task, today = getToday()): AppData {
  if (!task.id || !task.title.trim() || task.title.trim().length > 30 || task.note.length > 100) throw new Error(t('任务名称为 1–30 字，备注不超过 100 字。', 'Use 1–30 characters for the task name and up to 100 for the note.'));
  if (!Number.isInteger(task.minutes) || task.minutes < 0 || task.minutes > 240) throw new Error(t('任务时长须为 0–240 分钟的整数。', 'Enter a whole number of minutes from 0 to 240.'));
  if (!task.weekdays.length || new Set(task.weekdays).size !== task.weekdays.length || task.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new Error(t('请至少选择一个有效的重复日期。', 'Choose at least one day of the week.'));
  const data = reconcile(input, today);
  const normalized = { ...task, title: task.title.trim(), note: task.note.trim(), weekdays: [...task.weekdays] };
  const tasks = data.tasks.some((t) => t.id === task.id) ? data.tasks.map((t) => t.id === task.id ? normalized : t) : [...data.tasks, normalized];
  const next = { ...data, tasks };
  const day = data.days[today];
  const dayTasks = plannedTasks(next, today);
  const ids = new Set(dayTasks.map((t) => t.id));
  for (const previous of day.tasks) {
    if (!ids.has(previous.id) && day.completedIds.includes(previous.id)) {
      dayTasks.push(previous);
      ids.add(previous.id);
    }
  }
  return safe({ ...next, days: { ...data.days, [today]: rememberDailyEarning(day, { ...day, tasks: dayTasks, completedIds: day.completedIds.filter((id) => ids.has(id)), excusedIds: day.excusedIds.filter((id) => ids.has(id)) }, today) } }, today);
}
export function saveReward(data: AppData, reward: Reward): AppData {
  if (!reward.id || !reward.title.trim() || reward.title.trim().length > 30 || reward.note.length > 100) throw new Error(t('心愿名称为 1–30 字，备注不超过 100 字。', 'Use 1–30 characters for the wish and up to 100 for the note.'));
  if (!Number.isInteger(reward.cost) || reward.cost < 1 || reward.cost > 999) throw new Error(t(`兑换价格须为 1–999 ${getCollection(data).unit}${getCollection(data).name}。`, `Enter a cost from 1 to 999 ${getCollection(data).name}.`));
  const normalized = { ...reward, title: reward.title.trim(), note: reward.note.trim() };
  return {
    ...data,
    rewards: data.rewards.some((r) => r.id === reward.id) ? data.rewards.map((r) => r.id === reward.id ? normalized : r) : [...data.rewards, normalized],
    settings: { ...data.settings, goalRewardId: reward.archived && data.settings.goalRewardId === reward.id ? null : data.settings.goalRewardId },
  };
}
export function redeemReward(input: AppData, rewardId: string, today = getToday()): AppData {
  const data = reconcile(input, today);
  const reward = data.rewards.find((r) => r.id === rewardId && !r.archived);
  if (!reward) throw new Error(t('这个心愿已归档或不存在。', 'This wish is archived or no longer available.'));
  if (getProgress(data, today).balance < reward.cost) throw new Error(t(`${getCollection(data).name}还不够，再积攒一点点吧。`, `Keep going! You need a few more ${getCollection(data).name}.`));
  return { ...data, redemptions: [...data.redemptions, { id: createId(), rewardId, title: reward.title, icon: reward.icon, cost: reward.cost, date: today, createdAt: new Date().toISOString(), refunded: false }] };
}
export function refundRedemption(input: AppData, redemptionId: string, today = getToday()): AppData {
  const data = reconcile(input, today);
  const entry = data.redemptions.find((r) => r.id === redemptionId);
  if (!entry) throw new Error(t('没有找到这次兑换。', 'Redemption not found.'));
  if (entry.refunded) return data;
  return { ...data, redemptions: data.redemptions.map((r) => r.id === redemptionId ? { ...r, refunded: true, refundedOn: today } : r) };
}
