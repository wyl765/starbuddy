import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { addDays, createInitialData, getProgress, getToday, reconcile } from '../src/engine';
import { parseBackup, serializeBackup, validateFamily } from '../src/validation';
import { childData, migrate, toChild, updateActive } from '../src/migration';
import type { AppData } from '../src/types';
import { stickers } from '../src/stickers';

const key = '@little-stars/data/v1';
test.use({ locale: 'zh-CN' });
const errors: string[] = [];
test.beforeEach(({ context }) => {
  errors.length = 0;
  context.on('weberror', event => errors.push(event.error().message));
  context.on('response', response => { if (response.status() === 404) errors.push(response.url()); });
  context.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
});
test.afterEach(() => { expect(errors).toEqual([]); });
async function savedFamily(page: Page) {
  return validateFamily(await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key));
}
async function saved(page: Page): Promise<AppData> {
  return childData(await savedFamily(page));
}
async function start(page: Page) {
  // Exercise existing four-task households independently of the new lightweight defaults.
  await page.addInitScript(({ key, data }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
  }, { key, data: createInitialData('小星') });
  await page.goto('./');
  await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
}
async function unlock(page: Page) {
  const prompt = page.getByRole('button', { name: '我是家长，确认进入', exact: true });
  if (await prompt.isVisible()) await prompt.click();
}
async function settings(page: Page) {
  await page.getByRole('button', { name: '家长设置', exact: true }).click();
  await unlock(page);
  await expect(page.getByText('每天做些什么', { exact: true })).toBeVisible();
}
async function complete(page: Page) {
  for (const title of ['阅读时光', '练习钢琴', '英语小课堂', '快乐运动']) {
    await page.getByRole('button', { name: `完成${title}`, exact: true }).click();
    await expect(page.getByRole('button', { name: `取消完成${title}`, exact: true })).toBeVisible();
  }

}

test.describe('分龄、朗读与休息日', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  async function capture(page: Page, name: string) {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    if (process.env.FAMILY_SHOTS) await page.screenshot({ path: join(process.env.FAMILY_SHOTS, `${name}.png`), animations: 'disabled' });
  }

  test('家长设置：双语开关可见且靠右，孩子管理显示日期，声音紧接每日任务', async ({ page }) => {
    await start(page);
    await settings(page);
    const date = (await saved(page)).startedOn;
    const text = (value: string) => page.getByText(value, { exact: true });
    for (const en of [false, true]) {
      if (en) await page.getByRole('radio', { name: 'English' }).click();
      const child = page.getByRole('button', { name: en ? 'Current child: 小星' : '当前孩子小星' });
      await expect(child.getByText(en ? `Tracking since ${date}` : `从 ${date} 开始记录`)).toBeVisible();
      await expect(page.getByText(/成长计划|’s plan|即可查看推荐任务|to see suggested tasks|听不到？|No sound\?/)).toHaveCount(0);
      const sound = text(en ? 'Sound' : '声音');
      const tasks = text(en ? 'Daily tasks' : '每天做些什么');
      await expect(sound.locator('..').locator('xpath=following-sibling::*[1]')).toContainText(await tasks.innerText());
      await expect(page.getByRole('switch')).toHaveCount(2);
      const labels = en ? ['Check-in and interaction sounds', 'Read-aloud buttons'] : ['打卡与互动音效', '任务语音朗读按钮'];
      for (const label of labels) {
        const control = page.getByRole('switch', { name: label, exact: true });
        await expect(control).toBeVisible();
        await expect(text(label)).toBeVisible();
        const a = (await text(label).boundingBox())!;
        const b = (await control.boundingBox())!;
        expect(a.x + a.width).toBeLessThan(b.x);
        expect(b.x).toBeGreaterThan(270);
        expect(b.x + b.width).toBeLessThanOrEqual(390);
        expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThan(36);
      }
      if (!en) {
        await text('孩子管理').evaluate(el => el.parentElement!.parentElement!.scrollIntoView({ block: 'start' }));
        await expect(text('在任务卡上显示小喇叭')).toBeInViewport();
        await capture(page, '01-家长设置上部');
        await sound.evaluate(el => el.parentElement!.scrollIntoView({ block: 'start' }));
        await expect(tasks).toBeInViewport();
        await capture(page, '02-声音与每日任务');
        const effects = page.getByRole('switch', { name: labels[0] });
        await effects.click();
        await expect(page.getByRole('button', { name: '试听音效' })).toBeDisabled();
        expect((await savedFamily(page)).settings.muted).toBe(true);
        await effects.click();
        await expect(effects).toBeChecked();
      }
    }
  });

  test('首次建档、追加不覆盖、添加孩子分开预装心愿', async ({ page }) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto('./');
    await page.getByLabel('孩子的名字或昵称').fill('星星');
    await button('下一步').click();
    const age = page.getByLabel('年龄（岁）', { exact: true });
    await age.fill('19');
    await expect(button('开启星伴')).toBeDisabled();
    await age.fill('5');
    await expect(page.getByRole('checkbox', { name: '送玩具回家' })).toBeChecked();
    await expect(page.getByText('为 5 岁推荐')).toBeInViewport();
    await expect(page.getByText(/幼儿园|年级|学段/)).toHaveCount(0);
    await age.blur();
    await capture(page, '01-按年龄推荐');
    await button('开启星伴').click();
    await button('跳过导览').click();
    await expect(button('完成送玩具回家')).toBeVisible();
    const original = await saved(page);
    expect(original.rewards[0].id).toBe('story');
    await settings(page);
    expect(original.age).toBe(5);
    await button('编辑星星').click();
    await expect(age).toHaveValue('5');
    await age.fill('12');
    await age.blur();
    await expect(button('保存并追加推荐任务')).toBeInViewport();
    await expect(page.getByText(/深度阅读、自主复盘/)).toBeVisible();
    await capture(page, '02-编辑孩子');
    await button('保存修改').click();
    await expect.poll(async () => (await saved(page)).age).toBe(12);
    expect((await saved(page)).tasks).toEqual(original.tasks);
    await page.reload();
    await settings(page);
    await expect(page.getByText('为 12 岁推荐')).toHaveCount(0);
    await button('编辑星星').click();
    await button('保存并追加推荐任务').click();
    await expect.poll(async () => (await saved(page)).tasks.map(task => task.title)).toContain('深度阅读');
    expect((await saved(page)).tasks).toEqual(expect.arrayContaining(original.tasks));
    await button('添加孩子').click();
    await page.getByLabel('孩子的名字或昵称').fill('小满');
    await age.fill('15');
    await button('确认添加').click();
    await expect.poll(async () => (await savedFamily(page)).children.length).toBe(2);
    const second = await saved(page);
    expect(second.age).toBe(15);
    expect(second.tasks[0].title).toBe('深度阅读');
    expect(second.rewards[0].id).toBe('project');
    await button('编辑小满').click();
    await age.fill('9');
    await button('保存并追加推荐任务').click();
    await expect.poll(async () => (await saved(page)).age).toBe(9);
    expect((await saved(page)).tasks.map(task => task.id)).toContain('timedhomework');
    expect((await savedFamily(page)).children[0].age).toBe(12);
  });

  test('英文建档按年龄切换任务与心愿，清空恢复通用计划', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Switch to English' }).click();
    await page.getByLabel('Child’s name or nickname').fill('Sam');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    const age = page.getByLabel('Age (years)');
    await age.fill('7');
    await expect(page.getByRole('checkbox', { name: 'Jump rope' })).toBeChecked();
    await age.clear();
    await expect(page.getByText('Pick a sticker', { exact: true })).toBeVisible();
    await age.fill('15');
    await expect(page.getByText('Recommended for age 15')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Focused reading' })).toBeChecked();
    await page.getByRole('button', { name: 'Start StarBuddy' }).click();
    await expect(page.getByTestId('buddy-stage')).toBeVisible();
    await expect.poll(async () => (await saved(page)).rewards[0].title).toBe('Pick a weekend project');
  });

  test('朗读切换停止、请假保护两天、日历与双语撤销', async ({ page }) => {
    const today = getToday();
    const data = reconcile(createInitialData('星星', addDays(today, -2)));
    for (const day of Object.values(data.days)) if (day.date !== today) day.completedIds = day.tasks.map(task => task.id);
    await page.addInitScript(({ key, data }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
      const log: string[] = [];
      Object.defineProperty(window, 'speechSynthesis', { value: {
        getVoices: () => ['zh-CN', 'en-US'].map(lang => ({ lang, localService: true })),
        cancel() { log.push('stop'); },
        speak(u: SpeechSynthesisUtterance) {
          log.push(`${u.lang}:${u.rate}:${u.text}`);
          sessionStorage.setItem('speech-log', JSON.stringify(log));
        },
      } });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(public text: string) {} } });
    }, { key, data });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto('./');
    await button('朗读：阅读时光').click();
    await expect(button('停止朗读：阅读时光')).toBeVisible();
    await button('停止朗读：阅读时光').click();
    await expect(button('朗读：阅读时光')).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('speech-log'))).toContain('"stop","zh-CN:0.92:阅读时光。在书里，发现一个新世界"');
    await settings(page);
    await button('今日请假条').click();
    await button('家庭出行').click();
    await button('确认休息').click();
    await expect(button('管理今日请假条')).toBeVisible();
    if (process.env.FAMILY_SHOTS) await expect(page.getByText('这一天的记录已更新。')).toBeHidden({ timeout: 7000 });
    await button('今日计划').click();
    const banner = page.getByText('今日休息中 · 已为你守住连续 2 天');
    await expect(banner).toBeVisible();
    await expect(button('完成阅读时光')).toBeDisabled();
    await banner.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(button('朗读：阅读时光')).toBeInViewport();
    await capture(page, '02-朗读与请假');
    await button('成长足迹').click();
    const marker = page.getByRole('button', { name: /休息日 · 家庭出行/ });
    await expect(marker).toContainText('🌙');
    await page.getByText('请假休息', { exact: false }).evaluate(el => el.scrollIntoView({ block: 'end' }));
    await expect(marker).toBeInViewport();
    await capture(page, '03-成长足迹');
    await settings(page);
    await page.getByRole('radio', { name: 'English' }).click();
    await button('Today').click();
    await expect(page.getByText(/Your 2-day streak is safe/)).toBeVisible();
    await button('Read aloud: 阅读时光').click();
    expect(await page.evaluate(() => sessionStorage.getItem('speech-log'))).toContain('en-US:0.92:');
    await button('Journey').click();
    await expect(page.getByRole('button', { name: /Day off · Family trip/ })).toBeVisible();
    await button('Edit today’s rest day').click();
    await button('Undo rest day').click();
    await expect(button('Take today off')).toBeVisible();
    await button('Parents').click();
    await page.getByRole('switch', { name: 'Read-aloud buttons' }).click();
    await expect.poll(async () => (await savedFamily(page)).settings.speechEnabled).toBe(false);
    await page.reload();
    await expect(button('Complete: 阅读时光')).toBeEnabled();
    await expect(page.getByTestId('task-speech-reading')).toHaveCount(0);
    expect((await saved(page)).restDays?.[today]).toBeUndefined();
  });
});

test.describe('装到桌面', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const install = (page: Page) => page.getByRole('button', { name: '装到桌面', exact: true });

  for (const browser of ['EdgiOS', 'CriOS', 'Safari', 'MicroMessenger']) {
    test(`iPhone ${browser} 菜单共享引导`, async ({ page }) => {
      const family = migrate(createInitialData('小星'));
      family.children.push(toChild(createInitialData('小满'), 'second'));
      await page.addInitScript(({ key, family, browser }) => {
        Object.defineProperty(navigator, 'userAgent', { value: `Mozilla/5.0 (iPhone) ${browser}/18` });
        localStorage.setItem(key, JSON.stringify(family));
      }, { key, family, browser });
      await page.goto('./');
      await expect(install(page)).toBeInViewport();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const shot = async (name: string) => {
        if (browser === 'EdgiOS' && process.env.INSTALL_SHOTS) {
          await page.screenshot({ path: join(process.env.INSTALL_SHOTS, `${name}.png`), animations: 'disabled' });
        }
      };
      const mode = page.getByRole('button', { name: '进入家长模式' });
      await expect(mode).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: '切换到小满' })).toBeInViewport({ ratio: 1 });
      await expect(page.getByText('今日小任务', { exact: true })).toBeInViewport();
      const box = await install(page).boundingBox();
      expect(box!.x + box!.width).toBeLessThan((await mode.boundingBox())!.x);
      await shot('01-首页装到桌面按钮');
      await install(page).click();
      const wechat = browser === 'MicroMessenger';
      const steps = [/浏览器底部的菜单.*••• 或 ≡/, /^点「共享」$/, /添加到主屏幕.*安装到主屏幕.*确认添加/];
      if (wechat) steps.unshift(/微信右上角.*在默认浏览器打开/);
      await expect(page.getByText(/^第 \d+ 步$/)).toHaveCount(steps.length);
      for (const [index, step] of steps.entries()) {
        await expect(page.getByText(`第 ${index + 1} 步`).locator('..').getByText(step)).toBeInViewport({ ratio: 1 });
      }
      await expect(page.getByText(/桌面图标和浏览器/)).toBeVisible();
      await shot('02-装到桌面引导弹窗');
      if (browser !== 'EdgiOS') return;
      await page.getByRole('button', { name: '暂不显示' }).click();
      await expect(install(page)).toHaveCount(0);
      await page.reload();
      await expect(mode).toBeVisible();
      await expect(install(page)).toHaveCount(0);
      await settings(page);
      await expect(page.getByText(/添加到手机桌面|iPhone · Safari|每日上限|每天最多/)).toHaveCount(0);
    });
  }

  for (const standalone of ['navigator', 'media']) {
    test(`${standalone} 独立模式不显示入口`, async ({ page }) => {
      await page.addInitScript(mode => {
        if (mode === 'navigator') Object.defineProperty(navigator, 'standalone', { value: true });
        else {
          const match = window.matchMedia.bind(window);
          window.matchMedia = query => match(query === '(display-mode: standalone)' ? 'all' : query);
        }
      }, standalone);
      await start(page);
      await expect(install(page)).toHaveCount(0);
    });
  }

  test('浏览器安装事件只用一次，取消后回退菜单，再次确认后隐藏', async ({ page }) => {
    await start(page);
    async function prompt(outcome: string) {
      expect(await page.evaluate(outcome => {
        const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt: async () => { performance.mark('install-call'); },
          userChoice: Promise.resolve({ outcome }),
        });
        return window.dispatchEvent(event);
      }, outcome)).toBe(false);
      await install(page).click();
      return page.evaluate(() => performance.getEntriesByName('install-call').length);
    }
    expect(await prompt('dismissed')).toBe(1);
    await install(page).click();
    await expect(page.getByText(/选「安装应用」或/)).toBeVisible();
    await page.getByRole('button', { name: '知道了' }).click();
    expect(await prompt('accepted')).toBe(2);
    await expect(install(page)).toHaveCount(0);
    await expect(page.getByText(/已确认安装/)).toBeVisible();
  });
});

test.describe('FRE / P0', () => {
  async function capture(page: Page, name: string) {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.STARBUDDY_SHOTS) {
      await page.screenshot({ path: join(process.env.STARBUDDY_SHOTS, `${name}.png`), animations: 'disabled' });
    }
  }

  test('手机建档按勾选初始化，导览可完成、重看和跳过', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    await page.getByLabel('孩子的名字或昵称').fill('小满');
    await page.getByText('欢迎来到星伴').click();
    await capture(page, '01-认识星伴');
    await page.getByRole('button', { name: '下一步' }).click();
    await expect(page.getByRole('checkbox')).toHaveCount(8);
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2);
    await page.getByRole('checkbox', { name: '收拾书包' }).click();
    await page.getByRole('checkbox', { name: '早睡不拖拉' }).click();
    await page.getByRole('radio', { name: /周末选全家餐厅/ }).click();
    await capture(page, '02-习惯和心愿');
    await page.getByRole('button', { name: '开启星伴' }).click();
    await expect(page.getByText(/和孩子一起点一下/)).toBeInViewport();
    await capture(page, '03-首页导览');
    const initial = await saved(page);
    expect(initial.tasks.map(t => t.id)).toEqual(['reading', 'sleep']);
    expect(initial.settings.goalRewardId).toBe('restaurant');
    await page.getByRole('button', { name: '完成每日阅读', exact: true }).click();
    await page.getByRole('button', { name: '下一步' }).click();
    await expect(page.getByText(/兑换刚才约好的心愿/)).toBeVisible();
    await page.getByRole('button', { name: '下一步' }).click();
    await expect(page.getByText(/建议顺手设 4 位 PIN/)).toBeVisible();
    await page.getByRole('button', { name: '知道啦' }).click();
    await expect(page.getByText('跳过导览')).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('今日小任务')).toBeVisible();
    await expect(page.getByText('跳过导览')).toHaveCount(0);
    const before = await saved(page);
    await settings(page);
    await page.getByRole('button', { name: '重看新手引导' }).click();
    await page.getByRole('button', { name: '跳过导览' }).click();
    await expect(page.getByText('跳过导览')).toHaveCount(0);
    expect(await saved(page)).toEqual(before);
  });

  test('手机必做进度与额外挑战分开显示', async ({ page }) => {
    const data = createInitialData('小满');
    const day = data.days[getToday()];
    day.tasks[1].required = data.tasks[1].required = false;
    day.completedIds = ['reading', 'english', 'exercise'];
    await page.addInitScript(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), { key, data });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    await expect(page.getByText(/今日必做 3\/3 · 已获/)).toBeVisible();
    await expect(page.getByText('额外挑战 0/1 · 自愿参加')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: '今日能量' })).toHaveAttribute('aria-valuemax', '3');
    await capture(page, '04-今日必做与选做');
  });

  test('多标签同步，错过通知的旧标签也不能覆盖新记录', async ({ page, context }) => {
    await start(page);
    const other = await context.newPage();
    await other.goto('./');
    await expect(other.getByText('今日小任务')).toBeVisible();
    await page.getByRole('button', { name: '完成阅读时光', exact: true }).click();
    await expect(other.getByRole('button', { name: '取消完成阅读时光' })).toBeVisible();
    const newer = await savedFamily(other);
    newer.children[0].childName = '小满';
    newer.revision = (newer.revision ?? 0) + 1;
    await other.evaluate(({ key, newer }) => localStorage.setItem(key, JSON.stringify(newer)), { key, newer });
    await other.getByRole('button', { name: '完成练习钢琴', exact: true }).click();
    await expect(other.getByText(/其他标签页已更新/).first()).toBeVisible();
    await expect(other.getByText(/你好，小满/)).toBeVisible();
    expect(await savedFamily(page)).toEqual(newer);
  });

  test('设备回拨只读、导出不改原件，校准后自动恢复', async ({ page }) => {
    const today = getToday();
    await page.clock.install({ time: new Date(`${today}T12:00:00`) });
    await start(page);
    const before = await saved(page);
    await page.clock.setSystemTime(new Date(`${addDays(today, -1)}T12:00:00`));
    await page.clock.fastForward(31000);
    await expect(page.getByText('设备日期早于已有记录')).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    const wait = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出完整备份' }).click();
    await unlock(page);
    const file = await wait;
    expect(parseBackup(await readFile(await file.path(), 'utf8'))).toEqual(await savedFamily(page));
    expect(await saved(page)).toEqual(before);
    await page.clock.setSystemTime(new Date(`${today}T12:00:00`));
    await page.clock.fastForward(31000);
    await expect(page.getByText('今日小任务')).toBeVisible();
    await page.getByRole('button', { name: '完成阅读时光', exact: true }).click();
    await expect(page.getByRole('button', { name: '取消完成阅读时光' })).toBeVisible();
  });
});

test('390px 双孩：添加、秒切、独立打卡、全家备份与 PIN 删除保护', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const today = getToday();
  const first = reconcile(createInitialData('小满', addDays(today, -3)));
  for (const day of Object.values(first.days)) day.completedIds = day.date === today ? ['reading'] : day.tasks.map(t => t.id);
  await page.addInitScript(({ key, first }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(first));
  }, { key, first });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const capture = async (name: string) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.FAMILY_SHOTS) await page.screenshot({ path: join(process.env.FAMILY_SHOTS, `${name}.png`), animations: 'disabled' });
  };
  await page.goto('./');
  await settings(page);
  await expect(button('删除小满')).toBeDisabled();
  await button('添加孩子').click();
  await page.getByLabel('孩子的名字或昵称', { exact: true }).fill('豆豆');
  await page.getByRole('radio', { name: '收集恐龙贴纸' }).click();
  await page.getByLabel('给小伙伴起个名字（选填）').fill('团团');
  await page.getByLabel('给小伙伴起个名字（选填）').blur();
  await capture('04-添加第二个孩子');
  await button('确认添加').click();
  await expect(button('切换到小满')).toBeVisible();
  await button('切换到小满').click();
  await expect(button('切换到豆豆')).toBeVisible();
  await expect(page.getByText(/Android.*Chrome|添加到手机桌面/)).toHaveCount(0);
  await expect(button('当前孩子小满')).toBeVisible();
  await button('调整规则').click();
  await page.getByLabel('孩子的名字或昵称', { exact: true }).fill(' 豆豆 ');
  await button('保存').click();
  await expect(page.getByText('这个名字已有人使用，请换一个昵称。')).toBeVisible();
  await button('取消').click();
  expect((await saved(page)).childName).toBe('小满');
  await capture('03-家长设置多孩与规则');
  await button('回到孩子模式').click();
  await expect(page.getByTestId('collection-balance')).toHaveText('3 颗星星');
  const album = button('贴纸本').getByText(/贴纸本/);
  await expect(album).toBeInViewport({ ratio: 1 });
  expect(await album.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
  })).toBe(true);
  await capture('01-双孩首页切换');
  await button('切换到豆豆').click();
  await expect(button('和团团击掌')).toBeVisible();
  await expect(page.getByTestId('collection-balance')).toHaveText('0 枚恐龙贴纸');
  await expect(button('完成每日阅读')).toBeInViewport({ ratio: 1 });
  await capture('02-二宝独立视图');
  await button('完成每日阅读').click();
  await expect(button('取消完成每日阅读')).toBeVisible();
  await page.reload();
  await expect(button('取消完成每日阅读')).toBeVisible();
  await button('切换到小满').click();
  await expect(button('取消完成阅读时光')).toBeVisible();
  await settings(page);
  const download = page.waitForEvent('download');
  await button('导出完整备份').click();
  const backup = validateFamily(parseBackup(await readFile(await (await download).path(), 'utf8')));
  expect(backup).toEqual(await savedFamily(page));
  expect(backup.children).toHaveLength(2);
  expect(backup.children[0].days).toEqual(first.days);
  await button('删除豆豆').click();
  await button('去设置家长密码').click();
  await page.getByLabel('新密码', { exact: true }).fill('0123');
  await page.getByLabel('再次输入密码', { exact: true }).fill('0123');
  await button('保存家长密码').click();
  await button('删除豆豆').click();
  await expect(button('确认删除')).toHaveCount(0);
  await page.getByLabel('家长密码', { exact: true }).fill('0123');
  await button('解锁家长模式').click();
  await expect(button('确认删除')).toBeVisible();
  expect((await savedFamily(page)).children).toHaveLength(2);
  await button('确认删除').click();
  await expect(button('删除小满')).toBeDisabled();
  expect((await savedFamily(page)).children).toHaveLength(1);
  const chooser = page.waitForEvent('filechooser');
  await button('从备份导入').click();
  await (await chooser).setFiles({ name: 'family.json', mimeType: 'application/json', buffer: Buffer.from(serializeBackup(backup)) });
  await button('确认替换并导入').click();
  await expect(button('切换到豆豆')).toBeVisible();
  expect((await savedFamily(page)).children).toEqual(backup.children);
  await settings(page);
  await button('编辑豆豆').click();
  await page.getByLabel('孩子的名字或昵称', { exact: true }).fill('果果');
  await page.getByRole('radio', { name: '收集小红花' }).click();
  await button('保存修改').click();
  await expect(button('切换到果果')).toBeVisible();
  const edited = await savedFamily(page);
  expect(edited.children[0]).toEqual(backup.children[0]);
  expect(edited.children[1].settings.experience?.collection).toBe('flower');
  expect(edited.children[1].days).toEqual(backup.children[1].days);
});

test('sound preview plays a decoded local clip after a gesture without browser errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      if (this.buffer && this.buffer.length > 1 && this.context.state === 'running') performance.mark('clip-start');
    };
  });
  await page.goto('./');
  await page.getByRole('button', { name: '快速体验' }).click();
  await expect(page.getByText('今日小任务')).toBeVisible();
  const plays = () => page.evaluate(() => performance.getEntriesByName('clip-start').length);
  await expect.poll(plays).toBeGreaterThan(0);
  const before = await plays();
  const preview = page.getByRole('button', { name: '试听音效' });
  await expect(preview).toHaveCount(0);
  await page.getByRole('button', { name: '关闭音效' }).click();
  await page.getByRole('button', { name: '开启音效' }).click();
  await expect.poll(plays).toBeGreaterThan(before);
  await page.getByRole('button', { name: '关闭音效' }).click();
  await settings(page);
  await expect(preview).toBeDisabled();
  expect(errors).toEqual([]);
});

test('旧静音键与家庭冲突时以家庭为准，恢复挂起仍可用媒体击掌和打卡', async ({ page }) => {
  await page.addInitScript(({ key, family }) => {
    localStorage.setItem(key, JSON.stringify(family));
    localStorage.setItem('@little-stars/muted', 'yes');
    Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' });
    AudioContext.prototype.resume = () => new Promise<void>(() => {});
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes('.wav') && this.hasAttribute('playsinline')) {
        this.addEventListener('playing', () => performance.mark('wav-playing'), { once: true });
      }
      return play.call(this);
    };
  }, { key, family: migrate(createInitialData('小星')) });
  await page.goto('./');
  const plays = () => page.evaluate(() => performance.getEntriesByName('wav-playing').length);
  await page.getByRole('button', { name: '关闭音效' }).click();
  await page.getByRole('button', { name: '开启音效' }).click();
  await expect.poll(plays).toBe(1);
  await page.getByRole('button', { name: /和.*击掌/ }).click();
  await expect.poll(plays).toBe(2);
  await page.getByRole('button', { name: '完成阅读时光', exact: true }).click();
  await expect.poll(plays).toBeGreaterThanOrEqual(3);
});

test('iPhone Edge 无 audioSession：每个点击同步播放 WAV，快速连点复用元素', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 EdgiOS/159' });
    Object.defineProperty(navigator, 'audioSession', { value: undefined });
    let inClick = false;
    window.addEventListener('click', () => { inClick = true; }, true);
    window.addEventListener('click', () => { inClick = false; });
    const seen = new Set<HTMLMediaElement>();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes('.wav')) {
        seen.add(this);
        performance.mark(inClick ? 'sync-wav' : 'late-wav');
        document.documentElement.dataset.pool = String(seen.size);
        this.addEventListener('playing', () => performance.mark('played'), { once: true });
      }
      return play.call(this);
    };
  });
  await start(page);
  const click = (name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
  const marks = (name: string) => page.evaluate(n => performance.getEntriesByName(n).length, name);
  await click(/和.*击掌/);
  await expect.poll(() => marks('played')).toBeGreaterThan(0);
  await click(/和.*击掌/);
  await click('完成练习钢琴');
  await click('计时：阅读时光');
  await click('开始计时');
  await click('暂停');
  await click('重置');
  expect(await marks('sync-wav')).toBeGreaterThanOrEqual(6);
  expect(await marks('late-wav')).toBe(0);
  const before = await marks('played');
  await page.getByRole('button', { name: '重置', exact: true }).evaluate(button => {
    if (!(button instanceof HTMLElement)) throw new Error('重置按钮不可点击');
    for (let i = 0; i < 12; i++) button.click();
  });
  expect(await marks('sync-wav')).toBeGreaterThanOrEqual(18);
  await expect.poll(() => marks('played')).toBeGreaterThan(before);
  expect(await page.evaluate(() => Number(document.documentElement.dataset.pool))).toBeLessThanOrEqual(2);
});

test('双通道受阻时试听给出权限提示', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined });
    HTMLMediaElement.prototype.play = async () => { throw new DOMException('blocked', 'NotAllowedError'); };
  });
  await start(page);
  await settings(page);
  await expect(page.getByText(/播放被浏览器阻止|听不到？/)).toHaveCount(0);
  await page.getByRole('button', { name: '试听音效' }).click();
  await expect(page.getByText(/播放被浏览器阻止/)).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: '听不到？' })).toBeVisible();
});

test('音频解码失败时，击掌、开启音效、打卡与满贯仍启动非静音合成音', async ({ page }) => {
  await page.route(/\.wav(?:\?|$)/, route => route.fulfill({ status: 200, contentType: 'audio/wav', body: 'invalid' }));
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      if (this.buffer?.getChannelData(0).some(v => Math.abs(v) > .01)) {
        performance.mark('tone');
        if (this.buffer.duration > .69) performance.mark('fanfare');
      }
    };
  });
  await start(page);
  const plays = () => page.evaluate(() => performance.getEntriesByName('tone').length);
  await page.getByRole('button', { name: /和.*击掌/ }).click();
  await expect.poll(plays).toBe(1);
  await page.getByRole('button', { name: '关闭音效' }).click();
  await page.getByRole('button', { name: '开启音效' }).click();
  await expect.poll(plays).toBe(2);
  await complete(page);
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName('fanfare').length)).toBe(1);
  expect(await plays()).toBeGreaterThanOrEqual(7);
});

test('专注计时：暂停、重置、后台恢复、三声提示和归零打卡', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Keep the simulated 44 minutes within one plan day, even on late-night runs.
  await page.clock.install({ time: new Date(`${getToday()}T12:00:00`) });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      if (this.buffer && this.buffer.length > 1 && this.buffer.getChannelData(0).some(v => Math.abs(v) > .01)) {
        const root = document.documentElement;
        root.dataset.plays = String(Number(root.dataset.plays ?? 0) + 1);
      }
    };
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const plays = () => page.evaluate(() => Number(document.documentElement.dataset.plays ?? 0));
  async function shot(name: string) {
    const dir = process.env.TIMER_SHOTS;
    if (dir) await page.screenshot({ path: join(dir, `${name}.png`), animations: 'disabled' });
  }
  await start(page);
  await expect(button('计时：阅读时光')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await shot('01-带计时按钮的任务页');
  await button('计时：阅读时光').click();
  await button('开始计时').click();
  await page.clock.fastForward(785000);
  await expect(page.getByText(/^16:5\d$/)).toBeVisible();
  await shot('02-专注倒计时运行中');
  await button('暂停').click();
  const paused = await page.getByText(/^16:5\d$/).innerText();
  await page.clock.fastForward(60000);
  await expect(page.getByText(paused)).toBeVisible();
  await button('继续计时').click();
  await button('重置').click();
  await expect(page.getByText('30:00')).toBeVisible();
  await button('开始计时').click();
  const before = await plays();
  expect(before).toBe(5);
  await page.clock.fastForward(1797200);
  for (const n of [3, 2, 1, 0]) {
    await expect(page.getByText(`00:0${n}`, { exact: true })).toBeVisible();
    await expect.poll(plays).toBe(before + 4 - n);
    await page.clock.fastForward(1000);
  }
  await shot('03-倒计时完成打卡提示');
  await button('时间到！点这里打卡领星').click();
  await expect(button('取消完成阅读时光')).toBeVisible();
  await expect(button('计时：阅读时光')).toHaveCount(0);
  await expect.poll(plays).toBe(before + 5);
});

test('同任务 ID 换娃从头计时，静音期间无计时音，支持直接打卡', async ({ page, context }) => {
  const family = migrate(createInitialData('小星'));
  family.children.push(toChild(createInitialData('小满'), 'second'));
  family.settings.muted = true;
  await page.addInitScript(({ key, family }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(family));
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      performance.mark('unexpected');
      start.apply(this, args);
    };
  }, { key, family });
  await page.goto('./');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('计时：阅读时光');
  await click('开始计时');
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('button', { name: '切换到小满' }).click();
  await expect(page.getByText('暂停', { exact: true })).toHaveCount(0);
  await other.close();
  await expect(page.getByText(/你好，小满/)).toBeVisible();
  await click('计时：阅读时光');
  await expect(page.getByText('30:00')).toBeVisible();
  await click('直接完成打卡');
  await expect(page.getByRole('button', { name: '取消完成阅读时光' })).toBeVisible();
  expect((await savedFamily(page)).children[0].days[getToday()].completedIds).toEqual([]);
  expect(await page.evaluate(() => performance.getEntriesByName('unexpected').length)).toBe(0);
});

for (const en of [false,true]) test(`Sticker canvas ${en?'English touch':'中文鼠标'}`, async ({ page, context }) => {
  await page.setViewportSize({width:390,height:844});
  const family = migrate(createInitialData(en?'Mia':'小满'));
  family.settings.language = en?'en':'zh';
  family.children[0].stickerBook = {unlockedIds:['rocket','fox','planet'],equippedIds:['rocket','fox'],openedCount:3};
  await page.addInitScript(({key,family}) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(family));
  },{key,family});
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const open = async () => {
    await button(en?'Stickers':'贴纸本').click();
    await button(en?'Arrange':'调整位置').click();
    await expect(page.getByText(en?'Sticker canvas':'贴纸装扮画布',{exact:true})).toBeVisible();
  };
  const shot = async (name:string) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    if (!en && process.env.CANVAS_SHOTS) await page.screenshot({path:join(process.env.CANVAS_SHOTS,`${name}.png`),animations:'disabled'});
  };
  await page.goto('./');
  const home = page.getByTestId('home-sticker').first();
  await expect(home).toBeVisible();
  const labels = en ? ['Stickers','Customize my world','Turn sound off'] : ['贴纸本','装扮我的小世界','关闭音效'];
  const row = await Promise.all(labels.map(async label => {
    await expect(button(label)).toBeInViewport({ratio:1});
    return (await button(label).boundingBox())!;
  }));
  for (const [i,rect] of row.entries()) {
    expect(rect.y).toBeCloseTo(row[0].y,0);
    if (i) expect(rect.x).toBeGreaterThanOrEqual(row[i-1].x+row[i-1].width);
  }
  const stage = (await page.getByTestId('buddy-stage').boundingBox())!;
  const initial = (await home.boundingBox())!.x;
  await shot('01-手机首页');
  await open();
  const sticker = page.getByTestId('canvas-sticker').first();
  await expect(sticker).toBeInViewport({ratio:.9});
  const box = (await sticker.boundingBox())!;
  const canvas = (await page.getByTestId('sticker-canvas').boundingBox())!;
  expect(canvas.width/canvas.height).toBeCloseTo(stage.width/stage.height, 2);
  const x = box.x+box.width/2, y = box.y+box.height/2;
  const dx = canvas.x + canvas.width * .90 - x;
  const dy = canvas.y + canvas.height * .44 - y;
  if (en) {
    const session = await context.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for (let i=1;i<=10;i++) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+i*dx/10,y:y+i*dy/10}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:12});
    await page.mouse.up();
  }
  await expect.poll(async () => (await sticker.boundingBox())!.x).toBeGreaterThan(box.x+90);
  const save = button(en?'Save positions':'完成保存');
  await expect(save).toBeInViewport({ratio:1});
  await shot('03-贴纸装扮画布');
  await save.click();
  await expect.poll(async () => (await home.boundingBox())!.x).toBeGreaterThan(stage.x+stage.width*.78);
  const moved = (await home.boundingBox())!.x;
  await page.reload();
  await expect(home).toBeVisible();
  await expect.poll(async () => (await home.boundingBox())!.x).toBeCloseTo(moved,0);
  await open();
  await button(en?'Reset positions':'一键恢复默认').click();
  await save.click();
  await expect.poll(async () => (await home.boundingBox())!.x).toBeCloseTo(initial,0);
  expect((await saved(page)).stickerBook?.positions).toBeUndefined();
  await page.setViewportSize({width:1280,height:800});
  await expect.poll(async () => (await page.getByTestId('buddy-stage').boundingBox())!.width).toBeGreaterThan(400);
  await shot('02-桌面首页');
});

test('mute and earned stickers survive reload without spending the reward', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: '关闭音效' }).click();
  await complete(page);
  await page.getByTestId('daily-harvest').waitFor();
  await page.reload();
  await expect(page.getByRole('button', { name: '开启音效' })).toBeVisible();
  await page.getByRole('button', { name: '贴纸本' }).click();
  await expect(page.getByText('0 / 24')).toBeVisible();
  await expect(page.getByText('任务打卡 4/10')).toBeVisible();
  await expect(page.getByText('全勤天数 1/3')).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(1);
});

test('390px 贴纸：逐张贴满一套、刷新、取下并检查平板布局', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  const family = migrate(createInitialData('小满'));
  const ids = stickers.map(s => s.id);
  family.children[0].stickerBook = {unlockedIds:ids,equippedIds:[],openedCount:ids.length};
  await page.addInitScript(({key,family}) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(family));
  },{key,family});
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const home = page.getByTestId('home-sticker');
  async function check(name:string) {
    await page.evaluate(async () => { await document.fonts.ready; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    if (process.env.MANY_STICKER_SHOTS) await page.screenshot({path:join(process.env.MANY_STICKER_SHOTS,`${name}.png`),animations:'disabled'});
  }
  await page.goto('./');
  await button('贴纸本').click();
  for (const [index,s] of stickers.slice(0,6).entries()) {
    await page.getByRole('button',{name:new RegExp(`^${s.name}，`)}).click();
    await button('贴到首页').click();
    await expect(button('从首页取下')).toBeVisible();
    if (index===3 || index===5) {
      await button('关闭').click();
      await expect(home).toHaveCount(index+1);
      if (index===5) break;
      await check('01-四张');
      await button('贴纸本').click();
    } else await button('回到贴纸本').click();
  }
  await page.reload();
  await expect(home).toHaveCount(6);
  expect((await saved(page)).stickerBook?.equippedIds).toEqual(ids.slice(0,6));
  await check('02-刷新后六张');
  await button('贴纸本').click();
  await button('查看首页贴纸：奶酪弯月').click();
  await button('从首页取下').click();
  await expect(button('贴到首页')).toBeVisible();
  await button('关闭').click();
  await page.reload();
  await expect(home).toHaveCount(5);
  await expect(button('首页贴纸：奶酪弯月')).toHaveCount(0);
  await check('03-取下弯月');
  await page.evaluate(({key,ids}) => {
    const family = JSON.parse(localStorage.getItem(key)!);
    family.children[0].stickerBook.equippedIds = ids;
    localStorage.setItem(key,JSON.stringify(family));
  },{key,ids});
  await page.reload();
  await expect(home).toHaveCount(ids.length);
  await check('04-全部贴纸');
  await button('贴纸本').click();
  await expect(button('调整位置')).toBeVisible();
  await check('05-贴纸本');
  await button('调整位置').click();
  await expect(page.getByTestId('canvas-sticker')).toHaveCount(ids.length);
  await check('06-装扮画布');
  await button('完成保存').click();
  await page.setViewportSize({width:820,height:1180});
  await expect.poll(async () => (await page.getByTestId('buddy-stage').boundingBox())!.width).toBeGreaterThan(400);
  await check('07-平板');
});

test('390px 盲盒：历史进度、开箱揭晓、贴到首页、刷新和取下', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const today = getToday();
  const data = reconcile(createInitialData('小满', addDays(today, -5)));
  for (const day of Object.values(data.days)) day.completedIds = day.tasks.slice(0, day.date === today ? 2 : 4).map(t => t.id);
  data.stickerBook = { unlockedIds: ['rocket', 'planet', 'fox'], equippedIds: ['rocket', 'fox'], openedCount: 3, lastOpenedId: 'fox' };
  await page.addInitScript(({ key, data }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
  }, { key, data });
  const shot = async (name: string) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.STICKER_SHOTS) await page.screenshot({ path: join(process.env.STICKER_SHOTS, `${name}.png`), animations: 'disabled' });
  };
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await page.goto('./');
  const tops = await Promise.all(['贴纸本', '装扮我的小世界', '关闭音效'].map(async name => {
    await expect(button(name)).toBeInViewport({ ratio: 1 });
    return (await button(name).boundingBox())!.y;
  }));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
  await button('贴纸本').click();
  await expect(page.getByText('3 / 24')).toBeVisible();
  await expect(button(/神秘贴纸/)).toHaveCount(21);
  await shot('01-贴纸盲盒收集本');
  await button(/可拆 1 个/).click();
  await expect(page.getByTestId('unwrapping')).toBeVisible();
  await expect(page.getByText('收集进度 4 / 24')).toBeVisible();
  if (process.env.STICKER_SHOTS) {
    // Capture the confetti after it has cleared the sticker's face.
    await page.waitForTimeout(380);
    await shot('02-拆开盲盒揭晓瞬间');
  }
  await button('贴到首页').click();
  await expect(button('从首页取下')).toBeVisible();
  await button('回到贴纸本').click();
  await expect(button(/可拆 0 个/)).toBeDisabled();
  await button('关闭').click();
  await page.reload();
  const home = page.getByTestId('home-sticker');
  await expect(home).toHaveCount(3);
  const book = (await saved(page)).stickerBook!;
  expect(book.equippedIds).toEqual(['rocket', 'fox', book.lastOpenedId]);
  expect(book.openedCount).toBe(4);
  await shot('03-贴纸装扮到首页效果');
  await home.last().click();
  await button('贴纸本').click();
  await button('汽水火箭，普通').click();
  await button('从首页取下').click();
  await expect(button('贴到首页')).toBeVisible();
  await button('关闭').click();
  await expect(home).toHaveCount(2);
});

test('最后一张隐藏彩蛋：减少动效直接揭晓，大满贯后不再显示拆盒入口', async ({ page }) => {
  const data = reconcile(createInitialData('小鹿', addDays(getToday(), -35)));
  for (const day of Object.values(data.days)) day.completedIds = day.tasks.map(t => t.id);
  data.settings.experience = { collection: 'star', companionName: '', reduceMotion: true };
  data.stickerBook = { unlockedIds: stickers.filter(s => s.id !== 'deer').map(s => s.id), equippedIds: [], openedCount: 23 };
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), { key, data });
  await page.goto('./');
  await page.getByRole('button', { name: '贴纸本' }).click();
  await page.getByRole('button', { name: /可拆/ }).click();
  await expect(page.getByTestId('unwrapping')).toHaveCount(0);
  await expect(page.getByText('花冠小鹿', { exact: true })).toBeVisible();
  await expect(page.getByText('全图鉴大满贯🏆')).toBeVisible();
  await page.getByRole('button', { name: '回到贴纸本' }).click();
  await expect(page.getByText('24 / 24')).toBeVisible();
  await expect(page.getByRole('button', { name: /可拆/ })).toHaveCount(0);
});

test('first launch asks for a nickname before creating data and remembers it after reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await expect(page.getByText('欢迎来到星伴', { exact: true })).toBeVisible();
  const name = page.getByLabel('孩子的名字或昵称', { exact: true });
  await expect(name).toHaveValue('');
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await expect(page.getByText('请填写孩子的名字或昵称。', { exact: true })).toBeVisible();
  await name.fill('   ');
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await expect(page.getByText('请填写孩子的名字或昵称。', { exact: true })).toBeVisible();
  await name.fill('尚未保存');
  await page.reload();
  await expect(name).toHaveValue('');
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  await name.fill('  小芽  ');
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await page.getByRole('button', { name: '开启星伴' }).click();
  await expect(page.getByText('你好，小芽', { exact: false })).toBeVisible();
  expect((await saved(page)).childName).toBe('小芽');
  expect(getProgress(await saved(page)).balance).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.reload();
  await expect(page.getByText('你好，小芽', { exact: false })).toBeVisible();
  await expect(page.getByText('欢迎来到星伴', { exact: true })).toHaveCount(0);
});

test('a failed first save preserves the nickname and allows retry without entering the home screen', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByText('欢迎来到星伴', { exact: true })).toBeVisible();
  await page.getByLabel('孩子的名字或昵称', { exact: true }).fill('小芽');
  await page.evaluate((k) => {
    localStorage.setItem('fail-initial-save', 'yes');
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (storageKey, value) {
      if (storageKey === k && localStorage.getItem('fail-initial-save') === 'yes') {
        throw new DOMException('Test quota exhausted', 'QuotaExceededError');
      }
      return original.call(this, storageKey, value);
    };
  }, key);
  await page.getByRole('button', { name: '快速体验', exact: true }).click();
  await expect(page.getByText('保存失败，已有数据已保留', { exact: false })).toBeVisible();
  await expect(page.getByLabel('孩子的名字或昵称', { exact: true })).toHaveValue('小芽');
  await expect(page.getByText('今日小任务', { exact: true })).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  await page.evaluate(() => localStorage.removeItem('fail-initial-save'));
  await page.getByRole('button', { name: '快速体验', exact: true }).click();
  await expect(page.getByText('你好，小芽', { exact: false })).toBeVisible();
  expect((await saved(page)).childName).toBe('小芽');
});

test('first launch can restore a backup without creating a temporary profile', async ({ page }) => {
  const backup = createInitialData('小果');
  backup.days[getToday()].completedIds = backup.days[getToday()].tasks.map((task) => task.id);
  await page.goto('./');
  await expect(page.getByText('欢迎来到星伴', { exact: true })).toBeVisible();
  const choose = async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: '从备份恢复已有记录', exact: true }).click();
    await (await chooser).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(serializeBackup(backup)) });
    await expect(page.getByText('确认导入备份', { exact: true })).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  };
  await choose();
  await page.getByRole('button', { name: '先等等', exact: true }).click();
  await expect(page.getByText('欢迎来到星伴', { exact: true })).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  await choose();
  await page.getByRole('button', { name: '确认替换并导入', exact: true }).click();
  await expect(page.getByText('你好，小果', { exact: false })).toBeVisible();
  expect(await saved(page)).toEqual({ ...backup, revision: 1 });
});

test('existing records including the old default nickname are not reset or sent through onboarding', async ({ page }) => {
  const existing = createInitialData('小宇');
  existing.days[getToday()].completedIds = ['reading'];
  await page.addInitScript(({ key, existing }) => localStorage.setItem(key, JSON.stringify(existing)), { key, existing });
  await page.goto('./');
  await expect(page.getByText('你好，小宇', { exact: false })).toBeVisible();
  await expect(page.getByText('欢迎来到星伴', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '取消完成阅读时光', exact: true })).toBeVisible();
  expect(await saved(page)).toEqual({ ...existing, revision: 1 });
  expect(await page.evaluate(() => localStorage.getItem('@little-stars/pre-migration/v1'))).toBe(JSON.stringify(existing));
});

test('手机同日多笔奖励、逐笔撤销与重载', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const shot = async (name: string) => {
    if (process.env.BONUS_SHOTS) {
      if (await button('关闭提示').isVisible()) await button('关闭提示').click();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ path: join(process.env.BONUS_SHOTS, `${name}.png`), animations: 'disabled' });
    }
  };
  await start(page);
  await complete(page);
  await button('额外奖励').click();
  await unlock(page);
  await button('+2').click();
  await page.getByLabel('记录今天的闪光时刻', { exact: true }).fill('主动整理书包');
  await button('奖励 2 颗星星').focus();
  await shot('01-自定义额外加星弹窗');
  await button('奖励 2 颗星星').click();
  await expect(page.getByText('+2 颗 · 主动整理书包')).toBeVisible();
  await button('额外奖励').click();
  await page.getByLabel('数量（1–99 颗）').fill('100');
  await expect(button('确认奖励')).toBeDisabled();
  await page.getByLabel('数量（1–99 颗）').fill('11');
  await expect(button('增加奖励数量')).toHaveText('＋');
  await button('增加奖励数量').click();
  await button('专注认真').click();
  await button('奖励 12 颗星星').click();
  await expect(page.getByText('+12 颗 · 专注认真')).toBeVisible();
  await button('额外奖励').click();
  await button('+5').click();
  await button('特别贴心').click();
  await button('奖励 5 颗星星').click();
  await expect(page.getByText('+5 颗 · 特别贴心')).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(20);
  await expect(page.getByTestId('collection-balance')).toContainText('20');
  await expect(page.getByText('+20 颗', { exact: true })).toBeVisible();
  await button('成长足迹').click();
  await expect(page.getByRole('button', { name: /20颗星星/ })).toBeVisible();
  await page.getByText('完成全部必做任务', { exact: true }).evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(button('撤销')).toHaveCount(3);
  await shot('02-同日多次额外加星流水');
  await button('撤销').nth(1).click();
  await button('确认撤销').click();
  await expect(page.getByText('专注认真')).toHaveCount(0);
  expect(getProgress(await saved(page)).balance).toBe(8);
  await settings(page);
  await expect(page.getByText(/添加到手机桌面|每天最多|每日星数上限/)).toHaveCount(0);
  await page.getByText('每一份努力都算数').evaluate(el => el.scrollIntoView({ block: 'center' }));
  await shot('03-家长设置已去桌面安装与上限');
  await button('今日计划').click();
  await button('撤销').first().click();
  await button('确认撤销').click();
  await expect(page.getByText('+5 颗 · 特别贴心')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('+2 颗 · 主动整理书包')).toBeVisible();
  await expect(button('撤销')).toHaveCount(0);
  expect(getProgress(await saved(page)).balance).toBe(3);
});

test('导入旧表扬与每日上限后可继续追加', async ({ page }) => {
  const data = createInitialData('小禾');
  data.days[getToday()].bonusReason = '自己穿衣';
  Object.assign(data.settings, { dailyStarLimit: 2 });
  await start(page);
  await settings(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '从备份导入' }).click();
  const buffer = Buffer.from(JSON.stringify({ format: 'little-stars-backup', version: 1, exportedAt: new Date().toISOString(), data }));
  await (await chooser).setFiles({ name: 'legacy.json', mimeType: 'application/json', buffer });
  await page.getByRole('button', { name: '确认替换并导入' }).click();
  await expect(page.getByText('+1 颗 · 自己穿衣')).toBeVisible();
  await page.getByRole('button', { name: '额外奖励', exact: true }).click();
  await unlock(page);
  await page.getByRole('button', { name: '+5', exact: true }).click();
  await page.getByRole('button', { name: '奖励 5 颗星星' }).click();
  await expect(page.getByText('+5 颗 · 家长表扬')).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(6);
});

test('illness rest and single-task exemptions are reversible without extra stars', async ({ page }) => {
  await start(page); await complete(page);
  await page.getByText('请个假，休息一下', { exact: false }).click();
  await unlock(page);
  await page.getByRole('button', { name: '生病了，好好休息', exact: true }).click();
  await page.getByRole('button', { name: '确认休息', exact: true }).click();
  await expect(page.getByText('整天请假 · 不发奖励，也不扣除')).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(0);
  await page.getByText('管理休息日', { exact: false }).click();
  await page.getByRole('button', { name: '取消请假', exact: true }).click();
  await expect(page.getByRole('button', { name: '取消完成阅读时光', exact: true })).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(1);
  await page.getByRole('button', { name: '为阅读时光请假', exact: true }).click();
  await expect(page.getByText('已请假', { exact: true })).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(1);
});

test.describe('永久删除任务', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('删除进行中和归档任务，保留历史余额与其他孩子的同名任务', async ({ page }) => {
    const today = getToday(), yesterday = addDays(today, -1);
    const data = reconcile(createInitialData('小星', yesterday), today);
    data.days[yesterday].completedIds = data.tasks.map(t => t.id);
    const family = migrate(data);
    family.children.push(toChild(createInitialData('小满'), 'second'));
    await page.addInitScript(({ key, family }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(family));
    }, { key, family });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const shot = async (name: string) => {
      if (process.env.DELETE_SHOTS) await page.screenshot({ path: join(process.env.DELETE_SHOTS, name), animations: 'disabled' });
    };
    await page.goto('./');
    await expect(button('完成阅读时光')).toBeVisible();
    await settings(page);
    await button('管理阅读时光').click();
    await button('删除这项任务').scrollIntoViewIfNeeded();
    await expect(button('删除这项任务')).toBeInViewport({ ratio: 1 });
    await shot('01-任务编辑含删除按钮.png');
    await button('删除这项任务').click();
    await expect(page.getByText(/删除后无法恢复.*星星会完整保留/)).toBeVisible();
    await expect(button('确认删除')).toBeInViewport({ ratio: 1 });
    await shot('02-删除任务二次确认弹窗.png');
    await button('确认删除').click();
    await expect(page.getByText('已删除任务')).toBeVisible();
    await expect(button('管理阅读时光')).toHaveCount(0);
    await button('今日计划').click();
    await expect(page.getByText(/今日必做 0\/3/)).toBeVisible();
    await expect(button('完成阅读时光')).toHaveCount(0);
    await settings(page);
    await button('管理练习钢琴').click();
    await button('归档这项任务').click();
    await button('确认归档').click();
    await button('永久删除').click();
    await button('先等等').click();
    await button('永久删除').click();
    await expect(page.getByText('删除「练习钢琴」？')).toBeVisible();
    await button('确认删除').click();
    await expect(button('永久删除')).toHaveCount(0);
    await page.reload();
    await expect(page.getByText(/今日必做 0\/2/)).toBeVisible();
    const after = await saved(page);
    expect(after.tasks.map(t => t.id)).toEqual(['english', 'exercise']);
    expect(after.days[yesterday]).toEqual(data.days[yesterday]);
    expect(getProgress(after)).toEqual(getProgress(data));
    expect(childData(await savedFamily(page), 'second').tasks).toEqual(data.tasks);
  });
  test('删除已完成的最后一项后两页有空状态且星星保留', async ({ page }) => {
    const data = createInitialData('小星');
    const day = data.days[getToday()];
    data.tasks = data.tasks.slice(0, 1);
    day.tasks = day.tasks.slice(0, 1);
    day.completedIds = ['reading'];
    await page.addInitScript(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), { key, data });
    await page.goto('./');
    await expect(page.getByText(/今日必做 1\/1/)).toBeVisible();
    await settings(page);
    for (const name of ['管理阅读时光', '删除这项任务', '确认删除']) await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByText(/还没有小任务，点/)).toBeVisible();
    await page.getByRole('button', { name: '今日计划', exact: true }).click();
    await expect(page.getByText(/还没有小任务，去家长设置/)).toBeVisible();
    await expect(page.getByText('阅读时光', { exact: true })).toHaveCount(0);
    expect(getProgress(await saved(page)).balance).toBe(1);
  });
});

test('custom tasks accept zero minutes, edit repeat days, archive and restore', async ({ page }) => {
  await start(page); await settings(page);
  await page.getByRole('button', { name: '添加任务', exact: true }).click();
  await page.getByLabel('任务名称', { exact: true }).fill('整理书包');
  await page.getByLabel('计划时长（分钟）', { exact: true }).fill('0');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: '管理整理书包', exact: true })).toBeVisible();
  const data = await saved(page);
  expect(data.tasks.find((t) => t.title === '整理书包')?.minutes).toBe(0);
  await page.getByRole('button', { name: '管理整理书包', exact: true }).click();
  await page.getByRole('button', { name: '归档这项任务', exact: true }).click();
  await page.getByRole('button', { name: '确认归档', exact: true }).click();
  await expect(page.getByRole('button', { name: '管理整理书包', exact: true })).toHaveCount(0);
  expect((await saved(page)).tasks.find((t) => t.title === '整理书包')?.archived).toBe(true);
  await page.getByRole('button', { name: '📖 整理书包', exact: true }).click();
  await page.getByRole('button', { name: '恢复任务', exact: true }).click();
  await expect(page.getByRole('button', { name: '管理整理书包', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '管理整理书包', exact: true }).click();
  await page.getByRole('button', { name: '选择工作日', exact: true }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: '管理整理书包', exact: true })).toBeVisible();
  expect((await saved(page)).tasks.find((t) => t.title === '整理书包')?.weekdays).toEqual([1, 2, 3, 4, 5]);
});

test('task weekdays stay in equal-width four-and-three rows and optional tasks persist on phones', async ({ page }) => {
  await start(page); await settings(page);
  await page.getByRole('button', { name: '添加任务', exact: true }).click();
  const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  for (const width of [320, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.getByRole('checkbox', { name: '周一', exact: true }).scrollIntoViewIfNeeded();
    const boxes = [];
    for (const name of weekdays) {
      const box = await page.getByRole('checkbox', { name, exact: true }).boundingBox();
      expect(box).not.toBeNull();
      boxes.push(box!);
    }
    for (const [index, box] of boxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(box.width - boxes[0].width)).toBeLessThan(1);
      expect(Math.abs(box.y - boxes[index < 4 ? 0 : 4].y)).toBeLessThan(1);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    expect(boxes[4].y).toBeGreaterThan(boxes[0].y);
    expect(Math.abs(boxes[4].x - boxes[0].x)).toBeLessThan(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const required = page.getByRole('switch', { name: '设为必做任务', exact: true });
  await expect(required).toBeChecked();
  const target = await page.getByTestId('task-required-switch-target').boundingBox();
  expect(target?.height).toBeGreaterThanOrEqual(44);
  const control = await page.getByTestId('task-required-switch').boundingBox();
  expect(control?.height).toBeLessThan(44);
  await required.click();
  await expect(required).not.toBeChecked();
  await expect(page.getByText('选做任务不影响当天的基础星星，也不会因未完成而扣星。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '选择周末', exact: true }).click();
  await page.getByRole('checkbox', { name: '周一', exact: true }).click();
  await page.getByLabel('任务名称', { exact: true }).fill('周末整理');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: '管理周末整理', exact: true })).toBeVisible();
  const task = (await saved(page)).tasks.find((item) => item.title === '周末整理');
  expect(task?.weekdays).toEqual([1, 6, 0]);
  expect(task?.required).toBe(false);
  await page.reload();
  await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
  await settings(page);
  await page.getByRole('button', { name: '管理周末整理', exact: true }).click();
  await expect(required).not.toBeChecked();
  for (const [index, name] of weekdays.entries()) {
    const day = page.getByRole('checkbox', { name, exact: true });
    if ([0, 5, 6].includes(index)) await expect(day).toBeChecked();
    else await expect(day).not.toBeChecked();
  }
});

test('reward edit, redemption, overspend prevention, undo protection and refund', async ({ page }) => {
  await start(page); await complete(page);
  await page.getByRole('button', { name: '星星礼品屋', exact: true }).click();
  await page.getByRole('button', { name: '编辑一个惊喜盲盒', exact: true }).click();
  await unlock(page);
  await page.getByLabel('兑换需要的星星', { exact: true }).fill('1');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('button', { name: '兑换心愿', exact: true }).click();
  await page.getByRole('button', { name: '确认兑换 · 1 ★', exact: true }).click();
  await expect(page.getByText('已兑换，请家长兑现礼物', { exact: false })).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(0);
  await page.getByRole('button', { name: '今日计划', exact: true }).click();
  await page.getByRole('button', { name: '取消完成阅读时光', exact: true }).click();
  await expect(page.getByText('这些星星已经兑换过礼物。请先在礼品屋撤销相关兑换，再修改记录。')).toBeVisible();
  expect((await saved(page)).days[getToday()].completedIds.length).toBe(4);
  await page.getByRole('button', { name: '星星礼品屋', exact: true }).click();
  await page.getByRole('button', { name: '撤销兑换', exact: true }).click();
  await page.getByRole('button', { name: '确认撤销并退还', exact: true }).click();
  await expect(page.getByText('已退回星星', { exact: false })).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(1);
});

test('选文件期间切到后台，返回后先验证家长身份，再确认替换', async ({ page }) => {
  await start(page);
  await settings(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '从备份导入' }).click();
  const picker = await chooser;
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await picker.setFiles({ name: 'little-stars.json', mimeType: 'application/json',
    buffer: Buffer.from(serializeBackup(createInitialData('小满'))) });
  await expect(page.getByText('请家长来一下')).toBeVisible();
  await expect(page.getByText('确认导入备份')).toHaveCount(0);
  await unlock(page);
  await expect(page.getByText('确认导入备份')).toBeVisible();
  expect((await saved(page)).childName).toBe('小星');
  await page.getByRole('button', { name: '确认替换并导入' }).click();
  await expect(page.getByText(/你好，小满/)).toBeVisible();
});

test('提交期间关闭按钮不可用，保存完成后才关闭规则弹窗', async ({ page }) => {
  await start(page);
  await settings(page);
  await page.getByRole('button', { name: '调整规则' }).click();
  await page.getByLabel('孩子的名字或昵称', { exact: true }).fill('小满');
  await page.evaluate(k => new Promise<void>(ready => {
    void navigator.locks.request(k, () => new Promise<void>(release => {
      window.addEventListener('finish-save', () => release(), { once: true });
      ready();
    }));
  }), key);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: '关闭', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByText('我们的小约定', { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('finish-save')));
  await expect(page.getByRole('button', { name: '当前孩子小满' })).toBeVisible();
  await expect(page.getByText('我们的小约定', { exact: true })).toHaveCount(0);
});

test('backup download roundtrip, import confirmation and corrupt file rejection', async ({ page }) => {
  await start(page); await complete(page); await settings(page);
  const downloadWait = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出完整备份', exact: true }).click();
  const download = await downloadWait;
  expect(download.suggestedFilename()).toMatch(/^starbuddy-backup-.*\.json$/);
  const path = await download.path();
  expect(path).toBeTruthy();
  const exported = validateFamily(parseBackup(await readFile(path!, 'utf8')));
  expect(getProgress(childData(exported)).balance).toBe(1);
  const imported = updateActive(exported, d => ({ ...d, childName: '小果' }));
  const chooserWait = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '从备份导入', exact: true }).click();
  await (await chooserWait).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(serializeBackup(imported)) });
  await expect(page.getByText('确认导入备份', { exact: true })).toBeVisible();
  expect((await saved(page)).childName).toBe('小星');
  await page.getByRole('button', { name: '确认替换并导入', exact: true }).click();
  await expect(page.getByText('你好，小果', { exact: false })).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(1);
  await settings(page);
  const badChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '从备份导入', exact: true }).click();
  await (await badChooser).setFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"wrong":true}') });
  await expect(page.getByText('导入备份失败，当前记录未更改。', { exact: false })).toBeVisible();
  expect((await saved(page)).childName).toBe('小果');
});

test('PIN protects parent actions after reload and penalty rules are prospective', async ({ page }) => {
  await start(page); await settings(page);
  await page.getByRole('button', { name: '调整规则', exact: true }).click();
  await page.getByLabel('孩子的名字或昵称', { exact: true }).fill('小豆');
  await page.getByRole('switch', { name: '开启连续未完成扣星规则', exact: true }).click();
  await page.getByLabel('连续未完成天数', { exact: true }).fill('2');
  await page.getByLabel('每次扣除星星', { exact: true }).fill('1');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: '当前孩子小豆' })).toBeVisible();
  expect((await saved(page)).settings.penalty.enabled).toBe(true);
  expect((await saved(page)).days[getToday()].penaltyRule.enabled).toBe(false);
  await page.getByRole('button', { name: '设置家长密码', exact: true }).click();
  await page.getByLabel('新密码', { exact: true }).fill('2468');
  await page.getByLabel('再次输入密码', { exact: true }).fill('2468');
  await page.getByRole('button', { name: '保存家长密码', exact: true }).click();
  await expect(page.getByRole('button', { name: '修改家长密码', exact: true })).toBeVisible();
  expect((await saved(page)).settings.parentPinHash).toMatch(/^[a-f0-9]{64}$/);
  await page.reload(); await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '家长设置', exact: true }).click();
  await page.getByLabel('家长密码', { exact: true }).fill('1111');
  await page.getByRole('button', { name: '解锁家长模式', exact: true }).click();
  await expect(page.getByText('密码不正确，请再试一次。', { exact: true })).toBeVisible();
  await page.getByLabel('家长密码', { exact: true }).fill('2468');
  await page.getByRole('button', { name: '解锁家长模式', exact: true }).click();
  await expect(page.getByText('每天做些什么', { exact: true })).toBeVisible();
});

test('PIN controls use exactly four masked digits, preserve leading zeroes and limit all three inputs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page); await settings(page);
  await page.getByRole('button', { name: '设置家长密码', exact: true }).click();
  const pin = page.getByLabel('新密码', { exact: true });
  const confirm = page.getByLabel('再次输入密码', { exact: true });
  for (const [label, field] of [['新密码', pin], ['再次输入密码', confirm]] as const) {
    await expect(field).toHaveAttribute('type', 'password');
    await expect(field).toHaveAttribute('inputmode', 'numeric');
    await expect(field).toHaveAttribute('maxlength', '4');
    await expect(page.getByTestId(new RegExp(`^pin-${label}-slot-`))).toHaveCount(4);
  }
  await pin.fill('1a2b');
  await expect(pin).toHaveValue('12');
  await pin.fill('0123');
  await expect(page.getByTestId('pin-新密码-filled')).toHaveCount(4);
  await expect(page.getByText('0123', { exact: true })).toHaveCount(0);
  await pin.press('End');
  await pin.press('Backspace');
  await expect(pin).toHaveValue('012');
  await expect(page.getByTestId('pin-新密码-filled')).toHaveCount(3);
  await page.getByRole('button', { name: '保存家长密码', exact: true }).click();
  await expect(page.getByText('请设置 4 位数字密码。', { exact: true })).toBeVisible();
  await pin.fill('012345');
  await expect(pin).toHaveValue('0123');
  await expect(page.getByTestId('pin-新密码-filled')).toHaveCount(4);
  await expect(page.getByText('请设置 4 位数字密码。', { exact: true })).toHaveCount(0);
  await confirm.fill('0124');
  await page.getByRole('button', { name: '保存家长密码', exact: true }).click();
  await expect(page.getByText('两次密码不一致，请检查。', { exact: true })).toBeVisible();
  await confirm.fill('012345');
  await expect(confirm).toHaveValue('0123');
  await page.getByRole('button', { name: '保存家长密码', exact: true }).click();
  await expect(page.getByRole('button', { name: '修改家长密码', exact: true })).toBeVisible();
  expect((await saved(page)).settings.parentPinHash).toBe(createHash('sha256').update('little-stars:parent-pin:v1:0123').digest('hex'));
  await page.reload();
  await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '家长设置', exact: true }).click();
  const gate = page.getByLabel('家长密码', { exact: true });
  await expect(page.getByRole('button', { name: /密码迁移|验证旧密码|返回四位密码/ })).toHaveCount(0);
  await expect(page.getByLabel('旧版家长密码', { exact: true })).toHaveCount(0);
  await expect(gate).toHaveAttribute('type', 'password');
  await expect(gate).toHaveAttribute('maxlength', '4');
  await expect(page.getByTestId(/^pin-家长密码-slot-/)).toHaveCount(4);
  await expect(gate).toHaveValue('');
  await expect(page.getByTestId('pin-家长密码-filled')).toHaveCount(0);
  await gate.fill('123');
  await page.getByRole('button', { name: '解锁家长模式', exact: true }).click();
  await expect(page.getByText('请输入 4 位数字密码。', { exact: true })).toBeVisible();
  await gate.fill('6543');
  await page.getByRole('button', { name: '解锁家长模式', exact: true }).click();
  await expect(page.getByText('密码不正确，请再试一次。', { exact: true })).toBeVisible();
  await gate.fill('012345');
  await expect(gate).toHaveValue('0123');
  await page.getByRole('button', { name: '解锁家长模式', exact: true }).click();
  await expect(page.getByText('每天做些什么', { exact: true })).toBeVisible();
});

test('超二十年的家庭记录可只读浏览并完整导出，不改写原件', async ({ page }) => {
  const family = migrate(createInitialData('小星', addDays(getToday(), -7700)));
  family.children.push(toChild(createInitialData('小满'), 'second'));
  const raw = JSON.stringify(family);
  await page.addInitScript(({ key, raw }) => localStorage.setItem(key, raw), { key, raw });
  await page.goto('./');
  await expect(page.getByText('家庭记录已进入只读模式')).toBeVisible();
  await expect(page.getByText(/未完成 · 阅读时光/)).toBeVisible();
  await page.getByRole('button', { name: '切换到小满' }).click();
  await expect(page.getByText(`${getToday()} · 只读`)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出完整备份' }).click();
  await unlock(page);
  expect(JSON.parse(await readFile(await (await download).path(), 'utf8')).data).toEqual(family);
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(raw);
});

for (const source of ['安全副本', '旧版文件']) {
  test(`冷启动首次读盘失败仍可通过${source}恢复并重启`, async ({ page }) => {
    const initial = createInitialData('小星');
    await page.addInitScript(({ key, initial }) => {
      if (sessionStorage.getItem('failed')) return;
      sessionStorage.setItem('failed', 'yes');
      localStorage.setItem('@little-stars/recovery/v1', 'BROKEN');
      localStorage.setItem('@little-stars/pre-migration/v1', JSON.stringify(initial));
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function (name) {
        if (name === key) {
          Storage.prototype.getItem = read;
          throw new Error('读取失败'.repeat(100));
        }
        return read.call(this, name);
      };
    }, { key, initial });
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto('./');
    await expect(page.getByText('记录暂时无法打开')).toBeVisible();
    if (source === '安全副本') {
      await page.getByRole('button', { name: '从本机安全副本恢复' }).click();
    } else {
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: '导入备份文件' }).click();
      await (await chooser).setFiles({ name: 'little-stars-old.json', mimeType: 'application/json',
        buffer: Buffer.from(serializeBackup({ ...initial, childName: '小满' })) });
    }
    await page.getByRole('button', { name: '确认替换并导入' }).click();
    await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
    expect((await saved(page)).childName).toBe(source === '安全副本' ? '小星' : '小满');
  });
}

test('corrupt local data is never overwritten; confirmed recovery restores snapshot', async ({ page }) => {
  const backup = createInitialData('小星');
  await page.addInitScript(({ key, backup }) => {
    localStorage.setItem(key, 'BROKEN');
    localStorage.setItem('@little-stars/recovery/v1', JSON.stringify(backup));
  }, { key, backup });
  await page.goto('./');
  await expect(page.getByText('记录暂时无法打开', { exact: true })).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('BROKEN');
  await page.getByRole('button', { name: '从本机安全副本恢复', exact: true }).click();
  await page.getByRole('button', { name: '确认替换并导入', exact: true }).click();
  await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('@little-stars/corrupt/v1'))).toBe('BROKEN');
});

test('tasks and the first check-in are on the initial viewport across phone and tablet sizes', async ({ page }) => {
  await start(page);
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [834, 1194], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: '今日计划', exact: true }).click();
    await expect(page.getByText('今日小任务', { exact: true })).toBeInViewport({ ratio: 1 });
    const check = page.getByRole('button', { name: '完成阅读时光', exact: true });
    await expect(check).toBeInViewport({ ratio: 1 });
    const box = await check.boundingBox();
    const calendar = await page.getByRole('button', { name: '上一周', exact: true }).boundingBox();
    expect(box).not.toBeNull();
    expect(calendar).not.toBeNull();
    expect(box!.y).toBeLessThan(calendar!.y);
    if (width < 900) {
      const tab = await page.getByRole('button', { name: '今日计划', exact: true }).boundingBox();
      expect(box!.y + box!.height).toBeLessThan(tab!.y);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '今日计划', exact: true }).click();
  await page.getByRole('button', { name: '完成阅读时光', exact: true }).click();
  await expect(page.getByRole('button', { name: '取消完成阅读时光', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '打开成长日历', exact: true }).click();
  await expect(page.getByText('星星小账本', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${getToday()} \\d颗星星`) }).click();
  await expect(page.getByRole('button', { name: '取消完成阅读时光', exact: true })).toBeInViewport({ ratio: 1 });
  for (const title of ['练习钢琴', '英语小课堂', '快乐运动']) {
    await page.getByRole('button', { name: `完成${title}`, exact: true }).click();
    await expect(page.getByRole('button', { name: `取消完成${title}`, exact: true })).toBeVisible();
  }
  await expect(page.getByText('今天的你，', { exact: false })).toHaveCount(0);
});

test('a failed local save keeps the prior data and clearly reports the failure', async ({ page }) => {
  await start(page);
  await page.evaluate((k) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === k) throw new DOMException('Test quota exhausted', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  }, key);
  await page.getByRole('button', { name: '完成阅读时光', exact: true }).click();
  await expect(page.getByText('保存失败，已有数据已保留', { exact: false })).toBeVisible();
  expect((await saved(page)).days[getToday()].completedIds).toEqual([]);
  await expect(page.getByRole('button', { name: '完成阅读时光', exact: true })).toBeVisible();
  await expect(page.getByTestId('task-completion-feedback')).toHaveCount(0);
  await expect(page.getByTestId('daily-harvest')).toHaveCount(0);
});

test('one collection choice pairs a companion, customizes without parent access, and preserves balance and backup', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.getByLabel('孩子的名字或昵称', { exact: true }).fill('小芽');
  await expect(page.getByRole('radio')).toHaveCount(6);
  await page.getByRole('radio', { name: '收集小红花', exact: true }).click();
  await expect(page.getByText('小花精灵会陪你一起攒小花。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '快速体验', exact: true }).click();
  await expect(page.getByRole('button', { name: '和小花精灵击掌', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '完成每日阅读', exact: true }).click();
  await page.getByRole('button', { name: '完成收拾书包', exact: true }).click();
  await expect(page.getByTestId('daily-harvest')).toContainText('+1 朵小花');
  await page.getByRole('button', { name: '收起收获庆祝', exact: true }).click();
  await page.getByRole('button', { name: '装扮我的小世界', exact: true }).click();
  await page.getByRole('radio', { name: '收集恐龙贴纸', exact: true }).click();
  await expect(page.getByText('小恐龙来啦！', { exact: true })).toBeVisible();
  await page.getByLabel('给小伙伴起个名字（选填）', { exact: true }).fill('慢慢');
  await page.getByRole('button', { name: '就选这个，出发！', exact: true }).click();
  await expect(page.getByRole('button', { name: '和慢慢击掌', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '和慢慢击掌', exact: true }).click();
  await expect(page.getByText('击掌！我们一起慢慢来。', { exact: true })).toBeVisible();
  await expect(page.getByTestId('collection-balance')).toHaveText('1 枚恐龙贴纸');
  expect(getProgress(await saved(page)).balance).toBe(1);
  await expect(page.getByRole('button', { name: '进入家长模式', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '和慢慢击掌', exact: true })).toBeVisible();
  await expect(page.getByTestId('daily-harvest')).toHaveCount(0);
  await page.getByRole('button', { name: '成长足迹', exact: true }).click();
  await expect(page.getByText('恐龙贴纸小账本', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '贴纸礼品屋', exact: true }).click();
  await expect(page.getByText('可以使用的恐龙贴纸', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '编辑挑一张小贴纸', exact: true }).click();
  await unlock(page);
  await page.getByLabel('兑换需要的恐龙贴纸', { exact: true }).fill('1');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('button', { name: '兑换心愿', exact: true }).click();
  await page.getByRole('button', { name: '确认兑换 · 1 🦕', exact: true }).click();
  await expect(page.getByText('已兑换，请家长兑现礼物', { exact: false })).toBeVisible();
  expect(getProgress(await saved(page)).balance).toBe(0);
  await page.getByRole('button', { name: '撤销兑换', exact: true }).click();
  await page.getByRole('button', { name: '确认撤销并退还', exact: true }).click();
  await expect(page.getByText('已退回恐龙贴纸', { exact: false })).toBeVisible();
  await settings(page);
  const downloadWait = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出完整备份', exact: true }).click();
  const download = await downloadWait;
  const path = await download.path();
  const restored = childData(validateFamily(parseBackup(await readFile(path!, 'utf8'))));
  expect(restored).toEqual(await saved(page));
  expect(restored.settings.experience).toEqual({ collection: 'dinosaur', companionName: '慢慢', reduceMotion: false });
  expect(restored.days[getToday()].celebratedDaily).toBe(true);
  expect(errors).toEqual([]);
});

for (const { collection, label, buddy, unit, width, height } of [
  { collection: 'heart', label: '爱心', buddy: '爱心宝宝', unit: '颗', width: 320, height: 568 },
  { collection: 'gem', label: '宝石', buddy: '宝石精灵', unit: '颗', width: 390, height: 844 },
  { collection: 'shell', label: '贝壳', buddy: '贝壳宝宝', unit: '枚', width: 768, height: 1024 },
]) {
  test(`${collection} automatically replaces a legacy companion, preserves records, and fits its mobile grid`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    const legacy = createInitialData('小芽');
    legacy.days[getToday()].completedIds = legacy.days[getToday()].tasks.map((task) => task.id);
    legacy.settings.experience = { collection: 'flower', companion: 'dinosaur', companionName: '', reduceMotion: true };
    await page.addInitScript(({ key, legacy }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(legacy));
    }, { key, legacy });
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await expect(page.getByRole('button', { name: '和小花精灵击掌', exact: true })).toBeVisible();
    const before = await saved(page);
    const artwork = (name: string) => page.getByRole('button', { name: `和${name}击掌`, exact: true }).locator('svg *').evaluateAll((elements) => elements.map((el) => ({
      tag: el.tagName,
      attributes: Object.fromEntries(Array.from(el.attributes, ({ name, value }) => [name, value])),
    })));
    const oldArt = await artwork('小花精灵');
    await page.getByRole('button', { name: '装扮我的小世界', exact: true }).click();
    await expect(page.getByRole('radio')).toHaveCount(6);
    const boxes = await page.getByRole('radio').evaluateAll((elements) => elements.map((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    }));
    for (const [index, box] of boxes.entries()) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(box.y - boxes[index < 3 ? 0 : 3].y)).toBeLessThan(1);
    }
    expect(boxes[3].y).toBeGreaterThan(boxes[0].y);
    await page.getByRole('radio', { name: `收集小${label}`, exact: true }).click();
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
    await expect(page.getByLabel('给小伙伴起个名字（选填）', { exact: true })).toHaveAttribute('placeholder', buddy);
    await page.getByRole('button', { name: '关闭', exact: true }).click();
    expect(await saved(page)).toEqual(before);
    await expect(page.getByRole('button', { name: '和小花精灵击掌', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '装扮我的小世界', exact: true }).click();
    await page.getByRole('radio', { name: `收集小${label}`, exact: true }).click();
    await page.getByRole('button', { name: '就选这个，出发！', exact: true }).click();
    await expect(page.getByRole('button', { name: `和${buddy}击掌`, exact: true })).toBeVisible();
    const art = await artwork(buddy);
    expect(art).not.toEqual(oldArt);
    const changed = await saved(page);
    expect(changed).toEqual({ ...before, revision: (before.revision ?? 0) + 1, settings: { ...before.settings, experience: { collection, companionName: '', reduceMotion: true } } });
    expect(getProgress(changed)).toEqual(getProgress(before));
    expect(parseBackup(serializeBackup(changed))).toEqual(changed);
    await page.reload();
    await expect(page.getByRole('button', { name: `和${buddy}击掌`, exact: true })).toBeVisible();
    expect(await artwork(buddy)).toEqual(art);
    await expect(page.getByRole('button', { name: '取消完成阅读时光', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('collection-balance')).toHaveText(`1 ${unit}${label}`);
    await expect(page.getByTestId('daily-harvest')).toHaveCount(0);
    await page.getByRole('button', { name: '成长足迹', exact: true }).click();
    await expect(page.getByText(`${label}小账本`, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `${label}礼品屋`, exact: true }).click();
    await expect(page.getByText(`可以使用的${label}`, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('completion feedback follows successful saves, moves the reward, and never replays the daily celebration', async ({ page }) => {
  await start(page);
  await expect(page.getByTestId('buddy-bubble')).toHaveCount(0);
  await expect(page.getByText(/陪着你|点点我|听不到？/)).toHaveCount(0);
  await page.getByRole('button', { name: '完成阅读时光', exact: true }).click();
  await expect(page.getByTestId('buddy-bubble')).toHaveText('这份认真，我看见啦！');
  await expect(page.getByTestId('task-completion-feedback')).toBeVisible();
  await expect(page.getByTestId('daily-harvest')).toHaveCount(0);
  await page.getByRole('button', { name: '和小星星击掌', exact: true }).click();
  await expect(page.getByText('击掌！我们一起慢慢来。', { exact: true })).toBeVisible();
  await expect(page.getByTestId('buddy-bubble')).toHaveCount(0, {timeout:3500});
  for (const title of ['练习钢琴', '英语小课堂']) {
    await page.getByRole('button', { name: `完成${title}`, exact: true }).click();
    await expect(page.getByRole('button', { name: `取消完成${title}`, exact: true })).toBeVisible();
  }
  await page.evaluate((k) => {
    const original = Storage.prototype.setItem;
    let fail = true;
    Storage.prototype.setItem = function (storageKey, value) {
      if (storageKey === k && fail) { fail = false; throw new DOMException('Test quota exhausted', 'QuotaExceededError'); }
      return original.call(this, storageKey, value);
    };
  }, key);
  await page.getByRole('button', { name: '完成快乐运动', exact: true }).click();
  await expect(page.getByText('保存失败，已有数据已保留', { exact: false })).toBeVisible();
  await expect(page.getByTestId('daily-harvest')).toHaveCount(0);
  await expect(page.getByTestId('task-completion-feedback')).toHaveCount(0);
  expect((await saved(page)).days[getToday()].celebratedDaily).not.toBe(true);
  await page.getByRole('button', { name: '关闭提示', exact: true }).click();
  await page.getByRole('button', { name: '完成快乐运动', exact: true }).click();
  const flight = page.getByTestId('harvest-flight');
  await expect(flight).toBeVisible();
  const initialTransform = await flight.evaluate((el) => getComputedStyle(el).transform);
  await expect.poll(() => flight.evaluate((el) => getComputedStyle(el).transform)).not.toBe(initialTransform);
  expect(getProgress(await saved(page)).balance).toBe(1);
  expect((await saved(page)).days[getToday()].celebratedDaily).toBe(true);
  await page.getByRole('button', { name: '收起收获庆祝', exact: true }).click();
  await page.getByRole('button', { name: '取消完成阅读时光', exact: true }).click();
  await expect(page.getByRole('button', { name: '完成阅读时光', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '完成阅读时光', exact: true }).click();
  await expect(page.getByRole('button', { name: '取消完成阅读时光', exact: true })).toBeVisible();
  await expect(page.getByTestId('daily-harvest')).toHaveCount(0);
  expect(getProgress(await saved(page)).balance).toBe(1);
});

for (const reducedBy of ['system', 'preference']) {
  test(`reduced motion from ${reducedBy} retains static rewards without a flying animation`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reducedBy === 'system' ? 'reduce' : 'no-preference' });
    await start(page);
    if (reducedBy === 'preference') {
      await page.getByRole('button', { name: '装扮我的小世界', exact: true }).click();
      await page.getByRole('switch', { name: '减少动态效果', exact: true }).click();
      await page.getByRole('button', { name: '就选这个，出发！', exact: true }).click();
      await page.reload();
      await expect(page.getByText('今日小任务', { exact: true })).toBeVisible();
    }
    await complete(page);
    await expect(page.getByTestId('daily-harvest')).toContainText('+1 颗星星');
    await expect(page.getByTestId('harvest-flight')).toHaveCount(0);
    await expect(page.getByTestId('task-completion-feedback')).toHaveCSS('transform', 'none');
    expect(getProgress(await saved(page)).balance).toBe(1);
  });
}

test('crossing midnight materializes a fresh day and advances the today view', async ({ page }) => {
  const today = getToday();
  await page.clock.install({ time: new Date(`${today}T23:59:50`) });
  await start(page); await complete(page);
  await page.clock.runFor(31_000);
  await expect(page.getByRole('button', { name: '完成阅读时光', exact: true })).toBeVisible();
  const data = await saved(page);
  expect(data.days[addDays(today, 1)].completedIds).toEqual([]);
  expect(data.days[today].completedIds.length).toBe(4);
  await expect(page.getByText('你好，小星', { exact: false })).toBeVisible();
});
