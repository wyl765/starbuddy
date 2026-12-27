import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, clockText, countdown, timerTarget } from './countdown';
import { createInitialData, getToday } from './engine';

test('计时按截止时间校正，暂停保留毫秒，后台跳过多次刷新也只归零一次', () => {
  const started = advance(countdown(60000), 100, 'start');
  const paused = advance(started, 25789, 'pause');
  assert.deepEqual(paused, countdown(34311));
  assert.deepEqual(advance(paused, 80000, 'tick'), paused);
  const resumed = advance(paused, 90000, 'start');
  assert.equal(advance(resumed, 124310, 'tick').remainingMs, 1);
  const done = advance(resumed, 150000, 'tick');
  assert.deepEqual(done, countdown(0));
  assert.deepEqual(advance(done, 151000, 'tick'), done);
  assert.equal(clockText(6001), '100:01');
});

test('计时只匹配当前快照，时长变化、删除、请假或打卡后失效', () => {
  const day = createInitialData('小星').days[getToday()];
  const task = day.tasks[0];
  assert.equal(timerTarget(day, task), task);
  for (const changes of [{ tasks: [] }, { tasks: [{ ...task, minutes: 8 }] },
    { completedIds: [task.id] }, { excusedIds: [task.id] }, { restReason: '休息' }]) {
    assert.equal(timerTarget({ ...day, ...changes }, task), undefined);
  }
});

test('保存后快照引用变化仍按任务 ID 找到最新对象，不串到同名任务', () => {
  const day = createInitialData('小星').days[getToday()];
  const selected = day.tasks[0];
  const other = { ...selected, id: 'other' };
  const fresh = { ...selected, title: '新名字' };
  assert.equal(timerTarget({ ...day, tasks: [other, fresh] }, selected), fresh);
  assert.equal(timerTarget({ ...day, tasks: [other] }, selected), undefined);
});
