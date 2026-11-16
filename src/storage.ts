import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppData } from './types';
import { MAX_BACKUP_BYTES, validateData } from './validation';

export const STORAGE_KEY = '@little-stars/data/v1';
export const RECOVERY_STORAGE_KEY = '@little-stars/recovery/v1';
export const CORRUPT_STORAGE_KEY = '@little-stars/corrupt/v1';

let saveQueue: Promise<void> = Promise.resolve();

function message(error: unknown): string {
  return error instanceof Error ? error.message : '设备存储不可用';
}

function decode(text: string, label: string): AppData {
  try {
    if (text.length > MAX_BACKUP_BYTES) throw new Error('数据超过 5 MB');
    const parsed: unknown = JSON.parse(text);
    return validateData(parsed);
  } catch (error) {
    throw new Error(`${label}已损坏，原始数据未被覆盖。请重试或确认恢复备份。${message(error)}`);
  }
}

export async function loadData(): Promise<AppData | null> {
  await saveQueue;
  let text: string | null;
  try {
    text = await AsyncStorage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error(`读取本地数据失败，请检查设备存储后重试。${message(error)}`);
  }
  return text === null ? null : decode(text, '本地数据');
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

/** The caller must confirm imported or recovered data before saving a replacement. */
export async function saveData(data: AppData): Promise<void> {
  // Capture now: edits made while an earlier save is pending cannot change this save.
  const serialized = JSON.stringify(validateData(data));
  const operation = saveQueue.then(async () => {
    let previous: string | null;
    try {
      previous = await AsyncStorage.getItem(STORAGE_KEY);
      if (previous !== null) {
        let validPrevious: AppData | null = null;
        try {
          validPrevious = decode(previous, '本地数据');
        } catch {
          // A confirmed recovery preserves the corrupt source and last valid recovery separately.
          await AsyncStorage.setItem(CORRUPT_STORAGE_KEY, previous);
        }
        if (validPrevious !== null) {
          await AsyncStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(validPrevious));
        }
      }
    } catch (error) {
      throw new Error(`保存失败，未替换已有数据。${message(error)}`);
    }
    try {
      await AsyncStorage.setItem(STORAGE_KEY, serialized);
    } catch (error) {
      // Some adapters can report failure after a write. Attempt to restore the prior value.
      try {
        if (previous === null) {
          await AsyncStorage.removeItem(STORAGE_KEY);
        } else {
          await AsyncStorage.setItem(STORAGE_KEY, previous);
        }
      } catch {
        throw new Error(`保存失败，无法确认本地状态，请勿关闭页面；请重试或使用恢复备份。${message(error)}`);
      }
      throw new Error(`保存失败，已有数据已保留，请检查设备空间后重试。${message(error)}`);
    }
  });
  saveQueue = operation.catch(() => undefined);
  return operation;
}

/** Call only after the user confirms an import or recovery replacement. */
export async function restoreData(data: AppData): Promise<void> {
  return saveData(data);
}
