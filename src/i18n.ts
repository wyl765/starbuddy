export type Language = 'zh' | 'en';
export type LanguageSetting = 'auto' | Language;

export function systemLocale(web: boolean, browser: Pick<Navigator, 'languages' | 'language'> | undefined = typeof navigator === 'undefined' ? undefined : navigator) {
  return (web && browser ? browser.languages?.[0] ?? browser.language : undefined)
    ?? Intl.DateTimeFormat().resolvedOptions().locale;
}

export function resolveLanguage(setting: LanguageSetting = 'auto', locale?: string): Language {
  if (setting !== 'auto') return setting;
  return /^zh/i.test(locale ?? systemLocale(process.env.EXPO_OS === 'web')) ? 'zh' : 'en';
}

// One active household per app. Keep the engine usable without React or native modules.
let language: Language = 'zh';
const listeners = new Set<() => void>();
export const getLanguage = () => language;
export const isEnglish = () => language === 'en';
export const t = (zh: string, en: string) => isEnglish() ? en : zh;
const restLabels = {
  sick: ['生病了，好好休息', 'Feeling sick'],
  travel: ['家庭出行', 'Family trip'],
  rest: ['今天需要休息', 'Taking a break'],
} as const;
export const restChoices = ['sick', 'travel', 'rest'] as const;
export function restCode(value: string) {
  return restChoices.find(key => key === value || restLabels[key].some(label => label === value));
}
export function restLabel(value: string) {
  const code = restCode(value);
  return code ? t(restLabels[code][0], restLabels[code][1]) : value;
}
export const restAction = (resting: boolean) => resting
  ? t('管理今日请假条', 'Edit today’s rest day') : t('今日请假条', 'Take today off');
export const protectedStreak = (days: number) => t(`今日休息中 · 已为你守住连续 ${days} 天`,
  days ? `Resting today · Your ${days}-day streak is safe` : 'Resting today · Start fresh tomorrow');
export const canvasHint = () => t('拖动贴纸，自动避开伙伴和按钮。点下方贴纸置顶。', 'Drag stickers around your buddy and the controls. Tap a sticker below to bring it forward.');
export const soundHint = () => t('听不到？请检查标签页静音和设备媒体音量。', 'No sound? Check the tab and device volume.');

export function displayDate(date: string) {
  return isEnglish() ? new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  }) : date;
}

export function subscribeLanguage(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setLanguage(setting: LanguageSetting = 'auto') {
  const next = resolveLanguage(setting);
  if (next === language) return;
  language = next;
  listeners.forEach(listener => listener());
}
