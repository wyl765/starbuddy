import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, createInitialData, deleteTask, getProgress, getToday, openPack, packProgress, reconcile, redeemReward, refundRedemption, saveReward, saveTask, addBonus, removeBonus, setRestDay, setTaskExcused, summarizeDay, toggleTask } from './engine';
import { timerTarget } from './countdown';
import type { AppData } from './types';
import { taskCompletion } from './completion';
import { collectionThemes, defaultExperience, getCollection, getExperience } from './collections';

const date = '2026-10-20';
function complete(data: AppData, day = date, today = day) {
  let next = reconcile(data, today);
  for (const task of next.days[day].tasks.filter((t) => t.required)) {
    if (!next.days[day].completedIds.includes(task.id)) next = toggleTask(next, day, task.id, today);
  }
  return next;
}
test('删除活跃任务更新分母，清理请假并停止计时', () => {
  const initial = createInitialData('小星', date);
  const selected = initial.days[date].tasks[0];
  const next = deleteTask(initial, selected.id, date);
  assert.equal(timerTarget(next.days[date], selected), undefined);
  assert.equal(summarizeDay(next.days[date], date).requiredCount, 3);
  assert.equal(initial.tasks.length, 4);
  const excused = setTaskExcused(next, date, 'piano', true, date);
  assert.deepEqual(deleteTask(excused, 'piano', date).days[date].excusedIds, []);
});
test('删除归档任务不改变当天计划，不能重复删除', () => {
  const initial = createInitialData('小星', date);
  const archived = saveTask(initial, { ...initial.tasks[0], archived: true }, date);
  const next = deleteTask(archived, 'reading', date);
  assert.equal(next.tasks.length, 3);
  assert.deepEqual(next.days, archived.days);
  assert.throws(() => deleteTask(next, 'reading', date), /没有找到/);
});
test('删除至零任务保留历史快照、奖励、兑换和连续记录，次日不再安排', () => {
  const tomorrow = addDays(date, 1);
  const earned = addBonus(complete(createInitialData('小星', date)), date, 1, '认真', date);
  const spent = redeemReward(saveReward(earned, { ...earned.rewards[0], cost: 1 }), 'blind-box', date);
  const before = structuredClone(spent.days[date]);
  const ledger = getProgress(spent, tomorrow);
  const next = spent.tasks.reduce((d, t) => deleteTask(d, t.id, tomorrow), spent);
  assert.deepEqual(next.tasks, []);
  assert.deepEqual(next.days[date], before);
  assert.deepEqual(getProgress(next, tomorrow), ledger);
  assert.equal(summarizeDay(next.days[tomorrow], tomorrow).status, 'unscheduled');
  const later = addDays(tomorrow, 1);
  assert.deepEqual(reconcile(next, later).days[later].tasks, []);
});
test('删除今日已完成任务后再编辑其他任务，已花掉的完成星仍有凭据', () => {
  const initial = createInitialData('小星', date);
  const single = initial.tasks.slice(1).reduce((d, t) => deleteTask(d, t.id, date), initial);
  const earned = complete(single);
  const spent = redeemReward(saveReward(earned, { ...earned.rewards[0], cost: 1 }), 'blind-box', date);
  const next = deleteTask(spent, 'reading', date);
  assert.deepEqual(next.tasks, []);
  assert.deepEqual(next.days[date].completedIds, ['reading']);
  const edited = saveTask(next, { ...initial.tasks[1], required: false }, date);
  assert.deepEqual(getProgress(edited, date), getProgress(spent, date));
});
test('归档或改排期保留今日唯一已完成任务的原快照和已兑换的星，明天按新计划执行', () => {
  const initial = createInitialData('小星', date);
  const single = initial.tasks.slice(1).reduce((d, t) => deleteTask(d, t.id, date), initial);
  const earned = complete(single);
  const spent = redeemReward(saveReward(earned, { ...earned.rewards[0], cost: 1 }), 'blind-box', date);
  for (const change of [{ archived: true }, { weekdays: [1] }]) {
    const next = saveTask(spent, { ...spent.tasks[0], ...change, title: '新名字', required: false }, date);
    assert.deepEqual(next.days[date], spent.days[date]);
    assert.deepEqual(getProgress(next, date), getProgress(spent, date));
    const tomorrow = addDays(date, 1);
    assert.deepEqual(reconcile(next, tomorrow).days[tomorrow].tasks, []);
  }
});
test('删除最后一个未完成项后按剩余必做结算一次', () => {
  const initial = createInitialData('小星', date);
  const partial = initial.tasks.slice(1).reduce((d, t) => toggleTask(d, date, t.id, date), initial);
  const next = deleteTask(partial, 'reading', date);
  assert.equal(getProgress(reconcile(next, date), date).balance, 1);
  assert.equal(next.days[date].celebratedDaily, true);
});
test('starts with real tasks but no invented progress', () => {
  const data = createInitialData('小星', date);
  assert.equal(data.childName, '小星');
  assert.equal(getProgress(data, date).balance, 0);
  assert.equal(data.tasks.length, 4);
});
test('task feedback distinguishes a small check-in from the first daily earning and survives undo/reload', () => {
  let data = createInitialData('小星', date);
  for (const [index, task] of data.tasks.entries()) {
    const next = toggleTask(data, date, task.id, date);
    assert.deepEqual(taskCompletion(data, next, date, task.id, date), { date, taskId: task.id, daily: index === 3 });
    data = next;
  }
  assert.equal(data.days[date].celebratedDaily, true);
  assert.equal(getProgress(data, date).balance, 1);
  const undone = toggleTask(data, date, 'reading', date);
  assert.equal(taskCompletion(data, undone, date, 'reading', date), null);
  const reloaded = structuredClone(undone);
  const redone = toggleTask(reloaded, date, 'reading', date);
  assert.equal(taskCompletion(reloaded, redone, date, 'reading', date)?.daily, false);
  assert.equal(getProgress(redone, date).balance, 1);
  assert.equal(taskCompletion(redone, redone, date, 'reading', date), null);
});
test('backfills, optional tasks, rest restoration and legacy earnings cannot manufacture daily celebrations', () => {
  const initial = createInitialData('小星', date);
  const tomorrow = addDays(date, 1);
  const backfill = toggleTask(initial, date, 'reading', tomorrow);
  assert.equal(taskCompletion(initial, backfill, date, 'reading', tomorrow), null);
  const optional = saveTask(initial, { ...initial.tasks[0], required: false }, date);
  const checked = toggleTask(optional, date, 'reading', date);
  assert.equal(taskCompletion(optional, checked, date, 'reading', date)?.daily, false);
  assert.equal(getProgress(checked, date).balance, 0);
  const legacy = complete(initial);
  delete legacy.days[date].celebratedDaily;
  const rested = setRestDay(legacy, date, '休息', date);
  assert.equal(rested.days[date].celebratedDaily, true);
  const restored = setRestDay(rested, date, null, date);
  const undone = toggleTask(restored, date, 'reading', date);
  assert.equal(taskCompletion(undone, toggleTask(undone, date, 'reading', date), date, 'reading', date)?.daily, false);
  let nextDay = reconcile(restored, tomorrow);
  for (const task of nextDay.tasks.slice(0, 3)) nextDay = toggleTask(nextDay, tomorrow, task.id, tomorrow);
  const final = toggleTask(nextDay, tomorrow, nextDay.tasks[3].id, tomorrow);
  assert.equal(taskCompletion(nextDay, final, tomorrow, nextDay.tasks[3].id, tomorrow)?.daily, true);
});
test('changing collection themes leaves every earning, penalty, redemption and refund unchanged', () => {
  let data = reconcile(penaltyData(), '2026-10-23');
  data = saveReward(data, { ...data.rewards[0], cost: 1 });
  data = redeemReward(data, data.rewards[0].id, '2026-10-23');
  data = refundRedemption(data, data.redemptions[0].id, '2026-10-23');
  const progress = getProgress(data, '2026-10-23');
  for (const collection of collectionThemes) {
    const changed = { ...data, settings: { ...data.settings, experience: { ...defaultExperience, collection } } };
    assert.deepEqual(getProgress(changed, '2026-10-23'), progress);
    assert.deepEqual(changed.days, data.days);
    assert.deepEqual(changed.redemptions, data.redemptions);
    assert.equal(getExperience(changed).collection, collection);
    assert.ok(getCollection(changed).name);
  }
});
test('initial data requires a nickname and trims surrounding whitespace', () => {
  assert.equal(createInitialData('  小豆  ', date).childName, '小豆');
  assert.equal(createInitialData('星'.repeat(20), date).childName.length, 20);
  assert.throws(() => createInitialData('', date), /请填写/);
  assert.throws(() => createInitialData(' \n ', date), /请填写/);
  assert.throws(() => createInitialData('星'.repeat(21), date), /最多 20/);
});
test('必做与同日多笔奖励逐笔累加，撤销只影响指定记录', () => {
  let data = complete(createInitialData('小星', date));
  data = addBonus(data, date, 99, '主动帮忙', date);
  data = addBonus(data, date, 5, '认真练习', date);
  data = reconcile(reconcile(data, date), date);
  assert.equal(getProgress(data, date).balance, 105);
  assert.equal(summarizeDay(data.days[date], date).earned, 105);
  assert.equal(getProgress(toggleTask(data, date, 'reading', date), date).balance, 104);
  const id = data.days[date].bonuses![0].id;
  data = removeBonus(data, date, id, date);
  assert.equal(getProgress(data, date).balance, 6);
  assert.deepEqual(getProgress(data, date).entries.map(e => [e.amount, e.title]), [[1, '完成全部必做任务'], [5, '认真练习']]);
  assert.throws(() => removeBonus(data, date, id, date));
});
test('奖励可独立发放，空原因使用默认值，拒绝非法数量', () => {
  const data = addBonus(createInitialData('小星', date), date, 1, '  ', date);
  assert.equal(getProgress(data, date).entries[0].title, '家长表扬');
  for (const n of [0, -1, 1.5, 100, NaN]) assert.throws(() => addBonus(data, date, n, '', date));
});
test('optional tasks and partial exemptions do not block base; all excused never earns', () => {
  let data = createInitialData('小星', date);
  data = saveTask(data, { ...data.tasks[3], required: false }, date);
  data = setTaskExcused(data, date, 'piano', true, date);
  data = toggleTask(toggleTask(data, date, 'reading', date), date, 'english', date);
  assert.equal(getProgress(data, date).balance, 1);
  for (const task of data.days[date].tasks.filter((t) => t.required)) data = setTaskExcused(data, date, task.id, true, date);
  assert.equal(getProgress(data, date).balance, 0);
  assert.equal(summarizeDay(data.days[date], date).status, 'rest');
});
test('rest suspends the bonus and restores the exact ledger on return', () => {
  let data = addBonus(complete(createInitialData('小星', date)), date, 1, '帮忙', date);
  const before = getProgress(data, date);
  data = setRestDay(data, date, '生病', date);
  assert.equal(data.days[date].bonuses?.[0].reason, '帮忙');
  assert.equal(getProgress(data, date).balance, 0);
  assert.equal(data.days[date].completedIds.length, 4);
  assert.throws(() => toggleTask(data, date, 'reading', date));
  assert.throws(() => addBonus(data, date, 1, '帮忙', date));
  data = setRestDay(data, date, null, date);
  assert.deepEqual(getProgress(data, date), before);
});
test('optional and excused tasks never inflate the earning denominator', () => {
  let data = createInitialData('小星', date);
  data = saveTask(data, { ...data.tasks[0], required: false }, date);
  data = setTaskExcused(data, date, 'piano', true, date);
  for (const id of ['english', 'exercise']) data = toggleTask(data, date, id, date);
  const summary = summarizeDay(data.days[date], date);
  assert.deepEqual([summary.completedCount, summary.requiredCount, summary.optionalDone, summary.optionalCount, summary.baseStars], [2, 2, 0, 1, 1]);
  data = toggleTask(data, date, 'reading', date);
  for (const id of ['english', 'exercise']) data = setTaskExcused(data, date, id, true, date);
  const exempt = summarizeDay(data.days[date], date);
  assert.deepEqual([exempt.requiredCount, exempt.optionalDone, exempt.status, exempt.baseStars], [0, 1, 'rest', 0]);
  const optional = summarizeDay({ ...data.days[date], tasks: [data.days[date].tasks[0]], excusedIds: [] }, date);
  assert.equal(optional.status, 'unscheduled');
  assert.equal(optional.baseStars, 0);
});
test('clock rollback allows ledger reads but not reconciliation or edits', () => {
  const data = complete(createInitialData('小星', date));
  const earlier = addDays(date, -1);
  assert.deepEqual(getProgress(data, earlier), getProgress(data, date));
  assert.throws(() => reconcile(data, earlier), /设备日期/);
  assert.throws(() => toggleTask(data, date, 'reading', earlier));
});
function penaltyData() {
  let data = createInitialData('小星', date);
  data = { ...data, settings: { ...data.settings, penalty: { enabled: true, afterDays: 2, stars: 1 } } };
  return addBonus(complete(data), date, 1, '帮忙', date);
}
test('every second consecutive missed past day deducts once; today never penalized', () => {
  let data = reconcile(penaltyData(), '2026-10-22');
  assert.equal(getProgress(data, '2026-10-22').balance, 2);
  data = reconcile(data, '2026-10-23');
  assert.equal(getProgress(data, '2026-10-23').balance, 1);
  assert.equal(getProgress(reconcile(data, '2026-10-23'), '2026-10-23').balance, 1);
  assert.equal(getProgress(reconcile(data, '2026-10-27'), '2026-10-27').balance, 0);
});
test('扣星仅用当日兑换和退款后的余星，次日退款不补扣', () => {
  const due = '2026-10-22', next = '2026-10-23';
  const initial = penaltyData();
  initial.settings.penalty.stars = 3;
  const data = saveReward(initial, { ...initial.rewards[0], cost: 1 });
  const spent = redeemReward(data, 'blind-box', due);
  const progress = getProgress(spent, next);
  assert.deepEqual(progress.entries.slice(-2).map(e => [e.kind, e.amount]), [['redemption', -1], ['penalty', -1]]);
  const id = spent.redemptions[0].id;
  assert.equal(getProgress(refundRedemption(spent, id, due), next).totalPenalties, 2);
  assert.equal(getProgress(refundRedemption(spent, id, next), next).balance, 1);
});
test('修改历史不能用次日奖励补足前一天的兑换', () => {
  const tomorrow = addDays(date, 1);
  const earned = addBonus(createInitialData('小星', date), date, 5, '帮忙', date);
  const spent = redeemReward(earned, 'sweet-treat', date);
  const later = addBonus(spent, tomorrow, 5, '阅读', tomorrow);
  assert.throws(() => removeBonus(later, date, earned.days[date].bonuses![0].id, tomorrow), /撤销/);
});
test('rest interrupts consecutive misses and retroactive correction recomputes', () => {
  let data = reconcile(penaltyData(), '2026-10-24');
  assert.equal(getProgress(data, '2026-10-24').totalPenalties, 1);
  data = setRestDay(data, '2026-10-22', '生病', '2026-10-24');
  assert.equal(getProgress(data, '2026-10-24').totalPenalties, 0);
});
test('task and rule edits preserve historical snapshots', () => {
  let data = reconcile(createInitialData('小星', date), '2026-10-21');
  const old = data.days[date];
  data = saveTask(data, { ...data.tasks[0], title: '新名字', archived: true }, '2026-10-21');
  assert.deepEqual(data.days[date], old);
  assert.equal(data.days['2026-10-21'].tasks.length, 3);
  data = { ...data, settings: { ...data.settings, penalty: { enabled: true, afterDays: 2, stars: 1 } } };
  assert.equal(data.days['2026-10-21'].penaltyRule.enabled, false);
  data = reconcile(data, '2026-10-22');
  assert.equal(data.days['2026-10-22'].penaltyRule.enabled, true);
});
test('redeem atomic balance check, immutable cost snapshot, refund idempotence', () => {
  let data = complete(createInitialData('小星', date));
  data = saveReward(data, { ...data.rewards[0], cost: 1 });
  data = redeemReward(data, data.rewards[0].id, date);
  assert.equal(getProgress(data, date).balance, 0);
  assert.throws(() => redeemReward(data, data.rewards[0].id, date));
  assert.throws(() => toggleTask(data, date, 'reading', date), /撤销/);
  data = saveReward(data, { ...data.rewards[0], cost: 10 });
  assert.equal(data.redemptions[0].cost, 1);
  data = refundRedemption(data, data.redemptions[0].id, date);
  data = refundRedemption(data, data.redemptions[0].id, date);
  assert.equal(getProgress(data, date).balance, 1);
  assert.equal(getProgress(data, date).totalSpent, 0);
  data = toggleTask(data, date, 'reading', date);
  assert.equal(getProgress(data, date).balance, 0);
});
test('unscheduled days break missed sequence; required holidays do not grant stars', () => {
  let data = penaltyData();
  data = saveTask(data, { ...data.tasks[0], weekdays: [2] }, date);
  for (const task of data.tasks.slice(1)) data = saveTask(data, { ...task, archived: true }, date);
  data = reconcile(data, '2026-10-26');
  assert.equal(getProgress(data, '2026-10-26').totalPenalties, 0);
  assert.equal(summarizeDay(data.days['2026-10-21'], '2026-10-26').status, 'unscheduled');
});
test('calendar arithmetic handles month/year/leap/DST without UTC day loss', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(getToday(new Date(2026, 9, 20, 0, 1)), date);
  assert.throws(() => addDays('2026-02-30', 1));
  assert.throws(() => toggleTask(createInitialData('小星', date), '2026-10-21', 'reading', date));
});
test('later refund returns the full price without retroactively funding past penalties', () => {
  let data = penaltyData();
  data = saveReward(data, { ...data.rewards[0], cost: 2 });
  data = redeemReward(data, data.rewards[0].id, date);
  data = reconcile(data, '2026-10-23');
  assert.equal(getProgress(data, '2026-10-23').balance, 0);
  data = refundRedemption(data, data.redemptions[0].id, '2026-10-23');
  const progress = getProgress(data, '2026-10-23');
  assert.equal(progress.balance, 2);
  assert.equal(progress.totalPenalties, 0);
  assert.equal(progress.entries.find((entry) => entry.kind === 'refund')?.date, '2026-10-23');
});
test('跨年连续请假桥接两天，不发奖励、不刷盲盒，撤销只恢复原进度', () => {
  const first = '2025-12-29';
  const third = '2025-12-31';
  const fourth = '2026-01-01';
  const fifth = '2026-01-02';
  let data = reconcile(createInitialData('星星', first), third);
  for (const day of Object.values(data.days)) day.completedIds = day.tasks.map(task => task.id);
  data = addBonus(data, third, 3, '帮忙', third);
  const original = packProgress(data, third);
  assert.equal(original.earnedPacks, 3);
  data = setRestDay(data, third, 'sick', third);
  assert.equal(getProgress(data, third).streak, 2);
  assert.equal(getProgress(data, third).totalEarned, 2);
  assert.deepEqual(packProgress(data, third), { totalCompletedTasks: 8, totalPerfectDays: 2, earnedPacks: 1, availablePacks: 1 });
  assert.throws(() => toggleTask(data, third, 'reading', third));
  assert.throws(() => addBonus(data, third, 1, '奖励', third));
  const restored = setRestDay(data, third, null, third);
  assert.equal(restored.restDays?.[third], undefined);
  assert.equal(getProgress(restored, third).totalEarned, 6);
  assert.deepEqual(packProgress(restored, third), original);
  data = setRestDay(data, fourth, 'travel', fourth);
  assert.equal(getProgress(data, fourth).streak, 2);
  for (const task of data.tasks) data = toggleTask(data, fifth, task.id, fifth);
  assert.equal(getProgress(data, fifth).streak, 3);
  assert.equal(packProgress(data, fifth).totalPerfectDays, 3);
});

test('首日请假为零，重复请假撤销不能重复领已开盲盒', () => {
  const now = getToday();
  const data = openPack(createInitialData('星星', now));
  const off = setRestDay(data, now, 'rest');
  assert.equal(getProgress(off).streak, 0);
  assert.equal(packProgress(setRestDay(off, now, null)).availablePacks, 0);
});
