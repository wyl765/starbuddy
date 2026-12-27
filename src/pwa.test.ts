import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';

test('安装引导仅由首页提供，设置页不再加载安装说明', () => {
  const settings = readFileSync(resolve('src/screens/SettingsScreen.tsx'), 'utf8');
  assert.doesNotMatch(settings, /添加到手机桌面|pwaInstall|InstallGuide|每日星数上限|每天最多/);
  assert.match(readFileSync(resolve('src/components/InstallButton.tsx'), 'utf8'), /accessibilityLabel=\{t\('装到桌面', 'Install StarBuddy'\)\}/);
});

test('Expo 导出后生成适用于 GitHub Pages 子路径的安装页和图标，重复执行不重复注入', t => {
  const cwd = mkdtempSync(resolve('.pwa-fixture-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const output = join(cwd, 'web-build');
  mkdirSync(output);
  const index = join(output, 'index.html');
  writeFileSync(index, `<!doctype html><html lang="en"><head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#000000"><title>旧标题</title>
    <link rel="icon" href="/starbuddy/favicon.ico"></head>
    <body><script src="/starbuddy/_expo/index.js"></script></body></html>`);
  const finish = () => execFileSync(process.execPath, [resolve('scripts/finish-web.mjs')], { cwd });
  finish();
  const html = readFileSync(index, 'utf8');
  finish();
  assert.equal(readFileSync(index, 'utf8'), html);
  assert.equal(readFileSync(join(output, '.nojekyll'), 'utf8'), '');
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<title>星伴 · StarBuddy<\/title>/);
  assert.ok(html.includes('href="/starbuddy/favicon.ico"'));
  assert.ok(html.includes('src="/starbuddy/_expo/index.js"'));
  assert.ok(html.includes('rel="manifest" href="/starbuddy/manifest.webmanifest"'));
  assert.match(html, /rel="apple-touch-icon"[^>]*href="\/starbuddy\/apple-touch-icon.png"/);
  assert.equal(html.match(/name="viewport"/g)?.length, 1);
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/);
  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /name="apple-mobile-web-app-title" content="星伴"/);
  assert.match(html, /name="apple-mobile-web-app-status-bar-style" content="default"/);

  const manifest = JSON.parse(readFileSync(join(output, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, '星伴 · StarBuddy');
  assert.equal(manifest.short_name, '星伴');
  assert.equal(manifest.start_url, '/starbuddy/');
  assert.equal(manifest.scope, '/starbuddy/');
  assert.equal(manifest.display, 'standalone');
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.equal(html.match(/name="theme-color"/g)?.length, 1);
  assert.ok(html.includes(`name="theme-color" content="${manifest.theme_color}"`));

  function checkPng(filename: string, size: number) {
    const png = readFileSync(join(output, filename));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
  checkPng('apple-touch-icon.png', 180);
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((entry: { sizes: string }) => entry.sizes === `${size}x${size}`);
    assert.equal(icon.type, 'image/png');
    assert.match(icon.src, /^\/starbuddy\/[^/]+\.png$/);
    checkPng(icon.src.slice(manifest.scope.length), size);
  }
});
