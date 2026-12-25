import { readFileSync, writeFileSync } from 'node:fs';
import { png } from './generate-icons.mjs';

const { expo: { web, description } } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const scope = '/starbuddy/';
const path = 'web-build/index.html';
const source = readFileSync(path, 'utf8');
if (!/<html\b/i.test(source) || !/<\/head>/i.test(source)) throw new Error('未识别 Expo 导出页面');

// SafeAreaProvider reads the CSS safe-area insets; don't apply a second layer of padding here.
const head = `
    <title>${web.name}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover">
    <meta name="theme-color" content="${web.themeColor}">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="default">
    <meta name="apple-mobile-web-app-title" content="${web.shortName}">
    <link rel="apple-touch-icon" sizes="180x180" href="${scope}apple-touch-icon.png">
    <link rel="manifest" href="${scope}manifest.webmanifest">
`;
const html = source
  .replace(/<html\b([^>]*)>/i, (_, attrs) => `<html lang="zh-CN"${attrs.replace(/\s+lang=["'][^"']*["']/i, '')}>`)
  .replace(/\s*<title>[^<]*<\/title>/gi, '')
  .replace(/\s*<meta\b[^>]*\bname=["'](?:viewport|theme-color|mobile-web-app-capable|apple-mobile-web-app-(?:capable|status-bar-style|title))["'][^>]*>/gi, '')
  .replace(/\s*<link\b[^>]*\brel=["'](?:manifest|apple-touch-icon)["'][^>]*>/gi, '')
  .replace(/\s*<\/head>/i, `${head}  </head>`);

const icons = [192, 512].map(size => {
  const filename = `icon-${size}.png`;
  png(size, `web-build/${filename}`);
  return { src: scope + filename, sizes: `${size}x${size}`, type: 'image/png' };
});
png(180, 'web-build/apple-touch-icon.png');
const manifest = {
  name: web.name, short_name: web.shortName, description, lang: 'zh-CN',
  start_url: scope, scope, display: 'standalone',
  theme_color: web.themeColor, background_color: web.backgroundColor, icons,
};
writeFileSync('web-build/manifest.webmanifest', JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(path, html);
writeFileSync('web-build/.nojekyll', '');
