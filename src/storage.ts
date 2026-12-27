import { t } from './i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppData, StoredData } from './types';
import { envelopeBytes, validateFamily, validateStored } from './validation';
import { childData, familyFuture, migrate, reconcileFamily } from './migration';
import { getToday, hasFutureRecords, missingDayBytes } from './engine';
import { byteLength, historyCutoff, MAX_BACKUP_BYTES, MAX_HISTORY_DAYS } from './storageLimits';

export const STORAGE_KEY = '@little-stars/data/v1';
export const LEGACY_KEY = '@little-stars/pre-migration/v1';
export const RECOVERY_STORAGE_KEY = '@little-stars/recovery/v1';
export const CORRUPT_STORAGE_KEY = '@little-stars/corrupt/v1';
const IMPORT_KEY = `${LEGACY_KEY}/import`;
const backupKeys = [RECOVERY_STORAGE_KEY, LEGACY_KEY, IMPORT_KEY];
// Leave room for SQLite pages and preferences; Android also reads a row through CursorWindow.
const ANDROID_BUDGET = 6 * 1024 * 1024 - 256 * 1024;
const ANDROID_ROW = 2 * 1024 * 1024 - 64 * 1024;
const capacityError = () => t('本机记录容量已达安全上限，当前仅可查看和导出。请立即导出完整备份。', 'Storage limit reached. You can only view and export records. Export a full backup now.');

export function storageStatus(data: StoredData, raw: string | null, today = getToday()) {
  const children = data.schemaVersion === 1 ? [data] : data.children;
  if (children.some(child => child.startedOn < historyCutoff(today) || Object.keys(child.days).length > MAX_HISTORY_DAYS)) {
    return { readOnly: true, capacityWarning: t('记录跨度超过 20 年，当前仅可查看和导出。请导出完整备份。', 'These records span more than 20 years. You can only view and export them. Export a full backup.') };
  }
  const future = data.schemaVersion === 1 ? hasFutureRecords(data, today) : familyFuture(data, today);
  const limit = process.env.EXPO_OS === 'android' ? ANDROID_ROW : MAX_BACKUP_BYTES - envelopeBytes;
  let bytes = byteLength(JSON.stringify({ ...data, revision: Number.MAX_SAFE_INTEGER }));
  if (!future && bytes <= limit) {
    if (data.schemaVersion === 1) bytes += missingDayBytes(data, today, limit - bytes);
    else for (const child of data.children) {
      if (bytes > limit) break;
      bytes += missingDayBytes(childData(data, child.id), today, limit - bytes);
    }
  }
  bytes = Math.max(bytes, raw === null ? 0 : byteLength(raw));
  if (bytes > limit) return { readOnly: true, capacityWarning: capacityError() };
  return { readOnly: future, capacityWarning: !future && bytes >= limit * 0.8 ? t('本机记录接近容量上限，请尽快导出完整备份。', 'Storage is nearly full. Export a full backup soon.') : null };
}

let saveQueue: Promise<void> = Promise.resolve();

function message(error: unknown): string {
  return error instanceof Error ? error.message : t('设备存储不可用', 'Device storage is unavailable.');
}

function decode(text: string, label: string): StoredData {
  try {
    const parsed: unknown = JSON.parse(text);
    return validateStored(parsed, 'archive');
  } catch (error) {
    throw new Error(t(`${label}已损坏，原始数据未被覆盖。请重试或确认恢复备份。${message(error)}`, `${label} appears damaged. Nothing was overwritten. Try again or restore a backup. ${message(error)}`));
  }
}

export async function readSnapshot() {
  await saveQueue;
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error(t(`读取本地数据失败，请检查设备存储后重试。${message(error)}`, `Couldn’t read your records. Check device storage and try again. ${message(error)}`));
  }
  try {
    return { raw, data: raw === null ? null : decode(raw, t('本地数据', 'Local data')), error: '' };
  } catch (error) {
    return { raw, data: null, error: message(error) };
  }
}

export async function loadData(): Promise<StoredData | null> {
  const snapshot = await readSnapshot();
  if (snapshot.error) throw new Error(snapshot.error);
  return snapshot.data;
}

async function findBackup() {
  let failure: Error | undefined;
  for (const key of backupKeys) {
    let text: string | null;
    try {
      text = await AsyncStorage.getItem(key);
    } catch (error) {
      failure = new Error(t(`读取恢复备份失败，请稍后重试。${message(error)}`, `Couldn’t read the recovery copy. Try again later. ${message(error)}`));
      continue;
    }
    if (text === null) continue;
    try {
      return { key, text, data: decode(text, t('恢复备份', 'Recovery copy')) };
    } catch (error) {
      failure = new Error(message(error));
    }
  }
  return { key: null, text: null, data: null, failure };
}

export async function readRecoveryBackup(): Promise<StoredData | null> {
  await saveQueue;
  const backup = await findBackup();
  if (backup.failure) throw backup.failure;
  return backup.data;
}

export class StorageConflict extends Error {
  constructor() {
    super(t('其他标签页已更新记录，本次操作未保存。请查看最新记录后重试。', 'Another tab updated your records. Review the changes and try again. Your last change wasn’t saved.'));
  }
}

export function assertWritable(data: StoredData | null, raw: string | null = null) {
  if (!data) return;
  const status = storageStatus(data, raw);
  if (status.readOnly) throw new Error(status.capacityWarning ?? t('设备日期早于已有记录，当前仅可查看和导出。请校正系统日期后重试。', 'Some records are dated in the future. Correct your device date to resume editing.'));
}

async function persist(data: StoredData, expected: string | null | undefined, recovery: boolean, imported?: AppData) {
  const family = validateFamily(migrate(data));
  assertWritable(family);
  const next = recovery ? reconcileFamily(family) : family;
  const write = async () => {
    let previous: string | null = null;
    let validPrevious: StoredData | null = null;
    const undo = new Map<string, string | null>();
    const changeShadow = async (key: string, value: string | null) => {
      const original = await AsyncStorage.getItem(key);
      if (value === original) return;
      undo.set(key, original);
      if (value === null) await AsyncStorage.removeItem(key);
      else await AsyncStorage.setItem(key, value);
    };
    let serialized: string | undefined;
    try {
      previous = await AsyncStorage.getItem(STORAGE_KEY);
      if (expected !== undefined && previous !== expected) throw new StorageConflict();
      if (previous !== null) {
        try {
          validPrevious = decode(previous, t('本地数据', 'Local data'));
        } catch (error) {
          if (!recovery) throw error;
        }
      }
      assertWritable(validPrevious, previous);
      next.revision = (validPrevious?.revision ?? 0) + 1;
      if (!Number.isSafeInteger(next.revision)) throw new Error(t('记录版本已达上限，请先导出备份。', 'Revision limit reached. Export a backup first.'));
      const raw = JSON.stringify(next);
      const existing = validPrevious ? null : await findBackup();
      const key = validPrevious ? (validPrevious.schemaVersion === 1 ? LEGACY_KEY : RECOVERY_STORAGE_KEY)
        : existing?.key ?? (imported ? IMPORT_KEY : null);
      const shadow = validPrevious ? previous : existing?.text ?? (imported ? JSON.stringify(validateStored(imported)) : null);
      const corrupt = validPrevious ? null : previous;
      if (process.env.EXPO_OS === 'android') {
        const sizes = [raw, shadow, corrupt].map(value => byteLength(value ?? ''));
        if (Math.max(...sizes) > ANDROID_ROW || Math.max(sizes[0], byteLength(previous ?? '')) + sizes[1] + sizes[2] > ANDROID_BUDGET) {
          throw new Error(capacityError());
        }
      }
      // Reclaim obsolete copies before allocating a new one; the primary is still untouched.
      for (const other of backupKeys) {
        if (other !== key) await changeShadow(other, null);
      }
      if (validPrevious) await changeShadow(CORRUPT_STORAGE_KEY, null);
      if (key) await changeShadow(key, shadow);
      if (corrupt !== null) await changeShadow(CORRUPT_STORAGE_KEY, corrupt);
      if (await AsyncStorage.getItem(STORAGE_KEY) !== previous) throw new StorageConflict();
      serialized = raw;
      await AsyncStorage.setItem(STORAGE_KEY, serialized);
      return { raw: serialized, data: next };
    } catch (error) {
      try {
        // Some adapters report failure after writing. Restore the primary before its shadows.
        if (serialized !== undefined && await AsyncStorage.getItem(STORAGE_KEY) === serialized) {
          if (previous === null) await AsyncStorage.removeItem(STORAGE_KEY);
          else await AsyncStorage.setItem(STORAGE_KEY, previous);
        }
        for (const [key, original] of Array.from(undo).reverse()) {
          if (await AsyncStorage.getItem(key) === original) continue;
          if (original === null) await AsyncStorage.removeItem(key);
          else await AsyncStorage.setItem(key, original);
        }
      } catch (rollback) {
        throw new Error(t(`保存失败，无法确认本地状态，请勿关闭页面；请重试或使用恢复备份。${message(error)} ${message(rollback)}`, `Save failed. Keep this page open. Try again or restore a backup. ${message(error)} ${message(rollback)}`));
      }
      if (error instanceof StorageConflict) throw error;
      throw new Error(t(`保存失败，已有数据已保留，请检查设备空间后重试。${message(error)}`, `Save failed. Your records are safe. Check available space and try again. ${message(error)}`));
    }
  };
  const operation = saveQueue.then(() =>
    typeof window !== 'undefined' && window.navigator?.locks
      ? window.navigator.locks.request(STORAGE_KEY, write)
      : write(),
  );
  saveQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export function saveData(data: StoredData, expected: string | null) {
  return persist(data, expected, false);
}

/** Call only after the user confirms an import or recovery replacement. */
export function restoreData(data: StoredData, expected?: string | null, imported?: AppData) {
  return persist(data, expected, true, imported ?? (data.schemaVersion === 1 ? data : undefined));
}
