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
