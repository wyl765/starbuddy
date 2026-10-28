import { Platform } from 'react-native';
import type { AppData } from './types';
import { MAX_BACKUP_BYTES, parseBackup, serializeBackup } from './validation';

export const BACKUP_PRIVACY_WARNING =
  '备份文件未加密，包含孩子的姓名、习惯记录和家长 PIN 的哈希。请仅保存在可信设备，不要公开分享。';

const PIN_SALT = 'little-stars:parent-pin:v1:';

function message(error: unknown): string {
  return error instanceof Error ? error.message : '设备无法完成文件操作';
}

function checkFileSize(size: number): void {
  if (!Number.isFinite(size) || size < 0 || size > MAX_BACKUP_BYTES) {
    throw new Error('备份文件大小无效或超过 5 MB，请选择较小的有效备份。');
  }
}

export async function hashPin(pin: string): Promise<string> {
  if (typeof pin !== 'string' || !/^[0-9]{4,6}$/.test(pin)) {
    throw new Error('家长 PIN 必须是 4 至 6 位数字。');
  }
  try {
    const crypto = await import('expo-crypto');
    return await crypto.digestStringAsync(crypto.CryptoDigestAlgorithm.SHA256, PIN_SALT + pin, {
      encoding: crypto.CryptoEncoding.HEX,
    });
  } catch (error) {
    throw new Error(`无法设置家长 PIN，请重试。${message(error)}`);
  }
}

export async function exportBackup(data: AppData): Promise<'shared' | 'downloaded'> {
  const text = serializeBackup(data);
  const filename = `little-stars-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  try {
    if (Platform.OS === 'web') {
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.hidden = true;
      try {
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        // The browser may not start consuming the Blob until the next event loop turn.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      return 'downloaded';
    }
    const sharing = await import('expo-sharing');
    if (!(await sharing.isAvailableAsync())) {
      throw new Error('此设备暂不支持分享备份，请在支持文件分享的设备上重试。');
    }
    const { File, Paths } = await import('expo-file-system');
    const file = new File(Paths.cache, filename);
    try {
      file.write(text);
      await sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        UTI: 'public.json',
        dialogTitle: '保存小星星备份',
      });
    } finally {
      if (file.exists) {
        try {
          file.delete();
        } catch {
          // A temporary cache file is preferable to reporting a completed share as failed.
        }
      }
    }
    return 'shared';
  } catch (error) {
    throw new Error(`导出备份失败。${message(error)}`);
  }
}

function pickWebBackup(): Promise<AppData | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.hidden = true;
    let settled = false;
    let reading = false;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (focusTimer !== undefined) clearTimeout(focusTimer);
      window.removeEventListener('focus', onFocus);
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      input.remove();
    };
    const finish = (data: AppData | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(data);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onCancel = () => finish(null);
    const onChange = () => {
      const file = input.files?.item(0);
      if (!file) {
        finish(null);
        return;
      }
      reading = true;
      void (async () => {
        try {
          checkFileSize(file.size);
          finish(parseBackup(await file.text()));
        } catch (error) {
          fail(error);
        }
      })();
    };
    const onFocus = () => {
      if (focusTimer !== undefined) clearTimeout(focusTimer);
      // Older browsers lack the input "cancel" event. Let their change event arrive first.
      focusTimer = setTimeout(() => {
        if (!reading && !input.files?.length) finish(null);
      }, 1000);
    };
    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel);
    window.addEventListener('focus', onFocus);
    try {
      document.body.appendChild(input);
      input.click();
    } catch (error) {
      fail(error);
    }
  });
}

/** Import only; the caller must obtain confirmation before replacing local data. */
export async function pickBackup(): Promise<AppData | null> {
  try {
    if (Platform.OS === 'web') return await pickWebBackup();
    const picker = await import('expo-document-picker');
    const result = await picker.getDocumentAsync({
      type: 'application/json',
      multiple: false,
      copyToCacheDirectory: true,
    });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) throw new Error('未能读取所选文件，请重新选择。');
    if (asset.size !== undefined) checkFileSize(asset.size);
    const { File, Paths } = await import('expo-file-system');
    const file = new File(asset.uri);
    try {
      checkFileSize(file.size);
      return parseBackup(await file.text());
    } finally {
      if (file.uri.startsWith(Paths.cache.uri) && file.exists) {
        try {
          file.delete();
        } catch {
          // Import remains read-only with respect to the app's saved habit data.
        }
      }
    }
  } catch (error) {
    throw new Error(`导入备份失败，当前记录未更改。${message(error)}`);
  }
}
