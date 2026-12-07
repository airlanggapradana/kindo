import type { AgeCategory } from '../types';

const DRAFT_PREFIX = 'kindo_kpsp_draft_v1';
const MAX_DRAFT_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface ScreeningDraft {
  uid: string;
  profileId: string;
  ageCategory: AgeCategory;
  answers: Record<string, number>;
  currentIndex: number;
  isPrepared: boolean;
  updatedAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

export function buildDraftKey(uid: string, profileId: string, ageCategory: AgeCategory): string {
  return `${DRAFT_PREFIX}:${uid}:${profileId}:${ageCategory}`;
}

function isValidDraft(raw: unknown, uid: string, profileId: string, ageCategory: AgeCategory, nowMs: number): raw is ScreeningDraft {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  if (
    candidate.uid !== uid ||
    candidate.profileId !== profileId ||
    candidate.ageCategory !== ageCategory ||
    typeof candidate.updatedAt !== 'number' ||
    !Number.isFinite(candidate.updatedAt) ||
    nowMs - candidate.updatedAt > MAX_DRAFT_AGE_MS
  ) {
    return false;
  }
  if (!candidate.answers || typeof candidate.answers !== 'object' || Array.isArray(candidate.answers)) {
    return false;
  }
  for (const [k, v] of Object.entries(candidate.answers as Record<string, unknown>)) {
    if (!k || (v !== 0 && v !== 1)) return false;
  }
  if (typeof candidate.currentIndex !== 'number' || !Number.isInteger(candidate.currentIndex) || candidate.currentIndex < 0 || candidate.currentIndex > 9) {
    return false;
  }
  return typeof candidate.isPrepared === 'boolean';
}

export function saveScreeningDraft(
  draft: Omit<ScreeningDraft, 'updatedAt'>,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs = Date.now(),
): void {
  if (!storage) return;
  const key = buildDraftKey(draft.uid, draft.profileId, draft.ageCategory);
  try {
    const payload: ScreeningDraft = {
      ...draft,
      currentIndex: Math.max(0, Math.min(9, Math.trunc(draft.currentIndex))),
      updatedAt: nowMs,
    };
    storage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadScreeningDraft(
  uid: string,
  profileId: string,
  ageCategory: AgeCategory,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs = Date.now(),
): ScreeningDraft | null {
  if (!storage) return null;
  const key = buildDraftKey(uid, profileId, ageCategory);
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidDraft(parsed, uid, profileId, ageCategory, nowMs)) {
      storage.removeItem(key);
      return null;
    }
    if (Object.keys(parsed.answers).length === 0) return null;
    return parsed;
  } catch {
    storage.removeItem(key);
    return null;
  }
}

export function clearScreeningDraft(
  uid: string,
  profileId: string,
  ageCategory: AgeCategory,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(buildDraftKey(uid, profileId, ageCategory));
  } catch {
    // Ignore storage errors
  }
}

export function findLatestChildDraft(
  uid: string,
  profileId: string,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs = Date.now(),
): ScreeningDraft | null {
  if (!storage) return null;
  const prefix = `${DRAFT_PREFIX}:${uid}:${profileId}:`;
  let latest: ScreeningDraft | null = null;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const ageCategory = key.slice(prefix.length) as AgeCategory;
      const draft = loadScreeningDraft(uid, profileId, ageCategory, storage, nowMs);
      if (draft && (!latest || draft.updatedAt > latest.updatedAt)) {
        latest = draft;
      }
    }
  } catch {
    return null;
  }
  return latest;
}
