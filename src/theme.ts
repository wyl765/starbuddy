import { t } from './i18n';
import { Platform } from 'react-native';
import type { RewardIcon, TaskIcon } from './types';

export const theme = {
  bg: '#F0F5FF',
  surface: '#FFFFFF',
  ink: '#26304B',
  muted: '#596785',
  subtle: '#7986A4',
  line: '#ECEEF5',
  purple: '#6355D7',
  purpleDark: '#483CA8',
  purpleLight: '#F0EDFC',
  yellow: '#F3BA47',
  yellowLight: '#FFF7E4',
  green: '#18765D',
  greenLight: '#EDF7F1',
  red: '#C7767B',
  redLight: '#FCF0F0',
  get font() {
    return Platform.OS === 'web' ? t('"Nunito", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
      '"Nunito", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif') : undefined;
  },
};

export const taskMeta: Record<TaskIcon, { emoji: string; color: string; bg: string; label: string }> = {
  book: { emoji: '📖', color: '#7C91D4', bg: '#EFF3FE', get label() { return t('阅读', 'Reading'); } },
  piano: { emoji: '🎹', color: '#A18ACB', bg: '#F4EEFB', get label() { return t('音乐', 'Music'); } },
  english: { emoji: '🔤', color: '#D4A45E', bg: '#FFF6E5', get label() { return t('语言', 'Language'); } },
  sport: { emoji: '🏃', color: '#6CA68B', bg: '#ECF7EF', get label() { return t('运动', 'Sports'); } },
  art: { emoji: '🎨', color: '#CD8E9E', bg: '#FCEFF3', get label() { return t('创意', 'Art'); } },
  chores: { emoji: '🧹', color: '#68A5B0', bg: '#EAF6F7', get label() { return t('家务', 'Chores'); } },
  sleep: { emoji: '🌙', color: '#8C8BC5', bg: '#F0F0FC', get label() { return t('作息', 'Routine'); } },
  custom: { emoji: '🌱', color: '#82A56F', bg: '#F0F6E9', get label() { return t('成长', 'Growth'); } },
};

export const rewardMeta: Record<RewardIcon, { emoji: string; bg: string; label: string }> = {
  gift: { emoji: '🎁', bg: '#F5EDFB', get label() { return t('惊喜', 'Surprise'); } },
  toy: { emoji: '🧸', bg: '#FFF2E5', get label() { return t('玩具', 'Toy'); } },
  snack: { emoji: '🍰', bg: '#FCEEF0', get label() { return t('美食', 'Treat'); } },
  trip: { emoji: '🎡', bg: '#EAF4F8', get label() { return t('体验', 'Outing'); } },
  book: { emoji: '📚', bg: '#EEF2FC', get label() { return t('图书', 'Book'); } },
  heart: { emoji: '💛', bg: '#FFF8DD', get label() { return t('心愿', 'Wish'); } },
};
