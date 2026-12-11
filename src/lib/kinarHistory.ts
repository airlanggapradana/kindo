import type { RusdiAction } from '../components/RusdiDock';

export interface KinarStoredMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  viaVoice?: boolean;
  sources?: { id: string; title: string }[];
  actions?: { id: RusdiAction; label: string }[];
  requestId?: string;
  feedback?: string;
}

export type KinarTopic = 'schedule' | 'growth' | 'immunization' | 'voice' | 'general';

export interface KinarChatSession {
  id: string;
  title: string;
  topic: KinarTopic;
  createdAt: number;
  updatedAt: number;
  messages: KinarStoredMessage[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const HISTORY_PREFIX = 'kindo_kinar_history_v1';
const MAX_SESSIONS = 40;
const MAX_MESSAGES_PER_SESSION = 80;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

export function buildKinarHistoryKey(uid: string): string {
  return `${HISTORY_PREFIX}:${uid}`;
}

export function deriveSessionTitle(
  messages: Pick<KinarStoredMessage, 'role' | 'content'>[],
  fallbackTitle = 'Percakapan Baru',
): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.content.trim().length > 0);
  if (!firstUser) return fallbackTitle;
  const normalized = firstUser.content.replace(/\s+/g, ' ').trim();
  if (normalized.length <= 44) return normalized;
  return `${normalized.slice(0, 41).trimEnd()}…`;
}

export function inferSessionTopic(
  messages: Pick<KinarStoredMessage, 'role' | 'content' | 'viaVoice'>[],
): KinarTopic {
  const combined = messages
    .map((m) => m.content)
    .join(' ')
    .toLowerCase();

  if (/(imunisasi|vaksin|vit\s*a|vitamin\s*a|campak|polio|bcg|dpt)/i.test(combined)) {
    return 'immunization';
  }
  if (/(jadwal|kapan|skrining|kpsp|kuesioner|kuisioner|ulang)/i.test(combined)) {
    return 'schedule';
  }
  if (/(tumbuh|kembang|motorik|tinggi|berat|bicara|stimulasi|kms|who|bulan|hasil)/i.test(combined)) {
    return 'growth';
  }
  if (messages.some((m) => m.viaVoice)) {
    return 'voice';
  }
  return 'general';
}

function isValidMessage(raw: unknown): raw is KinarStoredMessage {
  if (!raw || typeof raw !== 'object') return false;
  const m = raw as Record<string, unknown>;
  return (
    typeof m.id === 'string' &&
    (m.role === 'user' || m.role === 'assistant') &&
    typeof m.content === 'string' &&
    typeof m.timestamp === 'string'
  );
}

function isValidSession(raw: unknown): raw is KinarChatSession {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Record<string, unknown>;
  if (
    typeof s.id !== 'string' ||
    !s.id ||
    typeof s.title !== 'string' ||
    typeof s.createdAt !== 'number' ||
    !Number.isFinite(s.createdAt) ||
    typeof s.updatedAt !== 'number' ||
    !Number.isFinite(s.updatedAt) ||
    !Array.isArray(s.messages)
  ) {
    return false;
  }
  return s.messages.length > 0 && s.messages.every(isValidMessage);
}

export function loadKinarHistory(
  uid: string,
  storage: StorageLike | null = getDefaultStorage(),
): KinarChatSession[] {
  if (!uid || !storage) return [];
  try {
    const raw = storage.getItem(buildKinarHistoryKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidSession)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SESSIONS);
  } catch {
    return [];
  }
}

export function saveKinarHistory(
  uid: string,
  sessions: KinarChatSession[],
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!uid || !storage) return;
  try {
    const trimmed = sessions
      .filter((s) => s.messages.length > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SESSIONS)
      .map((s) => ({
        ...s,
        messages: s.messages.slice(-MAX_MESSAGES_PER_SESSION),
      }));
    storage.setItem(buildKinarHistoryKey(uid), JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function upsertKinarSession(
  sessions: KinarChatSession[],
  sessionId: string,
  messages: KinarStoredMessage[],
  nowMs = Date.now(),
  fallbackTitle = 'Percakapan Baru',
): KinarChatSession[] {
  if (!messages.length) return sessions;
  const existing = sessions.find((s) => s.id === sessionId);
  const nextSession: KinarChatSession = {
    id: sessionId,
    title: deriveSessionTitle(messages, fallbackTitle),
    topic: inferSessionTopic(messages),
    createdAt: existing?.createdAt ?? nowMs,
    updatedAt: nowMs,
    messages: messages.slice(-MAX_MESSAGES_PER_SESSION),
  };
  const others = sessions.filter((s) => s.id !== sessionId);
  return [nextSession, ...others].slice(0, MAX_SESSIONS);
}

export function deleteKinarSession(
  sessions: KinarChatSession[],
  sessionId: string,
): KinarChatSession[] {
  return sessions.filter((s) => s.id !== sessionId);
}

export function filterKinarSessions(
  sessions: KinarChatSession[],
  query: string,
): KinarChatSession[] {
  const q = query.trim().toLowerCase();
  if (!q) return sessions;
  return sessions.filter(
    (session) =>
      session.title.toLowerCase().includes(q) ||
      session.messages.some((m) => m.content.toLowerCase().includes(q)),
  );
}

export function isSameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function groupKinarSessions(
  sessions: KinarChatSession[],
  nowMs = Date.now(),
): { today: KinarChatSession[]; earlier: KinarChatSession[] } {
  const today: KinarChatSession[] = [];
  const earlier: KinarChatSession[] = [];
  for (const session of sessions) {
    if (isSameLocalDay(session.updatedAt, nowMs)) {
      today.push(session);
    } else {
      earlier.push(session);
    }
  }
  return { today, earlier };
}

export function formatSessionMetaTime(
  updatedAt: number,
  lang: 'id' | 'en',
  nowMs = Date.now(),
): string {
  const date = new Date(updatedAt);
  if (isSameLocalDay(updatedAt, nowMs)) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return lang === 'en' ? `${h}:${m}` : `${h}:${m} WIB`;
  }
  const yesterday = new Date(nowMs);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameLocalDay(updatedAt, yesterday.getTime())) {
    return lang === 'en' ? 'Yesterday' : 'Kemarin';
  }
  return date.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'short',
  });
}
