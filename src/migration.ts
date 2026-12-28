import { t } from './i18n';
import { getProgress, hasFutureRecords, reconcile } from './engine';
import { emptyBook } from './stickers';
import type { AppData, ChildProfile, FamilyData, StoredData } from './types';

export function toChild(data: AppData, id: string): ChildProfile {
  const { schemaVersion, revision, settings: { parentPinHash, ...settings }, ...child } = data;
  return { id, ...child, settings, stickerBook: child.stickerBook ?? emptyBook() };
}

export function childData(family: FamilyData, id = family.activeChildId): AppData {
  const child = family.children.find(c => c.id === id);
  if (!child) throw new Error(t('孩子档案不存在，请重新读取。', 'Profile not found. Reload your records.'));
  const { id: childId, ...profile } = child;
  return {
    schemaVersion: 1, ...profile,
    ...(family.revision === undefined ? {} : { revision: family.revision }),
    settings: { ...profile.settings, parentPinHash: family.settings.parentPinHash },
  };
}

export function migrate(data: StoredData, muted = false): FamilyData {
  if (data.schemaVersion === 2) {
    if (data.children.every(child => child.stickerBook)) return data;
    return { ...data, children: data.children.map(child => ({ ...child, stickerBook: child.stickerBook ?? emptyBook() })) };
  }
  const family: FamilyData = {
    schemaVersion: 2, activeChildId: 'first',
    ...(data.revision === undefined ? {} : { revision: data.revision }),
    settings: { parentPinHash: data.settings.parentPinHash, muted },
    children: [toChild(data, 'first')],
  };
  const restored = childData(family);
  if (JSON.stringify(getProgress(restored)) !== JSON.stringify(getProgress(data)) ||
      JSON.stringify(restored.stickerBook) !== JSON.stringify(data.stickerBook ?? emptyBook()) ||
      JSON.stringify(restored.tasks) !== JSON.stringify(data.tasks) ||
      JSON.stringify(restored.days) !== JSON.stringify(data.days) ||
      JSON.stringify(restored.rewards) !== JSON.stringify(data.rewards) ||
      JSON.stringify(restored.redemptions) !== JSON.stringify(data.redemptions)) {
    throw new Error(t('迁移后账本与原记录不一致，已停止保存。', 'The balances didn’t match after the update. Nothing was saved.'));
  }
  return family;
}

export function updateActive(family: FamilyData, mutate: (data: AppData) => AppData): FamilyData {
  const next = mutate(childData(family));
  return {
    ...family, settings: { ...family.settings, parentPinHash: next.settings.parentPinHash },
    children: family.children.map(c => c.id === family.activeChildId ? toChild(next, c.id) : c),
  };
}

export function familyFuture(family: FamilyData, today?: string) {
  return family.children.some(c => hasFutureRecords(childData(family, c.id), today));
}

export function reconcileFamily(family: FamilyData): FamilyData {
  let changed = false;
  const children = family.children.map(c => {
    const data = childData(family, c.id);
    const next = reconcile(data);
    if (data === next) return c;
    changed = true;
    return toChild(next, c.id);
  });
  return changed ? { ...family, children } : family;
}
