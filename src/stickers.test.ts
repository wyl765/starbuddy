import test from 'node:test';
import assert from 'node:assert/strict';
import { addBonus, addDays, createInitialData, getToday, openPack, packProgress, reconcile, redeemReward, setRestDay, toggleSticker, toggleTask } from './engine';
import { childData, migrate, toChild, updateActive } from './migration';
import { parseBackup, serializeBackup, validateData, validateFamily } from './validation';
import { catalog, stickers } from './stickers';

const today = getToday();
function history(days: number) {
  const data = reconcile(createInitialData('小柚', addDays(today, 1 - days)));
  for (const day of Object.values(data.days)) day.completedIds = day.tasks.map(t => t.id);
  return data;
}

test('见面礼只有一次，连续额外奖励和礼品屋兑换均不变更盲盒或贴纸', () => {
  const first = openPack(createInitialData('小柚'));
  assert.equal(first.stickerBook.openedCount, 1);
  const rich = addBonus(addBonus(first, today, 99, '鼓励'), today, 99, '再鼓励');
  const used = redeemReward(rich, 'sweet-treat');
  assert.deepEqual(packProgress(used), { totalCompletedTasks: 0, totalPerfectDays: 0, earnedPacks: 1, availablePacks: 0 });
  assert.deepEqual(used.stickerBook, first.stickerBook);
  assert.throws(() => openPack(used), /没有/);
});

test('第十项与第三次全勤独立计数，选做算打卡，休息日不计', () => {
  const data = history(3);
  const day = data.days[today];
  day.tasks[1].required = false;
  day.completedIds = ['reading'];
  assert.equal(packProgress(data).earnedPacks, 1);
  const ten = toggleTask(data, today, 'piano');
  assert.equal(packProgress(ten).earnedPacks, 2);
  const full = toggleTask(toggleTask(ten, today, 'exercise'), today, 'english');
  assert.equal(packProgress(full).earnedPacks, 3);
  assert.equal(packProgress(setRestDay(full, today, '旅行')).earnedPacks, 1);
});

test('撤销后保留贴纸，补回同一笔不重复发券', () => {
  const full = openPack(openPack(openPack(history(3))));
  const undo = toggleTask(full, today, 'reading');
  assert.equal(packProgress(undo).earnedPacks, 2);
  assert.equal(packProgress(undo).availablePacks, 0);
  assert.deepEqual(undo.stickerBook, full.stickerBook);
  assert.throws(() => openPack(toggleTask(undo, today, 'reading')), /没有/);
});

test('四组图鉴加权无放回，集齐后不可空抽', () => {
  assert.deepEqual(catalog.map(group => group.length), [6, 6, 6, 6]);
  assert.deepEqual([0, 1, 2].map(rank => stickers.filter(s => s.rank === rank).length), [16, 6, 2]);
  let data = history(40);
  assert.equal(openPack(data, () => 0.2).stickerBook.lastOpenedId, 'ufo');
  for (let i = 0; i < 24; i++) data = openPack(data);
  assert.equal(new Set(data.stickerBook?.unlockedIds).size, 24);
  assert.throws(() => openPack(data), /集齐/);
});

test('仅能装饰已收集的三张，取下可换，拒绝损坏备份', () => {
  let data = history(6);
  assert.throws(() => toggleSticker(data, 'rocket'), /没有/);
  for (let i = 0; i < 4; i++) data = openPack(data, () => 0);
  for (const id of ['rocket', 'moon', 'planet']) data = toggleSticker(data, id);
  assert.throws(() => toggleSticker(data, 'ufo'), /最多/);
  const next = toggleSticker(toggleSticker(data, 'moon'), 'ufo');
  assert.deepEqual(validateData(next).stickerBook?.equippedIds, ['rocket', 'planet', 'ufo']);
  for (const bad of [{ equippedIds: ['rex'] }, { openedCount: 9 }, { unlockedIds: ['rocket', 'rocket'] }, { equippedIds: next.stickerBook.unlockedIds }]) {
    assert.throws(() => validateData({ ...data, stickerBook: { ...data.stickerBook, ...bad } }), /贴纸/);
  }
});

test('旧 v1/v2 快照折算且账本无损，多孩开盒和首页互相独立', () => {
  const old = redeemReward(history(6), 'sweet-treat');
  delete old.stickerBook;
  const family = migrate(parseBackup(serializeBackup(old)));
  family.children.push(toChild(createInitialData('小桃'), 'second'));
  const legacy = JSON.parse(serializeBackup(family));
  for (const child of legacy.data.children) delete child.stickerBook;
  const restored = validateFamily(parseBackup(JSON.stringify(legacy)));
  assert.deepEqual(restored, family);
  assert.deepEqual(childData(restored), { ...old, stickerBook: family.children[0].stickerBook });
  assert.equal(packProgress(childData(restored)).availablePacks, 5);
  const next = updateActive(restored, d => toggleSticker(openPack(d, () => 0), 'rocket'));
  assert.deepEqual(next.children[1], family.children[1]);
  assert.deepEqual(parseBackup(serializeBackup(next)), next);
});
