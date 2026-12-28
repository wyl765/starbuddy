import { getToday, saveTask } from './engine';
import { t } from './i18n';
import type { AppData, DayTask, Reward, Task, TaskIcon } from './types';

export function validAge(age: number) {
  return Number.isInteger(age) && age >= 2 && age <= 18;
}

export function ageBand(age: number) {
  if (!validAge(age)) {
    throw new Error(t('年龄请填写 2～18 的整数。', 'Enter a whole number from 2 to 18 for age.'));
  }
  return age <= 5 ? 0 : age <= 8 ? 1 : age <= 10 ? 2 : 3;
}

function habit(id: string, icon: TaskIcon, minutes: number, zh: string, en: string, note: string) {
  return { zh, en, task: { id, icon, minutes, title: t(zh, en), note, required: true } };
}

function wish(id: string, icon: Reward['icon'], cost: number, title: string): Reward {
  return { id, icon, cost, title, note: '', archived: false };
}

export function ageTemplate(age: number) {
  switch (ageBand(age)) {
    case 0: return {
      habits: [
        habit('dress', 'chores', 0, '自己穿衣服', 'Get dressed', t('自己试一试，扣不上就请大人帮忙。', 'Try it yourself. Ask for help with tricky buttons.')),
        habit('toys', 'chores', 0, '送玩具回家', 'Put my toys away', t('把玩具放回小篮子。', 'Tuck your toys back into their basket.')),
        habit('picturebook', 'book', 10, '亲子绘本时间', 'Share a picture book', t('一起翻一翻，说说画里有什么。', 'Look at the pictures together. What can you spot?')),
        habit('sleep', 'sleep', 0, '早早上床', 'Get to bed on time', t('刷好牙，抱抱家人，说晚安。', 'Brush your teeth, share a hug and say goodnight.')),
      ],
      wish: wish('story', 'book', 2, t('我来选睡前故事', 'Pick a bedtime story')),
    };
    case 1: return {
      habits: [
        habit('homework', 'custom', 15, '按时写作业', 'Homework', t('先拿出作业本，一次做一小项。', 'Open your notebook and tackle one task at a time.')),
        habit('reading', 'book', 15, '每日阅读', 'Read a book', t('读一段喜欢的故事。', 'Read a favorite story.')),
        habit('english', 'english', 10, '英语听力', 'English time', t('听一首英语儿歌，跟着唱几句。', 'Listen to a song in English and sing along.')),
        habit('bag', 'chores', 0, '收拾书包', 'Pack my bag', t('对照明天的课表检查书包。', 'Check your bag against tomorrow’s schedule.')),
        habit('rope', 'sport', 5, '快乐跳绳', 'Jump rope', t('分几轮跳，累了就歇一歇。', 'Try short rounds and rest when you need to.')),
      ],
      wish: wish('game', 'toy', 4, t('选个桌游全家玩', 'Pick a family board game')),
    };
    case 2: return {
      habits: [
        habit('timedhomework', 'custom', 25, '作业倒计时', 'Timed homework', t('定好倒计时，专心做一项作业，铃响后休息。', 'Set the timer for one assignment. Take a break when it rings.')),
        habit('independent', 'book', 20, '自主阅读', 'Read on my own', t('自己选一本书，记下最喜欢的一句。', 'Choose a book and jot down a favorite line.')),
        habit('skill', 'art', 20, '特长练习', 'Practice a skill', t('选一段曲子、一幅画或一个想练的动作。', 'Work on a song, a drawing or a new move.')),
        habit('exercise', 'sport', 30, '户外运动', 'Play outside', t('和朋友打球、骑车或跑步。', 'Play ball, ride a bike or run with friends.')),
      ],
      wish: wish('outing', 'trip', 6, t('策划周末家庭出游', 'Plan a family day out')),
    };
    case 3: return {
      habits: [
        habit('deepread', 'book', 30, '深度阅读', 'Focused reading', t('放下手机，读完一节，写下一个问题。', 'Put your phone away, read a section and write down one question.')),
        habit('reflect', 'custom', 10, '自主复盘', 'Daily reflection', t('记下一件做得好的事和明天想改进的一点。', 'Note one win and one thing to improve tomorrow.')),
        habit('fitness', 'sport', 30, '体能锻炼', 'Fitness time', t('选一项喜欢的运动，热身后按自己的节奏练习。', 'Pick a sport, warm up and go at your own pace.')),
        habit('routine', 'sleep', 0, '规律作息', 'Keep a sleep routine', t('睡前半小时放下屏幕，按计划休息。', 'Switch off screens half an hour before your planned bedtime.')),
      ],
      wish: wish('project', 'gift', 8, t('自己安排周末兴趣时光', 'Pick a weekend project')),
    };
  }
}

export function dailyTask(habit: DayTask): Task {
  return { ...habit, weekdays: [1, 2, 3, 4, 5, 6, 0], archived: false };
}

export function missingHabits(data: AppData, age: number, today = getToday()) {
  // Deleted tasks can still have a completed receipt today.
  const existing = [...data.tasks, ...(data.days[today]?.tasks ?? [])];
  const ids = new Set(existing.map(task => task.id));
  const titles = new Set(existing.map(task => task.title.trim().toLowerCase()));
  return ageTemplate(age).habits
    .filter(({ task, zh, en }) => !ids.has(task.id) && !titles.has(zh) && !titles.has(en.toLowerCase()))
    .map(({ task }) => task);
}

export function appendMissingHabits(data: AppData, today = getToday()) {
  if (data.age === undefined) return data;
  return missingHabits(data, data.age, today).reduce((next, habit) => saveTask(next, dailyTask(habit), today), data);
}
