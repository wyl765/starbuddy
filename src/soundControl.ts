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
}, player: { play(sound: Sound): Promise<void>; stop(): void; unlock?(): Promise<unknown> }) {
  const key = '@little-stars/muted';
  let muted = true;
  let error = '';
  const listeners = new Set<() => void>();
  const update = (message = '') => {
    error = message;
    listeners.forEach(fn => fn());
  };
  const ready = storage.getItem(key).then(value => {
    muted = value === 'yes';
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
      muted = value;
      if (value) player.stop();
      update();
      pending = pending.then(() => storage.setItem(key, value ? 'yes' : 'no'))
        .catch(() => update('声音设置未能保存'));
      return pending;
    },
    play(sound: Sound) {
      if (!muted) return player.play(sound).catch(() => update('暂时无法播放音效'));
    },
  };
}
