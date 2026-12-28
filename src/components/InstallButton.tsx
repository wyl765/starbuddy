import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { backupTip, installRoute, installSteps } from '../pwaInstall';
import { theme } from '../theme';
import { t } from '../i18n';
import { Button, Icon, Sheet, Txt, common } from './ui';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const hiddenKey = '@little-stars/hide-install';
const web = Platform.OS === 'web' && typeof window !== 'undefined';

export function useInstallButton(notify: (message: string, error?: boolean) => void, reducedMotion: boolean) {
  const pending = useRef<InstallPrompt | null>(null);
  const [guide, setGuide] = useState<keyof typeof installSteps | null>(null);
  const [hidden, setHidden] = useState(() => {
    try { return !web || localStorage.getItem(hiddenKey) === '1'; }
    catch { console.warn(t('无法读取桌面安装偏好', 'Could not read install preferences.')); return false; }
  });
  const [standalone, setStandalone] = useState(() => web && (window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true)));

  useEffect(() => {
    if (!web || hidden) return;
    const media = window.matchMedia('(display-mode: standalone)');
    function capture(event: Event) {
      event.preventDefault();
      pending.current = event as InstallPrompt;
    }
    function installed() {
      setHidden(true);
      setGuide(null);
    }
    function changed() {
      setStandalone(media.matches || ('standalone' in navigator && navigator.standalone === true));
      setGuide(null);
    }
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', installed);
    media.addEventListener('change', changed);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', installed);
      media.removeEventListener('change', changed);
    };
  }, [hidden]);

  if (hidden || standalone) return null;
  async function install() {
    const event = pending.current;
    const route = installRoute(navigator.userAgent, standalone, !!event);
    if (route === 'hidden') return;
    if (route !== 'prompt') return setGuide(route);
    if (!event) return;
    pending.current = null;
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === 'accepted') {
        setHidden(true);
        notify(t('已确认安装，稍后就能从桌面打开星伴啦！', 'Installation confirmed! You’ll be able to open StarBuddy from its icon soon.'));
      }
    } catch {
      setGuide('menu');
    }
  }
  function dismiss() {
    setGuide(null);
    try {
      localStorage.setItem(hiddenKey, '1');
      setHidden(true);
    } catch {
      notify(t('浏览器未能保存偏好，请允许本地存储后重试。', 'Couldn’t save your preference. Allow local storage and try again.'), true);
    }
  }
  const steps = guide ? installSteps[guide] : [];
  const shareIndex = guide === 'ios' || guide === 'wechat' ? steps.length - 2 : -1;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={t('装到桌面', 'Install StarBuddy')} onPress={install}
      style={({ pressed }) => [common.row, { gap: 4, paddingHorizontal: 10, height: 34, borderRadius: 17, backgroundColor: pressed ? theme.purpleDark : theme.purple }]}>
      <Icon name="download" size={14} color="white" /><Txt size={12} weight="700" color="white">{t('装到桌面', 'Install')}</Txt>
    </Pressable>
    {guide && <Sheet title={t('把星伴装到桌面', 'Install StarBuddy')} onClose={() => setGuide(null)} reducedMotion={reducedMotion}>
      <View style={{ gap: 18 }}>
        {steps.map((step, i) => <View key={step} style={[common.row, { gap: 12 }]}>
          <View style={{ backgroundColor: theme.purpleLight, padding: 10, borderRadius: 14 }}>
            <Icon name={i === shareIndex ? 'share' : i === steps.length - 1 ? 'plus-square' : 'more-horizontal'} color={theme.purpleDark} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Txt size={13} weight="700" color={theme.purpleDark}>{t(`第 ${i + 1} 步`, `Step ${i + 1}`)}</Txt>
            <Txt size={17} weight="700" style={{ lineHeight: 26 }}>{step}</Txt>
          </View>
        </View>)}
        <Txt size={13} color={theme.muted} style={{ lineHeight: 21 }}>{backupTip()}</Txt>
        <View style={common.between}>
          <Button label={t('暂不显示', 'Hide for now')} variant="ghost" onPress={dismiss} />
          <Button label={t('知道了', 'Got it')} onPress={() => setGuide(null)} style={{ flex: 1 }} />
        </View>
      </View>
    </Sheet>}
  </>;
}
