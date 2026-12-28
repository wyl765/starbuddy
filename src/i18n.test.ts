import assert from 'node:assert/strict';
import test from 'node:test';
import { collections, defaultExperience } from './collections';
import { displayDate, getLanguage, resolveLanguage, setLanguage, subscribeLanguage, systemLocale } from './i18n';
import { backupTip, installSteps } from './pwaInstall';
import { createOnboardingData } from './onboarding';
import { migrate, updateActive } from './migration';
import { parseBackup, serializeBackup, validateFamily } from './validation';
import { rarities, series, stickerRule, stickers } from './stickers';

test('切换语言后安装引导、备份提醒和跨年日期即时更新', context => {
  context.after(() => setLanguage('zh'));
  setLanguage('en');
  assert.equal(displayDate('2026-01-01'), 'Jan 1, 2026');
  assert.match(installSteps.ios[0], /browser menu.*••• or ≡/);
  assert.equal(installSteps.ios[1], 'Tap Share.');
  assert.match(installSteps.ios[2], /Add to Home Screen and confirm/);
  assert.deepEqual(installSteps.wechat.slice(1), installSteps.ios);
  assert.match(installSteps.wechat[0], /Default Browser/);
  assert.match(installSteps.menu[1], /Install app/);
  assert.match(backupTip(), /export a backup/);
  setLanguage('zh');
  assert.equal(displayDate('2026-01-01'), '2026-01-01');
  assert.match(installSteps.ios[0], /底部的菜单.*••• 或 ≡/);
  assert.equal(installSteps.ios[1], '点「共享」');
  assert.match(installSteps.ios[2], /添加到主屏幕.*安装到主屏幕.*确认添加/);
  assert.deepEqual(installSteps.wechat.slice(1), installSteps.ios);
});

test('浏览器首选语言优先；原生忽略浏览器语言，使用 Intl', () => {
  const browser = { languages: ['zh-Hant-TW', 'en-US'], language: 'en-GB' };
  assert.equal(systemLocale(true, browser), 'zh-Hant-TW');
  assert.equal(systemLocale(true, { ...browser, languages: [] }), 'en-GB');
  assert.equal(systemLocale(false, browser), Intl.DateTimeFormat().resolvedOptions().locale);
  for (const locale of ['zh', 'zh-Hant-TW', 'ZH_cn']) assert.equal(resolveLanguage(undefined, locale), 'zh');
  for (const locale of ['en', 'de-DE', 'ja-JP', '']) assert.equal(resolveLanguage('auto', locale), 'en');
  assert.equal(resolveLanguage('zh', 'en-US'), 'zh');
  assert.equal(resolveLanguage('en', 'zh-CN'), 'en');
});

test('语言切换即时生效；英文模板在创建后保持原文', context => {
  const changes: string[] = [];
  const stop = subscribeLanguage(() => changes.push(getLanguage()));
  context.after(() => { stop(); setLanguage('zh'); });
  setLanguage('en');
  const data = createOnboardingData('', defaultExperience);
  assert.deepEqual(data.tasks.map(task => task.title), ['Read a book', 'Pack my bag']);
  assert.equal(data.rewards[0].title, 'Pick a sticker');
  assert.doesNotMatch(JSON.stringify([data, collections, series(), rarities(), stickers, stickerRule()]), /\p{Script=Han}/u);
  setLanguage('zh');
  assert.equal(data.tasks[0].title, 'Read a book');
  assert.equal(createOnboardingData('星星', defaultExperience).tasks[0].title, '每日阅读');
  assert.deepEqual(changes, ['en', 'zh']);
  setLanguage('auto');
  assert.equal(getLanguage(), resolveLanguage());
});

test('新旧备份兼容，偏好仅属于家庭，不修改自定义内容', () => {
  const original = createOnboardingData('小明', defaultExperience, { habitIds: ['bag'], wishId: 'custom', title: '去海边', cost: '3' });
  original.tasks[0].title = '整理玩具';
  const family = migrate(parseBackup(serializeBackup(original)));
  assert.equal(validateFamily(family).settings.language, undefined);
  for (const language of ['zh', 'auto', 'en'] as const) {
    family.settings.language = language;
    const restored = migrate(parseBackup(serializeBackup(updateActive(family, d => d))));
    assert.equal(restored.settings.language, language);
    assert.deepEqual(restored.children, family.children);
  }
  for (const language of [null, 1, 'fr', '']) {
    assert.throws(() => validateFamily({ ...family, settings: { ...family.settings, language } }), /settings.language/);
  }
});
