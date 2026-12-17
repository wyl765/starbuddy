import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { combo, greeting, soundControl } from './soundControl';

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
  assert.deepEqual(calls, ['flight', 'stop', 'chirp']);
});

test('unavailable storage or platform player does not break interactions', async () => {
  const unavailable = async () => { throw new Error('unavailable'); };
  const control = soundControl({ getItem: unavailable, setItem: unavailable }, {
    play: unavailable, stop() {},
  });
  await control.ready;
  assert.ok(control.isMuted());
  assert.match(control.error(), /读取/);
  await control.mute(false);
  assert.match(control.error(), /保存/);
  await control.play('tap');
  assert.match(control.error(), /播放/);
});
