import { appendFileSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';

const { total, ...files } = JSON.parse(readFileSync('coverage/coverage-summary.json', 'utf8'));
const { c8 } = JSON.parse(readFileSync('package.json', 'utf8'));
const metrics = ['lines', 'branches', 'functions'];
const rows = [
  '## 核心 TypeScript 单测覆盖率',
  '| 文件 | Lines | Branches | Functions |',
  '|:---|---:|---:|---:|',
  `| 全局底线 | ${metrics.map(key => `${c8[key]}%`).join(' | ')} |`,
];
for (const [file, stats] of [['合计', total], ...Object.entries(files)]) {
  const name = stats === total ? '**合计**' : `\`${relative(process.cwd(), file).replaceAll('\\', '/')}\``;
  const cells = metrics.map(key => {
    const { pct, covered, total } = stats[key];
    return total ? `${pct}% (${covered}/${total})` : '—';
  });
  rows.push(`| ${name} | ${cells.join(' | ')} |`);
}
appendFileSync(process.env.GITHUB_STEP_SUMMARY, rows.join('\n') + '\n');
