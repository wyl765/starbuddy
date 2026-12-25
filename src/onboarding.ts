import { createInitialData, reconcile } from './engine';
import type { AppData, DayTask, Experience, Reward } from './types';

export const habits: DayTask[] = [
  { id: 'reading', title: '每日阅读', minutes: 15, icon: 'book', note: '读一段喜欢的故事', required: true },
  { id: 'bag', title: '收拾书包', minutes: 0, icon: 'chores', note: '检查明天要带的东西', required: true },
  { id: 'piano', title: '练琴', minutes: 20, icon: 'piano', note: '练一段喜欢的旋律', required: true },
  { id: 'homework', title: '按时写作业', minutes: 0, icon: 'custom', note: '按约定时间开始', required: true },
  { id: 'sleep', title: '早睡不拖拉', minutes: 0, icon: 'sleep', note: '到点关灯，晚安', required: true },
  { id: 'exercise', title: '户外运动', minutes: 20, icon: 'sport', note: '去户外跑跑跳跳', required: true },
  { id: 'english', title: '英语听力', minutes: 15, icon: 'english', note: '听一段英语故事', required: true },
  { id: 'chores', title: '小家务帮手', minutes: 0, icon: 'chores', note: '帮家人做一件小事', required: true },
];

export const defaultHabits = ['reading', 'bag'];
export const wishes: Reward[] = [
  { id: 'sticker', title: '挑一张小贴纸', cost: 3, icon: 'gift', note: '', archived: false },
  { id: 'restaurant', title: '周末选全家餐厅', cost: 5, icon: 'snack', note: '', archived: false },
  { id: 'movie', title: '一起看场电影', cost: 8, icon: 'trip', note: '', archived: false },
];

type Plan = {
  habitIds: string[];
  wishId: string;
  title: string;
  cost: string;
};

export function createOnboardingData(childName: string, experience: Experience, plan?: Plan, today?: string): AppData {
  const initial = createInitialData(plan ? childName : childName.trim() || '小星友', today);
  const ids = plan?.habitIds ?? defaultHabits;
  const tasks = habits.filter(habit => ids.includes(habit.id)).map(habit => ({
    ...habit, weekdays: [1, 2, 3, 4, 5, 6, 0], archived: false,
  }));
  if (!tasks.length || tasks.length !== ids.length) throw new Error('请至少选择一项习惯，检查后再试。');

  let wish = wishes.find(item => item.id === (plan?.wishId ?? wishes[0].id));
  if (plan?.wishId === 'custom') {
    const title = plan.title.trim();
    if (!title || title.length > 30) throw new Error('请填写 1–30 个字的心愿。');
    if (!/^[1-9]\d{0,2}$/.test(plan.cost.trim())) throw new Error('兑换数量请填写 1–999 的整数。');
    wish = { id: 'custom', title, cost: Number(plan.cost), icon: 'heart', note: '', archived: false };
  }
  if (!wish) throw new Error('请选择一个心愿。');
  return reconcile({
    ...initial, tasks, days: {}, rewards: [{ ...wish }],
    settings: { ...initial.settings, experience: { ...experience }, goalRewardId: wish.id },
  }, initial.startedOn);
}
