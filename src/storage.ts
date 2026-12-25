import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppData } from './types';
import { checkSize, validateData } from './validation';
import { hasFutureRecords } from './engine';

export const STORAGE_KEY = '@little-stars/data/v1';
export const RECOVERY_STORAGE_KEY = '@little-stars/recovery/v1';
export const CORRUPT_STORAGE_KEY = '@little-stars/corrupt/v1';

let saveQueue: Promise<void> = Promise.resolve();

function message(error: unknown): string {
  return error instanceof Error ? error.message : '设备存储不可用';
}

function decode(text: string, label: string): AppData {
  try {
    checkSize(text);
    const parsed: unknown = JSON.parse(text);
    return validateData(parsed);
  } catch (error) {
    throw new Error(`${label}已损坏，原始数据未被覆盖。请重试或确认恢复备份。${message(error)}`);
  }
}

export async function readSnapshot() {
  await saveQueue;
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error(`读取本地数据失败，请检查设备存储后重试。${message(error)}`);
  }
  try {
    return { raw, data: raw === null ? null : decode(raw, '本地数据'), error: '' };
  } catch (error) {
    return { raw, data: null, error: message(error) };
  }
}

export async function loadData(): Promise<AppData | null> {
  const snapshot = await readSnapshot();
  if (snapshot.error) throw new Error(snapshot.error);
  return snapshot.data;
}

export async function readRecoveryBackup(): Promise<AppData | null> {
  await saveQueue;
  let text: string | null;
  try {
    text = await AsyncStorage.getItem(RECOVERY_STORAGE_KEY);
  } catch (error) {
    throw new Error(`读取恢复备份失败，请稍后重试。${message(error)}`);
  }
  return text === null ? null : decode(text, '恢复备份');
}

export class StorageConflict extends Error {
  constructor() {
    super('其他标签页已更新记录，本次操作未保存。请查看最新记录后重试。');
  }
}

export function assertWritable(data: AppData | null) {
  if (data && hasFutureRecords(data)) throw new Error('设备日期早于已有记录，当前仅可查看和导出。请校正系统日期后重试。');
}

async function persist(data: AppData, expected: string | null, recovery: boolean) {
  const next = validateData(data);
  const write = async () => {
    let previous: string | null;
    let validPrevious: AppData | null = null;
    try {
      previous = await AsyncStorage.getItem(STORAGE_KEY);
      if (previous !== expected) throw new StorageConflict();
      if (previous !== null) {
        try {
          validPrevious = decode(previous, '本地数据');
        } catch (error) {
          if (!recovery) throw error;
        }
      }
      assertWritable(validPrevious);
      assertWritable(next);
      next.revision = (validPrevious?.revision ?? 0) + 1;
      if (!Number.isSafeInteger(next.revision)) throw new Error('记录版本已达上限，请先导出备份。');
      if (previous !== null) {
        await AsyncStorage.setItem(validPrevious ? RECOVERY_STORAGE_KEY : CORRUPT_STORAGE_KEY, previous);
      }
      if (await AsyncStorage.getItem(STORAGE_KEY) !== expected) throw new StorageConflict();
    } catch (error) {
      if (error instanceof StorageConflict) throw error;
      throw new Error(`保存失败，未替换已有数据。${message(error)}`);
    }
    const serialized = JSON.stringify(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, serialized);
    } catch (error) {
      // Some adapters can report failure after a write. Attempt to restore the prior value.
      try {
        if (await AsyncStorage.getItem(STORAGE_KEY) === serialized) {
          if (previous === null) await AsyncStorage.removeItem(STORAGE_KEY);
          else await AsyncStorage.setItem(STORAGE_KEY, previous);
        }
      } catch {
        throw new Error(`保存失败，无法确认本地状态，请勿关闭页面；请重试或使用恢复备份。${message(error)}`);
      }
      throw new Error(`保存失败，已有数据已保留，请检查设备空间后重试。${message(error)}`);
    }
    return { raw: serialized, data: next };
  };
  const operation = saveQueue.then(() =>
    typeof window !== 'undefined' && window.navigator?.locks
      ? window.navigator.locks.request(STORAGE_KEY, write)
      : write(),
  );
  saveQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export function saveData(data: AppData, expected: string | null) {
  return persist(data, expected, false);
}

/** Call only after the user confirms an import or recovery replacement. */
export function restoreData(data: AppData, expected: string | null) {
  return persist(data, expected, true);
}
