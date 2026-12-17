import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getToday, reconcile } from './engine';
import { loadData, restoreData, saveData } from './storage';
import type { AppData } from './types';

export function useAppData() {
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const current = useRef<AppData | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const commit = useCallback((mutate: (data: AppData) => AppData) => {
    pending.current += 1;
    setSaving(true);
    const operation = queue.current.then(async () => {
      if (!current.current) throw new Error('记录尚未加载，请稍后重试。');
      const next = mutate(reconcile(current.current));
      await saveData(next);
      current.current = next;
      setData(next);
    });
    queue.current = operation.then(() => undefined, () => undefined);
    return operation.finally(() => {
      pending.current -= 1;
      if (!pending.current) setSaving(false);
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const stored = await loadData();
      const next = stored ? reconcile(stored) : null;
      if (next && JSON.stringify(stored) !== JSON.stringify(next)) await saveData(next);
      current.current = next; setData(next);
    } catch (e) { setError(e instanceof Error ? e.message : '无法读取本地记录，请检查设备存储空间。'); }
    finally { setLoading(false); }
  }, []);

  const replace = useCallback((next: AppData) => {
    pending.current += 1;
    setSaving(true);
    const operation = queue.current.then(async () => {
      const resolved = reconcile(next);
      await restoreData(resolved);
      current.current = resolved; setData(resolved); setError('');
    });
    queue.current = operation.then(() => undefined, () => undefined);
    return operation.finally(() => {
      pending.current -= 1;
      if (!pending.current) setSaving(false);
    });
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void load(); });
    return () => { active = false; };
  }, [load]);
  useEffect(() => {
    const refresh = () => {
      if (current.current && !current.current.days[getToday()]) {
        void commit((value) => value).catch((e: unknown) => setError(e instanceof Error ? e.message : '跨日保存失败，请重试。'));
      }
    };
    const timer = setInterval(refresh, 30_000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [commit]);
  return { data, loading, saving, error, load, commit, replace, clearError: () => setError('') };
}
