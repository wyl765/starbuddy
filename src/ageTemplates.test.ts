import assert from 'node:assert/strict';
import test from 'node:test';
import { ageGroups, appendMissingHabits, missingHabits } from './ageTemplates';
import { defaultExperience } from './collections';
import { timerTarget } from './countdown';
import { deleteTask, reconcile, saveTask, toggleTask } from './engine';
import { setLanguage } from './i18n';
import { createOnboardingData, planOptions } from './onboarding';
import { validateData } from './validation';

const today = '2026-01-05';
const tomorrow = '2026-01-06';

test('三套计划在两种语言下都能预装首日、次日及对应的首个心愿', () => {
  const expected = {
    kindergarten: [4, '我来选睡前故事', 'Pick a bedtime story'],
    lower_primary: [5, '选个桌游全家玩', 'Pick a family board game'],
    upper_primary: [4, '策划周末家庭出游', 'Plan a family day out'],
  };
  try {
    for (const language of ['zh', 'en'] as const) {
      setLanguage(language);
      for (const group of ageGroups) {
        const { habitIds, wishId } = planOptions(group);
        const plan = { group, habitIds, wishId, title: '', cost: '' };
        const data = validateData(createOnboardingData('Sam', defaultExperience, plan, today));
        const day = data.days[today];
        assert.equal(day.tasks.length, expected[group][0]);
        assert.deepEqual(day.tasks.map(task => task.id), habitIds);
        assert.deepEqual(reconcile(data, tomorrow).days[tomorrow].tasks, day.tasks);
        assert.equal(data.rewards[0].title, expected[group][language === 'zh' ? 1 : 2]);
        assert.equal(data.settings.goalRewardId, data.rewards[0].id);
        for (const task of day.tasks) {
          assert.equal(/\p{Script=Han}/u.test(task.title), language === 'zh');
          assert.equal(/\p{Script=Han}/u.test(task.note), language === 'zh');
        }
        if (group === 'upper_primary') assert.equal(timerTarget(day, day.tasks[0])?.minutes, 25);
        assert.equal(appendMissingHabits(data, group, today), data);
      }
    }
  } finally { setLanguage('zh'); }
});

test('预选后可以删减任务、自定心愿，不能混入另一套专属任务', () => {
  const plan = { group: 'kindergarten' as const, habitIds: ['dress'], wishId: 'custom', title: '吹泡泡', cost: '2' };
  const data = createOnboardingData('安安', defaultExperience, plan, today);
  assert.deepEqual(data.tasks.map(task => task.title), ['自己穿衣服']);
  assert.equal(data.rewards[0].title, '吹泡泡');
  assert.throws(() => createOnboardingData('安安', defaultExperience, { ...plan, habitIds: ['rope'] }, today), /习惯/);
});

test('追加保留历史、打卡、归档和改名任务，跳过不同 ID 的英文同名任务，重复追加不写入', () => {
  let data = createOnboardingData('安安', defaultExperience, undefined, today);
  data = reconcile(toggleTask(data, today, 'reading', today), tomorrow);
  data = saveTask(data, { ...data.tasks[0], title: '读科普', minutes: 8 }, tomorrow);
  data = saveTask(data, { ...data.tasks[1], archived: true }, tomorrow);
  data = saveTask(data, { ...data.tasks[0], id: 'mine', title: 'JUMP ROPE' }, tomorrow);
  data = toggleTask(data, tomorrow, 'reading', tomorrow);
  const before = structuredClone(data);
  assert.deepEqual(missingHabits(data, 'lower_primary', tomorrow).map(task => task.id), ['homework', 'english']);
  const next = validateData(appendMissingHabits(data, 'lower_primary', tomorrow));
  assert.deepEqual(data, before);
  assert.deepEqual(next.tasks.slice(0, data.tasks.length), data.tasks);
  assert.deepEqual(next.days[today], data.days[today]);
  assert.deepEqual(next.days[tomorrow].completedIds, ['reading']);
  assert.deepEqual(next.days[tomorrow].tasks.map(task => task.id), ['reading', 'mine', 'homework', 'english']);
  assert.deepEqual(next.rewards, data.rewards);
  assert.deepEqual(next.settings, data.settings);
  assert.equal(appendMissingHabits(next, 'lower_primary', tomorrow), next);
});

test('当天已完成后删除的任务不会被模板覆盖，次日可补回', () => {
  const data = createOnboardingData('安安', defaultExperience, undefined, today);
  const removed = deleteTask(toggleTask(data, today, 'reading', today), 'reading', today);
  const next = appendMissingHabits(removed, 'lower_primary', today);
  assert.ok(!next.tasks.some(task => task.id === 'reading'));
  assert.deepEqual(next.days[today].tasks.find(task => task.id === 'reading'), data.days[today].tasks[0]);
  assert.deepEqual(missingHabits(next, 'lower_primary', tomorrow).map(task => task.id), ['reading']);
});
