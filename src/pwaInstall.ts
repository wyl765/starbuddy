import { t } from './i18n';

export const backupTip = () => t('桌面图标和浏览器普通页的数据可能各自独立。已有记录？建议先在家长设置里导出备份。', 'The installed app and your browser may store data separately. If you already have records, export a backup in parent settings first.');

const openBrowser = () => t('点微信右上角「···」，选择「在默认浏览器打开」', 'Tap “···” at the top right in WeChat, then “Open in Default Browser”.');

export const installSteps = {
  get wechat() { return [openBrowser(), ...this.ios]; },
  get wechatMenu() { return [openBrowser(), ...this.menu]; },
  get ios() {
    return [
      t('点浏览器底部的菜单（••• 或 ≡）', 'Open the browser menu (••• or ≡) at the bottom.'),
      t('点「共享」', 'Tap Share.'),
      t('选择「添加到主屏幕」（部分浏览器显示为「安装到主屏幕」），确认添加', 'Choose Add to Home Screen and confirm.'),
    ];
  },
  get menu() { return [t('打开浏览器菜单', 'Open your browser menu.'), t('选「安装应用」或「添加到主屏幕」，按提示确认', 'Choose “Install app” or “Add to Home Screen”, then confirm.')]; },
};

export function installRoute(ua: string, standalone: boolean, hasPrompt: boolean) {
  if (standalone) return 'hidden';
  const ios = /iPhone|iPad|iPod/i.test(ua);
  if (/MicroMessenger/i.test(ua)) return ios ? 'wechat' : 'wechatMenu';
  if (ios) return 'ios';
  return hasPrompt ? 'prompt' : 'menu';
}
