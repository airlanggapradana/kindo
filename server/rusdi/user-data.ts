import { addMonths, differenceInCalendarDays, format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { getAdminDb, hasAdminSdkCredentials } from '../admin/auth.ts';
import firebaseConfig from '../../firebase-applet-config.json';
import { AGE_EQUIPMENT_DATA, QUESTIONS_DATA } from '../../src/data/questions.ts';
import {
  IMMUNIZATION_SCHEDULE,
  evaluateImmunizationStatus,
  summarizeImmunizationProgress,
} from '../../src/data/immunizationSchedule.ts';
import { computeChildAgeInMonths } from '../../src/lib/childAge.ts';
import {
  assessChildAnthropometry,
  isEstimatedGrowthRecord,
  type FullAnthropometryAssessment,
} from '../../src/lib/whoGrowth.ts';
import type {
  AgeCategory,
  ChildProfile,
  ChildTask,
  ClinicalSoapNote,
  ConsultationAppointment,
  GrowthRecord,
  ImmunizationRecord,
  QuestionnaireResult,
  UserRole,
} from '../../src/types.ts';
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

export interface RawNakesPatientsData {
  nakes: {
    uid: string;
    name?: string;
    role?: UserRole;
    isVerified?: boolean;
    sip?: string;
    facility?: string;
    regency?: string;
  };
  parents: {
    uid: string;
    name?: string;
    email?: string;
    province?: string;
    regency?: string;
    district?: string;
    village?: string;
    approvedNakesId?: string | null;
    isOnline?: boolean;
    lastActive?: string;
  }[];
  profiles: ChildProfile[];
  results: QuestionnaireResult[];
  immunizations?: ImmunizationRecord[];
  soapNotes?: ClinicalSoapNote[];
  tasks?: ChildTask[];
  appointments?: ConsultationAppointment[];
}

export interface UserProfileMeta {
  uid: string;
  name?: string;
  role: UserRole;
  isVerified: boolean;
}

export interface UserRequestContext {
  uid: string;
  bearerToken?: string;
  activeProfileId?: string;
  now?: Date;
  loadUserData?: (uid: string, bearerToken?: string) => Promise<RawUserScreeningData>;
  loadNakesData?: (uid: string, bearerToken?: string) => Promise<RawNakesPatientsData>;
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
        typeof userFields.approvedNakesId === 'string' ? userFields.approvedNakesId : null,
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
        typeof userData?.approvedNakesId === 'string' ? userData.approvedNakesId : null,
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

// ── Nakes Assigned Patients Context & Deterministic Answering ─────────────────

export interface NakesImmunizationDetail {
  completed: number;
  dueNow: number;
  overdue: number;
  upcoming: number;
  eligibleTotal: number;
  eligibleCompleted: number;
  overdueItems: { code: string; name: string; targetAge: string }[];
  dueNowItems: { code: string; name: string; targetAge: string }[];
  completedItems: { code: string; name: string; administeredDate: string; facility?: string; note?: string }[];
}

export interface NakesSoapNoteSummary {
  id: string;
  createdAtIso: string;
  dateLabel: string;
  nakesName: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  sharedWithParent: boolean;
}

export interface NakesTaskSummary {
  total: number;
  completed: number;
  pendingCount: number;
  pendingTitles: string[];
}

export interface NakesAppointmentSummary {
  id: string;
  parentId: string;
  parentName: string;
  childName?: string;
  scheduledDate: string;
  timeSlot: string;
  mode: string;
  topic: string;
  status: string;
  nakesNote?: string;
}

export interface NakesPatientChildSummary extends ChildScreeningSummary {
  parentUid: string;
  parentName: string;
  parentEmail?: string;
  parentRegency?: string;
  birthWeightKg?: number;
  birthHeightCm?: number;
  birthHeadCircumferenceCm?: number;
  gestationalAgeWeeks?: number;
  anthropometry: FullAnthropometryAssessment;
  hasNutritionRisk: boolean;
  realGrowthHistory: GrowthRecord[];
  immunization: NakesImmunizationDetail;
  soapNotes: NakesSoapNoteSummary[];
  tasks: NakesTaskSummary;
}

export interface NakesParentSummary {
  uid: string;
  name: string;
  email?: string;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  isOnline?: boolean;
  lastActive?: string;
  priorityScore: number;
  upcomingAppointments: NakesAppointmentSummary[];
  children: NakesPatientChildSummary[];
}

export interface NakesPatientsContext {
  nakesUid: string;
  nakesName?: string;
  role: UserRole;
  isVerified: boolean;
  sip?: string;
  facility?: string;
  generatedAtIso: string;
  generatedDateLabel: string;
  totalParents: number;
  totalChildren: number;
  priorityChildrenCount: number;
  penyimpanganCount: number;
  meragukanCount: number;
  sesuaiCount: number;
  unscreenedCount: number;
  overdueCount: number;
  nutritionRiskCount: number;
  overdueImmunizationChildrenCount: number;
  totalSoapNotes: number;
  upcomingAppointmentsCount: number;
  upcomingAppointments: NakesAppointmentSummary[];
  parents: NakesParentSummary[];
  priorityChildren: NakesPatientChildSummary[];
}

export type NakesPatientTopic =
  | 'priority'
  | 'summary'
  | 'patient_detail'
  | 'overdue'
  | 'children_list'
  | 'immunization'
  | 'growth'
  | 'soap'
  | 'appointments';

function hasWhoNutritionRisk(anthro: FullAnthropometryAssessment): boolean {
  const checks = [anthro.wfa, anthro.lhfa, anthro.wflh, anthro.hcfa, anthro.bmifa];
  return checks.some((item) => item && (item.tone === 'warning' || item.tone === 'danger'));
}

function buildImmunizationDetail(
  ageMonths: number,
  records: ImmunizationRecord[],
): NakesImmunizationDetail {
  const byCode = new Map<string, ImmunizationRecord>();
  for (const rec of records) {
    if (rec.vaccineCode) byCode.set(rec.vaccineCode, rec);
  }
  const summary = summarizeImmunizationProgress(ageMonths, byCode);
  const overdueItems: NakesImmunizationDetail['overdueItems'] = [];
  const dueNowItems: NakesImmunizationDetail['dueNowItems'] = [];
  const completedItems: NakesImmunizationDetail['completedItems'] = [];

  for (const item of IMMUNIZATION_SCHEDULE) {
    const rec = byCode.get(item.code) ?? null;
    const status = evaluateImmunizationStatus(item, ageMonths, rec);
    if (status === 'overdue') {
      overdueItems.push({ code: item.code, name: item.nameId, targetAge: item.targetAgeLabelId });
    } else if (status === 'due_now') {
      dueNowItems.push({ code: item.code, name: item.nameId, targetAge: item.targetAgeLabelId });
    } else if (status === 'completed' && rec) {
      completedItems.push({
        code: item.code,
        name: rec.vaccineName || item.nameId,
        administeredDate: rec.administeredDate,
        facility: rec.facility,
        note: rec.note,
      });
    }
  }

  return {
    completed: summary.completed,
    dueNow: summary.dueNow,
    overdue: summary.overdue,
    upcoming: summary.upcoming,
    eligibleTotal: summary.eligibleTotal,
    eligibleCompleted: summary.eligibleCompleted,
    overdueItems,
    dueNowItems,
    completedItems,
  };
}

export function buildNakesPatientsContext(
  raw: RawNakesPatientsData,
  options: { now?: Date } = {},
): NakesPatientsContext {
  const now = options.now ?? new Date();
  const validRole: UserRole =
    raw.nakes.role === 'admin' || raw.nakes.role === 'nakes' ? raw.nakes.role : 'orang_tua';
  const isVerified = validRole === 'nakes' && raw.nakes.isVerified === true;

  if (!isVerified) {
    return {
      nakesUid: raw.nakes.uid,
      nakesName: raw.nakes.name,
      role: validRole,
      isVerified: false,
      sip: raw.nakes.sip,
      facility: raw.nakes.facility,
      generatedAtIso: now.toISOString(),
      generatedDateLabel: formatIndonesianDate(now),
      totalParents: 0,
      totalChildren: 0,
      priorityChildrenCount: 0,
      penyimpanganCount: 0,
      meragukanCount: 0,
      sesuaiCount: 0,
      unscreenedCount: 0,
      overdueCount: 0,
      nutritionRiskCount: 0,
      overdueImmunizationChildrenCount: 0,
      totalSoapNotes: 0,
      upcomingAppointmentsCount: 0,
      upcomingAppointments: [],
      parents: [],
      priorityChildren: [],
    };
  }

  // Strictly enforce care pairing: only include parents explicitly assigned to this Nakes
  const assignedParents = raw.parents.filter((p) => p.approvedNakesId === raw.nakes.uid);
  const assignedParentMap = new Map(assignedParents.map((p) => [p.uid, p]));

  const profilesByParent = new Map<string, ChildProfile[]>();
  for (const profile of raw.profiles) {
    if (!profile.userId || !assignedParentMap.has(profile.userId)) continue;
    const list = profilesByParent.get(profile.userId) ?? [];
    list.push(profile);
    profilesByParent.set(profile.userId, list);
  }

  const resultsByProfile = new Map<string, ScreeningRecordSummary[]>();
  for (const res of raw.results) {
    if (!res.userId || !assignedParentMap.has(res.userId)) continue;
    const summary = summarizeScreeningRecord(res);
    const list = resultsByProfile.get(res.profileId) ?? [];
    list.push(summary);
    resultsByProfile.set(res.profileId, list);
  }
  for (const list of resultsByProfile.values()) {
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const immunizationsByProfile = new Map<string, ImmunizationRecord[]>();
  for (const imm of raw.immunizations ?? []) {
    if (!imm.userId || !assignedParentMap.has(imm.userId) || !imm.profileId) continue;
    const list = immunizationsByProfile.get(imm.profileId) ?? [];
    list.push(imm);
    immunizationsByProfile.set(imm.profileId, list);
  }

  const soapByProfile = new Map<string, NakesSoapNoteSummary[]>();
  let totalSoapNotes = 0;
  for (const note of raw.soapNotes ?? []) {
    if (!note.userId || !assignedParentMap.has(note.userId) || note.nakesId !== raw.nakes.uid) continue;
    const iso = parseTimestampToIso(note.createdAt);
    const d = new Date(iso);
    const summary: NakesSoapNoteSummary = {
      id: note.id || '',
      createdAtIso: iso,
      dateLabel: Number.isNaN(d.getTime()) || d.getTime() === 0 ? '-' : formatIndonesianDate(d),
      nakesName: note.nakesName || raw.nakes.name || 'Tenaga Kesehatan',
      subjective: note.subjective || '',
      objective: note.objective || '',
      assessment: note.assessment || '',
      plan: note.plan || '',
      sharedWithParent: note.sharedWithParent === true,
    };
    const list = soapByProfile.get(note.profileId) ?? [];
    list.push(summary);
    soapByProfile.set(note.profileId, list);
    totalSoapNotes += 1;
  }
  for (const list of soapByProfile.values()) {
    list.sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime());
  }

  const tasksByProfile = new Map<string, ChildTask[]>();
  for (const task of raw.tasks ?? []) {
    if (!task.userId || !assignedParentMap.has(task.userId) || !task.profileId) continue;
    const list = tasksByProfile.get(task.profileId) ?? [];
    list.push(task);
    tasksByProfile.set(task.profileId, list);
  }

  const appointmentsByParent = new Map<string, NakesAppointmentSummary[]>();
  const allUpcomingAppointments: NakesAppointmentSummary[] = [];
  for (const appt of raw.appointments ?? []) {
    if (appt.nakesId !== raw.nakes.uid) continue;
    if (appt.status !== 'pending' && appt.status !== 'confirmed') continue;
    const parent = assignedParentMap.get(appt.parentId);
    if (!parent) continue;
    const item: NakesAppointmentSummary = {
      id: appt.id || '',
      parentId: appt.parentId,
      parentName: appt.parentName || parent.name || parent.email || 'Orang Tua',
      childName: appt.childName,
      scheduledDate: appt.scheduledDate,
      timeSlot: appt.timeSlot,
      mode: appt.mode,
      topic: appt.topic,
      status: appt.status,
      nakesNote: appt.nakesNote,
    };
    const list = appointmentsByParent.get(appt.parentId) ?? [];
    list.push(item);
    appointmentsByParent.set(appt.parentId, list);
    allUpcomingAppointments.push(item);
  }
  allUpcomingAppointments.sort((a, b) =>
    `${a.scheduledDate} ${a.timeSlot}`.localeCompare(`${b.scheduledDate} ${b.timeSlot}`),
  );

  const allChildren: NakesPatientChildSummary[] = [];
  let penyimpanganCount = 0;
  let meragukanCount = 0;
  let sesuaiCount = 0;
  let unscreenedCount = 0;
  let overdueCount = 0;
  let nutritionRiskCount = 0;
  let overdueImmunizationChildrenCount = 0;

  const parents: NakesParentSummary[] = assignedParents.map((parent) => {
    const parentName = parent.name?.trim() || parent.email || 'Orang Tua';
    const rawChildren = profilesByParent.get(parent.uid) ?? [];

    const children: NakesPatientChildSummary[] = rawChildren.map((profile) => {
      const id = profile.id || '';
      const liveAgeMonths = computeChildAgeInMonths(profile, now);
      const gender: 'Laki-laki' | 'Perempuan' =
        profile.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
      const weightKg = Number(profile.weightKg ?? 0);
      const heightCm = Number(profile.heightCm ?? 0);
      const headCircumferenceCm =
        profile.headCircumferenceCm != null ? Number(profile.headCircumferenceCm) : undefined;

      const screenings = resultsByProfile.get(id) ?? [];
      const latestScreening = screenings[0] ?? null;
      const schedule = computeScreeningSchedule(screenings, now);
      const recommendedKpspAges = getRecommendedKpspAges(liveAgeMonths);
      const recommendedEquipment = recommendedKpspAges
        .map((ageMonths) => ({
          ageMonths,
          equipment: AGE_EQUIPMENT_DATA[`${ageMonths}_bulan` as keyof typeof AGE_EQUIPMENT_DATA] || '',
        }))
        .filter((item) => Boolean(item.equipment));

      const growthHistory = Array.isArray(profile.growthHistory)
        ? [...profile.growthHistory].sort((a, b) => a.month - b.month)
        : [];
      const realGrowthHistory = growthHistory
        .filter((r) => !isEstimatedGrowthRecord(r))
        .sort((a, b) => b.month - a.month)
        .slice(0, 12);
      const latestGrowth = realGrowthHistory[0] ?? growthHistory.at(-1);

      const anthropometry = assessChildAnthropometry({
        month: liveAgeMonths,
        gender,
        weightKg,
        heightCm,
        headCircumferenceCm,
      });
      const hasNutritionRisk = hasWhoNutritionRisk(anthropometry);
      const immunization = buildImmunizationDetail(liveAgeMonths, immunizationsByProfile.get(id) ?? []);
      const soapNotes = (soapByProfile.get(id) ?? []).slice(0, 8);
      const childTasks = tasksByProfile.get(id) ?? [];
      const completedTasks = childTasks.filter((t) => t.completed).length;
      const pendingTitles = childTasks
        .filter((t) => !t.completed)
        .slice(0, 5)
        .map((t) => t.title);

      if (!latestScreening) unscreenedCount += 1;
      else if (latestScreening.status === 'penyimpangan') penyimpanganCount += 1;
      else if (latestScreening.status === 'meragukan') meragukanCount += 1;
      else sesuaiCount += 1;

      if (schedule.kind === 'overdue') overdueCount += 1;
      if (hasNutritionRisk) nutritionRiskCount += 1;
      if (immunization.overdue > 0) overdueImmunizationChildrenCount += 1;

      const summary: NakesPatientChildSummary = {
        id,
        parentUid: parent.uid,
        parentName,
        parentEmail: parent.email,
        parentRegency: parent.regency,
        name: profile.name,
        gender,
        birthDate: profile.birthDate,
        ageInMonths: liveAgeMonths,
        heightCm,
        weightKg,
        headCircumferenceCm,
        birthWeightKg: profile.birthWeightKg != null ? Number(profile.birthWeightKg) : undefined,
        birthHeightCm: profile.birthHeightCm != null ? Number(profile.birthHeightCm) : undefined,
        birthHeadCircumferenceCm:
          profile.birthHeadCircumferenceCm != null
            ? Number(profile.birthHeadCircumferenceCm)
            : undefined,
        gestationalAgeWeeks:
          profile.gestationalAgeWeeks != null ? Number(profile.gestationalAgeWeeks) : undefined,
        latestGrowth,
        growthRecordCount: realGrowthHistory.length || growthHistory.length,
        realGrowthHistory,
        anthropometry,
        hasNutritionRisk,
        immunization,
        soapNotes,
        tasks: {
          total: childTasks.length,
          completed: completedTasks,
          pendingCount: childTasks.length - completedTasks,
          pendingTitles,
        },
        recommendedKpspAges,
        recommendedEquipment,
        screeningCount: screenings.length,
        latestScreening,
        screenings: screenings.slice(0, 12),
        schedule,
        followUpGuidance: buildFollowUpGuidance(latestScreening, schedule),
      };
      allChildren.push(summary);
      return summary;
    });

    children.sort((a, b) => {
      const scoreA = a.latestScreening ? a.latestScreening.totalScore : 11;
      const scoreB = b.latestScreening ? b.latestScreening.totalScore : 11;
      return scoreA - scoreB;
    });

    const priorityScore = children.reduce(
      (min, child) =>
        child.latestScreening && child.latestScreening.totalScore < min
          ? child.latestScreening.totalScore
          : min,
      10,
    );

    const parentAppointments = (appointmentsByParent.get(parent.uid) ?? []).sort((a, b) =>
      `${a.scheduledDate} ${a.timeSlot}`.localeCompare(`${b.scheduledDate} ${b.timeSlot}`),
    );

    return {
      uid: parent.uid,
      name: parentName,
      email: parent.email,
      province: parent.province,
      regency: parent.regency,
      district: parent.district,
      village: parent.village,
      isOnline: parent.isOnline,
      lastActive: parent.lastActive,
      priorityScore,
      upcomingAppointments: parentAppointments,
      children,
    };
  });

  parents.sort((a, b) => a.priorityScore - b.priorityScore);

  const priorityChildren = allChildren
    .filter((child) => child.latestScreening && child.latestScreening.totalScore < 9)
    .sort((a, b) => a.latestScreening!.totalScore - b.latestScreening!.totalScore);

  return {
    nakesUid: raw.nakes.uid,
    nakesName: raw.nakes.name,
    role: 'nakes',
    isVerified: true,
    sip: raw.nakes.sip,
    facility: raw.nakes.facility,
    generatedAtIso: now.toISOString(),
    generatedDateLabel: formatIndonesianDate(now),
    totalParents: parents.length,
    totalChildren: allChildren.length,
    priorityChildrenCount: priorityChildren.length,
    penyimpanganCount,
    meragukanCount,
    sesuaiCount,
    unscreenedCount,
    overdueCount,
    nutritionRiskCount,
    overdueImmunizationChildrenCount,
    totalSoapNotes,
    upcomingAppointmentsCount: allUpcomingAppointments.length,
    upcomingAppointments: allUpcomingAppointments.slice(0, 15),
    parents,
    priorityChildren,
  };
}

async function fetchUserProfileMetaViaFirestoreRest(
  uid: string,
  bearerToken: string,
): Promise<UserProfileMeta> {
  const dbSegment = encodeURIComponent(DATABASE_ID);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${dbSegment}/documents/users/${encodeURIComponent(uid)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${bearerToken}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Firestore REST user meta failed (${res.status})`);
  const json = (await res.json()) as {
    name?: string;
    fields?: Record<string, FirestoreRestValue>;
  };
  const fields = decodeFirestoreDoc(json);
  const role: UserRole =
    fields.role === 'admin' || fields.role === 'nakes' ? fields.role : 'orang_tua';
  return {
    uid,
    name: typeof fields.name === 'string' ? fields.name : undefined,
    role,
    isVerified: role === 'nakes' && fields.isVerified === true,
  };
}

async function fetchUserProfileMetaViaAdminSdk(uid: string): Promise<UserProfileMeta> {
  const db = getAdminDb();
  const snap = await db.collection('users').doc(uid).get();
  const data = snap.exists ? snap.data() : undefined;
  const role: UserRole =
    data?.role === 'admin' || data?.role === 'nakes' ? data.role : 'orang_tua';
  return {
    uid,
    name: typeof data?.name === 'string' ? data.name : undefined,
    role,
    isVerified: role === 'nakes' && data?.isVerified === true,
  };
}

export async function loadUserProfileMeta(
  ctx: UserRequestContext,
): Promise<UserProfileMeta> {
  if (ctx.loadNakesData) {
    const raw = await ctx.loadNakesData(ctx.uid, ctx.bearerToken);
    const role: UserRole =
      raw.nakes.role === 'admin' || raw.nakes.role === 'nakes' ? raw.nakes.role : 'orang_tua';
    return {
      uid: raw.nakes.uid,
      name: raw.nakes.name,
      role,
      isVerified: role === 'nakes' && raw.nakes.isVerified === true,
    };
  }
  if (ctx.loadUserData) {
    const raw = await ctx.loadUserData(ctx.uid, ctx.bearerToken);
    const role: UserRole =
      raw.user.role === 'admin' || raw.user.role === 'nakes' ? raw.user.role : 'orang_tua';
    return {
      uid: raw.user.uid,
      name: raw.user.name,
      role,
      isVerified: role === 'nakes',
    };
  }
  if (hasAdminSdkCredentials()) {
    try {
      return await fetchUserProfileMetaViaAdminSdk(ctx.uid);
    } catch (err) {
      if (ctx.bearerToken) {
        return await fetchUserProfileMetaViaFirestoreRest(ctx.uid, ctx.bearerToken);
      }
      throw err;
    }
  }
  if (ctx.bearerToken) {
    return await fetchUserProfileMetaViaFirestoreRest(ctx.uid, ctx.bearerToken);
  }
  throw new Error('User profile backend unavailable');
}

async function fetchNakesPatientsViaFirestoreRest(
  uid: string,
  bearerToken: string,
): Promise<RawNakesPatientsData> {
  const dbSegment = encodeURIComponent(DATABASE_ID);
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${dbSegment}/documents`;
  const headers = {
    Authorization: `Bearer ${bearerToken}`,
    'Content-Type': 'application/json',
  };

  const nakesRes = await fetch(`${baseUrl}/users/${encodeURIComponent(uid)}`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
    signal: AbortSignal.timeout(6000),
  });
  if (!nakesRes.ok) {
    throw new Error(`Firestore REST nakes user lookup failed (${nakesRes.status})`);
  }
  const nakesFields = decodeFirestoreDoc(
    (await nakesRes.json()) as {
      name?: string;
      fields?: Record<string, FirestoreRestValue>;
    },
  );
  const role: UserRole =
    nakesFields.role === 'admin' || nakesFields.role === 'nakes' ? nakesFields.role : 'orang_tua';
  const isVerified = role === 'nakes' && nakesFields.isVerified === true;

  if (!isVerified) {
    return {
      nakes: {
        uid,
        name: typeof nakesFields.name === 'string' ? nakesFields.name : undefined,
        role,
        isVerified: false,
        sip: typeof nakesFields.sip === 'string' ? nakesFields.sip : undefined,
        facility: typeof nakesFields.facility === 'string' ? nakesFields.facility : undefined,
        regency: typeof nakesFields.regency === 'string' ? nakesFields.regency : undefined,
      },
      parents: [],
      profiles: [],
      results: [],
    };
  }

  const runQueryByFields = async (
    collectionId: string,
    filters: { fieldPath: string; value: string }[],
  ) => {
    const where =
      filters.length === 1
        ? {
            fieldFilter: {
              field: { fieldPath: filters[0].fieldPath },
              op: 'EQUAL',
              value: { stringValue: filters[0].value },
            },
          }
        : {
            compositeFilter: {
              op: 'AND',
              filters: filters.map((f) => ({
                fieldFilter: {
                  field: { fieldPath: f.fieldPath },
                  op: 'EQUAL',
                  value: { stringValue: f.value },
                },
              })),
            },
          };

    const res = await fetch(`${baseUrl}:runQuery`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where,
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

  const parentDocs = await runQueryByFields('users', [
    { fieldPath: 'role', value: 'orang_tua' },
    { fieldPath: 'approvedNakesId', value: uid },
  ]);

  const parents = parentDocs.slice(0, 40).map((doc) => ({
    uid: typeof doc.uid === 'string' && doc.uid ? doc.uid : String(doc.id || ''),
    name: typeof doc.name === 'string' ? doc.name : undefined,
    email: typeof doc.email === 'string' ? doc.email : undefined,
    province: typeof doc.province === 'string' ? doc.province : undefined,
    regency: typeof doc.regency === 'string' ? doc.regency : undefined,
    district: typeof doc.district === 'string' ? doc.district : undefined,
    village: typeof doc.village === 'string' ? doc.village : undefined,
    approvedNakesId: typeof doc.approvedNakesId === 'string' ? doc.approvedNakesId : null,
    isOnline: doc.isOnline === true,
    lastActive: typeof doc.lastActive === 'string' ? doc.lastActive : undefined,
  }));

  const [perParent, appointmentRows] = await Promise.all([
    Promise.allSettled(
      parents.map(async (parent) => {
        const [profileRows, resultRows, immRows, soapRows, taskRows] = await Promise.all([
          runQueryByFields('childProfiles', [{ fieldPath: 'userId', value: parent.uid }]),
          runQueryByFields('questionnaireResults', [{ fieldPath: 'userId', value: parent.uid }]),
          runQueryByFields('childImmunizations', [{ fieldPath: 'userId', value: parent.uid }]).catch(() => []),
          runQueryByFields('clinicalNotes', [
            { fieldPath: 'nakesId', value: uid },
            { fieldPath: 'userId', value: parent.uid },
          ]).catch(() => []),
          runQueryByFields('childTasks', [{ fieldPath: 'userId', value: parent.uid }]).catch(() => []),
        ]);
        return {
          profiles: profileRows as unknown as ChildProfile[],
          results: resultRows as unknown as QuestionnaireResult[],
          immunizations: immRows as unknown as ImmunizationRecord[],
          soapNotes: soapRows as unknown as ClinicalSoapNote[],
          tasks: taskRows as unknown as ChildTask[],
        };
      }),
    ),
    runQueryByFields('appointments', [{ fieldPath: 'nakesId', value: uid }]).catch(() => []),
  ]);

  const profiles: ChildProfile[] = [];
  const results: QuestionnaireResult[] = [];
  const immunizations: ImmunizationRecord[] = [];
  const soapNotes: ClinicalSoapNote[] = [];
  const tasks: ChildTask[] = [];
  for (const item of perParent) {
    if (item.status === 'fulfilled') {
      profiles.push(...item.value.profiles);
      results.push(...item.value.results);
      immunizations.push(...item.value.immunizations);
      soapNotes.push(...item.value.soapNotes);
      tasks.push(...item.value.tasks);
    }
  }

  return {
    nakes: {
      uid,
      name: typeof nakesFields.name === 'string' ? nakesFields.name : undefined,
      role: 'nakes',
      isVerified: true,
      sip: typeof nakesFields.sip === 'string' ? nakesFields.sip : undefined,
      facility: typeof nakesFields.facility === 'string' ? nakesFields.facility : undefined,
      regency: typeof nakesFields.regency === 'string' ? nakesFields.regency : undefined,
    },
    parents,
    profiles,
    results,
    immunizations,
    soapNotes,
    tasks,
    appointments: appointmentRows as unknown as ConsultationAppointment[],
  };
}

async function fetchNakesPatientsViaAdminSdk(uid: string): Promise<RawNakesPatientsData> {
  const db = getAdminDb();
  const nakesSnap = await db.collection('users').doc(uid).get();
  const nakesData = nakesSnap.exists ? nakesSnap.data() : undefined;
  const role: UserRole =
    nakesData?.role === 'admin' || nakesData?.role === 'nakes' ? nakesData.role : 'orang_tua';
  const isVerified = role === 'nakes' && nakesData?.isVerified === true;

  if (!isVerified) {
    return {
      nakes: {
        uid,
        name: typeof nakesData?.name === 'string' ? nakesData.name : undefined,
        role,
        isVerified: false,
        sip: typeof nakesData?.sip === 'string' ? nakesData.sip : undefined,
        facility: typeof nakesData?.facility === 'string' ? nakesData.facility : undefined,
        regency: typeof nakesData?.regency === 'string' ? nakesData.regency : undefined,
      },
      parents: [],
      profiles: [],
      results: [],
    };
  }

  const parentsSnap = await db
    .collection('users')
    .where('role', '==', 'orang_tua')
    .where('approvedNakesId', '==', uid)
    .get();

  const parents = parentsSnap.docs.slice(0, 40).map((docSnap) => {
    const data = docSnap.data();
    return {
      uid: docSnap.id,
      name: typeof data.name === 'string' ? data.name : undefined,
      email: typeof data.email === 'string' ? data.email : undefined,
      province: typeof data.province === 'string' ? data.province : undefined,
      regency: typeof data.regency === 'string' ? data.regency : undefined,
      district: typeof data.district === 'string' ? data.district : undefined,
      village: typeof data.village === 'string' ? data.village : undefined,
      approvedNakesId: typeof data.approvedNakesId === 'string' ? data.approvedNakesId : null,
      isOnline: data.isOnline === true,
      lastActive: data.lastActive ? parseTimestampToIso(data.lastActive) : undefined,
    };
  });

  const [perParent, appointmentsSnap] = await Promise.all([
    Promise.allSettled(
      parents.map(async (parent) => {
        const [profilesSnap, resultsSnap, immSnap, soapSnap, tasksSnap] = await Promise.all([
          db.collection('childProfiles').where('userId', '==', parent.uid).get(),
          db.collection('questionnaireResults').where('userId', '==', parent.uid).get(),
          db.collection('childImmunizations').where('userId', '==', parent.uid).get().catch(() => null),
          db
            .collection('clinicalNotes')
            .where('nakesId', '==', uid)
            .where('userId', '==', parent.uid)
            .get()
            .catch(() => null),
          db.collection('childTasks').where('userId', '==', parent.uid).get().catch(() => null),
        ]);
        return {
          profiles: profilesSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as ChildProfile[],
          results: resultsSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              createdAt: parseTimestampToIso(data.createdAt),
            } as QuestionnaireResult;
          }),
          immunizations: (immSnap?.docs ?? []).map((d) => ({
            id: d.id,
            ...d.data(),
          })) as ImmunizationRecord[],
          soapNotes: (soapSnap?.docs ?? []).map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              createdAt: parseTimestampToIso(data.createdAt),
            } as ClinicalSoapNote;
          }),
          tasks: (tasksSnap?.docs ?? []).map((d) => ({
            id: d.id,
            ...d.data(),
          })) as ChildTask[],
        };
      }),
    ),
    db.collection('appointments').where('nakesId', '==', uid).get().catch(() => null),
  ]);

  const profiles: ChildProfile[] = [];
  const results: QuestionnaireResult[] = [];
  const immunizations: ImmunizationRecord[] = [];
  const soapNotes: ClinicalSoapNote[] = [];
  const tasks: ChildTask[] = [];
  for (const item of perParent) {
    if (item.status === 'fulfilled') {
      profiles.push(...item.value.profiles);
      results.push(...item.value.results);
      immunizations.push(...item.value.immunizations);
      soapNotes.push(...item.value.soapNotes);
      tasks.push(...item.value.tasks);
    }
  }

  const appointments = (appointmentsSnap?.docs ?? []).map((d) => ({
    id: d.id,
    ...d.data(),
  })) as ConsultationAppointment[];

  return {
    nakes: {
      uid,
      name: typeof nakesData?.name === 'string' ? nakesData.name : undefined,
      role: 'nakes',
      isVerified: true,
      sip: typeof nakesData?.sip === 'string' ? nakesData.sip : undefined,
      facility: typeof nakesData?.facility === 'string' ? nakesData.facility : undefined,
      regency: typeof nakesData?.regency === 'string' ? nakesData.regency : undefined,
    },
    parents,
    profiles,
    results,
    immunizations,
    soapNotes,
    tasks,
    appointments,
  };
}

export async function loadNakesPatientsContext(
  ctx: UserRequestContext,
): Promise<NakesPatientsContext> {
  let raw: RawNakesPatientsData;
  if (ctx.loadNakesData) {
    raw = await ctx.loadNakesData(ctx.uid, ctx.bearerToken);
  } else if (hasAdminSdkCredentials()) {
    try {
      raw = await fetchNakesPatientsViaAdminSdk(ctx.uid);
    } catch (adminErr) {
      if (ctx.bearerToken) {
        raw = await fetchNakesPatientsViaFirestoreRest(ctx.uid, ctx.bearerToken);
      } else {
        throw adminErr;
      }
    }
  } else if (ctx.bearerToken) {
    raw = await fetchNakesPatientsViaFirestoreRest(ctx.uid, ctx.bearerToken);
  } else {
    throw new Error('Nakes patient data backend unavailable');
  }

  return buildNakesPatientsContext(raw, { now: ctx.now });
}

export function selectTargetNakesParents(
  context: NakesPatientsContext,
  query: string,
  nameHint?: string,
): { parents: NakesParentSummary[]; children: NakesPatientChildSummary[]; matchedByName: boolean } {
  if (!context.parents.length) {
    return { parents: [], children: [], matchedByName: false };
  }

  const searchSpace = normalizeSimple(nameHint || query);
  if (!searchSpace || /\b(semua pasien|daftar pasien|ringkasan pasien|pasien dampingan)\b/.test(searchSpace)) {
    return {
      parents: context.parents,
      children: context.parents.flatMap((p) => p.children),
      matchedByName: false,
    };
  }

  const matchedChildren: NakesPatientChildSummary[] = [];
  const matchedParents: NakesParentSummary[] = [];

  for (const parent of context.parents) {
    const parentNorm = normalizeSimple(parent.name);
    const parentTokens = parentNorm.split(' ').filter((t) => t.length >= 3);
    const parentMatch =
      (parentNorm && (searchSpace.includes(parentNorm) || (nameHint && parentNorm.includes(normalizeSimple(nameHint))))) ||
      parentTokens.some((tok) => new RegExp(`\\b${tok}\\b`).test(searchSpace));

    const childHits = parent.children.filter((child) => {
      const childNorm = normalizeSimple(child.name);
      if (!childNorm) return false;
      if (searchSpace.includes(childNorm) || (nameHint && childNorm.includes(normalizeSimple(nameHint)))) {
        return true;
      }
      const tokens = childNorm.split(' ').filter((t) => t.length >= 3);
      return tokens.some((tok) => new RegExp(`\\b${tok}\\b`).test(searchSpace));
    });

    if (parentMatch || childHits.length > 0) {
      matchedParents.push(parent);
      matchedChildren.push(...(childHits.length > 0 ? childHits : parent.children));
    }
  }

  if (matchedParents.length > 0) {
    return { parents: matchedParents, children: matchedChildren, matchedByName: true };
  }

  return {
    parents: context.parents,
    children: context.parents.flatMap((p) => p.children),
    matchedByName: false,
  };
}

export function detectNakesPatientTopic(
  query: string,
  explicitTopic?: string,
): NakesPatientTopic {
  if (
    explicitTopic &&
    [
      'priority',
      'summary',
      'patient_detail',
      'overdue',
      'children_list',
      'immunization',
      'growth',
      'soap',
      'appointments',
    ].includes(explicitTopic)
  ) {
    return explicitTopic as NakesPatientTopic;
  }
  const q = normalizeSimple(query);
  if (/\b(soap|catatan klinis|rekam medis|assesmen|assessment|plan|subjektif|objektif)\b/.test(q)) {
    return 'soap';
  }
  if (/\b(imunisasi|vaksin|vit\s*a|vitamin\s*a|bcg|polio|dpt|campak|hb0|mr)\b/.test(q)) {
    return 'immunization';
  }
  if (/\b(janji temu|appointment|jadwal konsultasi|sesi konsultasi|booking)\b/.test(q)) {
    return 'appointments';
  }
  if (
    /\b(antropometri|status gizi|gizi|z score|zscore|stunting|wasting|underweight|kurus|pendek|lingkar kepala|bb u|tb u|bb tb|imt|riwayat pertumbuhan|berat lahir|tinggi lahir|prematur|gestasi)\b/.test(
      q,
    )
  ) {
    return 'growth';
  }
  if (
    /\b(prioritas|perhatian|penyimpangan|meragukan|skor rendah|terendah|kritis|urgen|urgent|triage|waspada|berisiko|risiko)\b/.test(
      q,
    )
  ) {
    return 'priority';
  }
  if (/\b(terlambat|telat|lewat jadwal|overdue|jadwal.*pasien|pasien.*jadwal|skrining ulang)\b/.test(q)) {
    return 'overdue';
  }
  if (/\b(daftar pasien|siapa saja pasien|semua pasien|pasien saya siapa|daftar anak)\b/.test(q)) {
    return 'children_list';
  }
  return 'summary';
}

function formatZScoreLine(label: string, item: { actualValue: number; unit: string; zScore: number; labelId: string } | null | undefined): string | null {
  if (!item || !Number.isFinite(item.zScore)) return null;
  const sign = item.zScore > 0 ? '+' : '';
  return `${label}: **${item.actualValue} ${item.unit}** (Z: ${sign}${item.zScore.toFixed(2)} SD — ${item.labelId})`;
}

function formatChildAnthropometrySummary(child: NakesPatientChildSummary): string[] {
  const lines: string[] = [];
  const birthParts: string[] = [];
  if (child.birthDate) birthParts.push(`Lahir ${child.birthDate}`);
  if (child.birthWeightKg) birthParts.push(`BB lahir ${child.birthWeightKg} kg`);
  if (child.birthHeightCm) birthParts.push(`PB lahir ${child.birthHeightCm} cm`);
  if (child.birthHeadCircumferenceCm) birthParts.push(`LK lahir ${child.birthHeadCircumferenceCm} cm`);
  if (child.gestationalAgeWeeks) {
    birthParts.push(
      `Gestasi ${child.gestationalAgeWeeks} mgg${child.gestationalAgeWeeks < 37 ? ' (Prematur)' : ''}`,
    );
  }
  if (birthParts.length) lines.push(`  - Data lahir: ${birthParts.join(', ')}`);

  const whoLines = [
    formatZScoreLine('BB/U', child.anthropometry.wfa),
    formatZScoreLine('TB/U', child.anthropometry.lhfa),
    formatZScoreLine('BB/TB', child.anthropometry.wflh),
    formatZScoreLine('LK/U', child.anthropometry.hcfa),
    formatZScoreLine('IMT/U', child.anthropometry.bmifa),
  ].filter((x): x is string => Boolean(x));
  if (whoLines.length) {
    lines.push(`  - Status gizi WHO: ${whoLines.join(' | ')}`);
  }

  if (child.realGrowthHistory.length > 0) {
    const hist = child.realGrowthHistory
      .slice(0, 4)
      .map(
        (g) =>
          `Bln ${g.month}${g.date ? ` (${g.date})` : ''}: ${g.weightKg} kg / ${g.heightCm} cm` +
          (g.headCircumferenceCm ? ` / LK ${g.headCircumferenceCm} cm` : ''),
      )
      .join('; ');
    lines.push(`  - Riwayat ukur terbaru: ${hist}`);
  }
  return lines;
}

function formatChildImmunizationSummary(child: NakesPatientChildSummary): string[] {
  const imm = child.immunization;
  const lines = [
    `  - Imunisasi & Vit A: **${imm.eligibleCompleted}/${imm.eligibleTotal}** sesuai usia selesai (${imm.completed} total tercatat, ${imm.overdue} terlambat, ${imm.dueNow} jatuh tempo).`,
  ];
  if (imm.overdueItems.length) {
    lines.push(
      `  - Imunisasi terlambat: ${imm.overdueItems.map((i) => `${i.name} (${i.targetAge})`).join(', ')}`,
    );
  }
  if (imm.dueNowItems.length) {
    lines.push(
      `  - Imunisasi jatuh tempo sekarang: ${imm.dueNowItems.map((i) => `${i.name} (${i.targetAge})`).join(', ')}`,
    );
  }
  if (imm.completedItems.length) {
    const recent = imm.completedItems
      .slice(-4)
      .map((i) => `${i.name} (${i.administeredDate})`)
      .join(', ');
    lines.push(`  - Tercatat sudah diterima: ${recent}`);
  }
  return lines;
}

function formatChildSoapSummary(child: NakesPatientChildSummary, limit = 2): string[] {
  if (!child.soapNotes.length) return ['  - Catatan klinis SOAP: Belum ada catatan tersimpan.'];
  return child.soapNotes.slice(0, limit).map(
    (n) =>
      `  - SOAP (${n.dateLabel}${n.sharedWithParent ? ', dibagikan' : ', internal'}): ` +
      `S: ${n.subjective || '-'} | O: ${n.objective || '-'} | A: **${n.assessment || '-'}** | P: ${n.plan || '-'}`,
  );
}

function formatFullPatientBlock(parent: NakesParentSummary): string {
  const loc = [parent.village, parent.district, parent.regency, parent.province]
    .filter(Boolean)
    .join(', ');
  const metaParts: string[] = [];
  if (parent.email) metaParts.push(parent.email);
  if (loc) metaParts.push(loc);
  metaParts.push(parent.isOnline ? 'Status: Online' : 'Status: Offline');

  let out = `### Pasien: ${parent.name}\n- Info orang tua: ${metaParts.join(' • ')}`;

  if (parent.upcomingAppointments.length > 0) {
    const apptLine = parent.upcomingAppointments
      .slice(0, 3)
      .map((a) => `${a.scheduledDate} ${a.timeSlot} (${a.mode}, ${a.status}) — ${a.topic}`)
      .join('; ');
    out += `\n- Janji temu mendatang: ${apptLine}`;
  }

  if (!parent.children.length) {
    return `${out}\n- Belum ada profil anak yang terdaftar pada akun orang tua ini.`;
  }

  for (const child of parent.children) {
    out += `\n\n#### Anak: ${child.name} (${child.gender}, ${child.ageInMonths} bln)`;
    out += `\n- Antropometri saat ini: BB **${child.weightKg} kg**, TB **${child.heightCm} cm**${child.headCircumferenceCm != null ? `, LK **${child.headCircumferenceCm} cm**` : ''}`;
    out += `\n${formatChildAnthropometrySummary(child).join('\n')}`;

    const latest = child.latestScreening;
    if (!latest) {
      out += '\n- Skrining KPSP: Belum pernah skrining KPSP.';
    } else {
      const aspectLine = latest.categoryScores
        .map((c) => `${c.category} ${c.score}/${c.max}`)
        .join(', ');
      out += `\n- KPSP terakhir: **${latest.totalScore}/10 (${latest.statusLabel})** pada ${latest.dateLabel} (formulir ${latest.ageCategoryLabel})`;
      if (aspectLine) out += `\n  - Capaian aspek: ${aspectLine}`;
      if (latest.unmetItems.length > 0) {
        out += `\n  - Butir dijawab "Tidak" (${latest.unmetItems.length}): ${latest.unmetItems.map((u) => `[${u.category}] ${u.question}`).join('; ')}`;
      }
      if (latest.aiAnalysisExcerpt) {
        out += `\n  - Ringkasan analisis AI skrining: ${latest.aiAnalysisExcerpt}`;
      }
      if (child.screenings.length > 1) {
        const prev = child.screenings
          .slice(1, 5)
          .map((s) => `${s.dateLabel}: ${s.totalScore}/10 (${s.ageCategoryLabel})`)
          .join('; ');
        out += `\n  - Riwayat KPSP sebelumnya (${child.screeningCount} total): ${prev}`;
      }
      out += `\n  - Jadwal KPSP berikutnya: **${child.schedule.nextDateLabel}** (${child.schedule.statusLabel})`;
    }

    out += `\n${formatChildImmunizationSummary(child).join('\n')}`;
    if (child.tasks.total > 0) {
      out += `\n- Tugas stimulasi: **${child.tasks.completed}/${child.tasks.total}** selesai${child.tasks.pendingTitles.length ? ` (belum: ${child.tasks.pendingTitles.join(', ')})` : ''}`;
    }
    out += `\n${formatChildSoapSummary(child, 2).join('\n')}`;
  }

  return out;
}

function formatNakesChildLine(child: NakesPatientChildSummary, idx: number): string {
  const latest = child.latestScreening;
  const location = child.parentRegency ? ` • ${child.parentRegency}` : '';
  const giziTag = child.anthropometry.wfa
    ? ` • BB/U: ${child.anthropometry.wfa.labelId}`
    : '';
  const immTag = child.immunization.overdue > 0
    ? ` • ${child.immunization.overdue} imunisasi terlambat`
    : '';
  if (!latest) {
    return `${idx + 1}. **${child.name}** (${child.ageInMonths} bln, Orang Tua: ${child.parentName}${location}) — Belum skrining KPSP${giziTag}${immTag}.`;
  }
  const unmet = latest.unmetItems.length;
  const unmetNote = unmet > 0 ? `, ${unmet} butir "Tidak"` : '';
  return (
    `${idx + 1}. **${child.name}** (${child.ageInMonths} bln, Orang Tua: ${child.parentName}${location}) — ` +
    `Skor **${latest.totalScore}/10** (${latest.statusLabel}${unmetNote}) pada ${latest.dateLabel}${giziTag}${immTag}. ` +
    `Jadwal KPSP berikutnya: ${child.schedule.nextDateLabel} (${child.schedule.statusLabel}).`
  );
}

export function buildDeterministicNakesPatientsAnswer(
  context: NakesPatientsContext,
  query: string,
  options: { patientName?: string; topic?: string } = {},
): {
  answer: string;
  topic: NakesPatientTopic;
  selectedParents: NakesParentSummary[];
  actions: { id: ActionId; label: string }[];
} {
  const nakesLabels = {
    open_dashboard: 'Buka dashboard nakes',
    open_consultation: 'Konsultasi pasien',
    open_puskesmas: 'Cari puskesmas',
  };

  if (!context.isVerified) {
    return {
      answer:
        'Akun Tenaga Kesehatan Anda saat ini **belum terverifikasi SIP** oleh Administrator. ' +
        'Demi keamanan dan privasi rekam medis pasien, Kinar hanya dapat menampilkan data pasien dampingan setelah status akun menjadi **Terverifikasi**.\n\n' +
        '> **Langkah selanjutnya:** Tinjau status verifikasi SIP Anda di Dashboard Nakes atau hubungi Administrator jika pengajuan sudah lama menunggu.',
      topic: 'summary',
      selectedParents: [],
      actions: [{ id: 'open_dashboard', label: nakesLabels.open_dashboard }],
    };
  }

  if (context.totalParents === 0) {
    return {
      answer:
        'Saat ini **belum ada pasien orang tua yang ditugaskan** ke akun Tenaga Kesehatan Anda.\n\n' +
        'Setelah Administrator menugaskan pasien rujukan ke akun Anda, Kinar dapat membantu merangkum detail profil anak, status gizi WHO, skor KPSP, imunisasi, catatan SOAP, dan jadwal konsultasi pasien.',
      topic: 'summary',
      selectedParents: [],
      actions: [
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
        { id: 'open_consultation', label: nakesLabels.open_consultation },
      ],
    };
  }

  const byName = selectTargetNakesParents(context, query, options.patientName);
  let topic = detectNakesPatientTopic(query, options.topic);
  if (byName.matchedByName && topic === 'summary') {
    topic = 'patient_detail';
  }

  if (topic === 'patient_detail' && byName.matchedByName) {
    const blocks = byName.parents.map((parent) => formatFullPatientBlock(parent));
    return {
      answer:
        `${blocks.join('\n\n')}\n\n` +
        '> **Catatan klinis:** Data di atas mencakup antropometri WHO, skrining awal KPSP, imunisasi, dan catatan SOAP Anda untuk mendukung evaluasi klinis pasien.',
      topic,
      selectedParents: byName.parents,
      actions: [
        { id: 'open_consultation', label: nakesLabels.open_consultation },
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
      ],
    };
  }

  if (topic === 'immunization') {
    const targetParents = byName.matchedByName ? byName.parents : context.parents;
    const children = byName.matchedByName
      ? byName.children
      : targetParents
          .flatMap((p) => p.children)
          .sort((a, b) => b.immunization.overdue - a.immunization.overdue);
    const lines = children.slice(0, 10).map((child) => {
      const head = `#### ${child.name} (${child.ageInMonths} bln • Orang Tua: ${child.parentName})`;
      return `${head}\n${formatChildImmunizationSummary(child).join('\n')}`;
    });
    return {
      answer:
        `### Status Imunisasi & Vitamin A Pasien\n` +
        `Anak dengan imunisasi terlambat: **${context.overdueImmunizationChildrenCount}** dari ${context.totalChildren} anak terpantau.\n\n` +
        `${lines.join('\n\n')}\n\n` +
        '> **Rekomendasi:** Ingatkan orang tua melalui Konsultasi Pasien untuk melengkapi imunisasi kejar di Posyandu atau Puskesmas terdekat.',
      topic,
      selectedParents: targetParents,
      actions: [
        { id: 'open_consultation', label: nakesLabels.open_consultation },
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
      ],
    };
  }

  if (topic === 'growth') {
    const targetParents = byName.matchedByName ? byName.parents : context.parents;
    const children = byName.matchedByName
      ? byName.children
      : targetParents
          .flatMap((p) => p.children)
          .sort((a, b) => Number(b.hasNutritionRisk) - Number(a.hasNutritionRisk));
    const lines = children.slice(0, 10).map((child) => {
      const riskTag = child.hasNutritionRisk ? ' *(Perlu Perhatian Gizi)*' : '';
      return (
        `#### ${child.name} (${child.gender}, ${child.ageInMonths} bln • Orang Tua: ${child.parentName})${riskTag}\n` +
        `- Pengukuran saat ini: BB **${child.weightKg} kg**, TB **${child.heightCm} cm**` +
        `${child.headCircumferenceCm != null ? `, LK **${child.headCircumferenceCm} cm**` : ''}\n` +
        formatChildAnthropometrySummary(child).join('\n')
      );
    });
    return {
      answer:
        `### Antropometri & Status Gizi WHO Pasien\n` +
        `Anak dengan indikator risiko gizi/pertumbuhan: **${context.nutritionRiskCount}** dari ${context.totalChildren} anak.\n\n` +
        `${lines.join('\n\n')}\n\n` +
        '> **Catatan klinis:** Nilai Z-score dihitung menggunakan standar WHO 2006 / Permenkes RI No. 2 Tahun 2020.',
      topic,
      selectedParents: targetParents,
      actions: [
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
        { id: 'open_consultation', label: nakesLabels.open_consultation },
      ],
    };
  }

  if (topic === 'soap') {
    const targetParents = byName.matchedByName ? byName.parents : context.parents;
    const childrenWithNotes = (byName.matchedByName ? byName.children : targetParents.flatMap((p) => p.children))
      .filter((c) => c.soapNotes.length > 0 || byName.matchedByName);
    if (!childrenWithNotes.length) {
      return {
        answer:
          `Belum ada **catatan klinis SOAP** yang tersimpan untuk pasien dampingan Anda.\n\n` +
          'Anda dapat menambahkan catatan SOAP melalui detail pasien di Dashboard Nakes.',
        topic,
        selectedParents: targetParents,
        actions: [{ id: 'open_dashboard', label: nakesLabels.open_dashboard }],
      };
    }
    const blocks = childrenWithNotes.slice(0, 8).map(
      (child) =>
        `#### ${child.name} (Orang Tua: ${child.parentName})\n${formatChildSoapSummary(child, 3).join('\n')}`,
    );
    return {
      answer:
        `### Catatan Klinis SOAP (${context.totalSoapNotes} total catatan)\n\n${blocks.join('\n\n')}`,
      topic,
      selectedParents: targetParents,
      actions: [
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
        { id: 'open_consultation', label: nakesLabels.open_consultation },
      ],
    };
  }

  if (topic === 'appointments') {
    const appts = byName.matchedByName
      ? byName.parents.flatMap((p) => p.upcomingAppointments)
      : context.upcomingAppointments;
    if (!appts.length) {
      return {
        answer: 'Saat ini tidak ada **janji temu konsultasi mendatang** (status menunggu/dikonfirmasi) dari pasien dampingan Anda.',
        topic,
        selectedParents: byName.matchedByName ? byName.parents : context.parents,
        actions: [{ id: 'open_dashboard', label: nakesLabels.open_dashboard }],
      };
    }
    const lines = appts
      .slice(0, 10)
      .map(
        (a, i) =>
          `${i + 1}. **${a.scheduledDate} ${a.timeSlot}** — ${a.parentName}` +
          `${a.childName ? ` (Anak: ${a.childName})` : ''} • Mode: ${a.mode} • Status: **${a.status}** • Topik: ${a.topic}`,
      )
      .join('\n');
    return {
      answer: `### Jadwal Janji Temu Konsultasi (${appts.length} mendatang)\n\n${lines}`,
      topic,
      selectedParents: byName.matchedByName ? byName.parents : context.parents,
      actions: [
        { id: 'open_consultation', label: nakesLabels.open_consultation },
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
      ],
    };
  }

  if (topic === 'priority') {
    if (context.priorityChildren.length === 0) {
      return {
        answer:
          `Dari **${context.totalParents} orang tua dampingan** (${context.totalChildren} anak), saat ini **tidak ada kasus dengan skor KPSP < 9** (Meragukan atau Penyimpangan).\n\n` +
          `- Sesuai usia (9–10): **${context.sesuaiCount} anak**\n` +
          `- Risiko gizi WHO: **${context.nutritionRiskCount} anak**\n` +
          `- Imunisasi terlambat: **${context.overdueImmunizationChildrenCount} anak**\n` +
          `- Belum skrining: **${context.unscreenedCount} anak**\n` +
          `- Jadwal skrining terlambat: **${context.overdueCount} anak**`,
        topic,
        selectedParents: context.parents,
        actions: [{ id: 'open_dashboard', label: nakesLabels.open_dashboard }],
      };
    }

    const lines = context.priorityChildren
      .slice(0, 8)
      .map((child, idx) => formatNakesChildLine(child, idx))
      .join('\n');
    const extra =
      context.priorityChildren.length > 8
        ? `\n\n_(+${context.priorityChildren.length - 8} anak prioritas lainnya tersedia di Dashboard Nakes.)_`
        : '';

    return {
      answer:
        `Terdapat **${context.priorityChildrenCount} anak butuh perhatian khusus** dari ${context.totalParents} orang tua dampingan ` +
        `(**${context.penyimpanganCount}** Kemungkinan Penyimpangan, **${context.meragukanCount}** Meragukan):\n\n` +
        `${lines}${extra}\n\n` +
        '> **Prioritas tindak lanjut:** Kasus skor **< 7 (Penyimpangan)** disarankan dievaluasi segera melalui Konsultasi Pasien dan dirujuk SDIDTK/Dokter Spesialis Anak; skor **7–8 (Meragukan)** dianjurkan stimulasi intensif 2 minggu dan skrining ulang dalam 2–4 minggu.',
      topic,
      selectedParents: context.parents,
      actions: [
        { id: 'open_consultation', label: nakesLabels.open_consultation },
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
      ],
    };
  }

  if (topic === 'overdue') {
    const overdueChildren = context.parents
      .flatMap((p) => p.children)
      .filter((c) => c.schedule.kind === 'overdue')
      .sort((a, b) => a.schedule.daysUntil - b.schedule.daysUntil);

    if (overdueChildren.length === 0) {
      return {
        answer:
          `Tidak ada anak dari **${context.totalParents} pasien dampingan** yang melewati jadwal skrining rutin KPSP 3 bulan saat ini.` +
          (context.unscreenedCount > 0
            ? ` Namun, ada **${context.unscreenedCount} anak** yang belum pernah melakukan skrining KPSP pertama.`
            : ''),
        topic,
        selectedParents: context.parents,
        actions: [{ id: 'open_dashboard', label: nakesLabels.open_dashboard }],
      };
    }

    const lines = overdueChildren
      .slice(0, 8)
      .map((child, idx) => formatNakesChildLine(child, idx))
      .join('\n');

    return {
      answer:
        `Terdapat **${overdueChildren.length} anak** yang jadwal skrining rutin KPSP-nya sudah terlambat:\n\n` +
        `${lines}\n\n` +
        '> **Rekomendasi:** Kirim pengingat melalui menu Konsultasi Pasien agar orang tua segera menjadwalkan skrining ulang.',
      topic,
      selectedParents: context.parents,
      actions: [
        { id: 'open_consultation', label: nakesLabels.open_consultation },
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
      ],
    };
  }

  if (topic === 'children_list') {
    const allChildren = context.parents
      .flatMap((p) => p.children)
      .sort((a, b) => {
        const sa = a.latestScreening ? a.latestScreening.totalScore : 11;
        const sb = b.latestScreening ? b.latestScreening.totalScore : 11;
        return sa - sb;
      });
    if (allChildren.length === 0) {
      return {
        answer: `Ada **${context.totalParents} orang tua dampingan**, namun belum ada profil anak yang terdaftar.`,
        topic,
        selectedParents: context.parents,
        actions: [{ id: 'open_dashboard', label: nakesLabels.open_dashboard }],
      };
    }
    const lines = allChildren
      .slice(0, 10)
      .map((child, idx) => formatNakesChildLine(child, idx))
      .join('\n');
    const extra =
      allChildren.length > 10
        ? `\n\n_(+${allChildren.length - 10} anak lainnya dapat dilihat di Dashboard Nakes.)_`
        : '';

    return {
      answer:
        `Daftar anak dari pasien dampingan Anda (**${allChildren.length} anak**, diurutkan dari skor KPSP terendah):\n\n` +
        `${lines}${extra}`,
      topic,
      selectedParents: context.parents,
      actions: [
        { id: 'open_dashboard', label: nakesLabels.open_dashboard },
        { id: 'open_consultation', label: nakesLabels.open_consultation },
      ],
    };
  }

  // Default: KPI summary + top priority cases
  let text =
    `### Ringkasan Pasien Dampingan\n` +
    `- Total orang tua dampingan: **${context.totalParents}**\n` +
    `- Total profil anak terpantau: **${context.totalChildren}**\n` +
    `- Butuh perhatian khusus (skor < 9): **${context.priorityChildrenCount} anak** (**${context.penyimpanganCount}** Penyimpangan, **${context.meragukanCount}** Meragukan)\n` +
    `- Perkembangan sesuai usia (9–10): **${context.sesuaiCount} anak**\n` +
    `- Risiko gizi/antropometri WHO: **${context.nutritionRiskCount} anak**\n` +
    `- Imunisasi terlambat: **${context.overdueImmunizationChildrenCount} anak**\n` +
    `- Belum pernah skrining KPSP: **${context.unscreenedCount} anak**\n` +
    `- Jadwal skrining terlambat: **${context.overdueCount} anak**\n` +
    `- Catatan SOAP tersimpan: **${context.totalSoapNotes}** • Janji temu mendatang: **${context.upcomingAppointmentsCount}**`;

  if (context.priorityChildren.length > 0) {
    const top = context.priorityChildren
      .slice(0, 3)
      .map((child, idx) => formatNakesChildLine(child, idx))
      .join('\n');
    text += `\n\n### Kasus Prioritas Teratas\n${top}`;
  }

  text +=
    '\n\n> **Tips:** Sebutkan nama orang tua/anak untuk melihat detail lengkap (status gizi Z-score WHO, riwayat & butir KPSP, imunisasi, tugas stimulasi, catatan SOAP, dan janji temu).';

  return {
    answer: text,
    topic: 'summary',
    selectedParents: context.parents,
    actions: [
      { id: 'open_dashboard', label: nakesLabels.open_dashboard },
      { id: 'open_consultation', label: nakesLabels.open_consultation },
    ],
  };
}

export function serializeNakesPatientsForModel(
  context: NakesPatientsContext,
  selectedParents: NakesParentSummary[],
) {
  return {
    today: context.generatedDateLabel,
    nakesName: context.nakesName ?? null,
    isVerified: context.isVerified,
    facility: context.facility ?? null,
    kpis: {
      totalParents: context.totalParents,
      totalChildren: context.totalChildren,
      priorityChildrenCount: context.priorityChildrenCount,
      penyimpanganCount: context.penyimpanganCount,
      meragukanCount: context.meragukanCount,
      sesuaiCount: context.sesuaiCount,
      unscreenedCount: context.unscreenedCount,
      overdueCount: context.overdueCount,
      nutritionRiskCount: context.nutritionRiskCount,
      overdueImmunizationChildrenCount: context.overdueImmunizationChildrenCount,
      totalSoapNotes: context.totalSoapNotes,
      upcomingAppointmentsCount: context.upcomingAppointmentsCount,
    },
    upcomingAppointments: context.upcomingAppointments.slice(0, 10),
    patients: selectedParents.slice(0, 15).map((parent) => ({
      parentName: parent.name,
      email: parent.email ?? null,
      location: [parent.village, parent.district, parent.regency, parent.province]
        .filter(Boolean)
        .join(', ') || null,
      isOnline: Boolean(parent.isOnline),
      priorityScore: parent.priorityScore,
      upcomingAppointments: parent.upcomingAppointments.slice(0, 5),
      children: parent.children.map((c) => ({
        name: c.name,
        gender: c.gender,
        birthDate: c.birthDate ?? null,
        ageInMonths: c.ageInMonths,
        weightKg: c.weightKg,
        heightCm: c.heightCm,
        headCircumferenceCm: c.headCircumferenceCm ?? null,
        birthWeightKg: c.birthWeightKg ?? null,
        birthHeightCm: c.birthHeightCm ?? null,
        birthHeadCircumferenceCm: c.birthHeadCircumferenceCm ?? null,
        gestationalAgeWeeks: c.gestationalAgeWeeks ?? null,
        hasNutritionRisk: c.hasNutritionRisk,
        anthropometryWho: {
          wfa: c.anthropometry.wfa
            ? { value: c.anthropometry.wfa.actualValue, unit: c.anthropometry.wfa.unit, zScore: c.anthropometry.wfa.zScore, label: c.anthropometry.wfa.labelId, tone: c.anthropometry.wfa.tone }
            : null,
          lhfa: c.anthropometry.lhfa
            ? { value: c.anthropometry.lhfa.actualValue, unit: c.anthropometry.lhfa.unit, zScore: c.anthropometry.lhfa.zScore, label: c.anthropometry.lhfa.labelId, tone: c.anthropometry.lhfa.tone }
            : null,
          wflh: c.anthropometry.wflh
            ? { value: c.anthropometry.wflh.actualValue, unit: c.anthropometry.wflh.unit, zScore: c.anthropometry.wflh.zScore, label: c.anthropometry.wflh.labelId, tone: c.anthropometry.wflh.tone }
            : null,
          hcfa: c.anthropometry.hcfa
            ? { value: c.anthropometry.hcfa.actualValue, unit: c.anthropometry.hcfa.unit, zScore: c.anthropometry.hcfa.zScore, label: c.anthropometry.hcfa.labelId, tone: c.anthropometry.hcfa.tone }
            : null,
          bmifa: c.anthropometry.bmifa
            ? { value: c.anthropometry.bmifa.actualValue, unit: c.anthropometry.bmifa.unit, zScore: c.anthropometry.bmifa.zScore, label: c.anthropometry.bmifa.labelId, tone: c.anthropometry.bmifa.tone }
            : null,
        },
        recentGrowthHistory: c.realGrowthHistory.slice(0, 6).map((g) => ({
          month: g.month,
          date: g.date ?? null,
          weightKg: g.weightKg,
          heightCm: g.heightCm,
          headCircumferenceCm: g.headCircumferenceCm ?? null,
          note: g.note ?? null,
        })),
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
              aiAnalysisExcerpt: c.latestScreening.aiAnalysisExcerpt ?? null,
            }
          : null,
        screeningHistory: c.screenings.slice(0, 8).map((s) => ({
          date: s.dateLabel,
          ageCategory: s.ageCategoryLabel,
          totalScore: s.totalScore,
          statusLabel: s.statusLabel,
        })),
        schedule: {
          kind: c.schedule.kind,
          nextDate: c.schedule.nextDateLabel,
          statusLabel: c.schedule.statusLabel,
        },
        immunization: c.immunization,
        soapNotes: c.soapNotes.slice(0, 5),
        tasks: c.tasks,
        followUpGuidance: c.followUpGuidance,
      })),
    })),
  };
}

export function formatNakesPatientsSource(context: NakesPatientsContext): {
  id: string;
  title: string;
  content: string;
} {
  if (!context.isVerified) {
    return {
      id: 'NAKES_PATIENTS',
      title: 'Ringkasan pasien dampingan Anda',
      content: 'Akun Tenaga Kesehatan belum terverifikasi SIP oleh Administrator.',
    };
  }
  const built = buildDeterministicNakesPatientsAnswer(context, 'ringkasan pasien dampingan');
  return {
    id: 'NAKES_PATIENTS',
    title: 'Ringkasan pasien dampingan Anda',
    content: built.answer,
  };
}
