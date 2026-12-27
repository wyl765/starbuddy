import type { Sound } from './soundBank';

const notes = ['combo1','combo2','combo3','combo4','combo5','combo6','combo7','combo8'] as const;
export function combo(count: number) {
  return notes[Math.min(notes.length, Math.max(1, count)) - 1];
}
export function greeting(count: number) {
  return (['chirp', 'purr', 'cheer'] as const)[count % 3];
}

export function soundControl(storage: {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}, player: { play(sound: Sound): Promise<void>; stop(): void; unlock?(): Promise<unknown> }, web = false) {
  const key = '@little-stars/muted';
  let muted = false;
  let changed = false;
  let attempt = 0;
  let error = '';
  const listeners = new Set<() => void>();
  const update = (message = '') => {
    error = message;
    listeners.forEach(fn => fn());
  };
  const ready = storage.getItem(key).then(value => {
    if (changed) return;
    muted = value === 'yes';
    if (muted) player.stop();
    update();
  }, () => update('声音设置未能读取'));
  let pending = ready;
  return {
    ready,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    isMuted: () => muted,
    error: () => error,
    unlock(enabling = false) {
      if (!muted || enabling) void player.unlock?.().catch(() => update('请点试听重新启用音效'));
    },
    mute(value: boolean) {
      changed = true;
      attempt++;
      muted = value;
      if (value) player.stop();
      update();
      pending = pending.then(() => storage.setItem(key, value ? 'yes' : 'no'))
        .catch(() => update('声音设置未能保存'));
      return pending;
    },
    play(sound: Sound) {
      if (muted) return;
      const id = ++attempt;
      return player.play(sound).then(() => {
        if (id === attempt && error.startsWith('播放')) update();
      }, reason => {
        if (id === attempt) update(!web ? '播放失败，请检查设备媒体音量和音频输出，再点试听。' : reason?.name === 'NotAllowedError'
          ? '播放被浏览器阻止，请允许此网站播放声音后再点试听。'
          : '播放失败，请检查媒体音量和网站声音权限，再点试听。');
      });
    },
  };
}
