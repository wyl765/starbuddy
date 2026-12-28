import assert from 'node:assert/strict';
import test from 'node:test';
import { createSpeech, narration, platformSpeech, webSpeech } from './speech';
import { setLanguage } from './i18n';

for (const OS of ['ios', 'android']) test(`${OS} 原生先停再读，跟随语言切换并拒绝联网语音`, async ctx => {
  ctx.after(() => setLanguage('zh'));
  const calls: string[] = [];
  const tick = () => new Promise<void>(resolve => setImmediate(resolve));
  const read = platformSpeech(OS, async () => ({
    async stop() { calls.push('stop'); },
    async getAvailableVoicesAsync() {
      assert.equal(OS, 'android');
      return [{ identifier: 'cmn-cn-x-abc-network', language: 'zh-CN' },
        { identifier: 'cmn-cn-x-abc-local', language: 'cmn_CN' },
        { identifier: 'en-us-x-abc-local', language: 'en_US' }];
    },
    speak(text, options) {
      calls.push(`${text}:${options?.language}:${options?.rate}:${options?.voice ?? ''}`);
    },
  }));
  read(narration('阅读', ''), () => {});
  await tick();
  setLanguage('en');
  const stop = read(narration('Read', ''), () => {});
  await tick();
  stop?.();
  await tick();
  assert.deepEqual(calls, ['stop', `阅读:zh-CN:0.92:${OS === 'android' ? 'cmn-cn-x-abc-local' : ''}`,
    'stop', `Read:en-US:0.92:${OS === 'android' ? 'en-us-x-abc-local' : ''}`, 'stop']);
});

test('Android 只有远程语音时静默结束', async () => {
  const calls: string[] = [];
  const read = platformSpeech('android', async () => ({
    async stop() {},
    async getAvailableVoicesAsync() { return [{ identifier: 'zh-cn-network', language: 'zh-CN' }]; },
    speak() { calls.push('speak'); },
  }));
  read(narration('读', ''), () => calls.push('done'));
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['done']);
});

test('按界面选择语言，保留标点并省略空说明', ctx => {
  ctx.after(() => setLanguage('zh'));
  assert.deepEqual(narration(' 阅读 ', ' 10 分钟 '), { text: '阅读。10 分钟', language: 'zh-CN', rate: 0.92 });
  setLanguage('en');
  assert.equal(narration('阅读', '').language, 'en-US');
  assert.deepEqual(narration('Read!', 'One page'), { text: 'Read! One page', language: 'en-US', rate: 0.92 });
  assert.equal(narration('Read', ' ').text, 'Read');
  assert.equal(narration('Read', 'One page').text, 'Read. One page');
});

test('等待原生停止时只播放最后一次请求，卸载可取消待播', async () => {
  const played: string[] = [];
  let release!: () => void;
  const read = createSpeech({
    stop: () => new Promise<void>(resolve => { release = resolve; }),
    speak: ({ text }) => played.push(text),
  });
  const tick = () => new Promise<void>(resolve => setImmediate(resolve));
  const old = read(narration('A', ''), () => {});
  read(narration('B', ''), () => {});
  old?.();
  release();
  await tick();
  assert.deepEqual(played, ['B']);
  read(narration('C', ''), () => {})?.();
  release();
  await tick();
  assert.deepEqual(played, ['B']);
});

test('缺少浏览器接口或原生停止失败时恢复按钮', async () => {
  let finished = 0;
  const done = () => { finished++; };
  const reading = narration('Read', '');
  assert.equal(createSpeech(webSpeech())(reading, done), undefined);
  let played = false;
  createSpeech({ stop: async () => { throw Error('unavailable'); }, speak: () => { played = true; } })(reading, done);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(finished, 2);
  assert.equal(played, false);
});

test('浏览器只用本地声音，延迟加载可取消，旧回调不影响新任务', ctx => {
  const events = new EventTarget();
  const voices: { lang: string; localService: boolean }[] = [];
  const spoken: SpeechSynthesisUtterance[] = [];
  let cancelled = 0;
  Object.defineProperties(globalThis, {
    speechSynthesis: { configurable: true, value: Object.assign(events, {
      getVoices: () => voices, cancel: () => { cancelled++; },
      speak: (u: SpeechSynthesisUtterance) => spoken.push(u),
    }) },
    SpeechSynthesisUtterance: { configurable: true, value: class { constructor(public text: string) {} } },
  });
  ctx.after(() => {
    Reflect.deleteProperty(globalThis, 'speechSynthesis');
    Reflect.deleteProperty(globalThis, 'SpeechSynthesisUtterance');
  });
  const read = platformSpeech('web', async () => { throw Error('unexpected native call'); });
  let finished = 0;
  const done = () => { finished++; };
  const chinese = narration('阅读', '一页');
  read(chinese, done)?.();
  events.dispatchEvent(new Event('voiceschanged'));
  assert.equal(spoken.length, 0);
  read(chinese, done);
  voices.push({ lang: 'zh-CN', localService: false }, { lang: 'zh_TW', localService: true });
  events.dispatchEvent(new Event('voiceschanged'));
  assert.equal(spoken[0].voice, voices[1]);
  assert.equal(spoken[0].rate, 0.92);
  assert.equal(spoken[0].text, '阅读。一页');
  voices.push({ lang: 'zh_CN', localService: true });
  read(chinese, done);
  assert.equal(spoken[1].voice, voices[2]);
  spoken[0].onend?.call(spoken[0], {} as SpeechSynthesisEvent);
  assert.equal(finished, 2);
  spoken[1].onerror?.call(spoken[1], {} as SpeechSynthesisErrorEvent);
  voices.push({ lang: 'en-US', localService: false });
  setLanguage('en');
  ctx.after(() => setLanguage('zh'));
  assert.equal(read(narration('Read', ''), done), undefined);
  assert.equal(spoken.length, 2);
  assert.equal(finished, 4);
  assert.equal(cancelled, 5);
});
