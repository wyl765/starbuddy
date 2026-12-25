import assert from 'node:assert/strict';
import test from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, createInitialData, getToday, reconcile } from './engine';
import {
  CORRUPT_STORAGE_KEY, LEGACY_KEY, RECOVERY_STORAGE_KEY, STORAGE_KEY, StorageConflict,
  loadData, readRecoveryBackup, readSnapshot, restoreData, saveData,
} from './storage';
import { MAX_BACKUP_BYTES, parseBackup, serializeBackup, validateData } from './validation';

test('同一快照只允许一次写入，替换和损坏恢复也必须在锁内比较', async (t) => {
  const records = new Map<string, string>();
  let locked = false;
  let locks = 0;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    navigator: { locks: { async request(key: string, write: () => Promise<unknown>) {
      assert.equal(key, STORAGE_KEY);
      assert.equal(locked, false);
      locked = true;
      locks++;
      try { return await write(); } finally { locked = false; }
    } } },
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'window'); });
  t.mock.method(AsyncStorage, 'getItem', async (key: string) => records.get(key) ?? null);
  t.mock.method(AsyncStorage, 'setItem', async (key: string, value: string) => {
    assert.ok(locked);
    records.set(key, value);
  });
  const legacy = createInitialData('原记录');
  const raw = JSON.stringify(legacy);
  records.set(STORAGE_KEY, raw);
  const [first, stale] = await Promise.allSettled([
    saveData({ ...legacy, childName: '最新' }, raw),
    restoreData(legacy, raw),
  ]);
  assert.equal(first.status, 'fulfilled');
  assert.equal(stale.status, 'rejected');
  assert.ok(stale.reason instanceof StorageConflict);
  assert.equal(locks, 2);
  assert.equal(first.value.data.revision, 1);
  assert.deepEqual(await readRecoveryBackup(), legacy);
  assert.deepEqual(await loadData(), first.value.data);
  const replaced = await restoreData({ ...legacy, revision: 99 }, first.value.raw);
  assert.equal(replaced.data.revision, 2);
  assert.equal(records.get(LEGACY_KEY), raw);
  assert.deepEqual(JSON.parse(records.get(`${LEGACY_KEY}/import`)!), { ...legacy, revision: 99 });
  records.set(STORAGE_KEY, '损坏');
  const broken = await readSnapshot();
  assert.match(broken.error, /损坏/);
  await assert.rejects(saveData(legacy, broken.raw), /损坏/);
  records.set(STORAGE_KEY, replaced.raw);
  await assert.rejects(restoreData(legacy, broken.raw), StorageConflict);
  assert.equal(records.has(CORRUPT_STORAGE_KEY), false);
  records.set(STORAGE_KEY, '损坏');
  await restoreData(legacy, broken.raw);
  assert.equal(records.get(CORRUPT_STORAGE_KEY), '损坏');
  assert.equal(records.get(RECOVERY_STORAGE_KEY), first.value.raw);
});

test('旧版恢复副本写入失败时禁止覆盖原有记录', async t => {
  const data = createInitialData('小满');
  const raw = JSON.stringify(data);
  t.mock.method(AsyncStorage, 'getItem', async () => raw);
  const writes = t.mock.method(AsyncStorage, 'setItem', async (key: string) => {
    assert.equal(key, LEGACY_KEY);
    throw new Error('空间不足');
  });
  await assert.rejects(saveData(data, raw), /空间不足/);
  assert.equal(writes.mock.callCount(), 1);
  assert.deepEqual(await loadData(), data);
});

test('回拨时可读取导出，不能保存或替换，日期恢复后可写', async (t) => {
  const tomorrow = addDays(getToday(), 1);
  const data = createInitialData('星星', tomorrow);
  data.tourPending = false;
  data.days[tomorrow].restReason = '休息';
  data.days[tomorrow].bonusReason = '帮忙';
  const raw = JSON.stringify(data);
  t.mock.method(AsyncStorage, 'getItem', async () => raw);
  const writes = t.mock.method(AsyncStorage, 'setItem', async () => undefined);
  assert.deepEqual(await loadData(), data);
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  await assert.rejects(saveData(data, raw), /仅可查看/);
  await assert.rejects(restoreData(createInitialData('其他'), raw), /仅可查看/);
  assert.equal(writes.mock.callCount(), 0);
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${tomorrow}T12:00:00`).getTime() });
  assert.equal((await saveData(data, raw)).data.revision, 1);
});

test('可选字段保留且不能绕过类型校验', () => {
  const data = { ...createInitialData('星星'), revision: 0, tourPending: true };
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  for (const revision of [-1, 0.5, '1', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validateData({ ...data, revision }), /revision/);
  }
  assert.throws(() => validateData({ ...data, tourPending: 1 }), /tourPending/);
});

test('紧凑 UTF-8 备份可在 5 MB 边界往返，封装超限时提前拒绝', () => {
  const today = getToday();
  const data = reconcile(createInitialData('星🌟', addDays(today, -30)), today);
  data.revision = Number.MAX_SAFE_INTEGER - 1;
  const template = data.days[today].tasks[0];
  const task = { ...template, id: '000', note: '星'.repeat(100) };
  for (const day of Object.values(data.days)) day.tasks = [task];
  const size = Buffer.byteLength(serializeBackup(data));
  const step = Buffer.byteLength(JSON.stringify(task)) + 1;
  let remaining = MAX_BACKUP_BYTES - size;
  for (const day of Object.values(data.days)) {
    while (remaining >= step && day.tasks.length < 500) {
      day.tasks.push({ ...task, id: String(day.tasks.length).padStart(3, '0') });
      remaining -= step;
    }
  }
  for (const day of Object.values(data.days)) {
    if (!remaining) break;
    const count = Math.min(remaining, 98);
    day.bonusReason = 'a'.repeat(count + 2);
    remaining -= count;
  }
  const text = serializeBackup(data);
  assert.equal(Buffer.byteLength(text), MAX_BACKUP_BYTES);
  assert.deepEqual(parseBackup(text), data);
  assert.throws(() => validateData({ ...data, childName: '星🌟a' }), /5 MB/);
});
