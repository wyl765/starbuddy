import type { AppData, CollectionTheme, Experience } from './types';
import { t } from './i18n';

export const collectionThemes: CollectionTheme[] = ['star', 'flower', 'dinosaur', 'heart', 'gem', 'shell'];

export const defaultExperience: Experience = {
  collection: 'star',
  companionName: '',
  reduceMotion: false,
};

const originals = {
  star: { name: '星星', label: '小星星', companionName: '小星星', shortName: '星星', unit: '颗', symbol: '★', container: '星星罐', deduct: '扣星', color: '#9B681E', accent: '#EDB64E', bg: '#FFF8E8', line: '#F0DFB7' },
  flower: { name: '小花', label: '小红花', companionName: '小花精灵', shortName: '小花', unit: '朵', symbol: '✿', container: '小花篮', deduct: '扣花', color: '#A94E65', accent: '#E78DA4', bg: '#FFF1F4', line: '#F2D5DE' },
  dinosaur: { name: '恐龙贴纸', label: '恐龙贴纸', companionName: '小恐龙', shortName: '贴纸', unit: '枚', symbol: '🦕', container: '贴纸册', deduct: '扣贴纸', color: '#397863', accent: '#74B99E', bg: '#EDF8F2', line: '#CEE7D9' },
  heart: { name: '爱心', label: '小爱心', companionName: '爱心宝宝', shortName: '爱心', unit: '颗', symbol: '♥', container: '爱心盒', deduct: '扣爱心', color: '#A45068', accent: '#DB86A1', bg: '#FFF0F5', line: '#EFCFDC' },
  gem: { name: '宝石', label: '小宝石', companionName: '宝石精灵', shortName: '宝石', unit: '颗', symbol: '◆', container: '宝藏箱', deduct: '扣宝石', color: '#536C9D', accent: '#8AA9DB', bg: '#F0F5FF', line: '#D0DDF2' },
  shell: { name: '贝壳', label: '小贝壳', companionName: '贝壳宝宝', shortName: '贝壳', unit: '枚', symbol: '🐚', container: '海边宝盒', deduct: '扣贝壳', color: '#986542', accent: '#DBAE83', bg: '#FFF5EC', line: '#EBD7C3' },
} satisfies Record<CollectionTheme, { name: string; label: string; companionName: string; shortName: string; unit: string; symbol: string; container: string; deduct: string; color: string; accent: string; bg: string; line: string }>;

function localized(kind: CollectionTheme, name: string, shortName: string, label: string, companion: string, container: string) {
  const original = originals[kind];
  return {
    ...original,
    get name() { return t(original.name, name); },
    get shortName() { return t(original.shortName, shortName); },
    get label() { return t(original.label, label); },
    get companionName() { return t(original.companionName, companion); },
    get container() { return t(original.container, container); },
    get unit() { return t(original.unit, ''); },
    get deduct() { return t(original.deduct, `deduct ${name}`); },
  };
}

export const collections = {
  star: localized('star', 'stars', 'Star', 'Little Stars', 'Little Star', 'Star Jar'),
  flower: localized('flower', 'flowers', 'Flower', 'Red Flowers', 'Flower Fairy', 'Flower Basket'),
  dinosaur: localized('dinosaur', 'dinos', 'Dino', 'Dino Stickers', 'Little Dino', 'Dino Album'),
  heart: localized('heart', 'hearts', 'Heart', 'Little Hearts', 'Sweetheart', 'Heart Box'),
  gem: localized('gem', 'gems', 'Gem', 'Little Gems', 'Gem Fairy', 'Treasure Chest'),
  shell: localized('shell', 'shells', 'Shell', 'Seashells', 'Shelly', 'Seaside Box'),
} satisfies Record<CollectionTheme, ReturnType<typeof localized>>;

export function isCollectionTheme(value: unknown): value is CollectionTheme {
  return collectionThemes.some((kind) => kind === value);
}

export function getExperience(data: AppData): Experience {
  return data.settings.experience ?? defaultExperience;
}

export function getCollection(data: AppData) {
  return collections[getExperience(data).collection];
}

export function getCompanionName(experience: Experience): string {
  return experience.companionName || collections[experience.collection].companionName;
}
