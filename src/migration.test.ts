import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, createInitialData, getProgress, getToday, reconcile, redeemReward, toggleTask } from './engine';
import { childData, familyFuture, migrate, reconcileFamily, toChild, updateActive } from './migration';
import { parseBackup, serializeBackup, validateFamily } from './validation';

const today = getToday();
function history() {
  const data = reconcile(createInitialData('星星', addDays(today, -6)));
  data.revision = 26;
  data.settings.parentPinHash = 'a'.repeat(64);
  data.settings.experience = { collection: 'shell', companionName: '海宝', reduceMotion: true };
  for (const day of Object.values(data.days)) day.completedIds = day.tasks.map(t => t.id);
  return redeemReward(data, 'sweet-treat');
}

test('旧备份迁移、家庭备份往返：保留逐日快照、兑换、伙伴和 PIN', () => {
  const old = history();
  const family = migrate(parseBackup(serializeBackup(old)), true);
  const restored = validateFamily(parseBackup(serializeBackup(family)));
  assert.deepEqual(restored, family);
  assert.deepEqual(childData(restored), old);
  assert.deepEqual(getProgress(childData(restored)), getProgress(old));
  assert.equal(getProgress(old).totalEarned, 7);
  assert.equal(getProgress(old).balance, 2);
  assert.equal(restored.settings.muted, true);
  assert.ok(!('parentPinHash' in restored.children[0].settings));
});

test('同 ID 任务互不影响，切换后保留两个账本和独立心愿', () => {
  const family = migrate(history());
  family.children.push(toChild(createInitialData('小溪'), 'second'));
  const next = updateActive({ ...family, activeChildId: 'second' }, data => toggleTask(data, today, 'reading'));
  const restored = validateFamily(parseBackup(serializeBackup(next)));
  assert.deepEqual(restored.children[0], family.children[0]);
  assert.deepEqual(childData(restored).days[today].completedIds, ['reading']);
  assert.equal(getProgress(childData(restored)).balance, 0);
  assert.deepEqual(childData(restored).redemptions, []);
  assert.equal(getProgress(childData({ ...restored, activeChildId: 'first' })).balance, 2);
});

test('旧家庭只补缺失的贴纸本，不清空其他孩子的收藏或账本', () => {
  const family = migrate(history());
  family.children[0].stickerBook = { unlockedIds: ['rocket'], equippedIds: ['rocket'], openedCount: 1 };
  const second = toChild(createInitialData('小溪'), 'second');
  family.children.push(second);
  Reflect.deleteProperty(second, 'stickerBook');
  const restored = migrate(family);
  assert.deepEqual(restored.children[0], family.children[0]);
  assert.deepEqual(restored.children[1].stickerBook, { unlockedIds: [], equippedIds: [], openedCount: 0 });
  assert.throws(() => childData(restored, 'missing'), /孩子档案不存在/);
});

test('非当前孩子也参与回拨检查和跨日补齐', () => {
  const family = migrate(history());
  family.children.push(toChild(createInitialData('小溪', addDays(today, 1)), 'second'));
  assert.ok(familyFuture(family));
  family.children[1] = toChild(createInitialData('小溪', addDays(today, -1)), 'second');
  assert.ok(childData(reconcileFamily(family), 'second').days[today]);
});

test('家庭校验拒绝空家庭、重复或失联 ID、孩子私有 PIN 和损坏的非当前账本', () => {
  const family = migrate(history());
  const child = family.children[0];
  for (const children of [[], [child, child], [{ ...child, id: 'other' }],
    [{ ...child, settings: { ...child.settings, parentPinHash: null } }],
    [child, { ...child, id: 'other', days: {} }]]) {
    assert.throws(() => validateFamily({ ...family, children }), /数据校验失败/);
  }
});
