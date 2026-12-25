import assert from 'node:assert/strict';
import test from 'node:test';
import { activate, audioUrl, playbackSession, routeCue } from './webAudio';

test('初始化和后续手势恢复 playback，兼容无会话的浏览器', () => {
  const device = { audioSession: { type: 'auto' } };
  for (const type of ['auto', 'ambient']) {
    device.audioSession.type = type;
    playbackSession(device);
    assert.equal(device.audioSession.type, 'playback');
  }
  playbackSession({});
});

test('未运行或 iOS 优先同步触发媒体，拒绝后只回退一次', async () => {
  for (const state of ['suspended', 'interrupted', undefined, 'running']) {
    const calls: string[] = [];
    const result = routeCue(state, state === 'running', async () => {
      calls.push('media');
      throw new Error('blocked');
    }, () => { calls.push('web'); return true; });
    assert.deepEqual(calls, ['media']);
    await result;
    assert.deepEqual(calls, ['media', 'web']);
  }
  await assert.rejects(routeCue('suspended', false, async () => { throw new Error('blocked'); }, () => false), /blocked/);
});

test('Safari 恢复承诺未完成前，在同一手势栈启动单帧静音源', async () => {
  const events: string[] = [];
  const ctx = {
    state: 'suspended', sampleRate: 48000, destination: {},
    async resume() { events.push('resume'); await Promise.resolve(); events.push('running'); },
    createBuffer(channels: number, length: number, rate: number) {
      assert.deepEqual([channels, length, rate], [1, 1, 48000]);
      return new Float32Array(length);
    },
    createBufferSource() { return { buffer: null, connect() {}, start() { events.push('start'); } }; },
  };
  const ready = activate(ctx);
  assert.deepEqual(events, ['resume', 'start']);
  await ready;
  assert.equal(events[2], 'running');
});

test('Pages 音频路径补齐一次，保留开发服务器查询参数', () => {
  const base = 'https://wyl765.github.io/starbuddy/';
  const path = 'assets/assets/sounds/timerEnd.123.wav';
  for (const uri of [path, '/' + path, '/starbuddy/' + path, base + path]) {
    assert.equal(audioUrl(uri, base), base + path);
  }
  assert.equal(audioUrl('/assets/a.wav?hash=x', 'http://localhost:8189/'), 'http://localhost:8189/assets/a.wav?hash=x');
});
