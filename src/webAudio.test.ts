import assert from 'node:assert/strict';
import test from 'node:test';
import { activate, audioUrl } from './webAudio';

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
