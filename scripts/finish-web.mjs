import { readFileSync, writeFileSync } from 'node:fs';

const path = 'web-build/index.html';
const html = readFileSync(path, 'utf8').replace(/<html(?: lang="[^"]*")?>/i, '<html lang="zh-CN">');
if (!html.includes('<html lang="zh-CN">')) throw new Error('未识别 Expo 导出页面的语言标签');
writeFileSync(path, html);
writeFileSync('web-build/.nojekyll', '');
