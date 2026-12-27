import type { DayRecord, DayTask } from './types';

export function timerTarget(day: DayRecord, selected: DayTask | null) {
  if (!selected || day.restReason || day.completedIds.includes(selected.id) || day.excusedIds.includes(selected.id)) return;
  // TodayScreen is keyed by child, day and sync epoch; saves may clone its tasks.
  return day.tasks.find(task => task.id === selected.id && task.minutes > 0 && task.minutes === selected.minutes);
}

export function countdown(remainingMs: number, endAt: number | null = null) {
  return { remainingMs, endAt };
}

export function advance(timer: ReturnType<typeof countdown>, now: number, action: 'start' | 'pause' | 'tick') {
  const remaining = timer.endAt === null ? timer.remainingMs : Math.max(0, timer.endAt - now);
  if (!remaining || action === 'pause') return countdown(remaining);
  return countdown(remaining, action === 'start' ? now + remaining : timer.endAt);
}

export function clockText(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}
