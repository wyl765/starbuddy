import { t } from './i18n';

export const backupTip = () => t('桌面图标和浏览器普通页的数据可能各自独立。已有记录？建议先在家长设置里导出备份。', 'The installed app and your browser may store data separately. If you already have records, export a backup in parent settings first.');

export const installSteps = {
  get wechat() { return [t('点右上角「···」→「在默认浏览器打开」', 'Tap “···” at the top right, then “Open in Default Browser”.'), t('在浏览器里点「分享」→「添加到主屏幕」', 'In your browser, tap “Share”, then “Add to Home Screen”.')]; },
  get ios() { return [t('点浏览器的「分享」图标', 'Tap the Share icon in your browser.'), t('下滑选「添加到主屏幕」→ 点「添加」', 'Scroll down to “Add to Home Screen”, then tap “Add”.')]; },
  get menu() { return [t('打开浏览器菜单', 'Open your browser menu.'), t('选「安装应用」或「添加到主屏幕」，按提示确认', 'Choose “Install app” or “Add to Home Screen”, then confirm.')]; },
};

export function installRoute(ua: string, standalone: boolean, hasPrompt: boolean) {
  if (standalone) return 'hidden';
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return hasPrompt ? 'prompt' : 'menu';
}
