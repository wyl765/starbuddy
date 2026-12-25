import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultExperience } from './collections';
import { addDays, reconcile } from './engine';
import { createOnboardingData } from './onboarding';
import { validateData } from './validation';

const today = '2026-01-03';
const plan = { habitIds: ['sleep', 'english'], wishId: 'custom', title: ' 去公园 ', cost: '7' };

test('快速体验无需昵称，首日只有两项轻量任务和一个可兑换目标', () => {
  const data = validateData(createOnboardingData(' ', defaultExperience, undefined, today));
  assert.ok(data.childName);
  assert.deepEqual(data.days[today].tasks.map(t => [t.title, t.minutes]), [['每日阅读', 15], ['收拾书包', 0]]);
  assert.equal(data.rewards.length, 1);
  assert.equal(data.rewards[0].cost, 3);
  assert.equal(data.settings.goalRewardId, data.rewards[0].id);
});

test('自选习惯同步到首日和次日，保存主题和自定义心愿', () => {
  const experience = { ...defaultExperience, collection: 'shell' as const };
  const data = validateData(createOnboardingData(' 乐乐 ', experience, plan, today));
  assert.equal(data.childName, '乐乐');
  assert.deepEqual(data.settings.experience, experience);
  assert.deepEqual(data.days[today].tasks.map(t => t.id), plan.habitIds);
  const tomorrow = addDays(today, 1);
  assert.deepEqual(reconcile(data, tomorrow).days[tomorrow].tasks, data.days[today].tasks);
  assert.deepEqual(data.rewards.map(r => [r.id, r.title, r.cost]), [[data.settings.goalRewardId, '去公园', 7]]);
});

test('切回预设心愿时不校验未填完的自定义内容', () => {
  const data = createOnboardingData('乐乐', defaultExperience, { ...plan, wishId: 'movie', cost: '' }, today);
  assert.equal(data.rewards[0].cost, 8);
  assert.equal(data.settings.goalRewardId, 'movie');
});

test('拒绝空昵称、无效计划、空心愿及非整数或越界数量', () => {
  assert.throws(() => createOnboardingData(' ', defaultExperience, plan, today), /昵称/);
  for (const change of [{ habitIds: [] }, { habitIds: ['unknown'] }, { wishId: 'invalid' }, { title: ' ' },
    ...['', '0', '-1', '1.5', '1e2', '1000'].map(cost => ({ cost }))]) {
    assert.throws(() => createOnboardingData('乐乐', defaultExperience, { ...plan, ...change }, today), /习惯|心愿|数量/);
  }
});
