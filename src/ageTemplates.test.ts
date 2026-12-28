import assert from 'node:assert/strict';
import test from 'node:test';
import { appendMissingHabits, missingHabits } from './ageTemplates';
import { defaultExperience } from './collections';
import { timerTarget } from './countdown';
import { deleteTask, reconcile, saveTask, toggleTask } from './engine';
import { setLanguage } from './i18n';
import { createOnboardingData, planOptions } from './onboarding';
import { parseBackup, serializeBackup, validateData } from './validation';
import { childData, migrate, updateActive } from './migration';

const today = '2026-01-05';
const tomorrow = '2026-01-06';

test('四档年龄边界在两种语言下都能预装首日、次日及对应的首个心愿', () => {
  const expected = [
    [[2, 5], 4, '我来选睡前故事', 'Pick a bedtime story'],
    [[6, 8], 5, '选个桌游全家玩', 'Pick a family board game'],
    [[9, 10], 4, '策划周末家庭出游', 'Plan a family day out'],
    [[11, 12, 15, 18], 4, '自己安排周末兴趣时光', 'Pick a weekend project'],
  ] as const;
  try {
    for (const language of ['zh', 'en'] as const) {
      setLanguage(language);
      const defaults = planOptions();
      for (const item of [...defaults.habits, ...defaults.wishes]) {
        assert.equal(/\p{Script=Han}/u.test(item.title), language === 'zh');
        if (item.note) assert.equal(/\p{Script=Han}/u.test(item.note), language === 'zh');
      }
      for (const [ages, count, zh, en] of expected) for (const age of ages) {
        const { habitIds, wishId } = planOptions(age);
        const plan = { age, habitIds, wishId, title: '', cost: '' };
        const data = validateData(createOnboardingData('Sam', defaultExperience, plan, today));
        const day = data.days[today];
        assert.equal(data.age, age);
        assert.equal(day.tasks.length, count);
        assert.deepEqual(day.tasks.map(task => task.id), habitIds);
        assert.deepEqual(reconcile(data, tomorrow).days[tomorrow].tasks, day.tasks);
        assert.equal(data.rewards[0].title, language === 'zh' ? zh : en);
        assert.equal(data.settings.goalRewardId, data.rewards[0].id);
        for (const task of day.tasks) {
          assert.equal(/\p{Script=Han}/u.test(task.title), language === 'zh');
          assert.equal(/\p{Script=Han}/u.test(task.note), language === 'zh');
        }
        if (age === 9) assert.equal(timerTarget(day, day.tasks[0])?.minutes, 25);
        assert.equal(appendMissingHabits(data, today), data);
      }
    }
  } finally { setLanguage('zh'); }
});

test('预选后可以删减任务、自定心愿，不能混入另一套专属任务', () => {
  const plan = { age: 4, habitIds: ['dress'], wishId: 'custom', title: '吹泡泡', cost: '2' };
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
  data.age = 7;
  const before = structuredClone(data);
  assert.deepEqual(missingHabits(data, 7, tomorrow).map(task => task.id), ['homework', 'english']);
  const next = validateData(appendMissingHabits(data, tomorrow));
  assert.deepEqual(data, before);
  assert.deepEqual(next.tasks.slice(0, data.tasks.length), data.tasks);
  assert.deepEqual(next.days[today], data.days[today]);
  assert.deepEqual(next.days[tomorrow].completedIds, ['reading']);
  assert.deepEqual(next.days[tomorrow].tasks.map(task => task.id), ['reading', 'mine', 'homework', 'english']);
  assert.deepEqual(next.rewards, data.rewards);
  assert.deepEqual(next.settings, data.settings);
  assert.equal(appendMissingHabits(next, tomorrow), next);
});

test('当天已完成后删除的任务不会被模板覆盖，次日可补回', () => {
  const data = createOnboardingData('安安', defaultExperience, undefined, today);
  const removed = deleteTask(toggleTask(data, today, 'reading', today), 'reading', today);
  const next = appendMissingHabits({ ...removed, age: 8 }, today);
  assert.ok(!next.tasks.some(task => task.id === 'reading'));
  assert.deepEqual(next.days[today].tasks.find(task => task.id === 'reading'), data.days[today].tasks[0]);
  assert.deepEqual(missingHabits(next, 8, tomorrow).map(task => task.id), ['reading']);
});

test('旧模板不推断年龄，编辑年龄后备份往返不改计划，非法年龄拒绝导入', () => {
  const original = createOnboardingData('安安', defaultExperience, undefined, today);
  const legacy = JSON.parse(serializeBackup(original));
  legacy.data.ageGroup = 'lower_primary';
  legacy.data.settings.ageTemplate = 'lower_primary';
  const family = migrate(parseBackup(JSON.stringify(legacy)));
  const child = childData(family);
  assert.equal(child.age, undefined);
  assert.equal(appendMissingHabits(child), child);
  const edited = updateActive(family, data => ({ ...data, age: 15 }));
  const restored = childData(migrate(parseBackup(serializeBackup(edited))));
  assert.deepEqual(restored, { ...child, age: 15 });
  const backup = JSON.parse(serializeBackup(edited));
  backup.data.children[0].templateId = 'upper_primary';
  assert.deepEqual(migrate(parseBackup(JSON.stringify(backup))), edited);
  for (const age of [1, 19, 2.5, -1, '12', null, true]) {
    backup.data.children[0].age = age;
    assert.throws(() => parseBackup(JSON.stringify(backup)), /age/);
    if (typeof age === 'number') assert.throws(() => planOptions(age), /年龄/);
  }
});
