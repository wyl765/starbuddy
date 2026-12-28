export type LocalDate = string;
export type RestReason = 'sick' | 'travel' | 'rest';
export type TaskIcon = 'book' | 'piano' | 'english' | 'sport' | 'art' | 'chores' | 'sleep' | 'custom';
export type RewardIcon = 'gift' | 'toy' | 'snack' | 'trip' | 'book' | 'heart';
export type CollectionTheme = 'star' | 'flower' | 'dinosaur' | 'heart' | 'gem' | 'shell';
export type Companion = 'star' | 'bunny' | 'dinosaur';

export interface Experience {
  collection: CollectionTheme;
  // Legacy backups retain this field; the active companion follows collection.
  companion?: Companion;
  companionName: string;
  reduceMotion: boolean;
}

export interface Task {
  id: string;
  title: string;
  note: string;
  icon: TaskIcon;
  minutes: number;
  weekdays: number[];
  required: boolean;
  archived: boolean;
}

export interface DayTask {
  id: string;
  title: string;
  note: string;
  icon: TaskIcon;
  minutes: number;
  required: boolean;
}

export interface PenaltyRule {
  enabled: boolean;
  afterDays: number;
  stars: number;
}

export interface Bonus {
  id: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface DayRecord {
  date: LocalDate;
  tasks: DayTask[];
  completedIds: string[];
  excusedIds: string[];
  restReason: string | null;
  bonusReason: string | null;
  bonuses?: Bonus[];
  penaltyRule: PenaltyRule;
  celebratedDaily?: boolean;
}

export interface Reward {
  id: string;
  title: string;
  note: string;
  icon: RewardIcon;
  cost: number;
  archived: boolean;
}

export interface Redemption {
  id: string;
  rewardId: string;
  title: string;
  icon: RewardIcon;
  cost: number;
  date: LocalDate;
  createdAt: string;
  refunded: boolean;
  refundedOn?: LocalDate;
}

// Legacy file format and single-child projection used by the ledger engine.
export interface StickerPosition { x: number; y: number }
export interface StickerBook {
  positions?: Record<string, StickerPosition>;
  unlockedIds: string[];
  equippedIds: string[];
  openedCount: number;
  lastOpenedId?: string;
}

export interface AppData {
  restDays?: Record<LocalDate, { reason: RestReason; createdAt: string }>;
  stickerBook?: StickerBook;
  schemaVersion: 1;
  revision?: number;
  tourPending?: boolean;
  childName: string;
  age?: number;
  startedOn: LocalDate;
  tasks: Task[];
  days: Record<LocalDate, DayRecord>;
  rewards: Reward[];
  redemptions: Redemption[];
  settings: {
    penalty: PenaltyRule;
    parentPinHash: string | null;
    goalRewardId: string | null;
    experience?: Experience;
  };
}

export type ChildProfile = Omit<AppData, 'schemaVersion' | 'revision' | 'settings'> & {
  stickerBook: StickerBook;
  id: string;
  settings: Omit<AppData['settings'], 'parentPinHash'>;
};

export interface FamilyData {
  schemaVersion: 2;
  revision?: number;
  activeChildId: string;
  settings: { parentPinHash: string | null; muted: boolean; speechEnabled?: boolean; language?: import('./i18n').LanguageSetting };
  children: ChildProfile[];
}

export type StoredData = AppData | FamilyData;

export interface DaySummary {
  optionalCount: number;
  optionalDone: number;
  requiredCount: number;
  completedCount: number;
  excusedCount: number;
  allComplete: boolean;
  baseStars: number;
  bonusStars: number;
  earned: number;
  status: 'pending' | 'complete' | 'missed' | 'rest' | 'unscheduled';
}

export interface LedgerEntry {
  bonus?: Bonus;
  id: string;
  date: LocalDate;
  kind: 'daily' | 'bonus' | 'penalty' | 'redemption' | 'refund';
  title: string;
  amount: number;
}

export interface Progress {
  balance: number;
  totalEarned: number;
  totalSpent: number;
  totalPenalties: number;
  completedDays: number;
  streak: number;
  entries: LedgerEntry[];
}
