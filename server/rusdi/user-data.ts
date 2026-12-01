import { addMonths, differenceInCalendarDays, format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { getAdminDb, hasAdminSdkCredentials } from '../admin/auth.ts';
import firebaseConfig from '../../firebase-applet-config.json';
import { AGE_EQUIPMENT_DATA, QUESTIONS_DATA } from '../../src/data/questions.ts';
import type { AgeCategory, ChildProfile, GrowthRecord, QuestionnaireResult, UserRole } from '../../src/types.ts';
import type { ActionId } from './types.ts';

export const SCREENING_INTERVAL_MONTHS = 3;
export const SCREENING_PLAN_MONTHS = 12;
export const KPSP_AGES = [3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 42, 48, 54, 60, 66, 72] as const;

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
const DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)';

export interface RawUserScreeningData {
  user: {
    uid: string;
    name?: string;
    role?: UserRole;
    assignedNakesId?: string | null;
  };
  profiles: ChildProfile[];
  results: QuestionnaireResult[];
}

export interface UserRequestContext {
  uid: string;
  bearerToken?: string;
  activeProfileId?: string;
  now?: Date;
  loadUserData?: (uid: string, bearerToken?: string) => Promise<RawUserScreeningData>;
}

export type KpspStatusKey = 'sesuai' | 'meragukan' | 'penyimpangan';

export interface ScreeningCategoryScore {
  category: string;
  score: number;
  max: number;
}

export interface UnmetScreeningItem {
  id: string;
  category: string;
  question: string;
}

export interface ScreeningRecordSummary {
  id: string;
  profileId: string;
  ageCategory: AgeCategory;
  ageCategoryLabel: string;
  totalScore: number;
  status: KpspStatusKey;
  statusLabel: string;
  createdAt: string;
  dateLabel: string;
  categoryScores: ScreeningCategoryScore[];
  unmetItems: UnmetScreeningItem[];
  aiAnalysisExcerpt?: string;
}

export interface ScreeningScheduleSummary {
  kind: 'now' | 'overdue' | 'upcoming';
  nextDateIso: string;
  nextDateLabel: string;
  daysUntil: number;
  statusLabel: string;
  upcomingDates: { dateIso: string; dateLabel: string; kind: 'now' | 'overdue' | 'upcoming' }[];
}

export interface ChildScreeningSummary {
  id: string;
  name: string;
  gender: 'Laki-laki' | 'Perempuan';
  birthDate?: string;
  ageInMonths: number;
  heightCm: number;
  weightKg: number;
  headCircumferenceCm?: number;
  latestGrowth?: GrowthRecord;
  growthRecordCount: number;
  recommendedKpspAges: number[];
  recommendedEquipment: { ageMonths: number; equipment: string }[];
  screeningCount: number;
  latestScreening: ScreeningRecordSummary | null;
  screenings: ScreeningRecordSummary[];
  schedule: ScreeningScheduleSummary;
  followUpGuidance: string;
}

export interface UserScreeningContext {
  uid: string;
  userName?: string;
  role: UserRole;
  hasAssignedNakes: boolean;
  generatedAtIso: string;
  generatedDateLabel: string;
  activeProfileId: string | null;
  children: ChildScreeningSummary[];
}

export function formatIndonesianDate(date: Date): string {
  return format(date, 'dd MMMM yyyy', { locale: idLocale });
}

export function formatShortIndonesianDate(date: Date): string {
  return format(date, 'dd MMM yyyy', { locale: idLocale });
}

export function formatAgeCategoryLabel(ageCategory: string): string {
  const match = String(ageCategory || '').match(/\d+/);
  return match ? `${match[0]} Bulan` : String(ageCategory || '').replace(/_/g, ' ').trim();
}

export function classifyKpspScore(totalScore: number): { status: KpspStatusKey; label: string } {
  if (totalScore >= 9) return { status: 'sesuai', label: 'Perkembangan Sesuai Usia' };
  if (totalScore >= 7) return { status: 'meragukan', label: 'Perkembangan Meragukan' };
  return { status: 'penyimpangan', label: 'Kemungkinan Penyimpangan' };
}

export function getRecommendedKpspAges(ageInMonths: number): number[] {
  const age = Number.isFinite(ageInMonths) ? Math.max(0, Math.round(ageInMonths)) : 3;
  if (age <= KPSP_AGES[0]) return [KPSP_AGES[0]];
  if (age >= KPSP_AGES[KPSP_AGES.length - 1]) return [KPSP_AGES[KPSP_AGES.length - 1]];
  if ((KPSP_AGES as readonly number[]).includes(age)) return [age];
  let lower: number = KPSP_AGES[0];
  let upper: number = KPSP_AGES[KPSP_AGES.length - 1];
  for (const candidate of KPSP_AGES) {
    if (candidate < age) lower = candidate;
    if (candidate > age) {
      upper = candidate;
      break;
    }
  }
  return lower === upper ? [lower] : [lower, upper];
}

export function computeScreeningSchedule(
  screeningsNewestFirst: { createdAt: string }[],
  todayInput: Date = new Date(),
): ScreeningScheduleSummary {
  const today = new Date(todayInput.getTime());
  const steps = SCREENING_PLAN_MONTHS / SCREENING_INTERVAL_MONTHS;
  const planned: { kind: 'now' | 'overdue' | 'upcoming'; date: Date }[] = [];

  const lastCreatedAt = screeningsNewestFirst[0]?.createdAt;
  const last = lastCreatedAt ? new Date(lastCreatedAt) : null;
  const validLast = last && !Number.isNaN(last.getTime()) ? last : null;

  if (!validLast) {
    planned.push({ kind: 'now', date: today });
    for (let k = 1; k <= steps - 1; k++) {
      planned.push({ kind: 'upcoming', date: addMonths(today, k * SCREENING_INTERVAL_MONTHS) });
    }
  } else {
    const dates: Date[] = [];
    for (let k = 1; k <= steps; k++) {
      dates.push(addMonths(validLast, k * SCREENING_INTERVAL_MONTHS));
    }
    while (dates.filter((d) => d > today).length < steps) {
      dates.push(addMonths(dates[dates.length - 1], SCREENING_INTERVAL_MONTHS));
    }
    const past = dates.filter((d) => d <= today);
    if (past.length) {
      planned.push({ kind: 'overdue', date: past[past.length - 1] });
    }
    dates
      .filter((d) => d > today)
      .slice(0, steps)
      .forEach((date) => planned.push({ kind: 'upcoming', date }));
  }

  const first = planned[0] ?? { kind: 'now' as const, date: today };
  const daysUntil = differenceInCalendarDays(first.date, today);
  const statusLabel =
    first.kind === 'now'
      ? 'Saatnya skrining pertama'
      : first.kind === 'overdue'
        ? `Terlambat ${Math.abs(daysUntil)} hari`
        : daysUntil === 0
          ? 'Skrining berikutnya hari ini'
          : `Skrining berikutnya ${daysUntil} hari lagi`;

  return {
    kind: first.kind,
    nextDateIso: first.date.toISOString(),
    nextDateLabel: formatIndonesianDate(first.date),
    daysUntil,
    statusLabel,
    upcomingDates: planned.map((item) => ({
      dateIso: item.date.toISOString(),
      dateLabel: formatIndonesianDate(item.date),
      kind: item.kind,
    })),
  };
}

function parseTimestampToIso(value: unknown): string {
  if (!value) return new Date(0).toISOString();
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date(0).toISOString() : parsed.toISOString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date(0).toISOString() : value.toISOString();
  }
  if (typeof value === 'object' && value !== null) {
    const rec = value as { toDate?: () => Date; _seconds?: number; seconds?: number };
    if (typeof rec.toDate === 'function') {
      try {
        return rec.toDate().toISOString();
      } catch {
        return new Date(0).toISOString();
      }
    }
    const seconds = typeof rec.seconds === 'number' ? rec.seconds : rec._seconds;
    if (typeof seconds === 'number') {
      return new Date(seconds * 1000).toISOString();
    }
  }
  return new Date(0).toISOString();
}

function summarizeScreeningRecord(raw: QuestionnaireResult): ScreeningRecordSummary {
  const ageCategory = raw.ageCategory as AgeCategory;
  const questions = QUESTIONS_DATA[ageCategory] ?? [];
  const answers = raw.answers && typeof raw.answers === 'object' ? raw.answers : {};
  const categoryMap = new Map<string, { score: number; max: number }>();
  const unmetItems: UnmetScreeningItem[] = [];

  for (const q of questions) {
    const val = Number(answers[q.id] ?? 0) > 0 ? 1 : 0;
    const entry = categoryMap.get(q.kategori) ?? { score: 0, max: 0 };
    entry.max += 1;
    entry.score += val;
    categoryMap.set(q.kategori, entry);
    if (val === 0) {
      unmetItems.push({ id: q.id, category: q.kategori, question: q.pertanyaan });
    }
  }

  const totalScore = Number.isFinite(raw.totalScore)
    ? raw.totalScore
    : Object.values(answers).reduce((acc, v) => acc + (Number(v) > 0 ? 1 : 0), 0);
  const { status, label } = classifyKpspScore(totalScore);
  const createdIso = parseTimestampToIso(raw.createdAt);
  const createdDate = new Date(createdIso);
  const cleanExcerpt =
    typeof raw.aiAnalysis === 'string' && raw.aiAnalysis.trim()
      ? raw.aiAnalysis
          .replace(/[#*_`>-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 320)
      : undefined;

  return {
    id: raw.id || '',
    profileId: raw.profileId,
    ageCategory,
    ageCategoryLabel: formatAgeCategoryLabel(ageCategory),
    totalScore,
    status,
    statusLabel: label,
    createdAt: createdIso,
    dateLabel: Number.isNaN(createdDate.getTime()) ? '-' : formatIndonesianDate(createdDate),
    categoryScores: [...categoryMap.entries()].map(([category, stats]) => ({
      category,
      score: stats.score,
      max: stats.max,
    })),
    unmetItems,
    aiAnalysisExcerpt: cleanExcerpt,
  };
}

function buildFollowUpGuidance(latest: ScreeningRecordSummary | null, schedule: ScreeningScheduleSummary): string {
  if (!latest) {
    return 'Anak belum pernah menjalani skrining KPSP. Orang tua dapat langsung memulai skrining pertama sesuai kelompok usia anak.';
  }
  if (latest.status === 'penyimpangan') {
    return (
      `Skor terakhir ${latest.totalScore}/10 masuk kategori Kemungkinan Penyimpangan. ` +
      'Sesuai panduan Kemenkes RI di KINDO, jangan menunggu jadwal rutin 3 bulan: segera konsultasikan hasil ini ke Dokter Spesialis Anak, Tenaga Kesehatan (Konsultasi Nakes), atau Puskesmas terdekat dalam 3-7 hari kerja untuk pemeriksaan SDIDTK lebih lanjut.'
    );
  }
  if (latest.status === 'meragukan') {
    return (
      `Skor terakhir ${latest.totalScore}/10 masuk kategori Perkembangan Meragukan. ` +
      'Lakukan stimulasi intensif di rumah selama 2 minggu terutama pada aspek yang masih dijawab Tidak, lalu ulangi skrining KPSP pada usia yang sama dalam 2-4 minggu. Jika hasil tetap Meragukan, konsultasikan ke Puskesmas atau Tenaga Kesehatan.'
    );
  }
  if (schedule.kind === 'overdue') {
    return `Skor terakhir ${latest.totalScore}/10 (Sesuai Usia), namun jadwal skrining rutin 3 bulan sudah terlewat sejak ${schedule.nextDateLabel}. Disarankan segera melakukan skrining ulang sekarang.`;
  }
  return `Skor terakhir ${latest.totalScore}/10 (Sesuai Usia). Lanjutkan stimulasi harian sesuai usia dan jadwalkan skrining rutin berikutnya pada ${schedule.nextDateLabel}.`;
}

export function buildUserScreeningContext(
  raw: RawUserScreeningData,
  options: { activeProfileId?: string; now?: Date } = {},
): UserScreeningContext {
  const now = options.now ?? new Date();
  const validRole: UserRole =
    raw.user.role === 'admin' || raw.user.role === 'nakes' ? raw.user.role : 'orang_tua';

  // Strictly enforce ownership: only include profiles and results belonging to raw.user.uid
  const ownedProfiles = raw.profiles.filter((p) => !p.userId || p.userId === raw.user.uid);
  const ownedProfileIds = new Set(ownedProfiles.map((p) => p.id).filter(Boolean));
  const ownedResults = raw.results.filter(
    (r) => (!r.userId || r.userId === raw.user.uid) && ownedProfileIds.has(r.profileId),
  );

  const resultsByProfile = new Map<string, ScreeningRecordSummary[]>();
  for (const res of ownedResults) {
    const summary = summarizeScreeningRecord(res);
    const list = resultsByProfile.get(res.profileId) ?? [];
    list.push(summary);
    resultsByProfile.set(res.profileId, list);
  }

  for (const list of resultsByProfile.values()) {
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const children: ChildScreeningSummary[] = ownedProfiles.map((profile) => {
    const id = profile.id || '';
    const screenings = resultsByProfile.get(id) ?? [];
    const latestScreening = screenings[0] ?? null;
    const schedule = computeScreeningSchedule(screenings, now);
    const recommendedKpspAges = getRecommendedKpspAges(profile.ageInMonths);
    const recommendedEquipment = recommendedKpspAges
      .map((ageMonths) => ({
        ageMonths,
        equipment: AGE_EQUIPMENT_DATA[`${ageMonths}_bulan` as keyof typeof AGE_EQUIPMENT_DATA] || '',
      }))
      .filter((item) => Boolean(item.equipment));

    const growthHistory = Array.isArray(profile.growthHistory)
      ? [...profile.growthHistory].sort((a, b) => a.month - b.month)
      : [];
    const latestGrowth = growthHistory.at(-1);

    return {
      id,
      name: profile.name,
      gender: profile.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      birthDate: profile.birthDate,
      ageInMonths: Number(profile.ageInMonths ?? 0),
      heightCm: Number(profile.heightCm ?? 0),
      weightKg: Number(profile.weightKg ?? 0),
      headCircumferenceCm:
        profile.headCircumferenceCm != null ? Number(profile.headCircumferenceCm) : undefined,
      latestGrowth,
      growthRecordCount: growthHistory.length,
      recommendedKpspAges,
      recommendedEquipment,
      screeningCount: screenings.length,
      latestScreening,
      screenings: screenings.slice(0, 12),
      schedule,
      followUpGuidance: buildFollowUpGuidance(latestScreening, schedule),
    };
  });

  const validatedActiveProfileId =
    options.activeProfileId && children.some((c) => c.id === options.activeProfileId)
      ? options.activeProfileId
      : children.length === 1
        ? children[0].id
        : null;

  return {
    uid: raw.user.uid,
    userName: raw.user.name,
    role: validRole,
    hasAssignedNakes: Boolean(raw.user.assignedNakesId),
    generatedAtIso: now.toISOString(),
    generatedDateLabel: formatIndonesianDate(now),
    activeProfileId: validatedActiveProfileId,
    children,
  };
}

// ── Firestore REST Value Decoder (fallback when Admin SDK credentials are unavailable) ──

type FirestoreRestValue = {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
};

export function decodeFirestoreValue(value: FirestoreRestValue | undefined): unknown {
  if (!value || typeof value !== 'object') return undefined;
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return Boolean(value.booleanValue);
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('timestampValue' in value) return value.timestampValue;
  if ('stringValue' in value) return value.stringValue;
  if ('arrayValue' in value) {
    return (value.arrayValue?.values ?? []).map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in value) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value.mapValue?.fields ?? {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function decodeFirestoreDoc(doc: {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}): Record<string, unknown> {
  const id = doc.name ? doc.name.split('/').pop() || '' : '';
  const result: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    result[k] = decodeFirestoreValue(v);
  }
  return result;
}

async function fetchUserScreeningViaFirestoreRest(
  uid: string,
  bearerToken: string,
): Promise<RawUserScreeningData> {
  const dbSegment = encodeURIComponent(DATABASE_ID);
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${dbSegment}/documents`;
  const headers = {
    Authorization: `Bearer ${bearerToken}`,
    'Content-Type': 'application/json',
  };

  const runCollectionQuery = async (collectionId: string) => {
    const res = await fetch(`${baseUrl}:runQuery`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'userId' },
              op: 'EQUAL',
              value: { stringValue: uid },
            },
          },
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Firestore REST query failed (${collectionId}: ${res.status})`);
    }
    const rows = (await res.json()) as {
      document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
    }[];
    return rows.filter((row) => row.document).map((row) => decodeFirestoreDoc(row.document!));
  };

  const [userRes, profileRows, resultRows] = await Promise.all([
    fetch(`${baseUrl}/users/${encodeURIComponent(uid)}`, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(6000),
    }).catch(() => null),
    runCollectionQuery('childProfiles'),
    runCollectionQuery('questionnaireResults'),
  ]);

  let userFields: Record<string, unknown> = {};
  if (userRes && userRes.ok) {
    const userJson = (await userRes.json()) as {
      name?: string;
      fields?: Record<string, FirestoreRestValue>;
    };
    userFields = decodeFirestoreDoc(userJson);
  }

  return {
    user: {
      uid,
      name: typeof userFields.name === 'string' ? userFields.name : undefined,
      role: (userFields.role as UserRole | undefined) ?? 'orang_tua',
      assignedNakesId:
        typeof userFields.assignedNakesId === 'string' ? userFields.assignedNakesId : null,
    },
    profiles: profileRows as unknown as ChildProfile[],
    results: resultRows as unknown as QuestionnaireResult[],
  };
}

async function fetchUserScreeningViaAdminSdk(uid: string): Promise<RawUserScreeningData> {
  const db = getAdminDb();
  const [userSnap, profilesSnap, resultsSnap] = await Promise.all([
    db.collection('users').doc(uid).get(),
    db.collection('childProfiles').where('userId', '==', uid).get(),
    db.collection('questionnaireResults').where('userId', '==', uid).get(),
  ]);

  const userData = userSnap.exists ? userSnap.data() : undefined;
  const profiles = profilesSnap.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  })) as ChildProfile[];
  const results = resultsSnap.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      ...data,
      createdAt: parseTimestampToIso(data.createdAt),
    } as QuestionnaireResult;
  });

  return {
    user: {
      uid,
      name: typeof userData?.name === 'string' ? userData.name : undefined,
      role: (userData?.role as UserRole | undefined) ?? 'orang_tua',
      assignedNakesId:
        typeof userData?.assignedNakesId === 'string' ? userData.assignedNakesId : null,
    },
    profiles,
    results,
  };
}

export async function loadUserScreeningContext(
  ctx: UserRequestContext,
): Promise<UserScreeningContext> {
  let raw: RawUserScreeningData;
  if (ctx.loadUserData) {
    raw = await ctx.loadUserData(ctx.uid, ctx.bearerToken);
  } else if (hasAdminSdkCredentials()) {
    try {
      raw = await fetchUserScreeningViaAdminSdk(ctx.uid);
    } catch (adminErr) {
      if (ctx.bearerToken) {
        raw = await fetchUserScreeningViaFirestoreRest(ctx.uid, ctx.bearerToken);
      } else {
        throw adminErr;
      }
    }
  } else if (ctx.bearerToken) {
    raw = await fetchUserScreeningViaFirestoreRest(ctx.uid, ctx.bearerToken);
  } else {
    throw new Error('User data backend unavailable');
  }

  return buildUserScreeningContext(raw, {
    activeProfileId: ctx.activeProfileId,
    now: ctx.now,
  });
}

// ── Child Matching & Deterministic Answering ──────────────────────────────────

function normalizeSimple(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function selectTargetChildren(
  context: UserScreeningContext,
  query: string,
  childNameHint?: string,
): { children: ChildScreeningSummary[]; matchedByName: boolean } {
  if (!context.children.length) return { children: [], matchedByName: false };

  const normQuery = normalizeSimple(query);
  const normHint = childNameHint ? normalizeSimple(childNameHint) : '';

  if (/\b(semua anak|daftar anak|anak anak|berapa anak|siapa saja anak)\b/.test(normQuery)) {
    return { children: context.children, matchedByName: false };
  }

  // Match by explicit childNameHint or child's name mentioned in query
  const searchSpace = normHint || normQuery;
  const byName = context.children.filter((child) => {
    const full = normalizeSimple(child.name);
    if (!full) return false;
    if (searchSpace.includes(full) || (normHint && full.includes(normHint))) return true;
    const tokens = full.split(' ').filter((t) => t.length >= 3);
    return tokens.some((token) => new RegExp(`\\b${token}\\b`).test(searchSpace));
  });
  if (byName.length > 0) {
    return { children: byName, matchedByName: true };
  }

  // Otherwise use the currently active child profile if one is selected
  if (context.activeProfileId) {
    const active = context.children.find((c) => c.id === context.activeProfileId);
    if (active) return { children: [active], matchedByName: false };
  }

  // Fallback: all children (if 1 child, returns [child])
  return { children: context.children, matchedByName: false };
}

export type PersonalScreeningTopic =
  | 'schedule'
  | 'latest_result'
  | 'history'
  | 'growth'
  | 'equipment'
  | 'children_list'
  | 'overview';

export function detectPersonalTopic(query: string, explicitTopic?: string): PersonalScreeningTopic {
  if (
    explicitTopic &&
    ['schedule', 'latest_result', 'history', 'growth', 'equipment', 'children_list', 'overview'].includes(
      explicitTopic,
    )
  ) {
    return explicitTopic as PersonalScreeningTopic;
  }
  const q = normalizeSimple(query);
  if (/\b(jadwal|kapan|berikutnya|selanjutnya|timeline|telat|terlambat|rutin|ulang)\b/.test(q)) {
    return 'schedule';
  }
  if (/\b(alat|peraga|peralatan|persiapan|siapkan)\b/.test(q)) {
    return 'equipment';
  }
  if (/\b(daftar anak|siapa saja|berapa anak|anak anak|profil anak saya)\b/.test(q)) {
    return 'children_list';
  }
  if (/\b(riwayat|sebelumnya|semua hasil|histori|history|berapa kali)\b/.test(q)) {
    return 'history';
  }
  if (
    /\b(berat|tinggi|lingkar kepala|bb|tb|usia|umur|antropometri|pertumbuhan)\b/.test(q) &&
    !/\b(skor|kpsp|skrining|screening|aspek|hasil)\b/.test(q)
  ) {
    return 'growth';
  }
  if (
    /\b(skor|nilai|status|hasil|aspek|domain|tidak|kurang|belum bisa|perlu stimulasi|rekomendasi|tindak lanjut|penyimpangan|meragukan|sesuai|perkembangan)\b/.test(
      q,
    )
  ) {
    return 'latest_result';
  }
  return 'overview';
}

export function buildActionsForChildren(
  context: UserScreeningContext,
  selected: ChildScreeningSummary[],
  topic: PersonalScreeningTopic,
): { id: ActionId; label: string }[] {
  const labels: Record<ActionId, string> = {
    open_screening: 'Buka skrining',
    open_education: 'Buka edukasi',
    open_consultation: 'Konsultasi nakes',
    open_puskesmas: 'Cari puskesmas',
    open_onboarding: 'Tambah anak',
    open_dashboard: 'Buka dashboard',
  };
  const actions: ActionId[] = [];
  const push = (id: ActionId) => {
    if (!actions.includes(id) && actions.length < 2) actions.push(id);
  };

  if (context.children.length === 0) {
    if (context.role === 'orang_tua') {
      push('open_onboarding');
    } else {
      push('open_dashboard');
    }
    return actions.map((id) => ({ id, label: labels[id] }));
  }

  const hasPenyimpangan = selected.some((c) => c.latestScreening?.status === 'penyimpangan');
  const hasDue = selected.some(
    (c) => c.schedule.kind === 'now' || c.schedule.kind === 'overdue',
  );

  if (hasPenyimpangan) {
    push('open_consultation');
    push('open_puskesmas');
  } else if (topic === 'schedule' || topic === 'equipment' || hasDue) {
    push('open_screening');
    push('open_dashboard');
  } else if (topic === 'latest_result') {
    push('open_dashboard');
    push('open_education');
  } else {
    push('open_dashboard');
  }

  return actions.map((id) => ({ id, label: labels[id] }));
}

function formatChildScheduleText(child: ChildScreeningSummary): string {
  const latest = child.latestScreening;
  const recAges = child.recommendedKpspAges.map((a) => `${a} bulan`).join(' atau ');

  if (!latest) {
    return (
      `Untuk ${child.name} (${child.ageInMonths} bulan), belum ada riwayat skrining KPSP yang tersimpan.\n` +
      `- Status jadwal: ${child.schedule.statusLabel} (bisa langsung dilakukan hari ini, ${child.schedule.nextDateLabel}).\n` +
      `- Kelompok usia KPSP yang sesuai: ${recAges}.`
    );
  }

  const upcomingList = child.schedule.upcomingDates
    .slice(0, 4)
    .map((d) => `${d.dateLabel}${d.kind === 'overdue' ? ' (Terlambat)' : ''}`)
    .join(', ');

  let text =
    `Jadwal skrining KPSP untuk ${child.name} (${child.ageInMonths} bulan):\n` +
    `- Skrining terakhir: ${latest.dateLabel} (KPSP ${latest.ageCategoryLabel}, skor ${latest.totalScore}/10 — ${latest.statusLabel}).\n` +
    `- Jadwal skrining rutin berikutnya: ${child.schedule.nextDateLabel} (${child.schedule.statusLabel}).\n` +
    `- Rencana jadwal 12 bulan ke depan: ${upcomingList}.`;

  if (latest.status === 'penyimpangan') {
    text +=
      '\n- Catatan penting: Karena skor terakhir masuk kategori Kemungkinan Penyimpangan, jangan menunggu jadwal rutin 3 bulan. Segera konsultasikan dengan Dokter Spesialis Anak, Konsultasi Nakes, atau Puskesmas terdekat (dalam 3–7 hari kerja).';
  } else if (latest.status === 'meragukan') {
    text +=
      '\n- Catatan penting: Karena skor terakhir masuk kategori Meragukan, lakukan stimulasi intensif selama 2 minggu di rumah lalu ulangi skrining KPSP dalam 2–4 minggu.';
  }

  return text;
}

function formatChildLatestResultText(child: ChildScreeningSummary): string {
  const latest = child.latestScreening;
  if (!latest) {
    const recAges = child.recommendedKpspAges.map((a) => `${a} bulan`).join(' atau ');
    return (
      `${child.name} (${child.ageInMonths} bulan) belum memiliki riwayat skrining KPSP.\n` +
      `Kamu bisa langsung memulai skrining pertama menggunakan formulir usia ${recAges}.`
    );
  }

  const aspectLine = latest.categoryScores
    .map((c) => `${c.category}: ${c.score}/${c.max}`)
    .join('; ');

  let text =
    `Hasil skrining KPSP terakhir untuk ${child.name} (${child.ageInMonths} bulan):\n` +
    `- Tanggal & Formulir: ${latest.dateLabel} (KPSP ${latest.ageCategoryLabel})\n` +
    `- Skor & Status: ${latest.totalScore}/10 — ${latest.statusLabel}`;

  if (aspectLine) {
    text += `\n- Capaian per aspek: ${aspectLine}`;
  }

  if (latest.unmetItems.length > 0) {
    const topUnmet = latest.unmetItems
      .slice(0, 4)
      .map((item) => `  • [${item.category}] ${item.question}`)
      .join('\n');
    const extra =
      latest.unmetItems.length > 4
        ? `\n  • (+${latest.unmetItems.length - 4} butir lainnya, dapat dilihat lengkap di Detail Riwayat Skrining)`
        : '';
    text += `\n- Butir yang dijawab "Tidak" (${latest.unmetItems.length} butir):\n${topUnmet}${extra}`;
  } else {
    text += '\n- Seluruh 10 butir pertanyaan dijawab "Ya".';
  }

  text += `\n- Tindak lanjut: ${child.followUpGuidance}`;
  return text;
}

function formatChildHistoryText(child: ChildScreeningSummary): string {
  if (!child.screenings.length) {
    return `${child.name} (${child.ageInMonths} bulan) belum memiliki riwayat skrining KPSP yang tersimpan.`;
  }

  const rows = child.screenings
    .slice(0, 6)
    .map(
      (s, idx) =>
        `${idx + 1}. ${s.dateLabel} — KPSP ${s.ageCategoryLabel}: skor ${s.totalScore}/10 (${s.statusLabel})`,
    )
    .join('\n');

  return (
    `Riwayat skrining KPSP ${child.name} (${child.screeningCount} catatan tersimpan, terbaru di atas):\n` +
    `${rows}\n` +
    `Jadwal skrining rutin berikutnya: ${child.schedule.nextDateLabel} (${child.schedule.statusLabel}).`
  );
}

function formatChildGrowthText(child: ChildScreeningSummary): string {
  const parts = [
    `Profil & pengukuran terakhir ${child.name}:`,
    `- Jenis kelamin: ${child.gender}`,
    `- Usia saat ini: ${child.ageInMonths} bulan${child.birthDate ? ` (tanggal lahir: ${child.birthDate})` : ''}`,
    `- Berat badan: ${child.weightKg} kg`,
    `- Tinggi/panjang badan: ${child.heightCm} cm`,
  ];
  if (child.headCircumferenceCm != null) {
    parts.push(`- Lingkar kepala: ${child.headCircumferenceCm} cm`);
  }
  if (child.latestScreening) {
    parts.push(
      `- Skrining terakhir: ${child.latestScreening.dateLabel} dengan skor ${child.latestScreening.totalScore}/10 (${child.latestScreening.statusLabel})`,
    );
  }
  return parts.join('\n');
}

function formatChildEquipmentText(child: ChildScreeningSummary): string {
  const equipLines = child.recommendedEquipment
    .map((item) => `- Formulir KPSP ${item.ageMonths} bulan: ${item.equipment}`)
    .join('\n');
  return (
    `Persiapan alat peraga skrining untuk ${child.name} (usia ${child.ageInMonths} bulan):\n` +
    `${equipLines || '- Mengikuti formulir KPSP sesuai usia anak.'}\n` +
    `Jadwal skrining berikutnya: ${child.schedule.nextDateLabel} (${child.schedule.statusLabel}).`
  );
}

function formatChildOverviewText(child: ChildScreeningSummary): string {
  const latest = child.latestScreening;
  const lines = [
    `Ringkasan data ${child.name} (${child.gender}, ${child.ageInMonths} bulan):`,
    `- Pengukuran terakhir: berat ${child.weightKg} kg, tinggi ${child.heightCm} cm${child.headCircumferenceCm != null ? `, lingkar kepala ${child.headCircumferenceCm} cm` : ''}.`,
  ];
  if (latest) {
    lines.push(
      `- Skrining KPSP terakhir (${latest.dateLabel}, KPSP ${latest.ageCategoryLabel}): skor ${latest.totalScore}/10 (${latest.statusLabel}). Total riwayat: ${child.screeningCount} skrining.`,
    );
  } else {
    lines.push('- Skrining KPSP: belum pernah melakukan skrining.');
  }
  lines.push(
    `- Jadwal skrining rutin berikutnya: ${child.schedule.nextDateLabel} (${child.schedule.statusLabel}).`,
  );
  lines.push(`- Saran tindak lanjut: ${child.followUpGuidance}`);
  return lines.join('\n');
}

export function buildDeterministicUserScreeningAnswer(
  context: UserScreeningContext,
  query: string,
  options: { childName?: string; topic?: string } = {},
): {
  answer: string;
  topic: PersonalScreeningTopic;
  selectedChildren: ChildScreeningSummary[];
  actions: { id: ActionId; label: string }[];
} {
  const topic = detectPersonalTopic(query, options.topic);

  if (context.children.length === 0) {
    if (context.role === 'nakes' || context.role === 'admin') {
      return {
        answer:
          `Akunmu terdaftar sebagai ${context.role === 'nakes' ? 'Tenaga Kesehatan' : 'Administrator'} dan tidak memiliki profil anak pribadi. ` +
          'Untuk memantau data skrining pasien dampingan atau laporan sistem, silakan buka Dashboard sesuai peranmu.',
        topic,
        selectedChildren: [],
        actions: buildActionsForChildren(context, [], topic),
      };
    }
    return {
      answer:
        'Belum ada profil anak yang terdaftar di akunmu. Tambahkan profil anak terlebih dahulu melalui menu Tambah Anak agar kamu bisa memantau pertumbuhan dan melakukan skrining KPSP.',
      topic,
      selectedChildren: [],
      actions: buildActionsForChildren(context, [], topic),
    };
  }

  const { children: selected } = selectTargetChildren(context, query, options.childName);
  const actions = buildActionsForChildren(context, selected, topic);

  if (topic === 'children_list') {
    const list = context.children
      .map((child, idx) => {
        const latest = child.latestScreening;
        const screeningInfo = latest
          ? `skrining terakhir ${latest.dateLabel} (skor ${latest.totalScore}/10, ${latest.statusLabel})`
          : 'belum pernah skrining';
        return `${idx + 1}. ${child.name} (${child.gender}, ${child.ageInMonths} bulan) — ${screeningInfo}`;
      })
      .join('\n');
    return {
      answer: `Profil anak yang terdaftar di akunmu (${context.children.length} anak):\n${list}`,
      topic,
      selectedChildren: context.children,
      actions,
    };
  }

  const sections = selected.map((child) => {
    switch (topic) {
      case 'schedule':
        return formatChildScheduleText(child);
      case 'latest_result':
        return formatChildLatestResultText(child);
      case 'history':
        return formatChildHistoryText(child);
      case 'growth':
        return formatChildGrowthText(child);
      case 'equipment':
        return formatChildEquipmentText(child);
      default:
        return formatChildOverviewText(child);
    }
  });

  let answer = sections.join('\n\n');
  if (context.children.length > selected.length) {
    const others = context.children
      .filter((c) => !selected.some((s) => s.id === c.id))
      .map((c) => c.name)
      .join(', ');
    answer += `\n\n(Data di atas untuk profil aktif. Kamu juga memiliki profil anak lain: ${others} — sebutkan namanya jika ingin melihat datanya.)`;
  }

  return { answer, topic, selectedChildren: selected, actions };
}

export function serializeUserScreeningForModel(
  context: UserScreeningContext,
  selectedChildren: ChildScreeningSummary[],
) {
  return {
    today: context.generatedDateLabel,
    userRole: context.role,
    userName: context.userName ?? null,
    hasAssignedNakes: context.hasAssignedNakes,
    totalChildren: context.children.length,
    otherChildNames: context.children
      .filter((c) => !selectedChildren.some((s) => s.id === c.id))
      .map((c) => c.name),
    children: selectedChildren.map((c) => ({
      name: c.name,
      gender: c.gender,
      birthDate: c.birthDate ?? null,
      ageInMonths: c.ageInMonths,
      weightKg: c.weightKg,
      heightCm: c.heightCm,
      headCircumferenceCm: c.headCircumferenceCm ?? null,
      recommendedKpspAges: c.recommendedKpspAges,
      recommendedEquipment: c.recommendedEquipment,
      screeningCount: c.screeningCount,
      schedule: {
        kind: c.schedule.kind,
        nextDate: c.schedule.nextDateLabel,
        daysUntil: c.schedule.daysUntil,
        statusLabel: c.schedule.statusLabel,
        upcomingDates: c.schedule.upcomingDates.map((d) => ({
          date: d.dateLabel,
          kind: d.kind,
        })),
      },
      latestScreening: c.latestScreening
        ? {
            date: c.latestScreening.dateLabel,
            ageCategory: c.latestScreening.ageCategoryLabel,
            totalScore: c.latestScreening.totalScore,
            status: c.latestScreening.status,
            statusLabel: c.latestScreening.statusLabel,
            categoryScores: c.latestScreening.categoryScores,
            unmetItems: c.latestScreening.unmetItems.map((i) => ({
              category: i.category,
              question: i.question,
            })),
          }
        : null,
      recentHistory: c.screenings.slice(0, 6).map((s) => ({
        date: s.dateLabel,
        ageCategory: s.ageCategoryLabel,
        totalScore: s.totalScore,
        statusLabel: s.statusLabel,
      })),
      followUpGuidance: c.followUpGuidance,
    })),
  };
}

export function formatUserScreeningSource(context: UserScreeningContext): {
  id: string;
  title: string;
  content: string;
} {
  if (!context.children.length) {
    return {
      id: 'USER_SCREENING',
      title: 'Data profil & riwayat skrining akun Anda',
      content: 'Belum ada profil anak atau riwayat skrining KPSP yang tersimpan pada akun Anda.',
    };
  }
  const content = context.children.map((child) => formatChildOverviewText(child)).join('\n\n');
  return {
    id: 'USER_SCREENING',
    title: 'Data profil & riwayat skrining akun Anda',
    content,
  };
}
