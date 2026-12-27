import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppData, DayRecord } from './types';
import { addBonus, addDays, createInitialData, getProgress, reconcile, redeemReward, removeBonus, saveTask, toggleTask } from './engine';
import { MAX_BACKUP_BYTES, parseBackup, serializeBackup, validateData, validateStored } from './validation';
import { childData, migrate, reconcileFamily } from './migration';
import { collectionThemes, defaultExperience, getCompanionName, getExperience } from './collections';

function localDate(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

const today = localDate(new Date());
test('拒绝包含额外数组属性或未知奖励图标的家庭记录', () => {
  const data = createInitialData('小星', today);
  assert.throws(() => validateData({ ...data, tasks: Object.assign([...data.tasks], { extra: true }) }), /不支持的属性/);
  assert.throws(() => validateData({ ...data, rewards: [{ ...data.rewards[0], icon: 'unknown' }] }), /不是有效的奖励图标/);
});

test('旧奖励和上限导入后只结算一次，追加、备份和撤销不丢账', () => {
  for (const [fields, amount] of [
    [{ bonusReason: '帮忙' }, 1], [{ praiseAwarded: true }, 1], [{ extraStar: true }, 1],
    [{ bonusStars: 3, bonusReason: '帮忙', praiseAwarded: true }, 3],
  ] as const) {
    const data = createInitialData('小星', today);
    Object.assign(data.settings, { dailyStarCap: 2 });
    Object.assign(data.days[today], fields);
    const old = validateData(data);
    assert.ok(!('dailyStarCap' in old.settings));
    const restored = validateData(parseBackup(serializeBackup(addBonus(old, today, 99, '努力'))));
    assert.equal(getProgress(restored).balance, amount + 99);
    assert.equal(getProgress(restored).entries.length, 2);
    assert.equal(getProgress(removeBonus(restored, today, 'legacy')).balance, 99);
    const day = restored.days[today];
    day.bonuses!.push(day.bonuses![0]);
    assert.throws(() => validateData(restored), /重复 ID/);
  }
});
const yesterdayDate = new Date();
yesterdayDate.setDate(yesterdayDate.getDate() - 1);
const yesterday = localDate(yesterdayDate);

function fixture(): AppData {
  const task = {
    id: 'task-reading',
    title: '亲子阅读',
    note: '一起读一本书 📚',
    icon: 'book',
    minutes: 15,
    required: true,
  } satisfies AppData['days'][string]['tasks'][number];
  return {
    schemaVersion: 1,
    childName: '小星星',
    startedOn: today,
    tasks: [{ ...task, weekdays: [0, 1, 2, 3, 4, 5, 6], archived: false }],
    days: {
      [today]: {
        date: today,
        tasks: [{ ...task }],
        completedIds: [task.id],
        excusedIds: [],
        restReason: null,
        bonusReason: null,
        penaltyRule: { enabled: false, afterDays: 3, stars: 1 },
      },
    },
    rewards: [{ id: 'reward-book', title: '选一本新书', note: '', icon: 'book', cost: 1, archived: false }],
    redemptions: [],
    settings: {
      penalty: { enabled: false, afterDays: 3, stars: 1 },
      parentPinHash: 'a'.repeat(64),
      goalRewardId: 'reward-book',
    },
  };
}

function withDay(patch: Partial<DayRecord>): AppData {
  const data = fixture();
  data.days[today] = { ...data.days[today], ...patch };
  return data;
}

function envelope(data: unknown, changes: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'little-stars-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
    ...changes,
  });
}

test('genuine data roundtrips through a versioned compact JSON backup', () => {
  const data = fixture();
  const exported = serializeBackup(data);
  assert.equal(exported, JSON.stringify(JSON.parse(exported)));
  assert.match(exported, /^\{"format":"little-stars-backup","version":1,/);
  assert.deepEqual(parseBackup(exported), data);
  assert.deepEqual(parseBackup(`\ufeff${exported}`), data);
  const initial = createInitialData('小星星');
  assert.deepEqual(parseBackup(serializeBackup(initial)), initial);
  const noDuration = saveTask(initial, { ...initial.tasks[0], minutes: 0 });
  assert.equal(noDuration.tasks[0].minutes, 0);
  assert.deepEqual(parseBackup(serializeBackup(noDuration)), noDuration);
});
test('legacy backups keep their records and use the default appearance without resetting data', () => {
  const legacy = fixture();
  const restored = parseBackup(envelope(legacy));
  assert.deepEqual(restored, legacy);
  assert.deepEqual(getExperience(restored), defaultExperience);
});
test('appearance and the daily celebration receipt roundtrip in backups', () => {
  const data = fixture();
  data.settings.experience = { collection: 'flower', companion: 'dinosaur', companionName: '慢慢', reduceMotion: true };
  data.days[today].celebratedDaily = true;
  const restored = parseBackup(serializeBackup(data));
  assert.deepEqual(restored, data);
  assert.notEqual(restored.settings.experience, data.settings.experience);
});
test('every collection roundtrips without a separate companion selection', () => {
  for (const collection of collectionThemes) {
    const data = fixture();
    data.settings.experience = { collection, companionName: '慢慢', reduceMotion: true };
    const restored = parseBackup(serializeBackup(data));
    assert.deepEqual(restored, data);
    assert.equal(Object.hasOwn(restored.settings.experience!, 'companion'), false);
    assert.equal(getCompanionName(getExperience(restored)), '慢慢');
  }
});
test('legacy independent companions follow the collection without losing nicknames or stored records', () => {
  const data = fixture();
  data.settings.experience = { collection: 'flower', companion: 'dinosaur', companionName: '', reduceMotion: true };
  const restored = parseBackup(serializeBackup(data));
  assert.equal(restored.schemaVersion, 1);
  assert.equal(getCompanionName(getExperience(restored)), '小花精灵');
  assert.deepEqual(restored, data);
  data.settings.experience.companionName = '慢慢';
  const named = parseBackup(serializeBackup(data));
  assert.equal(named.schemaVersion, 1);
  assert.equal(getCompanionName(getExperience(named)), '慢慢');
});
test('invalid appearance and celebration fields are rejected rather than silently reset', () => {
  const data = fixture();
  for (const patch of [
    { collection: 'unknown' }, { collection: '__proto__' }, { companion: 'cat' }, { companion: null }, { companion: undefined },
    { companionName: 123 }, { companionName: '字'.repeat(13) }, { reduceMotion: 'false' }, { surprise: true },
  ]) {
    assert.throws(() => validateData({ ...data, settings: { ...data.settings, experience: { ...defaultExperience, ...patch } } }), /settings.experience/);
  }
  assert.throws(() => validateData({ ...data, settings: { ...data.settings, experience: null } }), /settings.experience/);
  assert.throws(() => validateData({ ...data, settings: { ...data.settings, experience: { collection: 'star' } } }), /settings.experience/);
  assert.throws(() => validateData({ ...data, days: { [today]: { ...data.days[today], celebratedDaily: 'true' } } }), /celebratedDaily/);
});

test('editor limit endpoints roundtrip for templates, daily snapshots and reasons', () => {
  for (const bounds of [
    { minutes: 0, afterDays: 2, stars: 1 },
    { minutes: 240, afterDays: 14, stars: 10 },
  ]) {
    const data = fixture();
    data.childName = '星'.repeat(20);
    for (const task of [data.tasks[0], data.days[today].tasks[0]]) {
      task.title = '读'.repeat(30);
      task.note = '书'.repeat(100);
      task.minutes = bounds.minutes;
    }
    data.rewards[0].title = '礼'.repeat(30);
    data.rewards[0].note = '物'.repeat(100);
    data.rewards[0].cost = 999;
    data.settings.penalty = { enabled: true, afterDays: bounds.afterDays, stars: bounds.stars };
    data.days[today].penaltyRule = { ...data.settings.penalty };
    data.days[today].bonusReason = '赞'.repeat(100);
    assert.deepEqual(parseBackup(serializeBackup(data)), data);
    data.days[today].bonusReason = null;
    data.days[today].restReason = '休'.repeat(100);
    data.days[today].completedIds = [];
    assert.deepEqual(parseBackup(serializeBackup(data)), data);
  }
});

test('validation returns independent deeply cloned data', () => {
  const original = fixture();
  const clean = validateData(original);
  assert.deepEqual(clean, original);
  assert.notEqual(clean, original);
  assert.notEqual(clean.tasks, original.tasks);
  assert.notEqual(clean.tasks[0].weekdays, original.tasks[0].weekdays);
  assert.notEqual(clean.days[today].tasks[0], original.days[today].tasks[0]);
  assert.notEqual(clean.settings.penalty, original.settings.penalty);
  original.tasks[0].title = '修改后的标题';
  original.days[today].completedIds.length = 0;
  assert.equal(clean.tasks[0].title, '亲子阅读');
  assert.deepEqual(clean.days[today].completedIds, ['task-reading']);
});

test('historical task and reward snapshots survive archived or deleted templates', () => {
  const data = fixture();
  data.tasks = [];
  data.rewards = [];
  data.settings.goalRewardId = null;
  data.redemptions = [{
    id: 'redemption-1',
    rewardId: 'deleted-reward',
    title: '曾经的奖励',
    icon: 'gift',
    cost: 1,
    date: today,
    createdAt: new Date().toISOString(),
    refunded: false,
  }];
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  data.tasks = fixture().tasks.map((task) => ({ ...task, archived: true }));
  assert.deepEqual(validateData(data), data);
});

test('valid leap day and rest day records are accepted', () => {
  const data = withDay({ restReason: '休息一天', completedIds: [] });
  const leapDay = '2024-02-29';
  data.startedOn = leapDay;
  data.days = { [leapDay]: { ...data.days[today], date: leapDay } };
  assert.deepEqual(validateData(data), data);
});

const malformed: [string, () => unknown][] = [
  ['null data', () => null],
  ['array data', () => []],
  ['non-plain object', () => new Date()],
  ['unsupported schema', () => ({ ...fixture(), schemaVersion: 2 })],
  ['missing required field', () => ({ ...fixture(), childName: undefined })],
  ['unknown root field', () => ({ ...fixture(), unexpected: true })],
  ['empty child name', () => ({ ...fixture(), childName: ' \n ' })],
  ['oversized child name', () => ({ ...fixture(), childName: '星'.repeat(21) })],
  ['invalid tasks object', () => ({ ...fixture(), tasks: {} })],
  ['missing task note', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], note: undefined }] })],
  ['oversized task title', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], title: '读'.repeat(31) }] })],
  ['oversized task note', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], note: '书'.repeat(101) }] })],
  ['invalid task icon', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], icon: 'unknown' }] })],
  ['fractional minutes', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], minutes: 1.5 }] })],
  ['infinite minutes', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], minutes: Infinity }] })],
  ['NaN minutes', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], minutes: NaN }] })],
  ['negative minutes', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], minutes: -1 }] })],
  ['oversized minutes', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], minutes: 241 }] })],
  ['nonboolean archived', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], archived: 'false' }] })],
  ['empty weekdays', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], weekdays: [] }] })],
  ['repeated weekdays', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], weekdays: [1, 1] }] })],
  ['out of range weekdays', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], weekdays: [7] }] })],
  ['noninteger weekdays', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], weekdays: [1.5] }] })],
  ['string weekdays', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], weekdays: ['1'] }] })],
  ['duplicate task IDs', () => ({ ...fixture(), tasks: [fixture().tasks[0], fixture().tasks[0]] })],
  ['invalid ID', () => ({ ...fixture(), tasks: [{ ...fixture().tasks[0], id: '__proto__' }] })],
  ['array days', () => ({ ...fixture(), days: [] })],
  ['malformed date', () => ({ ...fixture(), startedOn: '2024-2-29' })],
  ['non-leap February 29', () => ({ ...fixture(), startedOn: '2025-02-29' })],
  ['February 30', () => ({ ...fixture(), startedOn: '2024-02-30' })],
  ['April 31', () => ({ ...fixture(), startedOn: '2025-04-31' })],
  ['zero month', () => ({ ...fixture(), startedOn: '2025-00-01' })],
  ['unbounded history', () => ({ ...fixture(), startedOn: '1900-01-01' })],
  ['future start date', () => ({ ...fixture(), startedOn: '2999-01-01' })],
  ['malformed date key', () => ({ ...fixture(), days: { bad: fixture().days[today] } })],
  ['mismatched date key', () => ({ ...fixture(), days: { [yesterday]: fixture().days[today] } })],
  ['record before start', () => ({
    ...fixture(), days: { [yesterday]: { ...fixture().days[today], date: yesterday } },
  })],
  ['duplicate snapshots', () => withDay({ tasks: [...fixture().days[today].tasks, ...fixture().days[today].tasks] })],
  ['oversized snapshot title', () => withDay({ tasks: [{ ...fixture().days[today].tasks[0], title: '读'.repeat(31) }] })],
  ['oversized snapshot note', () => withDay({ tasks: [{ ...fixture().days[today].tasks[0], note: '书'.repeat(101) }] })],
  ['negative snapshot minutes', () => withDay({ tasks: [{ ...fixture().days[today].tasks[0], minutes: -1 }] })],
  ['oversized snapshot minutes', () => withDay({ tasks: [{ ...fixture().days[today].tasks[0], minutes: 241 }] })],
  ['unknown completed ID', () => withDay({ completedIds: ['missing-task'] })],
  ['unknown excused ID', () => withDay({ excusedIds: ['missing-task'] })],
  ['duplicate completed ID', () => withDay({ completedIds: ['task-reading', 'task-reading'] })],
  ['duplicate excused ID', () => withDay({ completedIds: [], excusedIds: ['task-reading', 'task-reading'] })],
  ['overlapping completion and excuse', () => withDay({ excusedIds: ['task-reading'] })],
  ['empty bonus reason', () => withDay({ bonusReason: '' })],
  ['blank bonus reason', () => withDay({ bonusReason: ' \t ' })],
  ['empty rest reason', () => withDay({ restReason: '' })],
  ['oversized bonus reason', () => withDay({ bonusReason: '赞'.repeat(101) })],
  ['oversized rest reason', () => withDay({ restReason: '休'.repeat(101) })],
  ['zero penalty interval', () => ({ ...fixture(), settings: { ...fixture().settings, penalty: { enabled: true, afterDays: 0, stars: 1 } } })],
  ['below minimum penalty interval', () => ({ ...fixture(), settings: { ...fixture().settings, penalty: { enabled: true, afterDays: 1, stars: 1 } } })],
  ['oversized penalty interval', () => ({ ...fixture(), settings: { ...fixture().settings, penalty: { enabled: true, afterDays: 15, stars: 1 } } })],
  ['noninteger penalty interval', () => ({ ...fixture(), settings: { ...fixture().settings, penalty: { enabled: true, afterDays: 1.2, stars: 1 } } })],
  ['nonfinite penalty stars', () => ({ ...fixture(), settings: { ...fixture().settings, penalty: { enabled: true, afterDays: 2, stars: Infinity } } })],
  ['zero penalty stars', () => ({ ...fixture(), settings: { ...fixture().settings, penalty: { enabled: true, afterDays: 2, stars: 0 } } })],
  ['oversized penalty stars', () => ({ ...fixture(), settings: { ...fixture().settings, penalty: { enabled: true, afterDays: 2, stars: 11 } } })],
  ['negative snapshot penalty', () => withDay({ penaltyRule: { enabled: true, afterDays: 2, stars: -1 } })],
  ['oversized snapshot penalty interval', () => withDay({ penaltyRule: { enabled: true, afterDays: 15, stars: 1 } })],
  ['oversized snapshot penalty stars', () => withDay({ penaltyRule: { enabled: true, afterDays: 2, stars: 11 } })],
  ['duplicate reward IDs', () => ({ ...fixture(), rewards: [fixture().rewards[0], fixture().rewards[0]] })],
  ['oversized reward title', () => ({ ...fixture(), rewards: [{ ...fixture().rewards[0], title: '礼'.repeat(31) }] })],
  ['oversized reward note', () => ({ ...fixture(), rewards: [{ ...fixture().rewards[0], note: '物'.repeat(101) }] })],
  ['negative reward cost', () => ({ ...fixture(), rewards: [{ ...fixture().rewards[0], cost: -1 }] })],
  ['zero reward cost', () => ({ ...fixture(), rewards: [{ ...fixture().rewards[0], cost: 0 }] })],
  ['fractional reward cost', () => ({ ...fixture(), rewards: [{ ...fixture().rewards[0], cost: 2.5 }] })],
  ['oversized reward cost', () => ({ ...fixture(), rewards: [{ ...fixture().rewards[0], cost: 1000 }] })],
  ['dangling reward goal', () => ({ ...fixture(), settings: { ...fixture().settings, goalRewardId: 'missing-reward' } })],
  ['archived reward goal', () => ({ ...fixture(), rewards: [{ ...fixture().rewards[0], archived: true }] })],
  ['plain PIN instead of hash', () => ({ ...fixture(), settings: { ...fixture().settings, parentPinHash: '1234' } })],
  ['malformed PIN hash', () => ({ ...fixture(), settings: { ...fixture().settings, parentPinHash: 'x'.repeat(64) } })],
];

for (const [name, makeData] of malformed) {
  test(`rejects ${name}`, () => assert.throws(() => validateData(makeData()), /数据校验失败/));
}

test('completed references cannot borrow a task only present in the master template', () => {
  assert.throws(() => validateData(withDay({ tasks: [] })), /只能引用当天任务/);
});

test('rejects sparse arrays, accessors and hidden fields without invoking getters', () => {
  const data = fixture();
  delete data.tasks[0];
  assert.throws(() => validateData(data), /空位/);
  let invoked = false;
  const accessor = fixture();
  Object.defineProperty(accessor, 'childName', { get: () => { invoked = true; return '孩子'; } });
  assert.throws(() => validateData(accessor), /不支持的属性/);
  assert.equal(invoked, false);
  const hidden = fixture();
  Object.defineProperty(hidden, 'extra', { value: true });
  assert.throws(() => validateData(hidden), /不支持的属性/);
});

test('rejects malformed or duplicate redemption snapshots', () => {
  const data = fixture();
  const redemption = {
    id: 'redemption-1', rewardId: 'reward-book', title: '一本书', icon: 'book',
    cost: 1, date: today, createdAt: new Date().toISOString(), refunded: false,
  } satisfies AppData['redemptions'][number];
  for (const patch of [
    { cost: -1 }, { cost: Infinity }, { cost: 0.1 }, { cost: 1000 }, { date: '2999-01-01' },
    { date: yesterday }, { createdAt: '2025-02-30T00:00:00.000Z' },
    { createdAt: '2025-01-01' }, { createdAt: '2025-01-01T24:00:00Z' },
    { createdAt: '2025-01-01T00:00:00+99:00' },
    { refunded: 'false' }, { rewardId: '' }, { title: '' }, { title: '礼'.repeat(31) },
  ]) {
    assert.throws(() => validateData({ ...data, redemptions: [{ ...redemption, ...patch }] }), /数据校验失败/);
  }
  assert.throws(() => validateData({ ...data, redemptions: [redemption, redemption] }), /重复 ID/);
});

test('accepts timestamps ahead of the device clock and preserves suspended praise', () => {
  const data = withDay({ restReason: '休息', bonusReason: '奖励' });
  assert.deepEqual(parseBackup(envelope(data, { exportedAt: '2999-01-01T00:00:00Z' })), data);
});
test('rejects broken, raw and unsupported backup envelopes', () => {
  assert.throws(() => parseBackup('{no json'), /不是有效的 JSON/);
  assert.throws(() => parseBackup(''), /不是有效的 JSON/);
  assert.throws(() => parseBackup(JSON.stringify(fixture())), /字段缺失/);
  for (const changes of [
    { format: 'other-app' }, { version: 2 }, { version: '1' },
    { exportedAt: 'not-a-date' }, { extra: 'unexpected' },
  ]) {
    assert.throws(() => parseBackup(envelope(fixture(), changes)), /数据校验失败/);
  }
  assert.throws(() => parseBackup(envelope({ ...fixture(), schemaVersion: 2 })), /schemaVersion不受支持/);
});

test('rejects oversized UTF-8 files before JSON parsing', () => {
  assert.throws(() => parseBackup(' '.repeat(MAX_BACKUP_BYTES + 1)), /超过 5 MB/);
  assert.throws(() => parseBackup('星'.repeat(Math.floor(MAX_BACKUP_BYTES / 3) + 1)), /超过 5 MB/);
  assert.throws(() => parseBackup('🌟'.repeat(Math.floor(MAX_BACKUP_BYTES / 4) + 1)), /超过 5 MB/);
});

test('bounds arrays before attempting to process their elements', () => {
  assert.throws(() => validateData({ ...fixture(), tasks: new Array(501).fill(null) }), /数量不能超过/);
  assert.throws(() => validateData({ ...fixture(), redemptions: new Array(20_001).fill(null) }), /数量不能超过/);
});

test('rejects provably negative balances and borrowing future earnings', () => {
  const data = fixture();
  const redemption = {
    id: 'redemption-1', rewardId: 'reward-book', title: '一本书', icon: 'book',
    cost: 2, date: today, createdAt: new Date().toISOString(), refunded: false,
  } satisfies AppData['redemptions'][number];
  assert.throws(() => validateData({ ...data, redemptions: [redemption] }), /星星账本/);
  const earlier = { ...data, startedOn: yesterday, redemptions: [{ ...redemption, date: yesterday, cost: 1 }] };
  assert.throws(() => validateData(earlier), /支出超过已获得/);
});

test('refunded snapshots are checked by net cost because refund dates are not stored', () => {
  const data = withDay({ completedIds: [] });
  data.redemptions = [{
    id: 'redemption-1', rewardId: 'old-reward', title: '已退回的奖励', icon: 'gift',
    cost: 1, date: today, createdAt: new Date().toISOString(), refunded: true,
  }];
  assert.deepEqual(validateData(data), data);
});

test('dated refunds roundtrip and cannot precede their purchase', () => {
  const data = fixture();
  data.redemptions = [{
    id: 'refunded-with-date', rewardId: 'reward-book', title: '新书', icon: 'book',
    cost: 1, date: today, createdAt: new Date().toISOString(), refunded: true, refundedOn: today,
  }];
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  assert.throws(() => validateData({ ...data, redemptions: [{ ...data.redemptions[0], refundedOn: yesterday }] }), /退款日期/);
  assert.throws(() => validateData({ ...data, redemptions: [{ ...data.redemptions[0], refunded: false }] }), /退款日期/);
});

test('周一赚 5 星，周三连续第二天未完成时兑换 5 星，周四重算、重启及备份往返不透支', t => {
  const monday = '2026-10-19', wednesday = '2026-10-21', thursday = '2026-10-22';
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${wednesday}T12:00:00`).getTime() });
  let data = createInitialData('小星', monday);
  data.settings.penalty = { enabled: true, afterDays: 2, stars: 1 };
  for (const task of data.tasks) data = toggleTask(data, monday, task.id, monday);
  data = addBonus(data, monday, 4, '主动帮忙', monday);
  assert.equal(getProgress(data, wednesday).balance, 5);
  const spent = redeemReward(data, 'sweet-treat', wednesday);
  const raw = JSON.stringify(migrate(spent));
  t.mock.timers.setTime(new Date(`${thursday}T12:00:00`).getTime());
  const expected = getProgress(reconcile(spent, thursday), thursday);
  assert.deepEqual([expected.balance, expected.totalSpent, expected.totalPenalties], [0, 5, 0]);
  assert.deepEqual(expected.entries.map(e => [e.date, e.amount]), [[monday, 1], [monday, 4], [wednesday, -5]]);
  const restarted = reconcileFamily(migrate(validateStored(JSON.parse(raw))));
  assert.deepEqual(getProgress(childData(restarted)), expected);
  for (const source of [spent, restarted]) {
    const restored = parseBackup(serializeBackup(source));
    assert.deepEqual(getProgress(childData(migrate(restored))), expected);
  }
});

test('ledger validation includes historical penalties from the rules engine', () => {
  const data = fixture();
  const beforeYesterdayDate = new Date(yesterdayDate);
  beforeYesterdayDate.setDate(beforeYesterdayDate.getDate() - 1);
  const beforeYesterday = localDate(beforeYesterdayDate);
  const start = addDays(beforeYesterday, -1);
  data.startedOn = start;
  data.days = {
    [start]: { ...data.days[today], date: start },
    [beforeYesterday]: {
      ...data.days[today], date: beforeYesterday, completedIds: [],
      penaltyRule: { enabled: true, afterDays: 2, stars: 1 },
    },
    [yesterday]: {
      ...data.days[today], date: yesterday, completedIds: [],
      penaltyRule: { enabled: true, afterDays: 2, stars: 1 },
    },
    [today]: { ...data.days[today], completedIds: [] },
  };
  data.redemptions = [{
    id: 'redemption-after-penalty', rewardId: 'reward-book', title: '新书', icon: 'book',
    cost: 1, date: today, createdAt: new Date().toISOString(), refunded: false,
  }];
  assert.throws(() => validateData(data), /星星账本/);
});
