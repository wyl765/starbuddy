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
  font: Platform.select({ web: '"Nunito", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif', default: undefined }),
};

export const taskMeta: Record<TaskIcon, { emoji: string; color: string; bg: string; label: string }> = {
  book: { emoji: '📖', color: '#7C91D4', bg: '#EFF3FE', label: '阅读' },
  piano: { emoji: '🎹', color: '#A18ACB', bg: '#F4EEFB', label: '音乐' },
  english: { emoji: '🔤', color: '#D4A45E', bg: '#FFF6E5', label: '语言' },
  sport: { emoji: '🏃', color: '#6CA68B', bg: '#ECF7EF', label: '运动' },
  art: { emoji: '🎨', color: '#CD8E9E', bg: '#FCEFF3', label: '创意' },
  chores: { emoji: '🧹', color: '#68A5B0', bg: '#EAF6F7', label: '家务' },
  sleep: { emoji: '🌙', color: '#8C8BC5', bg: '#F0F0FC', label: '作息' },
  custom: { emoji: '🌱', color: '#82A56F', bg: '#F0F6E9', label: '成长' },
};

export const rewardMeta: Record<RewardIcon, { emoji: string; bg: string; label: string }> = {
  gift: { emoji: '🎁', bg: '#F5EDFB', label: '惊喜' },
  toy: { emoji: '🧸', bg: '#FFF2E5', label: '玩具' },
  snack: { emoji: '🍰', bg: '#FCEEF0', label: '美食' },
  trip: { emoji: '🎡', bg: '#EAF4F8', label: '体验' },
  book: { emoji: '📚', bg: '#EEF2FC', label: '图书' },
  heart: { emoji: '💛', bg: '#FFF8DD', label: '心愿' },
};
