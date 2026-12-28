import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, createInitialData, getToday, reconcile, setRestDay } from './engine';
import { appendMissingHabits } from './ageTemplates';
import {
  CORRUPT_STORAGE_KEY, LEGACY_KEY, RECOVERY_STORAGE_KEY, STORAGE_KEY, StorageConflict,
  loadData, readRecoveryBackup, readSnapshot, restoreData, saveData, storageStatus,
} from './storage';
import { migrate } from './migration';
import { MAX_BACKUP_BYTES, parseBackup, serializeBackup, validateData } from './validation';

function memoryStore(t: TestContext) {
  const records = new Map<string, string>();
  t.mock.method(AsyncStorage, 'getItem', async (key: string) => records.get(key) ?? null);
  t.mock.method(AsyncStorage, 'setItem', async (key: string, value: string) => { records.set(key, value); });
  t.mock.method(AsyncStorage, 'removeItem', async (key: string) => { records.delete(key); });
  return records;
}

for (const os of ['ios', 'android', 'web']) test(`${os} 分龄任务、请假和朗读设置可保存、读取和恢复`, async t => {
  const previous = process.env.EXPO_OS;
  process.env.EXPO_OS = os;
  t.after(() => { if (previous === undefined) delete process.env.EXPO_OS; else process.env.EXPO_OS = previous; });
  memoryStore(t);
  const today = getToday();
  const family = migrate(setRestDay(appendMissingHabits(createInitialData('小星'), 'upper_primary'), today, 'sick'));
  family.settings.speechEnabled = false;
  const saved = await saveData(family, null);
  assert.deepEqual(await loadData(), saved.data);
  const backup = parseBackup(serializeBackup(saved.data));
  const changed = await saveData(migrate(createInitialData('小满')), saved.raw);
  await restoreData(backup, changed.raw);
  const loaded = await loadData();
  assert.ok(loaded?.schemaVersion === 2);
  assert.deepEqual(loaded.children, family.children);
  assert.equal(loaded.settings.speechEnabled, false);
});

test('写入后报错且回滚失败时提示状态未知，后续可重新读取并保存', async t => {
  const records = memoryStore(t);
  t.mock.method(AsyncStorage, 'setItem', async (key: string, value: string) => {
    records.set(key, value);
    throw new Error('write error');
  }, { times: 1 });
  t.mock.method(AsyncStorage, 'removeItem', async () => {
    throw new Error('rollback error');
  }, { times: 1 });
  await assert.rejects(saveData(createInitialData('小星'), null), /无法确认本地状态.*write error rollback error/);
  const snapshot = await readSnapshot();
  assert.ok(snapshot.data);
  assert.equal((await saveData(snapshot.data, snapshot.raw)).data.revision, 2);
});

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
  t.mock.method(AsyncStorage, 'removeItem', async (key: string) => {
    assert.ok(locked);
    records.delete(key);
  });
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
  assert.equal(records.get(LEGACY_KEY), raw);
  assert.equal(records.has(RECOVERY_STORAGE_KEY), false);
  const replaced = await restoreData({ ...legacy, revision: 99 }, first.value.raw);
  assert.equal(replaced.data.revision, 2);
  assert.equal(records.has(LEGACY_KEY), false);
  assert.equal(records.has(`${LEGACY_KEY}/import`), false);
  assert.equal(records.get(RECOVERY_STORAGE_KEY), first.value.raw);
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
  t.mock.method(AsyncStorage, 'getItem', async (key: string) => key === STORAGE_KEY ? raw : null);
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
  t.mock.method(AsyncStorage, 'getItem', async (key: string) => key === STORAGE_KEY ? raw : null);
  const writes = t.mock.method(AsyncStorage, 'setItem', async () => undefined);
  assert.deepEqual(await loadData(), data);
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  await assert.rejects(saveData(data, raw), /仅可查看/);
  await assert.rejects(restoreData(createInitialData('其他'), raw), /仅可查看/);
  assert.equal(writes.mock.callCount(), 0);
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${tomorrow}T12:00:00`).getTime() });
  assert.equal((await saveData(data, raw)).data.revision, 1);
});

test('恢复依次跳过损坏的恢复、迁移副本；全部损坏和不存在分开报告', async t => {
  const records = memoryStore(t);
  assert.equal(await readRecoveryBackup(), null);
  const legacy = createInitialData('迁移');
  const imported = createInitialData('导入');
  records.set(RECOVERY_STORAGE_KEY, '{');
  records.set(LEGACY_KEY, JSON.stringify(legacy));
  records.set(`${LEGACY_KEY}/import`, JSON.stringify(imported));
  assert.deepEqual(await readRecoveryBackup(), legacy);
  records.set(LEGACY_KEY, '{}');
  assert.deepEqual(await readRecoveryBackup(), imported);
  records.set(`${LEGACY_KEY}/import`, '');
  await assert.rejects(readRecoveryBackup(), /损坏/);
});

test('首次读取失败后可独立恢复，失败不丢主记录、隔离数据和恢复源', async t => {
  const records = memoryStore(t);
  const backup = createInitialData('可恢复');
  records.set(STORAGE_KEY, '损坏');
  records.set(CORRUPT_STORAGE_KEY, '此前损坏');
  records.set(RECOVERY_STORAGE_KEY, '{}');
  records.set(LEGACY_KEY, JSON.stringify(backup));
  const original = new Map(records);
  const read = t.mock.method(AsyncStorage, 'getItem', async () => { throw new Error('读取中断'); });
  await assert.rejects(readSnapshot(), /读取中断/);
  read.mock.restore();
  const failed = t.mock.method(AsyncStorage, 'setItem', async (key: string, value: string) => {
    records.set(key, value);
    if (key === STORAGE_KEY && value !== '损坏') throw new Error('写入中断');
  });
  await assert.rejects(restoreData(backup), /写入中断/);
  assert.deepEqual(records, original);
  failed.mock.restore();
  const result = await restoreData(backup);
  assert.equal(result.data.children[0].childName, '可恢复');
  assert.equal(records.get(CORRUPT_STORAGE_KEY), '损坏');
  assert.deepEqual(await readRecoveryBackup(), backup);
  assert.equal(records.has(RECOVERY_STORAGE_KEY), false);
});

test('导入写入失败后保留已有的有效主记录与旧副本', async t => {
  const records = memoryStore(t);
  const current = migrate(createInitialData('现在'));
  records.set(STORAGE_KEY, JSON.stringify(current));
  records.set(RECOVERY_STORAGE_KEY, JSON.stringify(createInitialData('上一次')));
  const original = new Map(records);
  t.mock.method(AsyncStorage, 'setItem', async (key: string, value: string) => {
    if (key === STORAGE_KEY) throw new Error('空间不足');
    records.set(key, value);
  });
  await assert.rejects(restoreData(createInitialData('导入')), /空间不足/);
  assert.deepEqual(records, original);
});

test('超过 20 年的有效本地记录可查看和导出，不补算、不覆盖，仍验证结构和导入范围', async t => {
  const records = memoryStore(t);
  const old = createInitialData('档案', '1999-01-01');
  const raw = JSON.stringify(old);
  records.set(STORAGE_KEY, raw);
  assert.deepEqual(await loadData(), old);
  const family = migrate(old);
  const status = storageStatus(family, raw);
  assert.ok(status.readOnly);
  assert.match(status.capacityWarning!, /20 年/);
  const exported = serializeBackup(family);
  assert.deepEqual(JSON.parse(exported).data, family);
  assert.throws(() => parseBackup(exported), /20 年/);
  await assert.rejects(restoreData(createInitialData('替换'), raw), /20 年/);
  assert.deepEqual([...records], [[STORAGE_KEY, raw]]);
  records.set(STORAGE_KEY, JSON.stringify({ ...old, childName: 42 }));
  await assert.rejects(loadData(), /childName/);
});

test('Android 按 UTF-8 提前提醒，单行或事务总空间不足时写入前拒绝', async t => {
  const os = process.env.EXPO_OS;
  process.env.EXPO_OS = 'android';
  t.after(() => { if (os === undefined) delete process.env.EXPO_OS; else process.env.EXPO_OS = os; });
  const records = memoryStore(t);
  const data = createInitialData('容量');
  const warning = storageStatus(data, '星'.repeat(560_000));
  assert.equal(warning.readOnly, false);
  assert.match(warning.capacityWarning!, /导出/);
  const raw = JSON.stringify(data) + ' '.repeat(2 * 1024 * 1024);
  records.set(STORAGE_KEY, raw);
  assert.deepEqual(await loadData(), data);
  assert.equal(storageStatus(data, raw).readOnly, true);
  await assert.rejects(saveData(data, raw), /容量/);
  assert.deepEqual([...records], [[STORAGE_KEY, raw]]);
  const damaged = 'x'.repeat(2_020_000);
  records.set(STORAGE_KEY, damaged);
  records.set(RECOVERY_STORAGE_KEY, JSON.stringify(data) + ' '.repeat(2_020_000));
  const original = new Map(records);
  await assert.rejects(restoreData(data, damaged), /容量/);
  assert.deepEqual(records, original);
});

test('稀疏历史补全将超容量时，保留原记录并允许导出', async t => {
  const records = memoryStore(t);
  const data = createInitialData('稀疏', addDays(getToday(), -4000));
  data.tasks = Array.from({ length: 25 }, (_, i) => ({ ...data.tasks[0], id: `t${i}` }));
  const raw = JSON.stringify(data);
  records.set(STORAGE_KEY, raw);
  assert.deepEqual(await loadData(), data);
  assert.equal(storageStatus(data, raw).readOnly, true);
  assert.deepEqual(JSON.parse(serializeBackup(data)).data, data);
  await assert.rejects(restoreData(data, raw), /容量/);
  assert.deepEqual([...records], [[STORAGE_KEY, raw]]);
});

test('可选字段保留且不能绕过类型校验', () => {
  const data = { ...createInitialData('星星'), revision: 0, tourPending: true };
  assert.deepEqual(parseBackup(serializeBackup(data)), data);
  for (const revision of [-1, 0.5, '1', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validateData({ ...data, revision }), /revision/);
  }
  assert.throws(() => validateData({ ...data, tourPending: 1 }), /tourPending/);
});

test('紧凑 UTF-8 备份可在 5 MB 边界往返，超限后仍能读取导出但不可写入', async t => {
  const records = memoryStore(t);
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
  const oversized = migrate(data);
  oversized.children[0].rewards[0].note = '星'.repeat(100);
  const raw = JSON.stringify(oversized);
  assert.ok(Buffer.byteLength(raw) > MAX_BACKUP_BYTES);
  records.set(STORAGE_KEY, raw);
  const loaded = await loadData();
  assert.ok(loaded);
  assert.ok(Buffer.byteLength(serializeBackup(loaded)) > MAX_BACKUP_BYTES);
  assert.equal(storageStatus(loaded, raw).readOnly, true);
  await assert.rejects(restoreData(createInitialData('替换'), raw), /容量/);
  assert.equal(records.get(STORAGE_KEY), raw);
});
