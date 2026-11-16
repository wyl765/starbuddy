import { getToday, summarizeDay } from './engine';
import type { AppData } from './types';

export interface CompletionFeedback {
  id: number;
  date: string;
  taskId: string;
  daily: boolean;
}

export function taskCompletion(before: AppData, after: AppData, date: string, taskId: string, today = getToday()): Omit<CompletionFeedback, 'id'> | null {
  const previous = before.days[date];
  const next = after.days[date];
  if (date !== today || !previous || !next || previous.completedIds.includes(taskId) || !next.completedIds.includes(taskId)) return null;
  return {
    date,
    taskId,
    daily: !previous.celebratedDaily && !summarizeDay(previous, today).baseStars && !!summarizeDay(next, today).baseStars,
  };
}
