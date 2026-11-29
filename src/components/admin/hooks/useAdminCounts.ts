import { useCallback, useEffect, useState } from 'react';
import { collection, getCountFromServer, query, Timestamp, where } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { AgeCategory } from '../../../types';

export type AnalyticsPeriod = 7 | 30 | 90;

export interface CoreAdminStats {
  totalOrangTua: number;
  totalAnak: number;
  totalNakesVerified: number;
  totalNakesPending: number;
  totalScreenings: number;
  outcomeAppropriate: number;
  outcomeDoubtful: number;
  outcomeDeviation: number;
  openTickets: number;
  pendingDataRequests: number;
  fetchedAt: number;
}

export interface PeriodAnalyticsData {
  periodDays: AnalyticsPeriod;
  currentScreenings: number;
  previousScreenings: number;
  currentParents: number;
  previousParents: number;
  activeUsers7d: number;
  activeUsers30d: number;
  boysCount: number;
  girlsCount: number;
  outcomeAppropriate: number;
  outcomeDoubtful: number;
  outcomeDeviation: number;
  buckets: Array<{
    label: string;
    screenings: number;
    parents: number;
  }>;
  fetchedAt: number;
}

export interface AgeCategoryOutcomeRow {
  ageCategory: AgeCategory;
  label: string;
  appropriate: number;
  doubtful: number;
  deviation: number;
  total: number;
}

export const ALL_AGE_CATEGORIES: AgeCategory[] = [
  '3_bulan', '6_bulan', '9_bulan', '12_bulan', '15_bulan', '18_bulan',
  '21_bulan', '24_bulan', '30_bulan', '36_bulan', '42_bulan', '48_bulan',
  '54_bulan', '60_bulan', '66_bulan', '72_bulan',
];

const CACHE_TTL_MS = 5 * 60 * 1000;
let coreStatsCache: CoreAdminStats | null = null;
const periodCache = new Map<AnalyticsPeriod, PeriodAnalyticsData>();
let ageBreakdownCache: { data: AgeCategoryOutcomeRow[]; fetchedAt: number } | null = null;

async function safeCount(q: any): Promise<number> {
  try {
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch {
    return 0;
  }
}

// Compute start-of-day in WIB (UTC+7)
function wibStartOfDay(offsetDays: number): Date {
  const wibOffsetMs = 7 * 3600 * 1000;
  const nowWib = new Date(Date.now() + wibOffsetMs);
  nowWib.setUTCHours(0, 0, 0, 0);
  nowWib.setUTCDate(nowWib.getUTCDate() + offsetDays);
  return new Date(nowWib.getTime() - wibOffsetMs);
}

function formatBucketLabel(start: Date, isDaily: boolean): string {
  const wib = new Date(start.getTime() + 7 * 3600 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  return isDaily ? `${dd}/${mm}` : `${dd}/${mm}`;
}

export function invalidateAdminCountCaches() {
  coreStatsCache = null;
  periodCache.clear();
  ageBreakdownCache = null;
}

export function useCoreAdminStats() {
  const [stats, setStats] = useState<CoreAdminStats | null>(coreStatsCache);
  const [loading, setLoading] = useState(!coreStatsCache);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async (force = false) => {
    if (!force && coreStatsCache && Date.now() - coreStatsCache.fetchedAt < CACHE_TTL_MS) {
      setStats(coreStatsCache);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const usersCol = collection(db, 'users');
      const childrenCol = collection(db, 'childProfiles');
      const resultsCol = collection(db, 'questionnaireResults');
      const ticketsCol = collection(db, 'supportTickets');
      const dataReqCol = collection(db, 'dataRequests');

      const [
        totalOrangTua,
        totalAnak,
        totalNakesVerified,
        totalNakesPending,
        totalScreenings,
        outcomeAppropriate,
        outcomeDoubtful,
        outcomeDeviation,
        openTickets,
        pendingDataRequests,
      ] = await Promise.all([
        safeCount(query(usersCol, where('role', '==', 'orang_tua'))),
        safeCount(query(childrenCol)),
        safeCount(query(usersCol, where('role', '==', 'nakes'), where('isVerified', '==', true))),
        safeCount(query(usersCol, where('role', '==', 'nakes'), where('isVerified', '==', false))),
        safeCount(query(resultsCol)),
        safeCount(query(resultsCol, where('totalScore', '>=', 9))),
        safeCount(query(resultsCol, where('totalScore', '>=', 7), where('totalScore', '<=', 8))),
        safeCount(query(resultsCol, where('totalScore', '<', 7))),
        safeCount(query(ticketsCol, where('status', '==', 'open'))),
        safeCount(query(dataReqCol, where('status', '==', 'pending'))),
      ]);

      const next: CoreAdminStats = {
        totalOrangTua,
        totalAnak,
        totalNakesVerified,
        totalNakesPending,
        totalScreenings,
        outcomeAppropriate,
        outcomeDoubtful,
        outcomeDeviation,
        openTickets,
        pendingDataRequests,
        fetchedAt: Date.now(),
      };
      coreStatsCache = next;
      setStats(next);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat statistik ringkas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats(false);
  }, [fetchStats]);

  return { stats, loading, error, refresh: () => fetchStats(true) };
}

export function usePeriodAnalytics(periodDays: AnalyticsPeriod) {
  const [data, setData] = useState<PeriodAnalyticsData | null>(periodCache.get(periodDays) || null);
  const [loading, setLoading] = useState(!periodCache.has(periodDays));
  const [error, setError] = useState<string | null>(null);

  const fetchPeriod = useCallback(
    async (force = false) => {
      const cached = periodCache.get(periodDays);
      if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        setData(cached);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const usersCol = collection(db, 'users');
        const childrenCol = collection(db, 'childProfiles');
        const resultsCol = collection(db, 'questionnaireResults');

        const periodStart = wibStartOfDay(-(periodDays - 1));
        const prevStart = wibStartOfDay(-(periodDays * 2 - 1));
        const tomorrow = wibStartOfDay(1);
        const active7Start = wibStartOfDay(-6);
        const active30Start = wibStartOfDay(-29);

        // Build 6–7 buckets for smooth trend chart without excessive query fan-out
        const bucketCount = periodDays === 7 ? 7 : periodDays === 30 ? 6 : 6;
        const stepDays = periodDays === 7 ? 1 : periodDays === 30 ? 5 : 15;
        const bucketSpecs = Array.from({ length: bucketCount }, (_, i) => {
          const offsetStart = -(periodDays - 1) + i * stepDays;
          const offsetEnd = i === bucketCount - 1 ? 1 : offsetStart + stepDays;
          const start = wibStartOfDay(offsetStart);
          const end = wibStartOfDay(offsetEnd);
          return { start, end, label: formatBucketLabel(start, stepDays === 1) };
        });

        const [
          currentScreenings,
          previousScreenings,
          currentParents,
          previousParents,
          activeUsers7d,
          activeUsers30d,
          boysCount,
          girlsCount,
          outcomeAppropriate,
          outcomeDoubtful,
          outcomeDeviation,
          bucketResults,
        ] = await Promise.all([
          safeCount(query(resultsCol, where('createdAt', '>=', Timestamp.fromDate(periodStart)), where('createdAt', '<', Timestamp.fromDate(tomorrow)))),
          safeCount(query(resultsCol, where('createdAt', '>=', Timestamp.fromDate(prevStart)), where('createdAt', '<', Timestamp.fromDate(periodStart)))),
          safeCount(query(usersCol, where('role', '==', 'orang_tua'), where('createdAt', '>=', periodStart.toISOString()), where('createdAt', '<', tomorrow.toISOString()))),
          safeCount(query(usersCol, where('role', '==', 'orang_tua'), where('createdAt', '>=', prevStart.toISOString()), where('createdAt', '<', periodStart.toISOString()))),
          safeCount(query(usersCol, where('role', '==', 'orang_tua'), where('lastActive', '>=', Timestamp.fromDate(active7Start)))),
          safeCount(query(usersCol, where('role', '==', 'orang_tua'), where('lastActive', '>=', Timestamp.fromDate(active30Start)))),
          safeCount(query(childrenCol, where('gender', '==', 'Laki-laki'))),
          safeCount(query(childrenCol, where('gender', '==', 'Perempuan'))),
          safeCount(query(resultsCol, where('totalScore', '>=', 9))),
          safeCount(query(resultsCol, where('totalScore', '>=', 7), where('totalScore', '<=', 8))),
          safeCount(query(resultsCol, where('totalScore', '<', 7))),
          Promise.all(
            bucketSpecs.map(async (b) => {
              const [screenings, parents] = await Promise.all([
                safeCount(query(resultsCol, where('createdAt', '>=', Timestamp.fromDate(b.start)), where('createdAt', '<', Timestamp.fromDate(b.end)))),
                safeCount(query(usersCol, where('role', '==', 'orang_tua'), where('createdAt', '>=', b.start.toISOString()), where('createdAt', '<', b.end.toISOString()))),
              ]);
              return { label: b.label, screenings, parents };
            }),
          ),
        ]);

        const next: PeriodAnalyticsData = {
          periodDays,
          currentScreenings,
          previousScreenings,
          currentParents,
          previousParents,
          activeUsers7d,
          activeUsers30d,
          boysCount,
          girlsCount,
          outcomeAppropriate,
          outcomeDoubtful,
          outcomeDeviation,
          buckets: bucketResults,
          fetchedAt: Date.now(),
        };
        periodCache.set(periodDays, next);
        setData(next);
      } catch (err: any) {
        setError(err?.message || 'Gagal memuat analitik periode. Pastikan indeks Firestore telah terpasang.');
      } finally {
        setLoading(false);
      }
    },
    [periodDays],
  );

  useEffect(() => {
    fetchPeriod(false);
  }, [fetchPeriod]);

  return { data, loading, error, refresh: () => fetchPeriod(true) };
}

export function useAgeCategoryBreakdown() {
  const [rows, setRows] = useState<AgeCategoryOutcomeRow[] | null>(ageBreakdownCache?.data || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    if (!force && ageBreakdownCache && Date.now() - ageBreakdownCache.fetchedAt < CACHE_TTL_MS) {
      setRows(ageBreakdownCache.data);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const resultsCol = collection(db, 'questionnaireResults');
      const data = await Promise.all(
        ALL_AGE_CATEGORIES.map(async (ageCategory) => {
          const [appropriate, doubtful, deviation] = await Promise.all([
            safeCount(query(resultsCol, where('ageCategory', '==', ageCategory), where('totalScore', '>=', 9))),
            safeCount(query(resultsCol, where('ageCategory', '==', ageCategory), where('totalScore', '>=', 7), where('totalScore', '<=', 8))),
            safeCount(query(resultsCol, where('ageCategory', '==', ageCategory), where('totalScore', '<', 7))),
          ]);
          return {
            ageCategory,
            label: `${ageCategory.replace('_bulan', '')} Bln`,
            appropriate,
            doubtful,
            deviation,
            total: appropriate + doubtful + deviation,
          };
        }),
      );
      ageBreakdownCache = { data, fetchedAt: Date.now() };
      setRows(data);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat rincian usia. Pastikan indeks komposit (ageCategory, totalScore) aktif.');
    } finally {
      setLoading(false);
    }
  }, []);

  return { rows, loading, error, load };
}
