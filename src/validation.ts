import { t } from './i18n';
import { stickers, validAxis } from './stickers';
import type {
  AppData,
  FamilyData,
  StoredData,
  DayRecord,
  DayTask,
  Experience,
  PenaltyRule,
  Redemption,
  Reward,
  RewardIcon,
  Task,
  TaskIcon,
} from './types';
import { firstUnfundedDate, getProgress } from './engine';
import { checkRestDays, toChild } from './migration';
import { getCollection, isCollectionTheme } from './collections';

import { byteLength, historyCutoff, MAX_BACKUP_BYTES, MAX_HISTORY_DAYS } from './storageLimits';
export { MAX_BACKUP_BYTES } from './storageLimits';
const MAX_TEMPLATES = 500;
const MAX_REDEMPTIONS = 20_000;

function invalid(path: string, reason: string): never {
  throw new Error(t(`数据校验失败：${path}${reason}`, `Invalid data: ${path} ${reason}`));
}

export function checkSize(text: string, reserve = 0): void {
  if (text.length + reserve > MAX_BACKUP_BYTES || byteLength(text) + reserve > MAX_BACKUP_BYTES) {
    invalid(t('备份文件', 'Backup'), t('超过 5 MB，请使用较小的有效备份', 'exceeds 5 MB. Choose a smaller backup.'));
  }
}

function isObject(input: unknown): input is Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return false;
  const prototype: unknown = Object.getPrototypeOf(input);
  return prototype === Object.prototype || prototype === null;
}

// Old template choices are hints only; never infer a child's age from them.
function legacyTemplates(fields: Record<string, unknown>) {
  return ['group', 'ageGroup', 'ageTemplate', 'ageTemplateId', 'templateId'].filter(key => Object.hasOwn(fields, key));
}

function capFields(fields: Record<string, unknown>) {
  return ['dailyCap', 'dailyLimit', 'dailyMax', 'dailyStarCap', 'dailyStarsCap', 'dailyStarLimit', 'dailyStarsLimit', 'maxDailyStars', 'maxStarsPerDay', 'dailyMaxStars'].filter(key => Object.hasOwn(fields, key));
}

function object(input: unknown, path: string, fields?: readonly string[]): Record<string, unknown> {
  if (!isObject(input)) invalid(path, t('必须是普通对象', 'must be a plain object'));
  if (Object.getOwnPropertySymbols(input).length !== 0) invalid(path, t('包含不支持的属性', 'contains unsupported properties'));
  const keys = Object.keys(input);
  if (fields && (keys.length !== fields.length || keys.some((key) => !fields.includes(key)))) {
    invalid(path, t('字段缺失或含有不支持的字段', 'has missing or unsupported fields'));
  }
  for (const key of Object.getOwnPropertyNames(input)) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
      invalid(path, t('包含不支持的属性', 'contains unsupported properties'));
    }
  }
  return input;
}

function array(input: unknown, path: string, maximum: number): unknown[] {
  if (!Array.isArray(input)) invalid(path, t('必须是数组', 'must be an array'));
  if (input.length > maximum) invalid(path, t(`数量不能超过 ${maximum}`, `can have at most ${maximum} entries`));
  for (let index = 0; index < input.length; index += 1) {
    if (!Object.hasOwn(input, index)) invalid(path, t('不能包含空位', 'can’t contain gaps'));
    const descriptor = Object.getOwnPropertyDescriptor(input, String(index));
    if (!descriptor || !('value' in descriptor)) invalid(path, t('包含不支持的属性', 'contains unsupported properties'));
  }
  if (
    Object.getOwnPropertySymbols(input).length !== 0 ||
    Object.getOwnPropertyNames(input).length !== input.length + 1
  ) {
    invalid(path, t('包含不支持的属性', 'contains unsupported properties'));
  }
  return input;
}

function integer(input: unknown, path: string, minimum: number, maximum: number): number {
  if (typeof input !== 'number' || !Number.isSafeInteger(input) || input < minimum || input > maximum) {
    invalid(path, t(`必须是 ${minimum} 至 ${maximum} 之间的整数`, `must be a whole number from ${minimum} to ${maximum}`));
  }
  return input;
}

function boolean(input: unknown, path: string): boolean {
  if (typeof input !== 'boolean') invalid(path, t('必须是布尔值', 'must be true or false'));
  return input;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function calendarDate(input: unknown, path: string): string {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    invalid(path, t('必须是 YYYY-MM-DD 日期', 'must use YYYY-MM-DD'));
  }
  const year = Number(input.slice(0, 4));
  const month = Number(input.slice(5, 7));
  const day = Number(input.slice(8, 10));
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    invalid(path, t('不是有效的日历日期', 'is not a valid date'));
  }
  return input;
}

function timestamp(input: unknown, path: string): string {
  if (
    typeof input !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(input)
  ) {
    invalid(path, t('必须是带时区的 ISO 时间', 'must be an ISO timestamp with a time zone'));
  }
  calendarDate(input.slice(0, 10), path);
  if (
    Number(input.slice(11, 13)) > 23 ||
    Number(input.slice(14, 16)) > 59 ||
    Number(input.slice(17, 19)) > 59
  ) {
    invalid(path, t('时间无效', 'has an invalid time'));
  }
  const offset = /[+-](\d{2}):(\d{2})$/.exec(input);
  if (offset && (Number(offset[1]) > 23 || Number(offset[2]) > 59)) invalid(path, t('时区无效', 'has an invalid time zone'));
  const value = Date.parse(input);
  if (!Number.isFinite(value)) invalid(path, t('时间无效', 'has an invalid time'));
  return input;
}

function taskIcon(input: unknown, path: string): TaskIcon {
  switch (input) {
    case 'book':
    case 'piano':
    case 'english':
    case 'sport':
    case 'art':
    case 'chores':
    case 'sleep':
    case 'custom':
      return input;
    default:
      return invalid(path, t('不是有效的任务图标', 'is not a valid task icon'));
  }
}

function rewardIcon(input: unknown, path: string): RewardIcon {
  switch (input) {
    case 'gift':
    case 'toy':
    case 'snack':
    case 'trip':
    case 'book':
    case 'heart':
      return input;
    default:
      return invalid(path, t('不是有效的奖励图标', 'is not a valid reward icon'));
  }
}

function unique<T extends { id: string }>(items: T[], path: string): T[] {
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) invalid(path, t('包含重复 ID', 'contains duplicate IDs'));
    ids.add(item.id);
  }
  return items;
}

function validateLedger(data: AppData, today: string): void {
  const progress = getProgress(data, today);
  const { name } = getCollection(data);
  if (progress.balance < 0) invalid(t(`${name}账本`, `${name} balance`), t(`支出超过已获得的${name}`, 'is negative'));
  const date = firstUnfundedDate(data, progress);
  if (date) invalid(t(`${name}账本`, `${name} balance`), t(`在 ${date} 的支出超过已获得的${name}`, `was negative on ${date}`));
}

/** Rebuild each supported field rather than trusting imported object shapes. */
function validateBook(input: unknown) {
  const fields = object(input, t('贴纸本', 'Sticker album'));
  const last = Object.hasOwn(fields, 'lastOpenedId');
  const placed = Object.hasOwn(fields, 'positions');
  const book = object(fields, t('贴纸本', 'Sticker album'), ['unlockedIds', 'equippedIds', 'openedCount', ...(last ? ['lastOpenedId'] : []), ...(placed ? ['positions'] : [])]);
  function ids(value: unknown, allowed: string[], max: number) {
    const list = array(value, t('贴纸', 'Sticker'), max).map(id => {
      if (typeof id !== 'string' || !allowed.includes(id)) invalid(t('贴纸', 'Sticker'), t('编号无效或尚未收集', 'is invalid or still locked'));
      return id;
    });
    if (new Set(list).size !== list.length) invalid(t('贴纸', 'Sticker'), t('不能重复', 'can’t contain duplicates'));
    return list;
  }
  const unlockedIds = ids(book.unlockedIds, stickers.map(s => s.id), stickers.length);
  const equippedIds = ids(book.equippedIds, unlockedIds, 3);
  const label = t('贴纸位置', 'Sticker position');
  const positions = placed ? Object.fromEntries(Object.entries(object(book.positions, label)).map(([id, value]) => {
    const { x, y } = object(value, label, ['x', 'y']);
    if (!equippedIds.includes(id) || !validAxis(x) || !validAxis(y)) invalid(label, t('贴纸未装扮或坐标无效', 'Sticker not displayed or coordinates invalid'));
    return [id, { x, y }];
  })) : undefined;
  const openedCount = unlockedIds.length;
  if (book.openedCount !== openedCount) invalid(t('贴纸本', 'Sticker album'), t('开盒数与贴纸数不符', 'has inconsistent box and sticker counts'));
  if (last && (!openedCount || book.lastOpenedId !== unlockedIds[openedCount - 1])) invalid(t('贴纸本', 'Sticker album'), t('最近一张贴纸无效', 'has an invalid last sticker'));
  return { unlockedIds, equippedIds, openedCount, ...(positions && { positions }), ...(last ? { lastOpenedId: unlockedIds[openedCount - 1] } : {}) };
}

export function validateData(input: unknown, mode: 'strict' | 'archive' = 'strict'): AppData {
  const now = new Date();
  const today = localDate(now);
  const cutoff = historyCutoff(today);
  let stringBytes = 0;
  const text = (value: unknown, path: string, maximum: number, nonempty = false): string => {
    if (typeof value !== 'string' || value.length > maximum) {
      invalid(path, t(`必须是不超过 ${maximum} 字符的文字`, `must be text up to ${maximum} characters`));
    }
    if (nonempty && value.trim().length === 0) invalid(path, t('不能为空', 'can’t be blank'));
    stringBytes += byteLength(value);
    if (mode === 'strict' && stringBytes > MAX_BACKUP_BYTES) invalid(t('数据', 'Data'), t('超过 5 MB', 'exceeds 5 MB'));
    return value;
  };
  const id = (value: unknown, path: string): string => {
    const result = text(value, path, 128, true);
    if (
      result !== result.trim() ||
      /[\u0000-\u001f\u007f]/.test(result) ||
      ['__proto__', 'prototype', 'constructor'].includes(result)
    ) {
      invalid(path, t('不是有效的 ID', 'is not a valid ID'));
    }
    return result;
  };
  const date = (value: unknown, path: string): string => {
    const result = calendarDate(value, path);
    if (mode === 'strict' && result < cutoff) invalid(path, t('历史记录不能超过 20 年', 'can’t span more than 20 years'));
    return result;
  };
  const penalty = (value: unknown, path: string): PenaltyRule => {
    const source = object(value, path, ['enabled', 'afterDays', 'stars']);
    return {
      enabled: boolean(source.enabled, `${path}.enabled`),
      afterDays: integer(source.afterDays, `${path}.afterDays`, 2, 14),
      stars: integer(source.stars, `${path}.stars`, 1, 10),
    };
  };
  const dayTask = (source: Record<string, unknown>, path: string): DayTask => ({
    id: id(source.id, `${path}.id`),
    title: text(source.title, `${path}.title`, 30, true),
    note: text(source.note, `${path}.note`, 100),
    icon: taskIcon(source.icon, `${path}.icon`),
    minutes: integer(source.minutes, `${path}.minutes`, 0, 240),
    required: boolean(source.required, `${path}.required`),
  });
  const fields = object(input, 'data');
  const hasRevision = Object.hasOwn(fields, 'revision');
  const hasTour = Object.hasOwn(fields, 'tourPending');
  const hasBook = Object.hasOwn(fields, 'stickerBook');
  const hasRestDays = Object.hasOwn(fields, 'restDays');
  const hasAge = Object.hasOwn(fields, 'age');
  const source = object(fields, 'data', [
    ...(hasAge ? ['age'] : []),
    ...legacyTemplates(fields),
    ...(hasRestDays ? ['restDays'] : []),
    ...(hasBook ? ['stickerBook'] : []),
    'schemaVersion', 'childName', 'startedOn', 'tasks', 'days', 'rewards', 'redemptions', 'settings',
    ...(hasRevision ? ['revision'] : []), ...(hasTour ? ['tourPending'] : []), ...capFields(fields),
  ]);
  if (source.schemaVersion !== 1) invalid('schemaVersion', t('不受支持，请更新应用后重试', 'is unsupported. Update the app and try again.'));
  const startedOn = date(source.startedOn, 'startedOn');
  const tasks = unique(
    array(source.tasks, 'tasks', MAX_TEMPLATES).map((value, index): Task => {
      const path = `tasks[${index}]`;
      const task = object(value, path, [
        'id', 'title', 'note', 'icon', 'minutes', 'weekdays', 'required', 'archived',
      ]);
      const weekdays = array(task.weekdays, `${path}.weekdays`, 7).map((day, dayIndex) =>
        integer(day, `${path}.weekdays[${dayIndex}]`, 0, 6),
      );
      if (weekdays.length === 0 || new Set(weekdays).size !== weekdays.length) {
        invalid(`${path}.weekdays`, t('必须至少选择一天，且不能重复', 'must include at least one day without duplicates'));
      }
      return { ...dayTask(task, path), weekdays, archived: boolean(task.archived, `${path}.archived`) };
    }),
    'tasks',
  );
  const daySource = object(source.days, 'days');
  const dayKeys = Object.keys(daySource);
  if (mode === 'strict' && dayKeys.length > MAX_HISTORY_DAYS) invalid('days', t('历史记录不能超过 20 年', 'can’t span more than 20 years'));
  const days: Record<string, DayRecord> = {};
  for (const key of dayKeys) {
    date(key, t('days 的日期键', 'Day key'));
    const path = `days[${key}]`;
    const dayFields = object(daySource[key], path);
    const hasCelebration = Object.hasOwn(dayFields, 'celebratedDaily');
    const day = object(dayFields, path, [
      'date', 'tasks', 'completedIds', 'excusedIds', 'restReason', 'penaltyRule', ...(hasCelebration ? ['celebratedDaily'] : []),
      ...['bonusReason', 'bonuses', 'praiseAwarded', 'bonusStars', 'extraStar', 'praiseReason', 'extraStarReason'].filter(k => Object.hasOwn(dayFields, k)),
      ...capFields(dayFields),
    ]);
    const recordedDate = date(day.date, `${path}.date`);
    if (recordedDate !== key) invalid(path, t('日期与键不一致', 'doesn’t match the date key'));
    if (recordedDate < startedOn) invalid(path, t('不能早于开始日期', 'can’t precede the start date'));
    const snapshots = unique(
      array(day.tasks, `${path}.tasks`, MAX_TEMPLATES).map((value, index) => {
        const snapshotPath = `${path}.tasks[${index}]`;
        return dayTask(
          object(value, snapshotPath, ['id', 'title', 'note', 'icon', 'minutes', 'required']),
          snapshotPath,
        );
      }),
      `${path}.tasks`,
    );
    const ownIds = new Set(snapshots.map((task) => task.id));
    const references = (value: unknown, referencePath: string): string[] => {
      const ids = array(value, referencePath, MAX_TEMPLATES).map((value, index) =>
        id(value, `${referencePath}[${index}]`),
      );
      if (new Set(ids).size !== ids.length) invalid(referencePath, t('包含重复 ID', 'contains duplicate IDs'));
      if (ids.some((taskId) => !ownIds.has(taskId))) invalid(referencePath, t('只能引用当天任务', 'must refer to tasks on that day'));
      return ids;
    };
    const completedIds = references(day.completedIds, `${path}.completedIds`);
    const excusedIds = references(day.excusedIds, `${path}.excusedIds`);
    const completed = new Set(completedIds);
    if (excusedIds.some((taskId) => completed.has(taskId))) invalid(path, t('完成和请假任务不能重叠', 'can’t mark a task both completed and excused'));
    const restReason = day.restReason === null ? null : text(day.restReason, `${path}.restReason`, 100, true);
    const legacyReason = day.bonusReason ?? day.praiseReason ?? day.extraStarReason;
    const reason = legacyReason == null ? null : text(legacyReason, `${path}.bonusReason`, 100, true);
    const legacy = day.bonusStars ?? day.extraStar ?? day.praiseAwarded ?? !!reason;
    const amount = typeof legacy === 'boolean' ? Number(legacy) : integer(legacy, `${path}.bonusStars`, 0, 99);
    const bonuses = Object.hasOwn(day, 'bonuses') ? unique(array(day.bonuses, `${path}.bonuses`, MAX_BACKUP_BYTES).map((raw, index) => {
      const p = `${path}.bonuses[${index}]`;
      const item = object(raw, p, ['id', 'amount', 'reason', 'createdAt']);
      return {
        id: id(item.id, `${p}.id`), amount: integer(item.amount, `${p}.amount`, 1, 99),
        reason: text(item.reason, `${p}.reason`, 100, true), createdAt: timestamp(item.createdAt, `${p}.createdAt`),
      };
    }), `${path}.bonuses`) : amount > 1
      ? [{ id: 'legacy', amount, reason: reason ?? t('家长表扬', 'Parent bonus'), createdAt: `${key}T00:00:00Z` }]
      : undefined;
    days[key] = {
      date: recordedDate,
      tasks: snapshots,
      completedIds,
      excusedIds,
      restReason,
      bonusReason: bonuses || !amount ? null : reason ?? t('家长表扬', 'Parent bonus'),
      ...(bonuses ? { bonuses } : {}),
      penaltyRule: penalty(day.penaltyRule, `${path}.penaltyRule`),
      ...(hasCelebration ? { celebratedDaily: boolean(day.celebratedDaily, `${path}.celebratedDaily`) } : {}),
    };
  }
  const rewards = unique(
    array(source.rewards, 'rewards', MAX_TEMPLATES).map((value, index): Reward => {
      const path = `rewards[${index}]`;
      const reward = object(value, path, ['id', 'title', 'note', 'icon', 'cost', 'archived']);
      return {
        id: id(reward.id, `${path}.id`),
        title: text(reward.title, `${path}.title`, 30, true),
        note: text(reward.note, `${path}.note`, 100),
        icon: rewardIcon(reward.icon, `${path}.icon`),
        cost: integer(reward.cost, `${path}.cost`, 1, 999),
        archived: boolean(reward.archived, `${path}.archived`),
      };
    }),
    'rewards',
  );
  const lastDay = dayKeys.reduce((last, key) => key > last ? key : last, startedOn > today ? startedOn : today);
  if (mode === 'strict' && startedOn < historyCutoff(lastDay)) invalid('days', t('历史记录不能超过 20 年', 'can’t span more than 20 years'));
  const redemptions = unique(
    array(source.redemptions, 'redemptions', MAX_REDEMPTIONS).map((value, index): Redemption => {
      const path = `redemptions[${index}]`;
      const source = object(value, path);
      const hasRefundDate = Object.hasOwn(source, 'refundedOn');
      const redemption = object(source, path, ['id', 'rewardId', 'title', 'icon', 'cost', 'date', 'createdAt', 'refunded', ...(hasRefundDate ? ['refundedOn'] : [])]);
      const redemptionDate = date(redemption.date, `${path}.date`);
      if (redemptionDate < startedOn) invalid(path, t('不能早于开始日期', 'can’t precede the start date'));
      const refunded = boolean(redemption.refunded, `${path}.refunded`);
      const refundedOn = hasRefundDate ? date(redemption.refundedOn, `${path}.refundedOn`) : undefined;
      if ((refundedOn ?? redemptionDate) > lastDay) invalid(path, t('不能晚于最后记录日期', 'can’t be later than the last recorded day'));
      if (refundedOn && (!refunded || refundedOn < redemptionDate)) invalid(path, t('退款日期只能用于已退款记录，且不能早于兑换日期', 'requires a refund date on or after redemption for refunded items only'));
      return {
        id: id(redemption.id, `${path}.id`),
        rewardId: id(redemption.rewardId, `${path}.rewardId`),
        title: text(redemption.title, `${path}.title`, 30, true),
        icon: rewardIcon(redemption.icon, `${path}.icon`),
        cost: integer(redemption.cost, `${path}.cost`, 1, 999),
        date: redemptionDate,
        createdAt: timestamp(redemption.createdAt, `${path}.createdAt`),
        refunded,
        ...(refundedOn ? { refundedOn } : {}),
      };
    }),
    'redemptions',
  );
  const settingsFields = object(source.settings, 'settings');
  const hasExperience = Object.hasOwn(settingsFields, 'experience');
  const settings = object(settingsFields, 'settings', ['penalty', 'parentPinHash', 'goalRewardId', ...capFields(settingsFields), ...legacyTemplates(settingsFields), ...(hasExperience ? ['experience'] : [])]);
  let experience: Experience | undefined;
  if (hasExperience) {
    const fields = object(settings.experience, 'settings.experience');
    const hasCompanion = Object.hasOwn(fields, 'companion');
    const value = object(fields, 'settings.experience', ['collection', 'companionName', 'reduceMotion', ...(hasCompanion ? ['companion'] : [])]);
    if (!isCollectionTheme(value.collection)) invalid('settings.experience.collection', t('不是支持的收集主题', 'is not a supported theme'));
    experience = {
      collection: value.collection,
      companionName: text(value.companionName, 'settings.experience.companionName', 12).trim(),
      reduceMotion: boolean(value.reduceMotion, 'settings.experience.reduceMotion'),
    };
    if (hasCompanion) {
      if (value.companion !== 'star' && value.companion !== 'bunny' && value.companion !== 'dinosaur') invalid('settings.experience.companion', t('不是支持的小伙伴', 'is not a supported buddy'));
      experience.companion = value.companion;
    }
  }
  const parentPinHash = settings.parentPinHash === null
    ? null
    : text(settings.parentPinHash, 'settings.parentPinHash', 64, true);
  if (parentPinHash !== null && !/^[a-f0-9]{64}$/.test(parentPinHash)) {
    invalid('settings.parentPinHash', t('必须是 SHA-256 哈希', 'must be a SHA-256 hash'));
  }
  const goalRewardId = settings.goalRewardId === null ? null : id(settings.goalRewardId, 'settings.goalRewardId');
  if (goalRewardId !== null && !rewards.some((reward) => reward.id === goalRewardId && !reward.archived)) {
    invalid('settings.goalRewardId', t('必须指向可用奖励', 'must refer to an available reward'));
  }
  const data: AppData = {
    schemaVersion: 1,
    ...(hasBook ? { stickerBook: validateBook(source.stickerBook) } : {}),
    ...(hasRevision ? { revision: integer(source.revision, 'revision', 0, Number.MAX_SAFE_INTEGER) } : {}),
    ...(hasTour ? { tourPending: boolean(source.tourPending, 'tourPending') } : {}),
    childName: text(source.childName, 'childName', 20, true),
    ...(hasAge ? { age: integer(source.age, 'age', 2, 18) } : {}),
    startedOn,
    tasks,
    days,
    rewards,
    redemptions,
    settings: { penalty: penalty(settings.penalty, 'settings.penalty'), parentPinHash, goalRewardId, ...(experience ? { experience } : {}) },
  };
  if (hasRestDays) {
    data.restDays = {};
    for (const [key, raw] of Object.entries(object(source.restDays, 'restDays'))) {
      const path = `restDays[${key}]`;
      date(key, path);
      const { reason, createdAt } = object(raw, path, ['reason', 'createdAt']);
      if (reason !== 'rest' && reason !== 'sick' && reason !== 'travel') {
        invalid(path, t('请假原因无效', 'invalid rest reason'));
      }
      data.restDays[key] = { reason, createdAt: timestamp(createdAt, `${path}.createdAt`) };
    }
    checkRestDays(data);
  }
  // Reserve the compact envelope and the largest local revision, even for legacy imports.
  if (mode === 'strict') checkSize(JSON.stringify({ ...data, revision: Number.MAX_SAFE_INTEGER }), envelopeBytes);
  validateLedger(data, lastDay);
  return data;
}

export function validateFamily(input: unknown, mode: 'strict' | 'archive' = 'strict'): FamilyData {
  const fields = object(input, t('家庭', 'Family'));
  const hasRevision = Object.hasOwn(fields, 'revision');
  const source = object(fields, t('家庭', 'Family'), ['schemaVersion', 'settings', 'activeChildId', 'children', ...(hasRevision ? ['revision'] : []), ...capFields(fields)]);
  if (source.schemaVersion !== 2) invalid('schemaVersion', t('不受支持', 'is unsupported'));
  const prefs = object(source.settings, t('家庭设置', 'Family settings'));
  const hasLanguage = Object.hasOwn(prefs, 'language');
  const hasSpeech = Object.hasOwn(prefs, 'speechEnabled');
  const settings = object(prefs, t('家庭设置', 'Family settings'), ['parentPinHash', 'muted', ...capFields(prefs), ...(hasLanguage ? ['language'] : []), ...(hasSpeech ? ['speechEnabled'] : [])]);
  const children = unique(array(source.children, 'children', MAX_BACKUP_BYTES).map((entry, i) => {
    const child = object(entry, `children[${i}]`);
    const { id, settings: prefs, ...rest } = child;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) invalid(t('孩子 ID', 'Child ID'), t('无效', 'is invalid'));
    if ('schemaVersion' in child || 'revision' in child) invalid(t('孩子', 'Profile'), t('含有家庭字段', 'contains family fields'));
    const options = object(prefs, t('孩子设置', 'Profile settings'));
    if ('parentPinHash' in options) invalid(t('孩子设置', 'Profile settings'), t('不能包含家庭密码', 'can’t contain a parent PIN'));
    return toChild(validateData({ ...rest, schemaVersion: 1, settings: { ...options, parentPinHash: settings.parentPinHash } }, mode), id);
  }), 'children');
  const activeChildId = source.activeChildId;
  if (typeof activeChildId !== 'string' || !children.some(c => c.id === activeChildId)) invalid('activeChildId', t('必须指向现有孩子', 'must refer to an existing profile'));
  const parentPinHash = settings.parentPinHash;
  if (parentPinHash !== null && typeof parentPinHash !== 'string') invalid(t('家庭密码', 'Parent PIN'), t('无效', 'is invalid'));
  const result: FamilyData = {
    schemaVersion: 2, activeChildId, children,
    settings: { parentPinHash, muted: boolean(settings.muted, 'muted') },
    ...(hasRevision ? { revision: integer(source.revision, 'revision', 0, Number.MAX_SAFE_INTEGER) } : {}),
  };
  if (hasSpeech) result.settings.speechEnabled = boolean(settings.speechEnabled, 'settings.speechEnabled');
  if (hasLanguage) {
    const { language } = settings;
    if (language !== 'auto' && language !== 'zh' && language !== 'en') invalid('settings.language', t('不受支持', 'is unsupported'));
    result.settings.language = language;
  }
  if (mode === 'strict') checkSize(JSON.stringify({ ...result, revision: Number.MAX_SAFE_INTEGER }), envelopeBytes);
  return result;
}

export function validateStored(input: unknown, mode: 'strict' | 'archive' = 'strict'): StoredData {
  return object(input, 'data').schemaVersion === 2 ? validateFamily(input, mode) : validateData(input, mode);
}

export function parseBackup(text: string): StoredData {
  if (typeof text !== 'string') invalid(t('备份文件', 'Backup'), t('必须是 JSON 文本', 'must contain JSON text'));
  checkSize(text);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    return invalid(t('备份文件', 'Backup'), t('不是有效的 JSON', 'is not valid JSON'));
  }
  const envelope = object(parsed, t('备份文件', 'Backup'), ['format', 'version', 'exportedAt', 'data']);
  if (envelope.format !== 'little-stars-backup') invalid(t('备份格式', 'Backup format'), t('不受支持', 'is unsupported'));
  if (envelope.version !== 1 && envelope.version !== 2) invalid(t('备份版本', 'Backup version'), t('不受支持，请更新应用后重试', 'is unsupported. Update the app and try again.'));
  timestamp(envelope.exportedAt, 'exportedAt');
  return envelope.version === 1 ? validateData(envelope.data) : validateFamily(envelope.data);
}

function backupEnvelope(data: StoredData | null) {
  return { format: 'little-stars-backup', version: data?.schemaVersion ?? 1, exportedAt: new Date().toISOString(), data };
}

export const envelopeBytes = JSON.stringify(backupEnvelope(null)).length - 'null'.length;

export function serializeBackup(data: StoredData): string {
  return JSON.stringify(backupEnvelope(validateStored(data, 'archive')));
}
