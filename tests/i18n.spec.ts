import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { createInitialData } from '../src/engine';
import { migrate } from '../src/migration';

test.use({ locale: 'en-US', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const key = '@little-stars/data/v1';
const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

async function english(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const text = await page.evaluate(() => [
    document.body.innerText,
    ...Array.from(document.querySelectorAll('[aria-label], [placeholder]'), element =>
      `${element.getAttribute('aria-label')} ${element.getAttribute('placeholder')}`),
  ].join(' ').replaceAll('简体中文', ''));
  expect(text.match(/\p{Script=Han}+/gu)).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
}

async function row(page: Page, names: string[]) {
  const boxes = await Promise.all(names.map(name => page.getByRole('button', { name, exact: true }).evaluate(button => {
    const { left, right, top, height } = button.getBoundingClientRect();
    const clipped = Array.from(button.querySelectorAll<HTMLElement>('*')).some(el => {
      if (el.children.length || !el.innerText?.trim()) return false;
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = new Set(Array.from(range.getClientRects(), r => Math.round(r.top)));
      return el.scrollWidth > el.clientWidth + 1 || lines.size > 1;
    });
    return { left, right, center: top + height / 2, clipped };
  })));
  boxes.forEach((box, i) => {
    expect(box.clipped, names[i]).toBe(false);
    expect(box.left).toBeGreaterThanOrEqual(i ? boxes[i - 1].right - 1 : 0);
    expect(box.right).toBeLessThanOrEqual(390);
    expect(Math.abs(box.center - boxes[0].center)).toBeLessThan(4);
  });
}

test('390px · 英文引导、计时打卡、盲盒装饰、账本、家长和语言持久化', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (process.env.I18N_SHOTS) await page.screenshot({ path: join(process.env.I18N_SHOTS, `${name}.png`), animations: 'disabled' });
  };
  await page.goto('./');
  await page.getByPlaceholder('What should we call you?').fill('Mia');
  await button('切换到中文').click();
  await expect(page.getByPlaceholder('怎样称呼你？')).toHaveValue('Mia');
  await button('Switch to English').click();
  await button('Next').click();
  await expect(page.getByText('Read a book', { exact: true })).toBeVisible();
  await english(page);
  await button('Start StarBuddy').click();
  await button('Next').click();
  await english(page);
  await button('Next').click();
  await button('Got it').click();
  await expect(button('Timer: Read a book')).toBeVisible();
  await english(page);
  await row(page, ['Today', 'Star Shop', 'Journey', 'Parents']);
  await row(page, ['Install StarBuddy', 'Enter parent mode']);
  await row(page, ['Stickers', 'Customize my world', 'Turn sound off']);
  await expect(button('Test sound')).toHaveCount(0);
  await row(page, ['Timer: Read a book', 'Complete: Read a book']);
  await button('Timer: Read a book').click();
  await button('Start timer').click();
  await button('Pause').click();
  await english(page);
  await button('Close').click();
  await button('Complete: Read a book').click();
  await expect(button('Undo completion: Read a book')).toBeVisible();
  await button('Stickers').click();
  await page.getByText(/Open pack \(1 available\)/).click();
  await button('Add to home').click();
  await expect(button('Remove from home')).toBeVisible();
  await english(page);
  await button('Back to album').click();
  for (const label of ['Tasks finished', 'Perfect days']) {
    const meter = page.getByText(label);
    await expect(meter).toBeVisible();
    expect(await meter.evaluate(el => {
      const left = el.getBoundingClientRect();
      const right = el.nextElementSibling!.getBoundingClientRect();
      return left.right < right.left && right.right <= 390 && Math.abs(left.top - right.top) < 3 && left.height < 24 && right.height < 24;
    })).toBe(true);
  }
  await english(page);
  await shot('02-英文模式盲盒贴纸本');
  await button('Close').click();
  await page.reload();
  await expect(page.getByTestId('home-sticker')).toBeInViewport();
  await expect(button('Undo completion: Read a book')).toBeVisible();
  await shot('01-英文模式首页与贴纸装饰');
  await button('Install StarBuddy').click();
  await button('Got it').waitFor();
  await english(page);
  await button('Got it').click();
  await button('Star Shop').click();
  await expect(page.getByText('Pick a sticker', { exact: true }).first()).toBeVisible();
  await english(page);
  await button('Journey').click();
  await english(page);
  await button('Parents').click();
  await button('I’m a parent. Continue').click();
  const radio = (name: string) => page.getByRole('radio', { name, exact: true });
  await expect(radio('English')).toBeChecked();
  await english(page);
  await shot('03-家长设置语言切换入口');
  await radio('简体中文').click();
  await expect(button('家长设置')).toBeVisible();
  await page.reload();
  await button('家长设置').click();
  await button('我是家长，确认进入').click();
  await radio('跟随系统').click();
  await expect(radio('System')).toBeChecked();
  await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k)!).settings.language, key)).toBe('auto');
  await radio('English').click();
  await expect(radio('English')).toBeChecked();
  await button('Manage Read a book').click();
  await button('Delete task').waitFor();
  await english(page);
  await button('Delete task').click();
  await button('Delete forever').waitFor();
  await english(page);
  await button('Not now').click();
  await button('Today').click();
  await button('Bonus reward').click();
  await button('Increase bonus').click();
  await english(page);
  await button('Give 2 stars').click();
  await button('Undo').click();
  await button('Undo bonus').click();
  await expect(button('Undo')).toHaveCount(0);
  await button('Customize my world').click();
  await radio('Collect dinos').click();
  await english(page);
  await button('Use this theme').click();
  await expect(button('Dino Shop')).toBeVisible();
  await row(page, ['Today', 'Dino Shop', 'Journey', 'Parents']);
  await english(page);
});

test('旧家庭跟随系统，英文界面保留原有中文任务和昵称', async ({ page }) => {
  const family = migrate(createInitialData('乐乐'));
  await page.addInitScript(({ key, family }) => localStorage.setItem(key, JSON.stringify(family)), { key, family });
  await page.goto('./');
  await expect(page.getByText(/Hi, 乐乐/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete: 阅读时光' })).toBeVisible();
});

test('浏览器首选语言优先于 language，英文快速体验在中文环境下保持偏好', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'languages', { value: ['zh-Hans', 'en-US'] }));
  await page.goto('./');
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await page.getByRole('button', { name: 'Quick start' }).click();
  await expect(page.getByRole('button', { name: 'Complete: Read a book' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Complete: Pack my bag' })).toBeVisible();
  await english(page);
});
