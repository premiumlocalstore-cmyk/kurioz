import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AgeRangeOption,
  ConsentLogEntry,
  MembershipLevelId,
  PointsHistoryEntry,
  ProfessionOption,
} from '../lib/pointsSystem.ts';
import {
  AGE_RANGE_OPTIONS,
  DAILY_POINTS_CAP,
  KENALAN_CONSENT_TEXT,
  KENALAN_CONSENT_VERSION,
  MASCOT_ACCESSORIES,
  MAX_CARD_COMPLETE_PER_DAY,
  MAX_COMMENT_LIKED_PER_DAY,
  MAX_POLL_SHARE_OPEN_PER_DAY,
  MEMBERSHIP_LEVELS,
  PENGUSUL_BADGE_ID,
  POINTS_CARD_COMPLETE,
  POINTS_COMMENT_LIKED,
  POINTS_KENALAN_BONUS,
  POINTS_KENALAN_GENDER_BONUS,
  POINTS_KENALAN_PROFESSION_BONUS,
  POINTS_KENALAN_PROVINCE_BONUS,
  POINTS_POLL_SHARE_OPEN,
  POINTS_SIGNUP_BONUS,
  POINTS_STREAK_UP,
  POINTS_SUGGESTION_PUBLISHED,
  POINTS_WEEKLY_POLL_OF_DAY_STREAK,
  PROFILE_BADGES,
  PROFILE_COLOR_THEMES,
  PROFESSION_OPTIONS,
  STREAK_SHIELD_COST,
  WEEKLY_POLL_OF_DAY_STREAK_DAYS,
  getLevelInfo,
  isAtLeastLevel,
} from '../lib/pointsSystem.ts';
import {
  GENDER_OPTIONS,
  INDONESIAN_PROVINCES,
  getIslandGroupFromProvince,
  type GenderOption,
} from '../lib/pollDebateTypes.ts';
import { EDITORIAL_CATEGORIES, type EditorialCategory } from '../lib/categoryIllustrations.ts';
import { getWibDateKey, recordDebateAnalyticsEvent } from './debateAnalyticsStore.ts';
import {
  checkCommentLikeRewardEligibility,
  commitCommentLikeRewardRecord,
  getWibMonthKey,
  recordAbuseBlockSync,
  recordPointTransactionSync,
} from './membershipStore.ts';
import {
  LAGI_RAMAI_TOP_LIMIT,
  assignTiedRanks,
  type LagiRamaiTopPointsUser,
} from '../lib/lagiRamaiTypes.ts';
import { getAdminKvSetting, saveAdminKvSetting } from './db.ts';

export interface PollVoteRecord {
  vote_id: string;
  anonymous_id: string;
  user_id: string | null;
  poll_id: string;
  choice: string;
  age_range: AgeRangeOption | null;
  profession?: ProfessionOption | null;
  timestamp: string; // ISO-8601
  is_suspicious: boolean;
  undo_used?: boolean;
}

export interface ServerReaderStreak {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  activeDates: string[];
}

export interface ServerReaderProfile {
  anonymousIds: string[];
  userId: string | null;
  points: number; // Spendable balance (decreases on shop purchase)
  lifetimePoints: number; // Cumulative points earned all-time (determines Level; NEVER decreases)
  dailyPointsDate: string | null;
  dailyPointsEarned: number;
  dailyCardCompleteDate?: string | null;
  dailyCardCompleteCount?: number;
  dailyCompletedCardIds?: string[];
  dailyCommentLikedDate?: string | null;
  dailyCommentLikedCount?: number;
  lastStreakRewardDate?: string | null;
  pollOfDayStreakDates?: string[];
  lastWeeklyPollBonusDate?: string | null;
  monthlyFreeShieldClaimedMonth?: string | null; // YYYY-MM (WIB)
  pointsHistory: PointsHistoryEntry[];
  streak: ServerReaderStreak;
  streakShields: number;
  ownedBadges: string[];
  equippedBadgeId: string | null;
  ownedAccessories: string[];
  equippedAccessoryId?: string | null;
  ownedThemes?: string[];
  equippedThemeId?: string | null;
  panelKuriozOptIn?: boolean;
  panelKuriozConsentedAt?: string | null;
  panelKuriozRevokedAt?: string | null;
  publicLeaderboardOptIn?: boolean;
  publicLeaderboardAlias?: string | null;
  shareCode?: string | null;
  lastIpHash?: string | null;
  savedIds: string[];
  readIds: string[];
  completedReadIds: string[];
  rewardedReadArticleIds: string[];
  ageRange: AgeRangeOption | null;
  ageAnsweredAt?: number | null;
  province?: string | null;
  islandGroup?: 'Jawa' | 'Luar Jawa' | null;
  provinceAnsweredAt?: number | null;
  provinceBonusClaimed?: boolean;
  profession?: ProfessionOption | null;
  professionAnsweredAt?: number | null;
  professionBonusClaimed?: boolean;
  professionDismissCount?: number;
  professionLastDismissedAt?: number | null;
  gender?: GenderOption | null;
  genderAnsweredAt?: number | null;
  genderBonusClaimed?: boolean;
  kenalanConsentAccepted?: boolean;
  kenalanConsentVersion?: string | null;
  kenalanConsentAt?: string | null;
  kenalanLastPromptAt?: number | null;
  selectedTopicIds?: string[];
  interestScores?: Record<string, number>;
  removedLearnedCategories?: string[];
  dismissedInterestOnboarding?: boolean;
  recentSearches?: string[];
  rewardedPublishedSuggestionIds?: string[];
  consentLog: ConsentLogEntry[];
  kenalanBonusClaimed: boolean;
  signupBonusClaimed: boolean;
  kenalanDismissCount: number;
  kenalanLastDismissedAt: number | null;
  updatedAt: string;
}

interface ShareOpenLedger {
  dateKey: string;
  count: number;
  claimedKeys: string[];
}

interface ShareCodeOwnerRef {
  anonymousId?: string;
  userId?: string;
}

export interface PersistedDemoAccountRecord {
  username?: string;
  email: string;
  displayName: string;
  passwordHash: string;
  claimedAt: string;
  source?: 'setup' | 'admin';
}

interface PersistedReaderDatabase {
  votes: PollVoteRecord[];
  anonymousProfiles: Record<string, ServerReaderProfile>;
  userProfiles: Record<string, ServerReaderProfile>;
  shareOpenLedger: Record<string, ShareOpenLedger>;
  deviceSecrets: Record<string, string>; // anonymousId -> sha256(deviceSecret) hex (NEVER plaintext!)
  shareCodeToOwner: Record<string, ShareCodeOwnerRef>; // public shareCode -> owner
  demoAccount?: PersistedDemoAccountRecord | null;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'kurioz-readers-and-votes.json');

const VALID_AGE_RANGES = new Set<string>(AGE_RANGE_OPTIONS);
const VALID_PROFESSIONS = new Set<string>(PROFESSION_OPTIONS);

function getServerDateKey(date: Date = new Date()): string {
  return getWibDateKey(date.getTime());
}

function shiftDateKeyYmd(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function normalizeLoadedProfile(p: ServerReaderProfile): ServerReaderProfile {
  const pts = Math.max(0, Math.round(Number(p.points) || 0));
  const lt = Math.max(pts, Math.round(Number(p.lifetimePoints) || 0));
  return {
    ...p,
    points: pts,
    lifetimePoints: lt,
    dailyCardCompleteDate: p.dailyCardCompleteDate ?? null,
    dailyCardCompleteCount: Number(p.dailyCardCompleteCount) || 0,
    dailyCompletedCardIds: Array.isArray(p.dailyCompletedCardIds)
      ? p.dailyCompletedCardIds.filter((id): id is string => typeof id === 'string').slice(-50)
      : [],
    dailyCommentLikedDate: p.dailyCommentLikedDate ?? null,
    dailyCommentLikedCount: Number(p.dailyCommentLikedCount) || 0,
    lastStreakRewardDate: p.lastStreakRewardDate ?? null,
    pollOfDayStreakDates: Array.isArray(p.pollOfDayStreakDates) ? p.pollOfDayStreakDates : [],
    lastWeeklyPollBonusDate: p.lastWeeklyPollBonusDate ?? null,
    monthlyFreeShieldClaimedMonth: p.monthlyFreeShieldClaimedMonth ?? null,
    equippedAccessoryId: p.equippedAccessoryId ?? null,
    ownedThemes: Array.isArray(p.ownedThemes) ? p.ownedThemes : [],
    equippedThemeId: p.equippedThemeId ?? null,
    panelKuriozOptIn: Boolean(p.panelKuriozOptIn),
    panelKuriozConsentedAt: p.panelKuriozConsentedAt ?? null,
    panelKuriozRevokedAt: p.panelKuriozRevokedAt ?? null,
    publicLeaderboardOptIn: Boolean(p.publicLeaderboardOptIn),
    publicLeaderboardAlias:
      typeof p.publicLeaderboardAlias === 'string' && p.publicLeaderboardAlias.trim()
        ? p.publicLeaderboardAlias.trim().slice(0, 24)
        : null,
    shareCode:
      typeof p.shareCode === 'string' && /^sc_[a-zA-Z0-9_-]{10,40}$/.test(p.shareCode.trim())
        ? p.shareCode.trim()
        : null,
    interestScores:
      p.interestScores && typeof p.interestScores === 'object' ? p.interestScores : {},
    removedLearnedCategories: Array.isArray(p.removedLearnedCategories)
      ? p.removedLearnedCategories.filter((c): c is string => typeof c === 'string')
      : [],
    dismissedInterestOnboarding: Boolean(p.dismissedInterestOnboarding),
    recentSearches: Array.isArray(p.recentSearches)
      ? p.recentSearches.filter((q): q is string => typeof q === 'string').slice(0, 5)
      : [],
    rewardedPublishedSuggestionIds: Array.isArray(p.rewardedPublishedSuggestionIds)
      ? p.rewardedPublishedSuggestionIds.filter((id): id is string => typeof id === 'string')
      : [],
    lastIpHash: p.lastIpHash ?? null,
  };
}

function createEmptyProfile(anonymousId?: string, userId: string | null = null): ServerReaderProfile {
  return {
    anonymousIds: anonymousId ? [anonymousId] : [],
    userId,
    points: 0,
    lifetimePoints: 0,
    dailyPointsDate: getServerDateKey(),
    dailyPointsEarned: 0,
    dailyCardCompleteDate: null,
    dailyCardCompleteCount: 0,
    dailyCompletedCardIds: [],
    dailyCommentLikedDate: null,
    dailyCommentLikedCount: 0,
    lastStreakRewardDate: null,
    pollOfDayStreakDates: [],
    lastWeeklyPollBonusDate: null,
    monthlyFreeShieldClaimedMonth: null,
    pointsHistory: [],
    streak: {
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
      activeDates: [],
    },
    streakShields: 0,
    ownedBadges: [],
    equippedBadgeId: null,
    ownedAccessories: [],
    equippedAccessoryId: null,
    ownedThemes: [],
    equippedThemeId: null,
    panelKuriozOptIn: false,
    panelKuriozConsentedAt: null,
    panelKuriozRevokedAt: null,
    publicLeaderboardOptIn: false,
    publicLeaderboardAlias: null,
    shareCode: null,
    lastIpHash: null,
    savedIds: [],
    readIds: [],
    completedReadIds: [],
    rewardedReadArticleIds: [],
    ageRange: null,
    ageAnsweredAt: null,
    province: null,
    islandGroup: null,
    provinceAnsweredAt: null,
    provinceBonusClaimed: false,
    profession: null,
    professionAnsweredAt: null,
    professionBonusClaimed: false,
    professionDismissCount: 0,
    professionLastDismissedAt: null,
    gender: null,
    genderAnsweredAt: null,
    genderBonusClaimed: false,
    kenalanConsentAccepted: false,
    kenalanConsentVersion: null,
    kenalanConsentAt: null,
    kenalanLastPromptAt: null,
    selectedTopicIds: [],
    interestScores: {},
    removedLearnedCategories: [],
    dismissedInterestOnboarding: false,
    recentSearches: [],
    rewardedPublishedSuggestionIds: [],
    consentLog: [],
    kenalanBonusClaimed: false,
    signupBonusClaimed: false,
    kenalanDismissCount: 0,
    kenalanLastDismissedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

function loadDatabaseFromDisk(): PersistedReaderDatabase {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedReaderDatabase>;
      const rawAnons =
        parsed.anonymousProfiles && typeof parsed.anonymousProfiles === 'object'
          ? parsed.anonymousProfiles
          : {};
      const rawUsers =
        parsed.userProfiles && typeof parsed.userProfiles === 'object' ? parsed.userProfiles : {};
      const userProfiles: Record<string, ServerReaderProfile> = {};
      for (const [k, v] of Object.entries(rawUsers)) {
        userProfiles[k] = normalizeLoadedProfile(v);
      }
      const anonymousProfiles: Record<string, ServerReaderProfile> = {};
      for (const [k, v] of Object.entries(rawAnons)) {
        if (v.userId && userProfiles[v.userId]) {
          anonymousProfiles[k] = userProfiles[v.userId];
        } else {
          anonymousProfiles[k] = normalizeLoadedProfile(v);
        }
      }
      return {
        votes: Array.isArray(parsed.votes) ? parsed.votes : [],
        anonymousProfiles,
        userProfiles,
        shareOpenLedger:
          parsed.shareOpenLedger && typeof parsed.shareOpenLedger === 'object'
            ? parsed.shareOpenLedger
            : {},
        deviceSecrets:
          parsed.deviceSecrets && typeof parsed.deviceSecrets === 'object'
            ? parsed.deviceSecrets
            : {},
        shareCodeToOwner:
          parsed.shareCodeToOwner && typeof parsed.shareCodeToOwner === 'object'
            ? parsed.shareCodeToOwner
            : {},
        demoAccount:
          parsed.demoAccount &&
          typeof parsed.demoAccount === 'object' &&
          typeof parsed.demoAccount.passwordHash === 'string'
            ? {
                username:
                  typeof parsed.demoAccount.username === 'string' && parsed.demoAccount.username.trim()
                    ? parsed.demoAccount.username.trim().toLowerCase()
                    : undefined,
                email: String(parsed.demoAccount.email || ''),
                displayName: String(parsed.demoAccount.displayName || ''),
                passwordHash: parsed.demoAccount.passwordHash,
                claimedAt: String(parsed.demoAccount.claimedAt || ''),
              }
            : null,
      };
    }
  } catch (err) {
    console.warn('[ReaderStore] Failed to load persisted JSON store, starting fresh:', err);
  }
  return {
    votes: [],
    anonymousProfiles: {},
    userProfiles: {},
    shareOpenLedger: {},
    deviceSecrets: {},
    shareCodeToOwner: {},
    demoAccount: null,
  };
}

const store: PersistedReaderDatabase = loadDatabaseFromDisk();

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.warn('[ReaderStore] Persist failed:', err);
    }
  }, 150);
}

function persistStoreNow(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.warn('[ReaderStore] Immediate persist failed:', err);
  }
}

const DEMO_ACCOUNT_KV_KEY = 'demo_reader_account_v1';
let demoAccountHydratedFromDb = false;

function normalizePersistedDemoAccount(raw: unknown): PersistedDemoAccountRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Partial<PersistedDemoAccountRecord>;
  if (typeof rec.passwordHash !== 'string' || !rec.passwordHash.startsWith('scrypt$')) {
    return null;
  }
  return {
    username:
      typeof rec.username === 'string' && rec.username.trim()
        ? rec.username.trim().toLowerCase()
        : undefined,
    email: String(rec.email || ''),
    displayName: String(rec.displayName || ''),
    passwordHash: rec.passwordHash,
    claimedAt: String(rec.claimedAt || ''),
    source: rec.source === 'admin' ? 'admin' : rec.source === 'setup' ? 'setup' : undefined,
  };
}

export async function hydrateDemoAccountFromDb(): Promise<PersistedDemoAccountRecord | null> {
  try {
    const dbRecord = normalizePersistedDemoAccount(
      await getAdminKvSetting<PersistedDemoAccountRecord | null>(DEMO_ACCOUNT_KV_KEY, null)
    );
    if (dbRecord) {
      store.demoAccount = dbRecord;
      demoAccountHydratedFromDb = true;
      schedulePersist();
      return dbRecord;
    }

    const localRecord = normalizePersistedDemoAccount(getPersistedDemoAccount());
    if (localRecord) {
      await saveAdminKvSetting(DEMO_ACCOUNT_KV_KEY, localRecord);
      demoAccountHydratedFromDb = true;
      return localRecord;
    }
    demoAccountHydratedFromDb = true;
  } catch (err) {
    console.warn('[ReaderStore] Failed to hydrate demo account from DB:', err);
  }
  return getPersistedDemoAccount();
}

export function isDemoAccountHydrated(): boolean {
  return demoAccountHydratedFromDb;
}

export function getPersistedDemoAccount(): PersistedDemoAccountRecord | null {
  if (store.demoAccount?.passwordHash) {
    return store.demoAccount;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedReaderDatabase>;
      const normalized = normalizePersistedDemoAccount(parsed.demoAccount);
      if (normalized) {
        store.demoAccount = normalized;
        return store.demoAccount;
      }
    }
  } catch {
    // Ignore transient disk read errors
  }
  return null;
}

export function savePersistedDemoAccount(record: PersistedDemoAccountRecord): void {
  store.demoAccount = record;
  demoAccountHydratedFromDb = true;
  persistStoreNow();
  void saveAdminKvSetting(DEMO_ACCOUNT_KV_KEY, record).catch((err) => {
    console.warn('[ReaderStore] Failed to persist demo account to DB:', err);
  });
}

export async function savePersistedDemoAccountAsync(
  record: PersistedDemoAccountRecord
): Promise<void> {
  store.demoAccount = record;
  demoAccountHydratedFromDb = true;
  persistStoreNow();
  await saveAdminKvSetting(DEMO_ACCOUNT_KV_KEY, record);
}

export function sanitizeAnonymousId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().slice(0, 80);
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(cleaned)) return '';
  return cleaned;
}

export function sanitizeShareCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().slice(0, 48);
  if (!/^sc_[a-zA-Z0-9_-]{10,40}$/.test(cleaned)) return '';
  return cleaned;
}

function hashDeviceSecret(secret: string): string {
  return crypto.createHash('sha256').update(`kurioz-device-secret-v1:${secret}`).digest('hex');
}

function generatePublicShareCode(): string {
  return `sc_${crypto.randomBytes(12).toString('base64url')}`;
}

/**
 * Issues a brand-new server-created anonymous device identity:
 * - anonymousId (random UUID, kept confidential between client and server)
 * - deviceSecret (32 random bytes = 256-bit entropy; ONLY its SHA-256 hash is stored on the server)
 * - shareCode (public random code strictly distinct from anonymousId, safe for share URLs)
 */
export function issueNewDeviceIdentity(): {
  anonymousId: string;
  deviceSecret: string;
  shareCode: string;
} {
  const anonymousId = crypto.randomUUID();
  const deviceSecret = crypto.randomBytes(32).toString('base64url');
  let shareCode = generatePublicShareCode();
  while (store.shareCodeToOwner[shareCode] || shareCode === anonymousId) {
    shareCode = generatePublicShareCode();
  }

  const profile = createEmptyProfile(anonymousId, null);
  profile.shareCode = shareCode;
  store.anonymousProfiles[anonymousId] = profile;
  store.deviceSecrets[anonymousId] = hashDeviceSecret(deviceSecret);
  store.shareCodeToOwner[shareCode] = { anonymousId };
  schedulePersist();

  return { anonymousId, deviceSecret, shareCode };
}

/**
 * Constant-time verification of client-presented deviceSecret against stored SHA-256 hash.
 * Returns false for missing, malformed, or legacy pre-secret anonymousIds.
 */
export function verifyDeviceSecret(
  rawAnonymousId: unknown,
  rawDeviceSecret: unknown
): boolean {
  const anonymousId = sanitizeAnonymousId(rawAnonymousId);
  if (!anonymousId) return false;
  if (typeof rawDeviceSecret !== 'string') return false;
  const secret = rawDeviceSecret.trim();
  // 32 random bytes base64url = 43 chars (require >= 32 chars)
  if (secret.length < 32 || secret.length > 256) return false;

  const expectedHash = store.deviceSecrets[anonymousId];
  if (!expectedHash || expectedHash.length !== 64) return false;

  const providedHash = hashDeviceSecret(secret);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const providedBuf = Buffer.from(providedHash, 'hex');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Ensures any reader profile has a public random shareCode (never equal to anonymousId).
 */
export function ensureShareCodeForProfile(profile: ServerReaderProfile): string {
  const existing = sanitizeShareCode(profile.shareCode);
  if (existing && store.shareCodeToOwner[existing]) {
    return existing;
  }
  let code = existing || generatePublicShareCode();
  while (
    (store.shareCodeToOwner[code] && !existing) ||
    profile.anonymousIds.includes(code) ||
    code === profile.userId
  ) {
    code = generatePublicShareCode();
  }
  profile.shareCode = code;
  store.shareCodeToOwner[code] = {
    ...(profile.userId ? { userId: profile.userId } : {}),
    ...(profile.anonymousIds[0] ? { anonymousId: profile.anonymousIds[0] } : {}),
  };
  schedulePersist();
  return code;
}

/**
 * Resolves a public shareCode to its owner profile.
 * Strictly ignores legacy raw anonymousId UUIDs so old links cannot map or expose private data.
 */
export function findReaderByShareCode(rawShareCode: unknown): {
  profile: ServerReaderProfile;
  ownerAnonymousId: string | null;
  ownerUserId: string | null;
} | null {
  const shareCode = sanitizeShareCode(rawShareCode);
  if (!shareCode) return null;
  const ownerRef = store.shareCodeToOwner[shareCode];
  if (!ownerRef) return null;
  const profile = findReaderProfile(ownerRef.anonymousId ?? null, ownerRef.userId ?? null);
  if (!profile) return null;
  return {
    profile,
    ownerAnonymousId: ownerRef.anonymousId ?? profile.anonymousIds[0] ?? null,
    ownerUserId: ownerRef.userId ?? profile.userId ?? null,
  };
}

/**
 * Strips server-internal fields (e.g. lastIpHash) and ensures shareCode is always present in API responses.
 */
export function toPublicReaderProfile(
  profile: ServerReaderProfile | null
): (Omit<ServerReaderProfile, 'lastIpHash'> & { shareCode: string }) | null {
  if (!profile) return null;
  const shareCode = ensureShareCodeForProfile(profile);
  const { lastIpHash: _omitIp, ...safeProfile } = profile;
  return {
    ...safeProfile,
    shareCode,
  };
}

const VALID_PROVINCES = new Set<string>(INDONESIAN_PROVINCES);
const VALID_GENDERS = new Set<string>(GENDER_OPTIONS);

export function sanitizeProvince(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return VALID_PROVINCES.has(trimmed) ? trimmed : null;
}

export function sanitizeGender(raw: unknown): GenderOption | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return VALID_GENDERS.has(trimmed) ? (trimmed as GenderOption) : null;
}

export function sanitizeAgeRange(raw: unknown): AgeRangeOption | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return VALID_AGE_RANGES.has(trimmed) ? (trimmed as AgeRangeOption) : null;
}

export function sanitizeProfession(raw: unknown): ProfessionOption | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return VALID_PROFESSIONS.has(trimmed) ? (trimmed as ProfessionOption) : null;
}

export function getOrCreateReaderProfile(
  anonymousId: string,
  userId?: string | null
): ServerReaderProfile {
  if (userId) {
    let userProfile = store.userProfiles[userId];
    if (!userProfile) {
      userProfile = createEmptyProfile(anonymousId || undefined, userId);
      store.userProfiles[userId] = userProfile;
    }
    if (anonymousId && !userProfile.anonymousIds.includes(anonymousId)) {
      userProfile.anonymousIds = [...userProfile.anonymousIds, anonymousId].slice(-20);
    }
    if (anonymousId) {
      store.anonymousProfiles[anonymousId] = userProfile;
    }
    return userProfile;
  }

  let anon = store.anonymousProfiles[anonymousId];
  if (!anon) {
    anon = createEmptyProfile(anonymousId, null);
    store.anonymousProfiles[anonymousId] = anon;
    schedulePersist();
  }
  return anon;
}

export function findReaderProfile(
  anonymousId?: string | null,
  userId?: string | null
): ServerReaderProfile | null {
  if (userId && store.userProfiles[userId]) {
    return store.userProfiles[userId];
  }
  if (anonymousId && store.anonymousProfiles[anonymousId]) {
    const anon = store.anonymousProfiles[anonymousId];
    if (anon.userId && store.userProfiles[anon.userId]) {
      return store.userProfiles[anon.userId];
    }
    return anon;
  }
  return null;
}

function getActorKeyForProfile(profile: ServerReaderProfile, fallbackAnon?: string): string {
  if (profile.userId) return `uid:${profile.userId}`;
  const aid = profile.anonymousIds[0] || fallbackAnon || 'unknown';
  return `anon:${aid}`;
}

export function recordReaderIpHash(
  anonymousId: string | null | undefined,
  userId: string | null | undefined,
  ipHash: string | null | undefined
): void {
  if (!ipHash) return;
  const aid = sanitizeAnonymousId(anonymousId || '');
  if (!aid && !userId) return;
  const profile = getOrCreateReaderProfile(aid, userId || null);
  if (profile.lastIpHash !== ipHash) {
    profile.lastIpHash = ipHash;
    schedulePersist();
  }
}

/**
 * Juru Debat+ (>= 600 lifetime points) automatically receives 1 free streak shield per calendar month (WIB).
 */
export function ensureMonthlyFreeShieldForJuruDebat(profile: ServerReaderProfile): boolean {
  const lt = Math.max(profile.lifetimePoints || 0, profile.points || 0);
  profile.lifetimePoints = lt;
  if (!isAtLeastLevel(lt, 'juru_debat')) return false;
  const currentMonth = getWibMonthKey();
  if (profile.monthlyFreeShieldClaimedMonth === currentMonth) return false;

  profile.monthlyFreeShieldClaimedMonth = currentMonth;
  profile.streakShields = (profile.streakShields || 0) + 1;
  profile.pointsHistory = [
    {
      id: `shield-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      delta: 0,
      reason: `Pelindung streak gratis Juru Opini (${currentMonth})`,
      kind: 'monthly_free_shield' as const,
      timestamp: new Date().toISOString(),
      bypassedDailyCap: true,
    },
    ...profile.pointsHistory,
  ].slice(0, 80);
  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return true;
}

function addServerPoints(
  profile: ServerReaderProfile,
  params: {
    amount: number;
    reason: string;
    kind: PointsHistoryEntry['kind'];
    bypassDailyCap?: boolean;
    meta?: Record<string, string | number | boolean>;
  }
): {
  granted: number;
  leveledUpFrom: MembershipLevelId | null;
  leveledUpTo: MembershipLevelId | null;
} {
  const today = getServerDateKey();
  if (profile.dailyPointsDate !== today) {
    profile.dailyPointsDate = today;
    profile.dailyPointsEarned = 0;
  }

  let granted = Math.max(0, Math.round(params.amount));
  if (!params.bypassDailyCap) {
    const remaining = Math.max(0, DAILY_POINTS_CAP - profile.dailyPointsEarned);
    granted = Math.min(granted, remaining);
    if (granted <= 0) {
      return { granted: 0, leveledUpFrom: null, leveledUpTo: null };
    }
    profile.dailyPointsEarned += granted;
  }

  const prevLifetime = Math.max(profile.lifetimePoints || 0, profile.points || 0);
  const beforeLevel = getLevelInfo(prevLifetime).current.id;

  profile.points += granted;
  profile.lifetimePoints = prevLifetime + granted;
  const afterLevel = getLevelInfo(profile.lifetimePoints).current.id;

  profile.pointsHistory = [
    {
      id: `pt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      delta: granted,
      reason: params.reason,
      kind: params.kind,
      timestamp: new Date().toISOString(),
      bypassedDailyCap: Boolean(params.bypassDailyCap),
    },
    ...profile.pointsHistory,
  ].slice(0, 80);
  profile.updatedAt = new Date().toISOString();

  const actorKey = getActorKeyForProfile(profile);
  recordPointTransactionSync({
    actorKey,
    userId: profile.userId,
    anonymousId: profile.anonymousIds[0] || null,
    action: params.kind,
    amount: granted,
    balanceAfter: profile.points,
    lifetimeAfter: profile.lifetimePoints,
    meta: params.meta,
  });

  void recordDebateAnalyticsEvent({
    event: 'points_earned',
    actorKey,
    action: params.kind,
    meta: { amount: granted },
  }).catch(() => {});

  let leveledUpFrom: MembershipLevelId | null = null;
  let leveledUpTo: MembershipLevelId | null = null;
  if (beforeLevel !== afterLevel) {
    leveledUpFrom = beforeLevel;
    leveledUpTo = afterLevel;
    void recordDebateAnalyticsEvent({
      event: 'level_up',
      actorKey,
      action: afterLevel,
      meta: { from: beforeLevel, to: afterLevel, lifetimePoints: profile.lifetimePoints },
    }).catch(() => {});
    ensureMonthlyFreeShieldForJuruDebat(profile);
  }

  schedulePersist();
  return { granted, leveledUpFrom, leveledUpTo };
}

/**
 * Server-authoritative: user completes a debate card to its last slide.
 * - +5 points (max 5 cards/day, 1x per card)
 * - +10 daily streak points on first completed card of the day (updates server streak & shield protection)
 * - Subject to 50 points/day cap
 */
export function awardCardCompletionPoints(params: {
  anonymousId: string;
  userId?: string | null;
  cardId: string;
}): {
  profile: ServerReaderProfile;
  cardPointsAwarded: number;
  streakPointsAwarded: number;
  totalAwarded: number;
  alreadyRewardedCard: boolean;
  dailyCardCapReached: boolean;
  dailyPointsCapReached: boolean;
  shieldConsumed: boolean;
  leveledUpFrom: MembershipLevelId | null;
  leveledUpTo: MembershipLevelId | null;
} {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId || null);
  const cleanCardId = String(params.cardId || '').trim().slice(0, 120);
  const today = getServerDateKey();

  if (profile.dailyPointsDate !== today) {
    profile.dailyPointsDate = today;
    profile.dailyPointsEarned = 0;
  }
  if (profile.dailyCardCompleteDate !== today) {
    profile.dailyCardCompleteDate = today;
    profile.dailyCardCompleteCount = 0;
    profile.dailyCompletedCardIds = [];
  }

  if (cleanCardId) {
    if (!profile.completedReadIds.includes(cleanCardId)) {
      profile.completedReadIds = [...profile.completedReadIds, cleanCardId].slice(-400);
    }
    const existingTodayCompleted = Array.isArray(profile.dailyCompletedCardIds)
      ? profile.dailyCompletedCardIds
      : [];
    if (!existingTodayCompleted.includes(cleanCardId)) {
      profile.dailyCompletedCardIds = [...existingTodayCompleted, cleanCardId].slice(-50);
    }
  }

  let leveledUpFrom: MembershipLevelId | null = null;
  let leveledUpTo: MembershipLevelId | null = null;

  const alreadyRewardedCard = Boolean(
    cleanCardId && profile.rewardedReadArticleIds.includes(cleanCardId)
  );
  const dailyCardCapReached = (profile.dailyCardCompleteCount || 0) >= MAX_CARD_COMPLETE_PER_DAY;

  let cardPointsAwarded = 0;
  if (cleanCardId && !alreadyRewardedCard && !dailyCardCapReached) {
    const res = addServerPoints(profile, {
      amount: POINTS_CARD_COMPLETE,
      reason: 'Menyelesaikan kartu sampai slide terakhir',
      kind: 'card_complete',
      bypassDailyCap: false,
      meta: { cardId: cleanCardId },
    });
    cardPointsAwarded = res.granted;
    if (res.leveledUpTo) {
      leveledUpFrom = leveledUpFrom || res.leveledUpFrom;
      leveledUpTo = res.leveledUpTo;
    }
    if (res.granted > 0) {
      profile.rewardedReadArticleIds = [...profile.rewardedReadArticleIds, cleanCardId].slice(-400);
      profile.dailyCardCompleteCount = (profile.dailyCardCompleteCount || 0) + 1;
    }
  }

  // Update server streak (completing >= 1 card today counts as active day!)
  const prevStreak = profile.streak;
  const yesterday = shiftDateKeyYmd(today, -1);
  const twoDaysAgo = shiftDateKeyYmd(today, -2);
  let shieldConsumed = false;

  if (prevStreak.lastActiveDate !== today) {
    let nextCurrent = 1;
    if (prevStreak.lastActiveDate === yesterday) {
      nextCurrent = prevStreak.currentStreak + 1;
    } else if (prevStreak.lastActiveDate === twoDaysAgo && profile.streakShields > 0) {
      nextCurrent = prevStreak.currentStreak + 1;
      profile.streakShields = Math.max(0, profile.streakShields - 1);
      shieldConsumed = true;
    }
    const activeDates = prevStreak.activeDates.includes(today)
      ? prevStreak.activeDates
      : [...prevStreak.activeDates, today].slice(-60);
    profile.streak = {
      currentStreak: nextCurrent,
      longestStreak: Math.max(prevStreak.longestStreak, nextCurrent),
      lastActiveDate: today,
      activeDates,
    };
  } else if (!prevStreak.activeDates.includes(today)) {
    profile.streak.activeDates = [...prevStreak.activeDates, today].slice(-60);
  }

  // Daily streak reward (+10, 1x per day upon completing >= 1 card)
  let streakPointsAwarded = 0;
  if (profile.lastStreakRewardDate !== today) {
    const res = addServerPoints(profile, {
      amount: POINTS_STREAK_UP,
      reason: `Streak harian (${profile.streak.currentStreak} hari)`,
      kind: 'streak_up',
      bypassDailyCap: false,
      meta: { streak: profile.streak.currentStreak },
    });
    streakPointsAwarded = res.granted;
    if (res.granted > 0) {
      profile.lastStreakRewardDate = today;
    }
    if (res.leveledUpTo) {
      leveledUpFrom = leveledUpFrom || res.leveledUpFrom;
      leveledUpTo = res.leveledUpTo;
    }
  }

  ensureMonthlyFreeShieldForJuruDebat(profile);
  profile.updatedAt = new Date().toISOString();
  schedulePersist();

  return {
    profile,
    cardPointsAwarded,
    streakPointsAwarded,
    totalAwarded: cardPointsAwarded + streakPointsAwarded,
    alreadyRewardedCard,
    dailyCardCapReached,
    dailyPointsCapReached: profile.dailyPointsEarned >= DAILY_POINTS_CAP,
    shieldConsumed,
    leveledUpFrom,
    leveledUpTo,
  };
}

/**
 * R5: Updates daily poll target and active streak whenever a user submits a vote
 * (anonymous or signed in). Awards ZERO points — voting never earns points.
 */
export function recordVoteDailyProgress(params: {
  anonymousId: string;
  userId?: string | null;
  cardId: string;
}): {
  profile: ServerReaderProfile;
  shieldConsumed: boolean;
} {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId || null);
  const cleanCardId = String(params.cardId || '').trim().slice(0, 120);
  const today = getServerDateKey();

  if (profile.dailyCardCompleteDate !== today) {
    profile.dailyCardCompleteDate = today;
    profile.dailyCardCompleteCount = 0;
    profile.dailyCompletedCardIds = [];
  }

  if (cleanCardId) {
    if (!profile.completedReadIds.includes(cleanCardId)) {
      profile.completedReadIds = [...profile.completedReadIds, cleanCardId].slice(-400);
    }
    const existingTodayCompleted = Array.isArray(profile.dailyCompletedCardIds)
      ? profile.dailyCompletedCardIds
      : [];
    const nextTodayCompleted = existingTodayCompleted.includes(cleanCardId)
      ? existingTodayCompleted
      : [...existingTodayCompleted, cleanCardId].slice(-50);
    profile.dailyCompletedCardIds = nextTodayCompleted;
    profile.dailyCardCompleteCount = Math.max(
      profile.dailyCardCompleteCount || 0,
      nextTodayCompleted.length
    );
  }

  const prevStreak = profile.streak;
  const yesterday = shiftDateKeyYmd(today, -1);
  const twoDaysAgo = shiftDateKeyYmd(today, -2);
  let shieldConsumed = false;

  if (prevStreak.lastActiveDate !== today) {
    let nextCurrent = 1;
    if (prevStreak.lastActiveDate === yesterday) {
      nextCurrent = prevStreak.currentStreak + 1;
    } else if (prevStreak.lastActiveDate === twoDaysAgo && profile.streakShields > 0) {
      nextCurrent = prevStreak.currentStreak + 1;
      profile.streakShields = Math.max(0, profile.streakShields - 1);
      shieldConsumed = true;
    }
    const activeDates = prevStreak.activeDates.includes(today)
      ? prevStreak.activeDates
      : [...prevStreak.activeDates, today].slice(-60);
    profile.streak = {
      currentStreak: nextCurrent,
      longestStreak: Math.max(prevStreak.longestStreak, nextCurrent),
      lastActiveDate: today,
      activeDates,
    };
  } else if (!prevStreak.activeDates.includes(today)) {
    profile.streak.activeDates = [...prevStreak.activeDates, today].slice(-60);
  }

  profile.updatedAt = new Date().toISOString();
  schedulePersist();

  return { profile, shieldConsumed };
}

/**
 * Tracks Poll Hari Ini participation dates (voting itself gives 0 points!).
 * When user participates in Poll Hari Ini 7 consecutive WIB days, grants +30 weekly bonus.
 */
export function recordPollOfDayParticipation(params: {
  anonymousId: string;
  userId?: string | null;
}): {
  consecutiveDays: number;
  weeklyBonusAwarded: number;
  leveledUpFrom: MembershipLevelId | null;
  leveledUpTo: MembershipLevelId | null;
  profile: ServerReaderProfile;
} {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId || null);
  const today = getServerDateKey();
  const prevDates = Array.isArray(profile.pollOfDayStreakDates) ? profile.pollOfDayStreakDates : [];
  if (!prevDates.includes(today)) {
    profile.pollOfDayStreakDates = [...prevDates, today].sort().slice(-30);
  }

  const dateSet = new Set(profile.pollOfDayStreakDates);
  let consecutiveDays = 0;
  let cursor = today;
  while (dateSet.has(cursor) && consecutiveDays < 30) {
    consecutiveDays += 1;
    cursor = shiftDateKeyYmd(cursor, -1);
  }

  let weeklyBonusAwarded = 0;
  let leveledUpFrom: MembershipLevelId | null = null;
  let leveledUpTo: MembershipLevelId | null = null;

  // Award +30 when reaching a 7-day consecutive cycle and not rewarded in the last 6 days
  const lastBonus = profile.lastWeeklyPollBonusDate;
  const daysSinceLastBonus = lastBonus
    ? Math.floor(
        (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastBonus}T00:00:00Z`)) / 86_400_000
      )
    : 999;

  if (
    consecutiveDays >= WEEKLY_POLL_OF_DAY_STREAK_DAYS &&
    daysSinceLastBonus >= WEEKLY_POLL_OF_DAY_STREAK_DAYS
  ) {
    const res = addServerPoints(profile, {
      amount: POINTS_WEEKLY_POLL_OF_DAY_STREAK,
      reason: 'Bonus mingguan: Poll Hari Ini 7 hari berturut-turut',
      kind: 'weekly_poll_streak',
      bypassDailyCap: true,
      meta: { consecutiveDays },
    });
    weeklyBonusAwarded = res.granted;
    leveledUpFrom = res.leveledUpFrom;
    leveledUpTo = res.leveledUpTo;
    if (res.granted > 0) {
      profile.lastWeeklyPollBonusDate = today;
    }
  } else {
    profile.updatedAt = new Date().toISOString();
    schedulePersist();
  }

  return {
    consecutiveDays,
    weeklyBonusAwarded,
    leveledUpFrom,
    leveledUpTo,
    profile,
  };
}

/**
 * Awards +2 points to a comment author when liked by a different logged-in account.
 * Max 10 likes/day per author, subject to 50/day cap, with reciprocal-liking abuse detection.
 */
export async function awardCommentLikedPoints(params: {
  authorUserId: string;
  likerUserId: string;
  commentId: string;
}): Promise<{ awarded: number; blockedReason?: string }> {
  const { authorUserId, likerUserId, commentId } = params;
  const eligibility = await checkCommentLikeRewardEligibility({
    likerUserId,
    authorUserId,
    commentId,
  });
  if (!eligibility.eligible) {
    return { awarded: 0, blockedReason: eligibility.blockedReason };
  }

  const authorProfile = getOrCreateReaderProfile('', authorUserId);
  const today = getServerDateKey();
  if (authorProfile.dailyCommentLikedDate !== today) {
    authorProfile.dailyCommentLikedDate = today;
    authorProfile.dailyCommentLikedCount = 0;
  }
  if ((authorProfile.dailyCommentLikedCount || 0) >= MAX_COMMENT_LIKED_PER_DAY) {
    return { awarded: 0, blockedReason: 'daily_comment_like_cap' };
  }

  const res = addServerPoints(authorProfile, {
    amount: POINTS_COMMENT_LIKED,
    reason: 'Komentarmu disukai warga Kurioz',
    kind: 'comment_liked',
    bypassDailyCap: false,
    meta: { commentId },
  });

  if (res.granted > 0) {
    authorProfile.dailyCommentLikedCount = (authorProfile.dailyCommentLikedCount || 0) + 1;
    await commitCommentLikeRewardRecord({ likerUserId, authorUserId, commentId });
    schedulePersist();
  }
  return { awarded: res.granted };
}

/**
 * Server-validated Point Shop purchase.
 * Deducts spendable `points` ONLY — NEVER decreases `lifetimePoints` or Level!
 */
export function redeemShopItemServer(params: {
  anonymousId: string;
  userId?: string | null;
  itemType: 'shield' | 'badge' | 'accessory' | 'theme';
  itemId: string;
}):
  | { ok: true; profile: ServerReaderProfile; cost: number; itemName: string }
  | { ok: false; statusCode: number; error: string } {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId || null);
  let cost = 0;
  let itemName = '';
  let historyKind: PointsHistoryEntry['kind'] = 'redeem_shield';

  if (params.itemType === 'shield') {
    cost = STREAK_SHIELD_COST;
    itemName = 'Pelindung Streak';
    historyKind = 'redeem_shield';
  } else if (params.itemType === 'badge') {
    const badge = PROFILE_BADGES.find((b) => b.id === params.itemId);
    if (!badge) return { ok: false, statusCode: 404, error: 'Badge profil tidak ditemukan.' };
    if (badge.earnOnly) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Badge ini hanya bisa didapat dari pencapaian (tidak dijual di Toko Poin).',
      };
    }
    if (profile.ownedBadges.includes(badge.id)) {
      return { ok: false, statusCode: 409, error: 'Kamu sudah memiliki badge ini.' };
    }
    cost = badge.cost;
    itemName = badge.name;
    historyKind = 'redeem_badge';
  } else if (params.itemType === 'accessory') {
    const acc = MASCOT_ACCESSORIES.find((a) => a.id === params.itemId && !a.comingSoon);
    if (!acc) return { ok: false, statusCode: 404, error: 'Aksesoris maskot tidak tersedia.' };
    if (profile.ownedAccessories.includes(acc.id)) {
      return { ok: false, statusCode: 409, error: 'Kamu sudah memiliki aksesoris ini.' };
    }
    cost = acc.cost;
    itemName = acc.name;
    historyKind = 'redeem_accessory';
  } else if (params.itemType === 'theme') {
    const theme = PROFILE_COLOR_THEMES.find((t) => t.id === params.itemId);
    if (!theme) return { ok: false, statusCode: 404, error: 'Tema profil tidak ditemukan.' };
    const ownedThemes = profile.ownedThemes || [];
    if (ownedThemes.includes(theme.id)) {
      return { ok: false, statusCode: 409, error: 'Kamu sudah memiliki tema ini.' };
    }
    cost = theme.cost;
    itemName = theme.name;
    historyKind = 'redeem_theme';
  } else {
    return { ok: false, statusCode: 400, error: 'Jenis item tidak valid.' };
  }

  if (profile.points < cost) {
    return {
      ok: false,
      statusCode: 400,
      error: `Saldo poin belum cukup (butuh ${cost} poin, saldomu ${profile.points} poin).`,
    };
  }

  // Ensure lifetimePoints is preserved and NEVER reduced on purchase!
  profile.lifetimePoints = Math.max(profile.lifetimePoints || 0, profile.points);
  profile.points -= cost;

  if (params.itemType === 'shield') {
    profile.streakShields += 1;
  } else if (params.itemType === 'badge') {
    profile.ownedBadges = [...profile.ownedBadges, params.itemId];
    profile.equippedBadgeId = params.itemId;
  } else if (params.itemType === 'accessory') {
    profile.ownedAccessories = [...profile.ownedAccessories, params.itemId];
    profile.equippedAccessoryId = params.itemId;
  } else if (params.itemType === 'theme') {
    profile.ownedThemes = [...(profile.ownedThemes || []), params.itemId];
    profile.equippedThemeId = params.itemId;
  }

  profile.pointsHistory = [
    {
      id: `shop-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      delta: -cost,
      reason: `Tukar di Toko Poin: ${itemName}`,
      kind: historyKind,
      timestamp: new Date().toISOString(),
    },
    ...profile.pointsHistory,
  ].slice(0, 80);
  profile.updatedAt = new Date().toISOString();

  const actorKey = getActorKeyForProfile(profile, params.anonymousId);
  recordPointTransactionSync({
    actorKey,
    userId: profile.userId,
    anonymousId: profile.anonymousIds[0] || params.anonymousId || null,
    action: `shop_${params.itemType}`,
    amount: -cost,
    balanceAfter: profile.points,
    lifetimeAfter: profile.lifetimePoints,
    meta: { itemId: params.itemId, itemType: params.itemType },
  });

  void recordDebateAnalyticsEvent({
    event: 'shop_purchase',
    actorKey,
    action: `${params.itemType}:${params.itemId}`,
    meta: { cost },
  }).catch(() => {});

  schedulePersist();
  return { ok: true, profile, cost, itemName };
}

export function equipProfileItemServer(params: {
  anonymousId: string;
  userId?: string | null;
  itemType: 'badge' | 'accessory' | 'theme';
  itemId: string | null;
}): { ok: true; profile: ServerReaderProfile } | { ok: false; statusCode: number; error: string } {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId || null);
  const id = params.itemId ? String(params.itemId).trim() : null;

  if (params.itemType === 'badge') {
    if (id && !profile.ownedBadges.includes(id)) {
      return { ok: false, statusCode: 403, error: 'Badge belum dimiliki.' };
    }
    profile.equippedBadgeId = id;
  } else if (params.itemType === 'accessory') {
    if (id && !profile.ownedAccessories.includes(id)) {
      return { ok: false, statusCode: 403, error: 'Aksesoris belum dimiliki.' };
    }
    profile.equippedAccessoryId = id;
  } else if (params.itemType === 'theme') {
    const owned = profile.ownedThemes || [];
    if (id && !owned.includes(id)) {
      return { ok: false, statusCode: 403, error: 'Tema profil belum dimiliki.' };
    }
    profile.equippedThemeId = id;
  } else {
    return { ok: false, statusCode: 400, error: 'Jenis item tidak valid.' };
  }

  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return { ok: true, profile };
}

/**
 * Panel Kurioz opt-in (Suara Kurioz / >= 1500 lifetime points).
 * Revocable anytime without level restriction.
 */
export function setPanelKuriozOptIn(params: {
  anonymousId: string;
  userId?: string | null;
  optIn: boolean;
}): { ok: true; profile: ServerReaderProfile } | { ok: false; statusCode: number; error: string } {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId || null);
  const lt = Math.max(profile.lifetimePoints || 0, profile.points || 0);
  profile.lifetimePoints = lt;

  if (params.optIn && !isAtLeastLevel(lt, 'suara_kurioz')) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Panel Kurioz terbuka mulai level Suara Kurioz (1.500 total poin sepanjang masa).',
    };
  }

  const nowIso = new Date().toISOString();
  profile.panelKuriozOptIn = Boolean(params.optIn);
  if (params.optIn) {
    profile.panelKuriozConsentedAt = nowIso;
    profile.panelKuriozRevokedAt = null;
  } else {
    profile.panelKuriozRevokedAt = nowIso;
  }
  profile.updatedAt = nowIso;

  const actorKey = getActorKeyForProfile(profile, params.anonymousId);
  void recordDebateAnalyticsEvent({
    event: 'panel_opt_in',
    actorKey,
    action: params.optIn ? 'opt_in' : 'opt_out',
  }).catch(() => {});

  schedulePersist();
  return { ok: true, profile };
}

const LEADERBOARD_AVATAR_TONES: LagiRamaiTopPointsUser['avatarTone'][] = [
  'plum',
  'amber',
  'teal',
  'indigo',
  'rose',
];

function sanitizePublicLeaderboardAlias(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // Strip emails, control chars, and trim to max 24 chars
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\S+@\S+\.\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned;
}

function initialsFromAlias(alias: string): string {
  const parts = alias
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'WK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function deterministicToneForAlias(alias: string): LagiRamaiTopPointsUser['avatarTone'] {
  let hash = 0;
  for (let i = 0; i < alias.length; i += 1) {
    hash = (hash * 31 + alias.charCodeAt(i)) >>> 0;
  }
  return LEADERBOARD_AVATAR_TONES[hash % LEADERBOARD_AVATAR_TONES.length];
}

/**
 * Public Top Poin leaderboard opt-in (strictly opt-in, revocable anytime).
 * Stores ONLY a safe display alias (never email, age, location, or account ID).
 */
export function setPublicLeaderboardOptIn(params: {
  anonymousId: string;
  userId?: string | null;
  optIn: boolean;
  alias?: string | null;
}): { ok: true; optIn: boolean; alias: string; profile: ServerReaderProfile } {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId || null);
  const sanitizedAlias = sanitizePublicLeaderboardAlias(params.alias);
  profile.publicLeaderboardOptIn = Boolean(params.optIn);
  if (sanitizedAlias) {
    profile.publicLeaderboardAlias = sanitizedAlias;
  } else if (!profile.publicLeaderboardAlias) {
    profile.publicLeaderboardAlias = 'Warga Kurioz';
  }
  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return {
    ok: true,
    optIn: Boolean(profile.publicLeaderboardOptIn),
    alias: profile.publicLeaderboardAlias || 'Warga Kurioz',
    profile,
  };
}

/**
 * Returns top opted-in users by lifetimePoints (max 10, tied ranks preserved).
 * Privacy guarantee: returns ONLY rank, alias, avatar initials/tone, points, and isCurrentUser.
 * NEVER exposes email, age, location, IP, or account IDs.
 */
export function getPublicTopPointsLeaderboard(
  currentAnonymousId?: string | null,
  currentUserId?: string | null
): {
  topPoints: LagiRamaiTopPointsUser[];
  currentUserOptedIn: boolean;
  currentUserAlias: string;
} {
  const currentProfile = findReaderProfile(currentAnonymousId, currentUserId);
  const uniqueProfiles = new Set<ServerReaderProfile>();
  for (const p of Object.values(store.userProfiles)) uniqueProfiles.add(p);
  for (const p of Object.values(store.anonymousProfiles)) uniqueProfiles.add(p);

  const eligible: Array<Omit<LagiRamaiTopPointsUser, 'rank'>> = [];
  for (const p of uniqueProfiles) {
    if (!p.publicLeaderboardOptIn) continue;
    const totalPts = Math.max(p.lifetimePoints || 0, p.points || 0);
    if (totalPts <= 0) continue;
    const safeAlias = sanitizePublicLeaderboardAlias(p.publicLeaderboardAlias) || 'Warga Kurioz';
    eligible.push({
      alias: safeAlias,
      avatarInitials: initialsFromAlias(safeAlias),
      avatarTone: deterministicToneForAlias(safeAlias),
      points: totalPts,
      isCurrentUser: Boolean(currentProfile && p === currentProfile),
    });
  }

  return {
    topPoints: assignTiedRanks(eligible, LAGI_RAMAI_TOP_LIMIT),
    currentUserOptedIn: Boolean(currentProfile?.publicLeaderboardOptIn),
    currentUserAlias:
      sanitizePublicLeaderboardAlias(currentProfile?.publicLeaderboardAlias) || '',
  };
}

export function getReaderLevelByUserId(userId: string | null | undefined): MembershipLevelId {
  if (!userId) return 'penonton';
  const prof = store.userProfiles[userId];
  if (!prof) return 'penonton';
  return getLevelInfo(Math.max(prof.lifetimePoints || 0, prof.points || 0)).current.id;
}

export function getReaderMembershipDistributionAndResolver(): {
  totalProfiles: number;
  panelKuriozOptInCount: number;
  levelDistribution: Array<{
    levelId: MembershipLevelId;
    levelName: string;
    count: number;
    pct: number;
  }>;
  resolveActorLevel: (actorKey: string) => MembershipLevelId;
} {
  const unique = new Set<ServerReaderProfile>();
  for (const p of Object.values(store.userProfiles)) unique.add(p);
  for (const p of Object.values(store.anonymousProfiles)) unique.add(p);

  const counts = new Map<MembershipLevelId, number>();
  for (const lvl of MEMBERSHIP_LEVELS) counts.set(lvl.id, 0);

  let panelKuriozOptInCount = 0;
  for (const p of unique) {
    const lt = Math.max(p.lifetimePoints || 0, p.points || 0);
    const lvlId = getLevelInfo(lt).current.id;
    counts.set(lvlId, (counts.get(lvlId) || 0) + 1);
    if (p.panelKuriozOptIn) panelKuriozOptInCount += 1;
  }

  const totalProfiles = unique.size;
  const levelDistribution = MEMBERSHIP_LEVELS.map((lvl) => {
    const count = counts.get(lvl.id) || 0;
    return {
      levelId: lvl.id,
      levelName: lvl.name,
      count,
      pct: totalProfiles > 0 ? Math.round((count / totalProfiles) * 1000) / 10 : 0,
    };
  });

  const resolveActorLevel = (actorKey: string): MembershipLevelId => {
    if (actorKey.startsWith('uid:')) {
      const uid = actorKey.slice(4);
      const prof = store.userProfiles[uid];
      if (prof) return getLevelInfo(Math.max(prof.lifetimePoints || 0, prof.points || 0)).current.id;
    } else if (actorKey.startsWith('anon:')) {
      const aid = actorKey.slice(5);
      const prof = findReaderProfile(aid, null);
      if (prof) return getLevelInfo(Math.max(prof.lifetimePoints || 0, prof.points || 0)).current.id;
    }
    return 'penonton';
  };

  return {
    totalProfiles,
    panelKuriozOptInCount,
    levelDistribution,
    resolveActorLevel,
  };
}

/**
 * All valid (non-suspicious) votes stored in the ledger.
 */
export function getAllPollVotes(): PollVoteRecord[] {
  return store.votes;
}

export function getPublicVoteCountsByPoll(): Record<string, Record<string, number>> {
  const tallies: Record<string, Record<string, number>> = {};
  for (const v of store.votes) {
    if (v.is_suspicious) continue;
    if (!tallies[v.poll_id]) tallies[v.poll_id] = {};
    tallies[v.poll_id][v.choice] = (tallies[v.poll_id][v.choice] ?? 0) + 1;
  }
  return tallies;
}

export function getPublicVoteCountsForPoll(pollId: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const v of store.votes) {
    if (v.is_suspicious || v.poll_id !== pollId) continue;
    counts[v.choice] = (counts[v.choice] ?? 0) + 1;
  }
  return counts;
}

export function getSuspiciousCountForPoll(pollId: string): number {
  let cnt = 0;
  for (const v of store.votes) {
    if (v.is_suspicious && v.poll_id === pollId) cnt += 1;
  }
  return cnt;
}

export function findExistingValidVote(params: {
  pollId: string;
  anonymousId: string;
  userId?: string | null;
}): PollVoteRecord | null {
  const { pollId, anonymousId, userId } = params;
  // Also find linked anonymousIds if user is logged in
  const linkedAnons = new Set<string>([anonymousId]);
  if (userId && store.userProfiles[userId]) {
    for (const aid of store.userProfiles[userId].anonymousIds) {
      linkedAnons.add(aid);
    }
  }
  const anonProfile = store.anonymousProfiles[anonymousId];
  const effectiveUserId = userId || anonProfile?.userId || null;

  for (const v of store.votes) {
    if (v.is_suspicious || v.poll_id !== pollId) continue;
    if (linkedAnons.has(v.anonymous_id)) return v;
    if (effectiveUserId && v.user_id && v.user_id === effectiveUserId) return v;
  }
  return null;
}

export function appendPollVoteRecord(record: PollVoteRecord): void {
  store.votes.push(record);
  schedulePersist();
}

export function updateExistingVoteChoice(voteId: string, nextChoice: string): PollVoteRecord | null {
  const found = store.votes.find((v) => v.vote_id === voteId);
  if (!found) return null;
  found.choice = nextChoice;
  found.undo_used = true;
  found.timestamp = new Date().toISOString();
  schedulePersist();
  return found;
}

export function getVotesForReader(
  anonymousId?: string | null,
  userId?: string | null
): {
  votedPolls: Record<string, string>;
  votedPollMeta: Record<
    string,
    { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }
  >;
} {
  const votedPolls: Record<string, string> = {};
  const votedPollMeta: Record<
    string,
    { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }
  > = {};

  const linkedAnons = new Set<string>();
  if (anonymousId) linkedAnons.add(anonymousId);
  const profile = findReaderProfile(anonymousId, userId);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = userId || profile?.userId || null;

  const now = Date.now();
  for (const v of store.votes) {
    if (v.is_suspicious) continue;
    const matchesAnon = linkedAnons.has(v.anonymous_id);
    const matchesUser = Boolean(effectiveUid && v.user_id === effectiveUid);
    if (!matchesAnon && !matchesUser) continue;

    const ts = Date.parse(v.timestamp) || now;
    const existing = votedPollMeta[v.poll_id];
    // Keep earliest vote if somehow multiple exist
    if (!existing || ts < existing.votedAt) {
      votedPolls[v.poll_id] = v.choice;
      votedPollMeta[v.poll_id] = {
        optionId: v.choice,
        votedAt: ts,
        undoUsed: Boolean(v.undo_used),
        locked: Boolean(v.undo_used) || now - ts > 10_000,
      };
    }
  }

  return { votedPolls, votedPollMeta };
}

/**
 * C3: Segment statistics for a poll filtered by age_range.
 * Only eligible to display when segmentTotal >= 30 respondents.
 */
export function getPollAgeSegmentStats(params: {
  pollId: string;
  ageRange: AgeRangeOption;
  choice: string;
}): {
  eligible: boolean;
  segmentTotal: number;
  matchingChoiceCount: number;
  pct: number;
  ageRange: AgeRangeOption;
  choice: string;
} {
  let segmentTotal = 0;
  let matchingChoiceCount = 0;

  for (const v of store.votes) {
    if (v.is_suspicious) continue;
    if (v.poll_id !== params.pollId) continue;
    if (v.age_range !== params.ageRange) continue;
    segmentTotal += 1;
    if (v.choice === params.choice) {
      matchingChoiceCount += 1;
    }
  }

  const eligible = segmentTotal >= 30;
  const pct = segmentTotal > 0 ? Math.round((matchingChoiceCount / segmentTotal) * 100) : 0;

  return {
    eligible,
    segmentTotal,
    matchingChoiceCount,
    pct,
    ageRange: params.ageRange,
    choice: params.choice,
  };
}

/**
 * Bagian 7: Breakdown hasil poll per segmen usia & profesi.
 * Hanya ditampilkan untuk segmen dengan minimal 30 suara.
 */
export function getPollSegmentBreakdownsByPoll(minSegmentVotes = 30): Record<
  string,
  {
    byAge: Array<{ segment: string; totalVotes: number; counts: Record<string, number> }>;
    byProfession: Array<{ segment: string; totalVotes: number; counts: Record<string, number> }>;
  }
> {
  const ageBuckets: Record<string, Record<string, { total: number; counts: Record<string, number> }>> = {};
  const profBuckets: Record<string, Record<string, { total: number; counts: Record<string, number> }>> = {};

  for (const v of store.votes) {
    if (v.is_suspicious) continue;
    const pollId = v.poll_id;
    const profile = findReaderProfile(v.anonymous_id, v.user_id);
    const age = v.age_range ?? profile?.ageRange ?? null;
    const prof = v.profession ?? profile?.profession ?? null;

    if (age) {
      if (!ageBuckets[pollId]) ageBuckets[pollId] = {};
      if (!ageBuckets[pollId][age]) ageBuckets[pollId][age] = { total: 0, counts: {} };
      ageBuckets[pollId][age].total += 1;
      ageBuckets[pollId][age].counts[v.choice] = (ageBuckets[pollId][age].counts[v.choice] ?? 0) + 1;
    }

    if (prof) {
      if (!profBuckets[pollId]) profBuckets[pollId] = {};
      if (!profBuckets[pollId][prof]) profBuckets[pollId][prof] = { total: 0, counts: {} };
      profBuckets[pollId][prof].total += 1;
      profBuckets[pollId][prof].counts[v.choice] = (profBuckets[pollId][prof].counts[v.choice] ?? 0) + 1;
    }
  }

  const pollIds = new Set([...Object.keys(ageBuckets), ...Object.keys(profBuckets)]);
  const output: Record<
    string,
    {
      byAge: Array<{ segment: string; totalVotes: number; counts: Record<string, number> }>;
      byProfession: Array<{ segment: string; totalVotes: number; counts: Record<string, number> }>;
    }
  > = {};

  for (const pollId of pollIds) {
    const byAge = Object.entries(ageBuckets[pollId] ?? {})
      .filter(([, data]) => data.total >= minSegmentVotes)
      .map(([segment, data]) => ({
        segment,
        totalVotes: data.total,
        counts: data.counts,
      }))
      .sort((a, b) => b.totalVotes - a.totalVotes);

    const byProfession = Object.entries(profBuckets[pollId] ?? {})
      .filter(([, data]) => data.total >= minSegmentVotes)
      .map(([segment, data]) => ({
        segment,
        totalVotes: data.total,
        counts: data.counts,
      }))
      .sort((a, b) => b.totalVotes - a.totalVotes);

    if (byAge.length > 0 || byProfession.length > 0) {
      output[pollId] = { byAge, byProfession };
    }
  }

  return output;
}

/**
 * C3: Save, update, or clear Kenalan age_range + consent log.
 * Awards +20 points ONCE-ONLY (exempt from 50/day cap) on first answer.
 */
export function saveKenalanAnswer(params: {
  anonymousId: string;
  userId?: string | null;
  ageRange: AgeRangeOption | null;
  consentVersion?: string;
}): {
  profile: ServerReaderProfile;
  pointsAwarded: number;
  leveledUpTo: MembershipLevelId | null;
} {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId);
  profile.ageRange = params.ageRange;
  if (params.ageRange) {
    profile.ageAnsweredAt = profile.ageAnsweredAt || Date.now();
  } else {
    profile.ageAnsweredAt = null;
  }

  if (params.ageRange) {
    profile.consentLog = [
      {
        consentedAt: new Date().toISOString(),
        consentVersion: (params.consentVersion || KENALAN_CONSENT_VERSION).slice(0, 40),
        consentText: KENALAN_CONSENT_TEXT,
      },
      ...profile.consentLog,
    ].slice(0, 20);
  }

  // Retroactively update age_range on this reader's non-suspicious votes for accurate segment reports
  const linkedAnons = new Set<string>([params.anonymousId, ...profile.anonymousIds]);
  for (const v of store.votes) {
    if (
      linkedAnons.has(v.anonymous_id) ||
      (profile.userId && v.user_id === profile.userId)
    ) {
      v.age_range = params.ageRange;
    }
  }

  let pointsAwarded = 0;
  let leveledUpTo: MembershipLevelId | null = null;
  if (params.ageRange && !profile.kenalanBonusClaimed) {
    profile.kenalanBonusClaimed = true;
    const res = addServerPoints(profile, {
      amount: POINTS_KENALAN_BONUS,
      reason: 'Mengisi kartu Kenalan (usia)',
      kind: 'kenalan',
      bypassDailyCap: true,
    });
    pointsAwarded = res.granted;
    leveledUpTo = res.leveledUpTo;
  } else {
    profile.updatedAt = new Date().toISOString();
    schedulePersist();
  }

  return { profile, pointsAwarded, leveledUpTo };
}

/**
 * D9: Save, update, or clear Kartu Kenalan pertanyaan kedua ("Kesibukanmu sekarang?").
 * Awards +20 points ONCE-ONLY (exempt from daily cap) on first answer.
 */
export function saveKenalanProfessionAnswer(params: {
  anonymousId: string;
  userId?: string | null;
  profession: ProfessionOption | null;
  consentVersion?: string;
}): {
  profile: ServerReaderProfile;
  pointsAwarded: number;
  leveledUpTo: MembershipLevelId | null;
} {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId);
  profile.profession = params.profession;
  if (params.profession) {
    profile.professionAnsweredAt = profile.professionAnsweredAt || Date.now();
    profile.consentLog = [
      {
        consentedAt: new Date().toISOString(),
        consentVersion: (params.consentVersion || KENALAN_CONSENT_VERSION).slice(0, 40),
        consentText: KENALAN_CONSENT_TEXT,
      },
      ...profile.consentLog,
    ].slice(0, 20);
  } else {
    profile.professionAnsweredAt = null;
  }

  let pointsAwarded = 0;
  let leveledUpTo: MembershipLevelId | null = null;
  if (params.profession && !profile.professionBonusClaimed) {
    profile.professionBonusClaimed = true;
    const res = addServerPoints(profile, {
      amount: POINTS_KENALAN_PROFESSION_BONUS,
      reason: 'Mengisi kartu Kenalan (kesibukan)',
      kind: 'kenalan',
      bypassDailyCap: true,
    });
    pointsAwarded = res.granted;
    leveledUpTo = res.leveledUpTo;
  } else {
    profile.updatedAt = new Date().toISOString();
    schedulePersist();
  }

  return { profile, pointsAwarded, leveledUpTo };
}

/**
 * Bagian 5: Record explicit Kenalan consent before collecting any demographic data.
 */
export function recordKenalanConsent(params: {
  anonymousId: string;
  userId?: string | null;
  accepted: boolean;
  consentVersion?: string;
}): ServerReaderProfile {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId);
  const nowIso = new Date().toISOString();
  profile.kenalanConsentAccepted = params.accepted;
  if (params.accepted) {
    profile.kenalanConsentVersion = (params.consentVersion || KENALAN_CONSENT_VERSION).slice(0, 40);
    profile.kenalanConsentAt = nowIso;
    profile.consentLog = [
      {
        consentedAt: nowIso,
        consentVersion: profile.kenalanConsentVersion,
        consentText: KENALAN_CONSENT_TEXT,
      },
      ...profile.consentLog,
    ].slice(0, 20);
  } else {
    profile.kenalanLastDismissedAt = Date.now();
    profile.kenalanDismissCount = (profile.kenalanDismissCount ?? 0) + 1;
  }
  profile.kenalanLastPromptAt = Date.now();
  profile.updatedAt = nowIso;
  schedulePersist();
  return profile;
}

/**
 * Bagian 5: Save Kenalan demographic field (age | province | profession | gender).
 * Enforces under-18 rule: if ageRange === 'Di bawah 18', clears province/profession/gender.
 */
export function saveKenalanFieldAnswer(params: {
  anonymousId: string;
  userId?: string | null;
  field: 'age' | 'province' | 'profession' | 'gender';
  value: string | null;
}): {
  profile: ServerReaderProfile;
  pointsAwarded: number;
  leveledUpTo: MembershipLevelId | null;
} {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId);
  const now = Date.now();
  let pointsAwarded = 0;
  let leveledUpTo: MembershipLevelId | null = null;

  if (params.field === 'age') {
    const age = params.value ? sanitizeAgeRange(params.value) : null;
    profile.ageRange = age;
    profile.ageAnsweredAt = age ? profile.ageAnsweredAt || now : null;
    if (age === 'Di bawah 18') {
      // Bagian 5: Under-18 is NEVER profiled further or included in brand reports
      profile.province = null;
      profile.islandGroup = null;
      profile.profession = null;
      profile.gender = null;
    }
    if (age && !profile.kenalanBonusClaimed) {
      profile.kenalanBonusClaimed = true;
      const res = addServerPoints(profile, {
        amount: POINTS_KENALAN_BONUS,
        reason: 'Mengisi kartu Kenalan (usia)',
        kind: 'kenalan',
        bypassDailyCap: true,
      });
      pointsAwarded = res.granted;
      leveledUpTo = res.leveledUpTo;
    }
  } else if (params.field === 'province') {
    if (profile.ageRange === 'Di bawah 18') {
      return { profile, pointsAwarded: 0, leveledUpTo: null };
    }
    const prov = params.value ? sanitizeProvince(params.value) : null;
    profile.province = prov;
    profile.islandGroup = prov ? getIslandGroupFromProvince(prov) : null;
    profile.provinceAnsweredAt = prov ? profile.provinceAnsweredAt || now : null;
    if (prov && !profile.provinceBonusClaimed) {
      profile.provinceBonusClaimed = true;
      const res = addServerPoints(profile, {
        amount: POINTS_KENALAN_PROVINCE_BONUS,
        reason: 'Mengisi kartu Kenalan (provinsi)',
        kind: 'kenalan',
        bypassDailyCap: true,
      });
      pointsAwarded = res.granted;
      leveledUpTo = res.leveledUpTo;
    }
  } else if (params.field === 'profession') {
    if (profile.ageRange === 'Di bawah 18') {
      return { profile, pointsAwarded: 0, leveledUpTo: null };
    }
    const prof = params.value ? sanitizeProfession(params.value) : null;
    profile.profession = prof;
    profile.professionAnsweredAt = prof ? profile.professionAnsweredAt || now : null;
    if (prof && !profile.professionBonusClaimed) {
      profile.professionBonusClaimed = true;
      const res = addServerPoints(profile, {
        amount: POINTS_KENALAN_PROFESSION_BONUS,
        reason: 'Mengisi kartu Kenalan (kesibukan)',
        kind: 'kenalan',
        bypassDailyCap: true,
      });
      pointsAwarded = res.granted;
      leveledUpTo = res.leveledUpTo;
    }
  } else if (params.field === 'gender') {
    if (profile.ageRange === 'Di bawah 18') {
      return { profile, pointsAwarded: 0, leveledUpTo: null };
    }
    const gen = params.value ? sanitizeGender(params.value) : null;
    profile.gender = gen;
    profile.genderAnsweredAt = gen ? profile.genderAnsweredAt || now : null;
    if (gen && !profile.genderBonusClaimed) {
      profile.genderBonusClaimed = true;
      const res = addServerPoints(profile, {
        amount: POINTS_KENALAN_GENDER_BONUS,
        reason: 'Mengisi kartu Kenalan (jenis kelamin)',
        kind: 'kenalan',
        bypassDailyCap: true,
      });
      pointsAwarded = res.granted;
      leveledUpTo = res.leveledUpTo;
    }
  }

  profile.kenalanLastPromptAt = now;
  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return { profile, pointsAwarded, leveledUpTo };
}

/**
 * Bagian 6: Aggregate Data Health stats across unique non-minor reader profiles.
 */
export function getReaderDataHealthSummary(): {
  totalProfiles: number;
  eligibleAdultProfiles: number;
  minorProfilesExcluded: number;
  completenessPct: {
    age: number;
    province: number;
    profession: number;
    gender: number;
  };
  ageDistribution: Record<string, number>;
  provinceDistribution: Record<string, number>;
  islandDistribution: { Jawa: number; 'Luar Jawa': number };
} {
  const unique = new Set<ServerReaderProfile>();
  for (const p of Object.values(store.userProfiles)) unique.add(p);
  for (const p of Object.values(store.anonymousProfiles)) unique.add(p);

  let totalProfiles = 0;
  let minorProfilesExcluded = 0;
  let withAge = 0;
  let withProvince = 0;
  let withProfession = 0;
  let withGender = 0;
  const ageDistribution: Record<string, number> = {};
  const provinceDistribution: Record<string, number> = {};
  const islandDistribution = { Jawa: 0, 'Luar Jawa': 0 };

  for (const p of unique) {
    totalProfiles += 1;
    if (p.ageRange === 'Di bawah 18') {
      minorProfilesExcluded += 1;
      continue;
    }
    if (p.ageRange) {
      withAge += 1;
      ageDistribution[p.ageRange] = (ageDistribution[p.ageRange] ?? 0) + 1;
    }
    if (p.province) {
      withProvince += 1;
      provinceDistribution[p.province] = (provinceDistribution[p.province] ?? 0) + 1;
      const island = p.islandGroup ?? getIslandGroupFromProvince(p.province);
      if (island) {
        islandDistribution[island] += 1;
      }
    }
    if (p.profession) withProfession += 1;
    if (p.gender) withGender += 1;
  }

  const denom = Math.max(1, totalProfiles - minorProfilesExcluded);
  return {
    totalProfiles,
    eligibleAdultProfiles: totalProfiles - minorProfilesExcluded,
    minorProfilesExcluded,
    completenessPct: {
      age: Math.round((withAge / denom) * 100),
      province: Math.round((withProvince / denom) * 100),
      profession: Math.round((withProfession / denom) * 100),
      gender: Math.round((withGender / denom) * 100),
    },
    ageDistribution,
    provinceDistribution,
    islandDistribution,
  };
}

/**
 * Bagian 5: "Unduh data saya" — export user's own profile & consent log.
 */
export function exportReaderPersonalData(params: {
  anonymousId?: string | null;
  userId?: string | null;
}): Record<string, unknown> {
  const profile = findReaderProfile(params.anonymousId, params.userId);
  return {
    exportedAt: new Date().toISOString(),
    app: 'Kurioz',
    profile: profile
      ? {
          points: profile.points,
          streak: profile.streak,
          ageRange: profile.ageRange ?? null,
          province: profile.province ?? null,
          islandGroup: profile.islandGroup ?? null,
          profession: profile.profession ?? null,
          gender: profile.gender ?? null,
          kenalanConsentAccepted: Boolean(profile.kenalanConsentAccepted),
          kenalanConsentVersion: profile.kenalanConsentVersion ?? null,
          kenalanConsentAt: profile.kenalanConsentAt ?? null,
          consentLog: profile.consentLog ?? [],
          savedCardIds: profile.savedIds ?? [],
          updatedAt: profile.updatedAt,
        }
      : null,
  };
}

const ONBOARDING_TOPIC_TO_EDITORIAL: Record<string, EditorialCategory> = {
  teknologi: 'Teknologi',
  otomotif: 'Teknologi',
  keuangan: 'Ekonomi & Keuangan',
  politik: 'Politik & Kebijakan',
  hukum: 'Hukum & Kriminal',
  karir: 'Kerja & Karier',
  pendidikan: 'Pendidikan',
  kesehatan: 'Kesehatan',
  hiburan: 'Hiburan',
  dunia: 'Internasional',
  'gaya-hidup': 'Gaya Hidup',
  kuliner: 'Gaya Hidup',
  sains: 'Sains & Lingkungan',
  olahraga: 'Olahraga',
  nasional: 'Nasional',
};

/**
 * D3: Bobot kategori = proporsi minat user aktif 7 hari terakhir; jika user aktif < 100, bagi rata.
 */
export function getActiveReaderInterestWeights7d(): {
  activeUsers7d: number;
  isEqualFallback: boolean;
  weights: Record<EditorialCategory, number>;
} {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const seenProfiles = new Set<ServerReaderProfile>();
  for (const p of Object.values(store.userProfiles)) seenProfiles.add(p);
  for (const p of Object.values(store.anonymousProfiles)) seenProfiles.add(p);

  const activeProfiles: ServerReaderProfile[] = [];
  for (const p of seenProfiles) {
    const ts = Date.parse(p.updatedAt || '');
    if (Number.isFinite(ts) && ts >= sevenDaysAgo) {
      activeProfiles.push(p);
    }
  }

  const activeUsers7d = activeProfiles.length;
  const equalWeight = 1 / EDITORIAL_CATEGORIES.length;
  const weights = {} as Record<EditorialCategory, number>;

  if (activeUsers7d < 100) {
    for (const cat of EDITORIAL_CATEGORIES) {
      weights[cat] = Number(equalWeight.toFixed(4));
    }
    return { activeUsers7d, isEqualFallback: true, weights };
  }

  const counts: Record<EditorialCategory, number> = {} as Record<EditorialCategory, number>;
  for (const cat of EDITORIAL_CATEGORIES) counts[cat] = 1; // Laplace smoothing

  let totalHits = EDITORIAL_CATEGORIES.length;
  for (const p of activeProfiles) {
    const topics = Array.isArray(p.selectedTopicIds) ? p.selectedTopicIds : [];
    for (const tid of topics) {
      const mapped = ONBOARDING_TOPIC_TO_EDITORIAL[tid.toLowerCase()];
      if (mapped) {
        counts[mapped] += 1;
        totalHits += 1;
      }
    }
  }

  for (const cat of EDITORIAL_CATEGORIES) {
    weights[cat] = Number((counts[cat] / totalHits).toFixed(4));
  }
  return { activeUsers7d, isEqualFallback: false, weights };
}

/**
 * Sync strictly NON-MONETARY client preferences (savedIds, readIds, selectedTopicIds, dismiss counts).
 * SECURITY: NEVER accepts client-supplied `points`, `lifetimePoints`, `streakShields`,
 * `ownedBadges`, `ownedAccessories`, `ownedThemes`, or `panelKuriozOptIn`!
 */
export function syncReaderActivitySnapshot(params: {
  anonymousId: string;
  userId?: string | null;
  snapshot: Partial<{
    points: number;
    dailyPointsDate: string | null;
    dailyPointsEarned: number;
    pointsHistory: PointsHistoryEntry[];
    streak: ServerReaderStreak;
    streakShields: number;
    ownedBadges: string[];
    equippedBadgeId: string | null;
    ownedAccessories: string[];
    equippedAccessoryId: string | null;
    equippedThemeId: string | null;
    savedIds: string[];
    readIds: string[];
    completedReadIds: string[];
    rewardedReadArticleIds: string[];
    ageRange: AgeRangeOption | null;
    ageAnsweredAt: number | null;
    profession: ProfessionOption | null;
    professionAnsweredAt: number | null;
    professionBonusClaimed: boolean;
    professionDismissCount: number;
    professionLastDismissedAt: number | null;
    selectedTopicIds: string[];
    consentLog: ConsentLogEntry[];
    kenalanBonusClaimed: boolean;
    kenalanDismissCount: number;
    kenalanLastDismissedAt: number | null;
  }>;
}): ServerReaderProfile {
  const profile = getOrCreateReaderProfile(params.anonymousId, params.userId);
  const s = params.snapshot;

  // Equip ONLY items already owned on server
  if (s.equippedBadgeId !== undefined) {
    const reqBadge = typeof s.equippedBadgeId === 'string' ? s.equippedBadgeId.slice(0, 60) : null;
    if (reqBadge === null || profile.ownedBadges.includes(reqBadge)) {
      profile.equippedBadgeId = reqBadge;
    }
  }
  if (s.equippedAccessoryId !== undefined) {
    const reqAcc =
      typeof s.equippedAccessoryId === 'string' ? s.equippedAccessoryId.slice(0, 60) : null;
    if (reqAcc === null || profile.ownedAccessories.includes(reqAcc)) {
      profile.equippedAccessoryId = reqAcc;
    }
  }
  if (s.equippedThemeId !== undefined) {
    const reqTheme = typeof s.equippedThemeId === 'string' ? s.equippedThemeId.slice(0, 60) : null;
    if (reqTheme === null || (profile.ownedThemes || []).includes(reqTheme)) {
      profile.equippedThemeId = reqTheme;
    }
  }
  if (Array.isArray(s.savedIds)) {
    profile.savedIds = Array.from(new Set(s.savedIds.filter((x) => typeof x === 'string'))).slice(0, 200);
  }
  if (Array.isArray(s.readIds)) {
    profile.readIds = Array.from(new Set([...profile.readIds, ...s.readIds])).slice(0, 400);
  }
  if (Array.isArray(s.completedReadIds)) {
    profile.completedReadIds = Array.from(
      new Set([...profile.completedReadIds, ...s.completedReadIds])
    ).slice(0, 400);
  }
  if (s.ageRange !== undefined) {
    profile.ageRange = sanitizeAgeRange(s.ageRange);
  }
  if (typeof s.ageAnsweredAt === 'number' && s.ageAnsweredAt > 0) {
    profile.ageAnsweredAt = profile.ageAnsweredAt ?? s.ageAnsweredAt;
  }
  if (s.profession !== undefined) {
    profile.profession = sanitizeProfession(s.profession);
  }
  if (typeof s.professionAnsweredAt === 'number' && s.professionAnsweredAt > 0) {
    profile.professionAnsweredAt = profile.professionAnsweredAt ?? s.professionAnsweredAt;
  }
  if (typeof s.professionDismissCount === 'number' && s.professionDismissCount >= 0) {
    profile.professionDismissCount = Math.max(
      profile.professionDismissCount ?? 0,
      Math.min(10, s.professionDismissCount)
    );
  }
  if (typeof s.professionLastDismissedAt === 'number' && s.professionLastDismissedAt > 0) {
    profile.professionLastDismissedAt = Math.max(
      profile.professionLastDismissedAt ?? 0,
      s.professionLastDismissedAt
    );
  }
  if (Array.isArray(s.selectedTopicIds)) {
    profile.selectedTopicIds = Array.from(
      new Set(s.selectedTopicIds.filter((x) => typeof x === 'string').map((x) => x.slice(0, 40)))
    ).slice(0, 20);
  }
  if (Array.isArray(s.consentLog) && s.consentLog.length > 0) {
    profile.consentLog = s.consentLog.slice(0, 20);
  }
  if (typeof s.kenalanDismissCount === 'number' && s.kenalanDismissCount >= 0) {
    profile.kenalanDismissCount = Math.max(profile.kenalanDismissCount, Math.min(10, s.kenalanDismissCount));
  }
  if (typeof s.kenalanLastDismissedAt === 'number' && s.kenalanLastDismissedAt > 0) {
    profile.kenalanLastDismissedAt = Math.max(
      profile.kenalanLastDismissedAt ?? 0,
      s.kenalanLastDismissedAt
    );
  }

  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return profile;
}

/**
 * C4 + Anti-Abuse: Credit +5 points to the sharer when a unique other visitor opens their shared ref link.
 * - Resolves owner strictly via public `shareCode` (NEVER raw anonymousId!).
 * - Identifies unique visitors strictly via server-issued signed visitor cookie + server IP/UA hash
 *   (NEVER trusts client-supplied visitorAnonymousId!).
 * - Max 3x per day per sharer, subject to the 50/day cap.
 */
export function recordPollShareLinkOpen(params: {
  shareCode: string;
  serverVisitorCookieId: string;
  visitorIpHash?: string | null;
  visitorIpUaHash: string;
  verifiedVisitorAnonymousId?: string | null;
  visitorUserId?: string | null;
  pollId: string;
}): { credited: boolean; pointsAwarded: number; blockedReason?: string } {
  const shareCode = sanitizeShareCode(params.shareCode);
  const pollId = String(params.pollId || '').trim().slice(0, 80);
  const cookieId = String(params.serverVisitorCookieId || '').trim().slice(0, 80);
  const ipUaHash = String(params.visitorIpUaHash || '').trim().slice(0, 80);

  if (!shareCode || !pollId || !cookieId || !ipUaHash) {
    return { credited: false, pointsAwarded: 0, blockedReason: 'invalid_params' };
  }

  const resolved = findReaderByShareCode(shareCode);
  if (!resolved) {
    return { credited: false, pointsAwarded: 0, blockedReason: 'invalid_share_code' };
  }

  const sharerProfile = resolved.profile;
  const sharerActorKey = getActorKeyForProfile(sharerProfile, resolved.ownerAnonymousId ?? undefined);

  // Block same device or linked account (when visitor also carries verified session/device)
  const isSameDeviceOrAccount =
    Boolean(
      params.verifiedVisitorAnonymousId &&
        sharerProfile.anonymousIds.includes(params.verifiedVisitorAnonymousId)
    ) ||
    Boolean(
      params.visitorUserId && sharerProfile.userId && params.visitorUserId === sharerProfile.userId
    );
  if (isSameDeviceOrAccount) {
    recordAbuseBlockSync({
      type: 'same_device_share_open',
      actorKey: sharerActorKey,
      relatedActorKey: params.visitorUserId
        ? `uid:${params.visitorUserId}`
        : `vid:${cookieId}`,
      detail: `Link share dibuka dari perangkat/akun yang sama (poll: ${pollId})`,
    });
    return { credited: false, pointsAwarded: 0, blockedReason: 'same_device' };
  }

  // Block same IP hash as sharer
  if (params.visitorIpHash && sharerProfile.lastIpHash && params.visitorIpHash === sharerProfile.lastIpHash) {
    recordAbuseBlockSync({
      type: 'same_ip_share_open',
      actorKey: sharerActorKey,
      relatedActorKey: params.visitorUserId
        ? `uid:${params.visitorUserId}`
        : `vid:${cookieId}`,
      detail: `Link share dibuka dari IP yang sama dengan pengirim (poll: ${pollId})`,
    });
    return { credited: false, pointsAwarded: 0, blockedReason: 'same_ip' };
  }

  const today = getServerDateKey();
  const ledgerKey = sharerProfile.userId
    ? `uid:${sharerProfile.userId}`
    : resolved.ownerAnonymousId || shareCode;
  let ledger = store.shareOpenLedger[ledgerKey];
  if (!ledger || ledger.dateKey !== today) {
    ledger = { dateKey: today, count: 0, claimedKeys: [] };
    store.shareOpenLedger[ledgerKey] = ledger;
  }

  const cookieClaimKey = `${pollId}:vid:${cookieId}`;
  const ipUaClaimKey = `${pollId}:ipua:${ipUaHash}`;
  const ipClaimKey = params.visitorIpHash ? `${pollId}:ip:${params.visitorIpHash}` : null;
  if (
    ledger.claimedKeys.includes(cookieClaimKey) ||
    ledger.claimedKeys.includes(ipUaClaimKey) ||
    (ipClaimKey && ledger.claimedKeys.includes(ipClaimKey))
  ) {
    return { credited: false, pointsAwarded: 0, blockedReason: 'duplicate_visitor' };
  }
  if (ledger.count >= MAX_POLL_SHARE_OPEN_PER_DAY) {
    return { credited: false, pointsAwarded: 0, blockedReason: 'daily_share_cap' };
  }

  const res = addServerPoints(sharerProfile, {
    amount: POINTS_POLL_SHARE_OPEN,
    reason: 'Link hasil poll dibuka perangkat lain',
    kind: 'poll_share_open',
    bypassDailyCap: false,
    meta: { pollId },
  });

  if (res.granted <= 0) {
    return { credited: false, pointsAwarded: 0, blockedReason: 'daily_points_cap' };
  }

  ledger.count += 1;
  ledger.claimedKeys = [
    ...ledger.claimedKeys,
    cookieClaimKey,
    ipUaClaimKey,
    ...(ipClaimKey ? [ipClaimKey] : []),
  ].slice(-120);
  schedulePersist();
  return { credited: true, pointsAwarded: res.granted };
}

/**
 * C5: Merge all anonymous_id data into authenticated Firebase user_id.
 * - Combines points, streak, saved, read, Kenalan answer, owned items.
 * - If the same poll_id was voted from 2 different devices/anonymous_ids, KEEPS ONLY THE EARLIEST VOTE!
 * - Awards +50 points once-only on first signup (exempt from 50/day cap).
 */
export function mergeAnonymousIntoAuthenticatedUser(params: {
  anonymousId: string;
  userId: string;
  clientSnapshot?: Parameters<typeof syncReaderActivitySnapshot>[0]['snapshot'];
}): {
  profile: ServerReaderProfile;
  signupBonusAwarded: number;
  leveledUpTo: MembershipLevelId | null;
  deduplicatedVotesCount: number;
  votedPolls: Record<string, string>;
  votedPollMeta: Record<
    string,
    { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }
  >;
} {
  const { anonymousId, userId, clientSnapshot } = params;
  const anonProfile = anonymousId ? store.anonymousProfiles[anonymousId] : undefined;
  let userProfile = store.userProfiles[userId];

  if (!userProfile) {
    userProfile = createEmptyProfile(undefined, userId);
    store.userProfiles[userId] = userProfile;
  }

  // Merge anonymous profile fields if distinct object
  if (anonProfile && anonProfile !== userProfile) {
    const anonPointsNotYetMerged = !userProfile.anonymousIds.includes(anonymousId);
    if (anonPointsNotYetMerged) {
      const prevUserLifetime = Math.max(userProfile.lifetimePoints || 0, userProfile.points);
      const anonLifetime = Math.max(anonProfile.lifetimePoints || 0, anonProfile.points);
      userProfile.points += anonProfile.points;
      userProfile.lifetimePoints = prevUserLifetime + anonLifetime;
      userProfile.streakShields += anonProfile.streakShields;
    }
    userProfile.anonymousIds = Array.from(
      new Set([...userProfile.anonymousIds, ...anonProfile.anonymousIds, anonymousId])
    ).slice(-20);

    // Merge history
    const histMap = new Map<string, PointsHistoryEntry>();
    for (const h of [...userProfile.pointsHistory, ...anonProfile.pointsHistory]) {
      histMap.set(h.id, h);
    }
    userProfile.pointsHistory = Array.from(histMap.values())
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, 80);

    // Merge streak (keep higher + union active dates)
    const mergedDates = Array.from(
      new Set([...userProfile.streak.activeDates, ...anonProfile.streak.activeDates])
    )
      .sort()
      .slice(-60);
    userProfile.streak = {
      currentStreak: Math.max(userProfile.streak.currentStreak, anonProfile.streak.currentStreak),
      longestStreak: Math.max(userProfile.streak.longestStreak, anonProfile.streak.longestStreak),
      lastActiveDate:
        [userProfile.streak.lastActiveDate, anonProfile.streak.lastActiveDate]
          .filter((d): d is string => Boolean(d))
          .sort()
          .pop() ?? null,
      activeDates: mergedDates,
    };

    userProfile.pollOfDayStreakDates = Array.from(
      new Set([...(userProfile.pollOfDayStreakDates || []), ...(anonProfile.pollOfDayStreakDates || [])])
    )
      .sort()
      .slice(-30);

    userProfile.savedIds = Array.from(new Set([...userProfile.savedIds, ...anonProfile.savedIds])).slice(0, 200);
    userProfile.readIds = Array.from(new Set([...userProfile.readIds, ...anonProfile.readIds])).slice(0, 400);
    userProfile.completedReadIds = Array.from(
      new Set([...userProfile.completedReadIds, ...anonProfile.completedReadIds])
    ).slice(0, 400);
    userProfile.rewardedReadArticleIds = Array.from(
      new Set([...userProfile.rewardedReadArticleIds, ...anonProfile.rewardedReadArticleIds])
    ).slice(0, 400);
    userProfile.ownedBadges = Array.from(
      new Set([...userProfile.ownedBadges, ...anonProfile.ownedBadges])
    ).slice(0, 20);
    userProfile.ownedAccessories = Array.from(
      new Set([...userProfile.ownedAccessories, ...anonProfile.ownedAccessories])
    ).slice(0, 20);
    userProfile.ownedThemes = Array.from(
      new Set([...(userProfile.ownedThemes || []), ...(anonProfile.ownedThemes || [])])
    ).slice(0, 20);
    if (!userProfile.equippedBadgeId && anonProfile.equippedBadgeId) {
      userProfile.equippedBadgeId = anonProfile.equippedBadgeId;
    }
    if (!userProfile.equippedAccessoryId && anonProfile.equippedAccessoryId) {
      userProfile.equippedAccessoryId = anonProfile.equippedAccessoryId;
    }
    if (!userProfile.equippedThemeId && anonProfile.equippedThemeId) {
      userProfile.equippedThemeId = anonProfile.equippedThemeId;
    }
    if (!userProfile.ageRange && anonProfile.ageRange) {
      userProfile.ageRange = anonProfile.ageRange;
      userProfile.ageAnsweredAt = userProfile.ageAnsweredAt ?? anonProfile.ageAnsweredAt ?? Date.now();
    }
    if (!userProfile.province && anonProfile.province) {
      userProfile.province = anonProfile.province;
      userProfile.islandGroup = anonProfile.islandGroup ?? getIslandGroupFromProvince(anonProfile.province);
      userProfile.provinceAnsweredAt =
        userProfile.provinceAnsweredAt ?? anonProfile.provinceAnsweredAt ?? Date.now();
    }
    if (anonProfile.provinceBonusClaimed) {
      userProfile.provinceBonusClaimed = true;
    }
    if (!userProfile.profession && anonProfile.profession) {
      userProfile.profession = anonProfile.profession;
      userProfile.professionAnsweredAt =
        userProfile.professionAnsweredAt ?? anonProfile.professionAnsweredAt ?? Date.now();
    }
    if (anonProfile.professionBonusClaimed) {
      userProfile.professionBonusClaimed = true;
    }
    if (!userProfile.gender && anonProfile.gender) {
      userProfile.gender = anonProfile.gender;
      userProfile.genderAnsweredAt = userProfile.genderAnsweredAt ?? anonProfile.genderAnsweredAt ?? Date.now();
    }
    if (anonProfile.genderBonusClaimed) {
      userProfile.genderBonusClaimed = true;
    }
    if (Array.isArray(anonProfile.selectedTopicIds) && anonProfile.selectedTopicIds.length > 0) {
      userProfile.selectedTopicIds = Array.from(
        new Set([...(userProfile.selectedTopicIds ?? []), ...anonProfile.selectedTopicIds])
      ).slice(0, 20);
    }
    if (anonProfile.consentLog.length > 0) {
      userProfile.consentLog = [...userProfile.consentLog, ...anonProfile.consentLog].slice(0, 20);
    }
    if (anonProfile.kenalanBonusClaimed) {
      userProfile.kenalanBonusClaimed = true;
    }
    if (anonProfile.panelKuriozOptIn && !userProfile.panelKuriozOptIn) {
      userProfile.panelKuriozOptIn = true;
      userProfile.panelKuriozConsentedAt = anonProfile.panelKuriozConsentedAt ?? new Date().toISOString();
    }
    userProfile.kenalanDismissCount = Math.max(
      userProfile.kenalanDismissCount,
      anonProfile.kenalanDismissCount
    );
  } else if (anonymousId && !userProfile.anonymousIds.includes(anonymousId)) {
    userProfile.anonymousIds = [...userProfile.anonymousIds, anonymousId].slice(-20);
  }

  // Merge non-monetary client preferences safely (NEVER trusting client points!)
  if (clientSnapshot) {
    syncReaderActivitySnapshot({
      anonymousId,
      userId,
      snapshot: clientSnapshot,
    });
  }

  // Point anonymous_id to the unified userProfile
  if (anonymousId) {
    store.anonymousProfiles[anonymousId] = userProfile;
  }

  // Link all anonymous_id votes to user_id AND deduplicate per poll keeping ONLY the EARLIEST vote
  const linkedAnons = new Set<string>(userProfile.anonymousIds);
  const earliestByPoll = new Map<string, PollVoteRecord>();
  const duplicateVoteIds = new Set<string>();

  for (const v of store.votes) {
    const belongsToUser = v.user_id === userId || linkedAnons.has(v.anonymous_id);
    if (!belongsToUser) continue;

    v.user_id = userId;
    if (!v.age_range && userProfile.ageRange) {
      v.age_range = userProfile.ageRange;
    }

    if (v.is_suspicious) continue;

    const existing = earliestByPoll.get(v.poll_id);
    if (!existing) {
      earliestByPoll.set(v.poll_id, v);
    } else {
      const existingTime = Date.parse(existing.timestamp) || 0;
      const currentTime = Date.parse(v.timestamp) || 0;
      if (currentTime < existingTime) {
        duplicateVoteIds.add(existing.vote_id);
        earliestByPoll.set(v.poll_id, v);
      } else {
        duplicateVoteIds.add(v.vote_id);
      }
    }
  }

  if (duplicateVoteIds.size > 0) {
    store.votes = store.votes.filter((v) => !duplicateVoteIds.has(v.vote_id));
  }

  // First-time signup bonus: +50 points once-only (outside daily 50-pt cap!)
  let signupBonusAwarded = 0;
  let leveledUpTo: MembershipLevelId | null = null;
  if (!userProfile.signupBonusClaimed) {
    userProfile.signupBonusClaimed = true;
    const res = addServerPoints(userProfile, {
      amount: POINTS_SIGNUP_BONUS,
      reason: 'Bonus daftar pertama kali',
      kind: 'signup',
      bypassDailyCap: true,
    });
    signupBonusAwarded = res.granted;
    leveledUpTo = res.leveledUpTo;
  } else {
    userProfile.updatedAt = new Date().toISOString();
    schedulePersist();
  }

  ensureMonthlyFreeShieldForJuruDebat(userProfile);

  const { votedPolls, votedPollMeta } = getVotesForReader(anonymousId, userId);

  return {
    profile: userProfile,
    signupBonusAwarded,
    leveledUpTo,
    deduplicatedVotesCount: duplicateVoteIds.size,
    votedPolls,
    votedPollMeta,
  };
}

/**
 * C6: "Hapus semua data saya" — permanently removes anonymous_id profile, user_id profile,
 * linked anonymous profiles, share referral logs, and votes belonging to this user/device.
 */
export function deleteAllDataForReader(params: {
  anonymousId?: string | null;
  userId?: string | null;
}): { deletedVotesCount: number } {
  const linkedAnons = new Set<string>();
  if (params.anonymousId) linkedAnons.add(params.anonymousId);

  if (params.userId && store.userProfiles[params.userId]) {
    for (const aid of store.userProfiles[params.userId].anonymousIds) {
      linkedAnons.add(aid);
    }
    delete store.userProfiles[params.userId];
  }

  if (params.anonymousId && store.anonymousProfiles[params.anonymousId]) {
    const anon = store.anonymousProfiles[params.anonymousId];
    if (anon.userId && store.userProfiles[anon.userId]) {
      for (const aid of store.userProfiles[anon.userId].anonymousIds) {
        linkedAnons.add(aid);
      }
      if (!params.userId) {
        // Unlink anonymous_id from user profile if user isn't deleting the full account
        store.userProfiles[anon.userId].anonymousIds = store.userProfiles[
          anon.userId
        ].anonymousIds.filter((id) => id !== params.anonymousId);
      }
    }
  }

  // Remove shareCodes belonging to this deleted reader/device
  for (const [code, owner] of Object.entries(store.shareCodeToOwner)) {
    if (
      (params.userId && owner.userId === params.userId) ||
      (owner.anonymousId && linkedAnons.has(owner.anonymousId))
    ) {
      delete store.shareCodeToOwner[code];
    }
  }

  for (const aid of linkedAnons) {
    delete store.anonymousProfiles[aid];
    delete store.shareOpenLedger[aid];
    delete store.deviceSecrets[aid];
  }
  if (params.userId) {
    delete store.shareOpenLedger[`uid:${params.userId}`];
  }

  const beforeLen = store.votes.length;
  store.votes = store.votes.filter((v) => {
    if (params.userId && v.user_id === params.userId) return false;
    if (linkedAnons.has(v.anonymous_id)) return false;
    return true;
  });
  const deletedVotesCount = beforeLen - store.votes.length;

  schedulePersist();
  return { deletedVotesCount };
}

/**
 * Purges all poll votes and article-linked saved/read references when clearing all news content.
 */
export function clearAllPollVotesAndArticleRefs(): { deletedVotesCount: number } {
  const deletedVotesCount = store.votes.length;
  store.votes = [];
  store.shareOpenLedger = {};

  const clearRefs = (profile: ServerReaderProfile) => {
    profile.savedIds = [];
    profile.readIds = [];
    profile.completedReadIds = [];
    profile.rewardedReadArticleIds = [];
    profile.updatedAt = new Date().toISOString();
  };

  for (const p of Object.values(store.anonymousProfiles)) clearRefs(p);
  for (const p of Object.values(store.userProfiles)) clearRefs(p);

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.warn('[ReaderStore] Immediate persist during purge failed:', err);
  }

  return { deletedVotesCount };
}

function escapeCsvCell(value: string | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * C7: Export votes as CSV strictly matching C2 structure with ZERO email or name PII.
 * Columns: vote_id,anonymous_id,user_id,poll_id,choice,age_range,timestamp,is_suspicious
 */
export function exportVotesToCsv(params: {
  fromDate?: string | null;
  toDate?: string | null;
}): { csv: string; rowCount: number } {
  const fromMs =
    params.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(params.fromDate)
      ? Date.parse(`${params.fromDate}T00:00:00.000Z`)
      : null;
  const toMs =
    params.toDate && /^\d{4}-\d{2}-\d{2}$/.test(params.toDate)
      ? Date.parse(`${params.toDate}T23:59:59.999Z`)
      : null;

  const filtered = store.votes.filter((v) => {
    const ts = Date.parse(v.timestamp);
    if (!Number.isFinite(ts)) return true;
    if (fromMs !== null && ts < fromMs) return false;
    if (toMs !== null && ts > toMs) return false;
    return true;
  });

  const header = [
    'vote_id',
    'anonymous_id',
    'user_id',
    'poll_id',
    'choice',
    'age_range',
    'timestamp',
    'is_suspicious',
  ].join(',');

  const rows = filtered.map((v) =>
    [
      escapeCsvCell(v.vote_id),
      escapeCsvCell(v.anonymous_id),
      escapeCsvCell(v.user_id ?? ''),
      escapeCsvCell(v.poll_id),
      escapeCsvCell(v.choice),
      escapeCsvCell(v.age_range ?? ''),
      escapeCsvCell(v.timestamp),
      escapeCsvCell(v.is_suspicious ? 'true' : 'false'),
    ].join(',')
  );

  return {
    csv: [header, ...rows].join('\r\n'),
    rowCount: rows.length,
  };
}

// ============================================================
// PERSONALISASI MINAT, RIWAYAT PENCARIAN & REWARD USULAN TAYANG
// ============================================================

export type InterestSignalKind =
  | 'vote'
  | 'slide_complete'
  | 'save'
  | 'share'
  | 'fast_skip'
  | 'more_like_this'
  | 'less_of_this';

const INTEREST_SIGNAL_WEIGHTS: Record<InterestSignalKind, number> = {
  vote: 3,
  slide_complete: 2,
  save: 2.5,
  share: 3,
  fast_skip: -0.8,
  more_like_this: 5,
  less_of_this: -6,
};

export function updateReaderInterestSignal(params: {
  anonymousId?: string | null;
  userId?: string | null;
  category: string;
  signal: InterestSignalKind;
  cardId?: string | null;
}): { interestScores: Record<string, number>; score: number } {
  const cleanCat = String(params.category || '').trim();
  const aid = sanitizeAnonymousId(params.anonymousId || '');
  if (!cleanCat || (!aid && !params.userId)) {
    return { interestScores: {}, score: 0 };
  }
  const profile = getOrCreateReaderProfile(aid, params.userId || null);
  const scores: Record<string, number> = { ...(profile.interestScores || {}) };
  const removed = new Set(profile.removedLearnedCategories || []);

  // Re-engaging positively overrides a prior manual removal of that learned topic
  const delta = INTEREST_SIGNAL_WEIGHTS[params.signal] ?? 0;
  if (delta > 0 && removed.has(cleanCat)) {
    removed.delete(cleanCat);
    profile.removedLearnedCategories = Array.from(removed);
  }

  const next = Math.max(-18, Math.min(60, Math.round(((scores[cleanCat] || 0) + delta) * 10) / 10));
  scores[cleanCat] = next;
  profile.interestScores = scores;
  profile.updatedAt = new Date().toISOString();
  schedulePersist();

  if (params.signal === 'more_like_this' || params.signal === 'less_of_this') {
    const actorKey = getActorKeyForProfile(profile, aid);
    void recordDebateAnalyticsEvent({
      event: params.signal,
      actorKey,
      cardId: params.cardId || null,
      action: cleanCat,
      meta: { category: cleanCat, scoreAfter: next },
    }).catch(() => {});
  }

  return { interestScores: scores, score: next };
}

export function updateReaderSelectedTopics(params: {
  anonymousId?: string | null;
  userId?: string | null;
  topics: string[];
  dismissOnboarding?: boolean;
}): { selectedTopics: string[]; dismissedOnboarding: boolean } {
  const aid = sanitizeAnonymousId(params.anonymousId || '');
  if (!aid && !params.userId) {
    return { selectedTopics: [], dismissedOnboarding: false };
  }
  const profile = getOrCreateReaderProfile(aid, params.userId || null);
  const cleanTopics = Array.from(
    new Set(
      (Array.isArray(params.topics) ? params.topics : [])
        .map((t) => String(t || '').trim())
        .filter((t) => t.length >= 2 && t.length <= 60)
    )
  ).slice(0, 12);

  profile.selectedTopicIds = cleanTopics;
  if (params.dismissOnboarding !== undefined) {
    profile.dismissedInterestOnboarding = Boolean(params.dismissOnboarding);
  } else if (cleanTopics.length > 0) {
    profile.dismissedInterestOnboarding = true;
  }
  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return {
    selectedTopics: profile.selectedTopicIds,
    dismissedOnboarding: Boolean(profile.dismissedInterestOnboarding),
  };
}

export function removeReaderLearnedInterest(params: {
  anonymousId?: string | null;
  userId?: string | null;
  category: string;
}): { learnedCategories: Array<{ category: string; score: number }> } {
  const aid = sanitizeAnonymousId(params.anonymousId || '');
  if (!aid && !params.userId) {
    return { learnedCategories: [] };
  }
  const profile = getOrCreateReaderProfile(aid, params.userId || null);
  const scores: Record<string, number> = { ...(profile.interestScores || {}) };

  if (params.category === '__ALL__') {
    profile.interestScores = {};
    profile.removedLearnedCategories = [];
  } else {
    const cleanCat = String(params.category || '').trim();
    delete scores[cleanCat];
    profile.interestScores = scores;
    const removed = new Set(profile.removedLearnedCategories || []);
    if (cleanCat) removed.add(cleanCat);
    profile.removedLearnedCategories = Array.from(removed).slice(-30);
  }
  profile.updatedAt = new Date().toISOString();
  schedulePersist();

  return {
    learnedCategories: getReaderInterestProfile({
      anonymousId: aid,
      userId: params.userId || null,
    }).learnedCategories,
  };
}

export function recordReaderSearchQuery(params: {
  anonymousId?: string | null;
  userId?: string | null;
  query: string;
}): string[] {
  const clean = String(params.query || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const aid = sanitizeAnonymousId(params.anonymousId || '');
  if (!clean || clean.length < 2 || (!aid && !params.userId)) return [];
  const profile = getOrCreateReaderProfile(aid, params.userId || null);
  const prev = Array.isArray(profile.recentSearches) ? profile.recentSearches : [];
  const next = [
    clean,
    ...prev.filter((q) => q.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, 5);
  profile.recentSearches = next;
  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return next;
}

export function getReaderInterestProfile(params: {
  anonymousId?: string | null;
  userId?: string | null;
}): {
  selectedTopics: string[];
  learnedCategories: Array<{ category: string; score: number }>;
  interestScores: Record<string, number>;
  dismissedOnboarding: boolean;
  recentSearches: string[];
} {
  const profile = findReaderProfile(params.anonymousId || null, params.userId || null);
  if (!profile) {
    return {
      selectedTopics: [],
      learnedCategories: [],
      interestScores: {},
      dismissedOnboarding: false,
      recentSearches: [],
    };
  }
  const scores = profile.interestScores || {};
  const removed = new Set(profile.removedLearnedCategories || []);
  const learnedCategories = Object.entries(scores)
    .filter(([cat, score]) => !removed.has(cat) && Number(score) > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([category, score]) => ({
      category,
      score: Math.round(Number(score) * 10) / 10,
    }));

  return {
    selectedTopics: Array.isArray(profile.selectedTopicIds) ? profile.selectedTopicIds : [],
    learnedCategories,
    interestScores: scores,
    dismissedOnboarding: Boolean(profile.dismissedInterestOnboarding),
    recentSearches: Array.isArray(profile.recentSearches) ? profile.recentSearches : [],
  };
}

/**
 * Awards +50 points (bypassing the 50/day cap) when a user's poll suggestion is published,
 * and unlocks the "Pengusul" badge on their first published suggestion.
 */
export function grantPublishedSuggestionReward(params: {
  userId?: string | null;
  anonymousId?: string | null;
  suggestionId: string;
  title: string;
}): { awardedPoints: number; badgeUnlocked: boolean } {
  const aid = sanitizeAnonymousId(params.anonymousId || '');
  if (!params.userId && !aid) {
    return { awardedPoints: 0, badgeUnlocked: false };
  }
  const profile = getOrCreateReaderProfile(aid, params.userId || null);
  const rewardedIds = Array.isArray(profile.rewardedPublishedSuggestionIds)
    ? profile.rewardedPublishedSuggestionIds
    : [];
  if (rewardedIds.includes(params.suggestionId)) {
    return { awardedPoints: 0, badgeUnlocked: false };
  }

  profile.rewardedPublishedSuggestionIds = [...rewardedIds, params.suggestionId].slice(-100);

  const res = addServerPoints(profile, {
    amount: POINTS_SUGGESTION_PUBLISHED,
    reason: `Usulan pollingmu tayang: "${params.title.slice(0, 48)}"`,
    kind: 'suggestion_published',
    bypassDailyCap: true,
    meta: { suggestionId: params.suggestionId },
  });

  let badgeUnlocked = false;
  if (!profile.ownedBadges.includes(PENGUSUL_BADGE_ID)) {
    profile.ownedBadges = [...profile.ownedBadges, PENGUSUL_BADGE_ID];
    if (!profile.equippedBadgeId) {
      profile.equippedBadgeId = PENGUSUL_BADGE_ID;
    }
    badgeUnlocked = true;
  }

  profile.updatedAt = new Date().toISOString();
  schedulePersist();
  return { awardedPoints: res.granted, badgeUnlocked };
}

