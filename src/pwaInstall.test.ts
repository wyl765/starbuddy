import assert from 'node:assert/strict';
import test from 'node:test';
import { installRoute, installSteps } from './pwaInstall';

for (const browser of ['Version/17 Safari', 'EdgiOS/123', 'CriOS/123']) {
  test(`iPhone ${browser} 使用菜单共享引导`, () => {
    assert.equal(installRoute(`Mozilla/5.0 (iPhone) ${browser}`, false, false), 'ios');
  });
}

test('微信优先于系统和安装事件', () => {
  assert.equal(installRoute('iPhone MicroMessenger/8', false, true), 'wechat');
  assert.equal(installRoute('Android MicroMessenger/8', false, true), 'wechatMenu');
  assert.deepEqual(installSteps.wechatMenu.slice(1), installSteps.menu);
});

test('Android Chrome 和桌面 Edge、Chrome 仅在收到事件时直接安装', () => {
  for (const ua of ['Android Chrome/130', 'Windows Chrome/130 Edg/130', 'Windows Chrome/130']) {
    assert.equal(installRoute(ua, false, true), 'prompt');
    assert.equal(installRoute(ua, false, false), 'menu');
  }
});

test('独立窗口始终隐藏', () => {
  assert.equal(installRoute('iPhone', true, false), 'hidden');
  assert.equal(installRoute('Android Chrome', true, true), 'hidden');
});
