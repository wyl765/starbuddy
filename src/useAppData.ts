import { setLanguage, t } from './i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getToday } from './engine';
import { childData, migrate, reconcileFamily, updateActive } from './migration';
import { sound } from './chime';
import { assertWritable, readSnapshot, restoreData, saveData, STORAGE_KEY, storageStatus, StorageConflict } from './storage';
import type { AppData, FamilyData, StoredData } from './types';

type Snapshot = { raw: string | null; data: FamilyData | null };

export function useAppData() {
  const [loaded, setLoaded] = useState<Snapshot | null>(null);
  const family = loaded?.data ?? null;
  const data = useMemo(() => family && childData(family), [family]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncEpoch, setSyncEpoch] = useState(0);
  const [today, setToday] = useState(getToday);
  const epoch = useRef(0);
  const current = useRef<Snapshot | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const enqueue = useCallback((work: () => Promise<void>) => {
    const operation = queue.current.then(work);
    queue.current = operation.catch(() => undefined);
    return operation;
  }, []);

  const publish = useCallback((snapshot: Snapshot, error = '') => {
    setLanguage(snapshot.data?.settings.language);
    current.current = snapshot;
    if (snapshot.data && sound.isMuted() !== snapshot.data.settings.muted) void sound.mute(snapshot.data.settings.muted);
    setLoaded(snapshot);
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
    await sound.ready;
    const value = snapshot.data && migrate(snapshot.data, sound.isMuted());
    if (!value || storageStatus(value, snapshot.raw).readOnly) {
      publish({ ...snapshot, data: value }, snapshot.error);
      return;
    }
    const next = reconcileFamily(value);
    if (conflict) {
      publish({ ...snapshot, data: next }, new StorageConflict().message);
    } else publish(next === snapshot.data ? { ...snapshot, data: next } : await saveData(next, snapshot.raw));
  }, [publish]);

  const write = useCallback((transaction: () => Promise<Snapshot>) => {
    pending.current += 1;
    setSaving(true);
    const operation = enqueue(async () => {
      if (epoch.current !== syncEpoch) throw new StorageConflict();
      setToday(getToday());
      try {
        publish(await transaction());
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

  const activeId = family?.activeChildId;
  const updateFamily = useCallback((mutate: (data: FamilyData) => FamilyData) => write(() => {
    const snapshot = current.current;
    if (!snapshot?.data) throw new Error(t('记录尚未加载，请稍后重试。', 'Records are still loading. Try again shortly.'));
    if (snapshot.data.activeChildId !== activeId) throw new StorageConflict();
    assertWritable(snapshot.data, snapshot.raw);
    return saveData(mutate(reconcileFamily(snapshot.data)), snapshot.raw);
  }), [write, activeId]);

  const commit = useCallback((mutate: (data: AppData) => AppData) =>
    updateFamily(value => updateActive(value, mutate)), [updateFamily]);

  const replace = useCallback((next: StoredData) => {
    return write(() => restoreData(migrate(next, sound.isMuted()), loaded?.raw,
      next.schemaVersion === 1 ? next : undefined));
  }, [write, loaded]);

  const refreshData = useCallback((reason: 'load' | 'storage') => enqueue(async () => {
    try { await read(reason); }
    catch (e) {
      if (!(e instanceof StorageConflict)) throw e;
      await read('conflict');
    }
  }).catch((e: unknown) => {
    setError(e instanceof Error ? e.message : t('无法读取本地记录，请检查设备存储空间。', 'Couldn’t read your records. Check device storage.'));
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
      if (value) setLanguage(value.settings.language);
      if (value && value.children.some(c => !c.days[date]) && !storageStatus(value, current.current?.raw ?? null, date).readOnly) {
        void commit((value) => value).catch((e: unknown) => setError(e instanceof Error ? e.message : t('跨日保存失败，请重试。', 'Couldn’t save the new day. Try again.')));
      }
    };
    const timer = setInterval(refresh, 30_000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    if (typeof window !== 'undefined') window.addEventListener?.('languagechange', refresh);
    return () => {
      clearInterval(timer);
      listener.remove();
      if (typeof window !== 'undefined') window.removeEventListener?.('languagechange', refresh);
    };
  }, [commit]);
  const status = useMemo(() => loaded?.data ? storageStatus(loaded.data, loaded.raw, today)
    : { readOnly: false, capacityWarning: null }, [loaded, today]);
  return { data, family, updateFamily, loading, saving, error, load, commit, replace, ...status, syncEpoch, clearError: () => setError('') };
}
