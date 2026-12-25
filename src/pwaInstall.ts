export const backupTip = '桌面图标和浏览器普通页的数据可能各自独立。已有记录？建议先在家长设置里导出备份。';

export const installSteps = {
  wechat: ['点右上角「···」→「在默认浏览器打开」', '在浏览器里点「分享」→「添加到主屏幕」'],
  ios: ['点浏览器的「分享」图标', '下滑选「添加到主屏幕」→ 点「添加」'],
  menu: ['打开浏览器菜单', '选「安装应用」或「添加到主屏幕」，按提示确认'],
};

export function installRoute(ua: string, standalone: boolean, hasPrompt: boolean) {
  if (standalone) return 'hidden';
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return hasPrompt ? 'prompt' : 'menu';
}
