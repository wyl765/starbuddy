import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { combo, greeting, soundControl } from './soundControl';

test('默认有声且点击同步解锁；静音时所有计时提示均被拦截', async () => {
  const calls: string[] = [];
  const control = soundControl({ async getItem() { return null; }, async setItem() {} }, {
    async unlock() { calls.push('unlock'); }, async play(name) { calls.push(name); }, stop() {},
  });
  await control.ready;
  control.unlock();
  assert.deepEqual(calls, ['unlock']);
  await control.mute(true);
  control.unlock();
  for (const name of ['timerStart', 'timerTick', 'timerSoft', 'timerEnd'] as const) await control.play(name);
  assert.deepEqual(calls, ['unlock']);
  control.unlock(true);
  assert.deepEqual(calls, ['unlock', 'unlock']);
});

test('combo rises in the recorded wood notes, then caps instead of wrapping', () => {
  let last = 0;
  for (let count = 1; count <= 8; count++) {
    const wav = readFileSync(`assets/sounds/${combo(count)}.wav`);
    const rate = wav.readUInt32LE(24);
    let crossings = 0;
    // Count rising zero crossings before the second mallet strike.
    for (let i = 46; i < 44 + rate * .16; i += 2) {
      if (wav.readInt16LE(i - 2) <= 0 && wav.readInt16LE(i) > 0) crossings++;
    }
    assert.ok(crossings > last);
    last = crossings;
  }
  assert.equal(combo(50), combo(8));
  assert.deepEqual([0, 1, 2, 3].map(greeting), ['chirp', 'purr', 'cheer', 'chirp']);
});

test('mute stops active voices, blocks queued feedback and persists across sessions', async () => {
  const calls: string[] = [];
  const prefs = new Map<string, string>();
  const create = () => soundControl({
    async getItem(key) { return prefs.get(key) ?? null; },
    async setItem(key, value) { prefs.set(key, value); },
  }, { async play(name) { calls.push(name); }, stop() { calls.push('stop'); } });
  const first = create();
  await first.ready;
  await first.play('flight');
  await first.mute(true);
  await first.play('jar');
  const second = create();
  await second.ready;
  await second.play('victory');
  await second.mute(false);
  await second.play('chirp');
  assert.deepEqual(calls, ['flight', 'stop', 'stop', 'chirp']);
});

test('unavailable storage or platform player does not break interactions', async () => {
  const unavailable = async () => { throw new Error('unavailable'); };
  const control = soundControl({ getItem: unavailable, setItem: unavailable }, {
    play: unavailable, stop() {},
  });
  await control.ready;
  assert.equal(control.isMuted(), false);
  assert.match(control.error(), /读取/);
  await control.mute(false);
  assert.match(control.error(), /保存/);
  assert.equal(control.playbackFailed(), false);
  await control.play('tap');
  assert.match(control.error(), /播放/);
  assert.doesNotMatch(control.error(), /网站|浏览器|标签页/);
  const web = soundControl({ getItem: async () => null, setItem: unavailable }, {
    play: unavailable, stop() {},
  }, true);
  await web.play('tap');
  assert.match(web.error(), /网站/);
});

test('试听被阻止后重试成功清除提示', async () => {
  let blocked = true;
  const control = soundControl({ getItem: async () => null, setItem: async () => {} }, {
    async play() { if (blocked) throw new DOMException('blocked', 'NotAllowedError'); },
    stop() {},
  }, true);
  await control.ready;
  await control.play('chirp');
  assert.match(control.error(), /播放被浏览器阻止/);
  assert.equal(control.playbackFailed(), true);
  blocked = false;
  await control.play('chirp');
  assert.equal(control.error(), '');
  assert.equal(control.playbackFailed(), false);
});

test('冷启动可立即播放，迟到的旧静音偏好不能覆盖新选择', async () => {
  let finish!: (value: string) => void;
  const calls: string[] = [];
  const control = soundControl({
    getItem: () => new Promise(resolve => { finish = resolve; }), async setItem() {},
  }, { async play(name) { calls.push(name); }, stop() {} });
  void control.play('chirp');
  assert.deepEqual(calls, ['chirp']);
  const saved = control.mute(false);
  finish('yes');
  await saved;
  assert.equal(control.isMuted(), false);
});

test('全部 PCM 音效可听且保留峰值余量', () => {
  const files = readdirSync('assets/sounds').filter(name => name.endsWith('.wav'));
  assert.equal(files.length, 22);
  for (const file of files) {
    const wav = readFileSync(`assets/sounds/${file}`);
    assert.equal(wav.readUInt16LE(34), 16);
    let peak = 0, energy = 0;
    for (let i = 44; i < wav.length; i += 2) {
      const sample = wav.readInt16LE(i) / 32768;
      peak = Math.max(peak, Math.abs(sample));
      energy += sample ** 2;
    }
    const rms = Math.sqrt(energy * 2 / (wav.length - 44));
    assert.ok(peak >= .2 && peak < .65 && rms > (file === 'timerTick.wav' ? .05 : .1), file);
  }
});
