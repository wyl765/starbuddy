import { t } from './i18n';
import { ageTemplate, dailyTask } from './ageTemplates';
import { createInitialData, reconcile } from './engine';
import type { AppData, DayTask, Experience, Reward } from './types';

export const habits: DayTask[] = [
  { id: 'reading', get title() { return t('每日阅读', 'Read a book'); }, minutes: 15, icon: 'book', get note() { return t('读一段喜欢的故事', 'Read a favorite story.'); }, required: true },
  { id: 'bag', get title() { return t('收拾书包', 'Pack my bag'); }, minutes: 0, icon: 'chores', get note() { return t('检查明天要带的东西', 'Check what you’ll need tomorrow.'); }, required: true },
  { id: 'piano', get title() { return t('练琴', 'Play piano'); }, minutes: 20, icon: 'piano', get note() { return t('练一段喜欢的旋律', 'Practice a favorite tune.'); }, required: true },
  { id: 'homework', get title() { return t('按时写作业', 'Homework'); }, minutes: 0, icon: 'custom', get note() { return t('按约定时间开始', 'Start at the agreed time.'); }, required: true },
  { id: 'sleep', get title() { return t('早睡不拖拉', 'Bedtime'); }, minutes: 0, icon: 'sleep', get note() { return t('到点关灯，晚安', 'Lights out on time. Sweet dreams!'); }, required: true },
  { id: 'exercise', get title() { return t('户外运动', 'Play outside'); }, minutes: 20, icon: 'sport', get note() { return t('去户外跑跑跳跳', 'Run, jump and play outdoors.'); }, required: true },
  { id: 'english', get title() { return t('英语听力', 'English time'); }, minutes: 15, icon: 'english', get note() { return t('听一段英语故事', 'Listen to a story in English.'); }, required: true },
  { id: 'chores', get title() { return t('小家务帮手', 'Help out'); }, minutes: 0, icon: 'chores', get note() { return t('帮家人做一件小事', 'Do a little chore for the family.'); }, required: true },
];

export const defaultHabits = ['reading', 'bag'];
export const wishes: Reward[] = [
  { id: 'sticker', get title() { return t('挑一张小贴纸', 'Pick a sticker'); }, cost: 3, icon: 'gift', note: '', archived: false },
  { id: 'restaurant', get title() { return t('周末选全家餐厅', 'Pick where we eat'); }, cost: 5, icon: 'snack', note: '', archived: false },
  { id: 'movie', get title() { return t('一起看场电影', 'Family movie night'); }, cost: 8, icon: 'trip', note: '', archived: false },
];

export function planOptions(age?: number) {
  if (age === undefined) return { habits, wishes, habitIds: defaultHabits, wishId: wishes[0].id };
  const template = ageTemplate(age);
  const selected = template.habits.map(({ task }) => task);
  return { habits: selected, wishes: [template.wish, ...wishes], habitIds: selected.map(task => task.id), wishId: template.wish.id };
}

type Plan = {
  age?: number;
  habitIds: string[];
  wishId: string;
  title: string;
  cost: string;
};

export function createOnboardingData(childName: string, experience: Experience, plan?: Plan, today?: string): AppData {
  const initial = createInitialData(plan ? childName : childName.trim() || t('小星友', 'Buddy'), today);
  const options = planOptions(plan?.age);
  const ids = plan?.habitIds ?? options.habitIds;
  const tasks = options.habits.filter(habit => ids.includes(habit.id)).map(dailyTask);
  if (!tasks.length || tasks.length !== ids.length) throw new Error(t('请至少选择一项习惯，检查后再试。', 'Choose at least one habit.'));

  let wish = options.wishes.find(item => item.id === (plan?.wishId ?? options.wishId));
  if (plan?.wishId === 'custom') {
    const title = plan.title.trim();
    if (!title || title.length > 30) throw new Error(t('请填写 1–30 个字的心愿。', 'Enter a wish in 1–30 characters.'));
    if (!/^[1-9]\d{0,2}$/.test(plan.cost.trim())) throw new Error(t('兑换数量请填写 1–999 的整数。', 'Enter a whole number from 1 to 999.'));
    wish = { id: 'custom', title, cost: Number(plan.cost), icon: 'heart', note: '', archived: false };
  }
  if (!wish) throw new Error(t('请选择一个心愿。', 'Choose a wish.'));
  return reconcile({
    ...initial, ...(plan?.age === undefined ? {} : { age: plan.age }), tasks, days: {}, rewards: [{ ...wish }],
    settings: { ...initial.settings, experience: { ...experience }, goalRewardId: wish.id },
  }, initial.startedOn);
}
