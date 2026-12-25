import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getToday, hasFutureRecords, reconcile } from './engine';
import { assertWritable, readSnapshot, restoreData, saveData, STORAGE_KEY, StorageConflict } from './storage';
import type { AppData } from './types';

export function useAppData() {
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncEpoch, setSyncEpoch] = useState(0);
  const [today, setToday] = useState(getToday);
  const epoch = useRef(0);
  const current = useRef<{ raw: string | null; data: AppData | null } | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const enqueue = useCallback((work: () => Promise<void>) => {
    const operation = queue.current.then(work);
    queue.current = operation.catch(() => undefined);
    return operation;
  }, []);

  const publish = useCallback((snapshot: { raw: string | null; data: AppData | null }, error = '') => {
    current.current = snapshot;
    setData(snapshot.data);
    setToday(getToday());
    setError(error);
  }, []);

  const read = useCallback(async (reason: 'load' | 'storage' | 'conflict') => {
    const snapshot = await readSnapshot();
    // A delayed storage event must not dismiss the conflict notice we just published.
    if (reason === 'storage' && current.current?.raw === snapshot.raw) return;
    const conflict = reason === 'conflict';
    if (current.current && (conflict || current.current.raw !== snapshot.raw)) {
      setSyncEpoch(++epoch.current);
    }
    if (!snapshot.data || hasFutureRecords(snapshot.data)) {
      publish(snapshot, snapshot.error);
      return;
    }
    const next = reconcile(snapshot.data);
    if (conflict) {
      publish({ ...snapshot, data: next }, new StorageConflict().message);
    } else {
      publish(next === snapshot.data ? snapshot : await saveData(next, snapshot.raw));
    }
  }, [publish]);

  const write = useCallback((change: (value: AppData | null) => AppData, replace: boolean) => {
    pending.current += 1;
    setSaving(true);
    const operation = enqueue(async () => {
      const snapshot = current.current;
      if (!snapshot) throw new Error('记录尚未加载，请稍后重试。');
      if (epoch.current !== syncEpoch) throw new StorageConflict();
      setToday(getToday());
      assertWritable(snapshot.data);
      const next = change(snapshot.data);
      try {
        publish(await (replace ? restoreData : saveData)(next, snapshot.raw));
      } catch (e) {
        if (e instanceof StorageConflict) await read('conflict');
        throw e;
      }
    });
    return operation.finally(() => {
      pending.current -= 1;
      if (!pending.current) setSaving(false);
    });
  }, [enqueue, publish, read, syncEpoch]);

  const commit = useCallback((mutate: (data: AppData) => AppData) => write((value) => {
    if (!value) throw new Error('记录尚未加载，请稍后重试。');
    return mutate(reconcile(value));
  }, false), [write]);

  const replace = useCallback((next: AppData) => {
    return write(() => { assertWritable(next); return reconcile(next); }, true);
  }, [write]);

  const refreshData = useCallback((reason: 'load' | 'storage') => enqueue(async () => {
    try { await read(reason); }
    catch (e) {
      if (!(e instanceof StorageConflict)) throw e;
      await read('conflict');
    }
  }).catch((e: unknown) => {
    setError(e instanceof Error ? e.message : '无法读取本地记录，请检查设备存储空间。');
  }), [enqueue, read]);

  const load = useCallback(async () => {
    setLoading(true);
    try { await refreshData('load'); }
    finally { setLoading(false); }
  }, [refreshData]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) void refreshData('storage');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshData]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void load(); });
    return () => { active = false; };
  }, [load]);
  useEffect(() => {
    const refresh = () => {
      const date = getToday();
      setToday(date);
      const value = current.current?.data;
      if (value && !hasFutureRecords(value, date) && !value.days[date]) {
        void commit((value) => value).catch((e: unknown) => setError(e instanceof Error ? e.message : '跨日保存失败，请重试。'));
      }
    };
    const timer = setInterval(refresh, 30_000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [commit]);
  const readOnly = data !== null && hasFutureRecords(data, today);
  return { data, loading, saving, error, load, commit, replace, readOnly, syncEpoch, clearError: () => setError('') };
}
