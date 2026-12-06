import React, { useEffect, useState } from 'react';
import { collection, getCountFromServer, query, where } from 'firebase/firestore';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { db } from '../../../lib/firebase';
import { UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import DisclaimerNote from '../../domain/DisclaimerNote';
import ChartA11yWrapper from '../../ui/ChartA11yWrapper';
import ResponsiveTable from '../../ui/ResponsiveTable';
import SegmentedTabs from '../../ui/SegmentedTabs';
import {
  AnalyticsPeriod,
  useAgeCategoryBreakdown,
  usePeriodAnalytics,
} from '../hooks/useAdminCounts';
import { ToastTone } from '../components/AdminToast';
import { exportToCsv, fetchWilayahCached, WilayahItem, writeAdminLog } from '../lib/adminActions';

const OUTCOME_COLORS = ['#10B981', '#F59E0B', '#F43F5E'];

interface RegionCountRow {
  code: string;
  name: string;
  parents: number;
  nakes: number;
}

interface AnalyticsTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
}

export default function AnalyticsTab({ userProfile, pushToast }: AnalyticsTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [section, setSection] = useState<'screening' | 'region'>('screening');
  const [period, setPeriod] = useState<AnalyticsPeriod>(30);
  const { data, loading, error, refresh } = usePeriodAnalytics(period);
  const ageBreakdown = useAgeCategoryBreakdown();

  // EF-07: Regional count state (loaded on demand)
  const [regionRows, setRegionRows] = useState<RegionCountRow[]>([]);
  const [loadingRegions, setLoadingRegions] = useState(false);
  const [expandedProvCode, setExpandedProvCode] = useState<string | null>(null);
  const [regencyRows, setRegencyRows] = useState<Record<string, RegionCountRow[]>>({});
  const [loadingRegencyCode, setLoadingRegencyCode] = useState<string | null>(null);

  const loadProvincesCounts = async () => {
    setLoadingRegions(true);
    try {
      const provs: WilayahItem[] = await fetchWilayahCached('/api/wilayah/provinces');
      const usersCol = collection(db, 'users');
      const results = await Promise.all(
        provs.map(async (p) => {
          const [pSnap, nSnap] = await Promise.all([
            getCountFromServer(query(usersCol, where('role', '==', 'orang_tua'), where('province', '==', p.name))).catch(() => null),
            getCountFromServer(query(usersCol, where('role', '==', 'nakes'), where('isVerified', '==', true), where('province', '==', p.name))).catch(() => null),
          ]);
          return {
            code: p.code,
            name: p.name,
            parents: pSnap?.data().count ?? 0,
            nakes: nSnap?.data().count ?? 0,
          };
        }),
      );
      results.sort((a, b) => b.parents - a.parents || b.nakes - a.nakes || a.name.localeCompare(b.name));
      setRegionRows(results);
    } catch (err: any) {
      pushToast('Gagal memuat sebaran provinsi', 'error', err?.message);
    } finally {
      setLoadingRegions(false);
    }
  };

  useEffect(() => {
    if (section === 'region' && regionRows.length === 0 && !loadingRegions) {
      loadProvincesCounts();
    }
  }, [section]);

  const toggleProvinceDrilldown = async (prov: RegionCountRow) => {
    if (expandedProvCode === prov.code) {
      setExpandedProvCode(null);
      return;
    }
    setExpandedProvCode(prov.code);
    if (regencyRows[prov.code]) return;

    setLoadingRegencyCode(prov.code);
    try {
      const regs = await fetchWilayahCached(`/api/wilayah/regencies/${prov.code}`);
      const usersCol = collection(db, 'users');
      const rows = await Promise.all(
        regs.map(async (r) => {
          const [pSnap, nSnap] = await Promise.all([
            getCountFromServer(query(usersCol, where('role', '==', 'orang_tua'), where('regency', '==', r.name))).catch(() => null),
            getCountFromServer(query(usersCol, where('role', '==', 'nakes'), where('isVerified', '==', true), where('regency', '==', r.name))).catch(() => null),
          ]);
          return {
            code: r.code,
            name: r.name,
            parents: pSnap?.data().count ?? 0,
            nakes: nSnap?.data().count ?? 0,
          };
        }),
      );
      rows.sort((a, b) => b.parents - a.parents || b.nakes - a.nakes);
      setRegencyRows((prev) => ({ ...prev, [prov.code]: rows }));
    } catch (err: any) {
      pushToast('Gagal memuat rincian kabupaten/kota', 'error', err?.message);
    } finally {
      setLoadingRegencyCode(null);
    }
  };

  const pctChange = (curr: number, prev: number) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };

  const handleExportTrendCsv = async () => {
    if (!data) return;
    exportToCsv(
      `kindo-analytics-${period}d-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Periode', 'Skrining KPSP', 'Pendaftaran Orang Tua'],
      data.buckets.map((b) => [b.label, b.screenings, b.parents]),
    );
    await writeAdminLog({
      action: 'EXPORT_DATA',
      adminProfile: userProfile,
      targetType: 'system',
      details: { exportType: 'analytics_trend_csv', periodDays: period },
    }).catch(() => {});
    pushToast('Data tren analitik diekspor ke CSV', 'success');
  };

  const outcomePie = data
    ? [
        { name: isEn ? 'Appropriate (9-10)' : 'Sesuai (9–10)', value: data.outcomeAppropriate },
        { name: isEn ? 'Doubtful (7-8)' : 'Meragukan (7–8)', value: data.outcomeDoubtful },
        { name: isEn ? 'Deviation (<7)' : 'Penyimpangan (<7)', value: data.outcomeDeviation },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Section switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          ariaLabel={isEn ? 'Analytics sections' : 'Bagian analitik'}
          mode="tabs"
          wrap
          value={section}
          onChange={setSection}
          items={[
            {
              id: 'screening',
              label: isEn ? 'Screening & Demographics' : 'Analitik Skrining',
              icon: BarChart3,
            },
            {
              id: 'region',
              label: isEn ? 'Regional Coverage' : 'Cakupan Wilayah',
              icon: MapPin,
            },
          ]}
        />

        {section === 'screening' && (
          <div className="flex flex-wrap items-center gap-2">
            {([7, 30, 90] as AnalyticsPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
                className={`min-h-11 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  period === p
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {p} {isEn ? 'Days' : 'Hari'}
              </button>
            ))}
            <button
              type="button"
              onClick={handleExportTrendCsv}
              disabled={!data}
              className="min-h-11 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" /> CSV
            </button>
            <button
              type="button"
              onClick={refresh}
              aria-label={isEn ? 'Refresh analytics' : 'Muat ulang analitik'}
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {section === 'screening' ? (
        <>
          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {loading && !data ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
            </div>
          ) : (
            data && (
              <>
                {/* Period Comparison Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      title: `Skrining (${period} Hari)`,
                      val: data.currentScreenings,
                      delta: pctChange(data.currentScreenings, data.previousScreenings),
                      sub: `Periode sebelumnya: ${data.previousScreenings}`,
                    },
                    {
                      title: `Orang Tua Baru (${period} Hari)`,
                      val: data.currentParents,
                      delta: pctChange(data.currentParents, data.previousParents),
                      sub: `Periode sebelumnya: ${data.previousParents}`,
                    },
                    {
                      title: 'Pengguna Aktif (7 / 30 Hr)',
                      val: `${data.activeUsers7d} / ${data.activeUsers30d}`,
                      delta: null,
                      sub: 'Berdasarkan lastActive',
                    },
                    {
                      title: 'Demografi Balita (L / P)',
                      val: `${data.boysCount} / ${data.girlsCount}`,
                      delta: null,
                      sub: `Total: ${data.boysCount + data.girlsCount} anak`,
                    },
                  ].map((c) => (
                    <div
                      key={c.title}
                      className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[24px] p-5 shadow-sm"
                    >
                      <p className="text-xs font-semibold text-slate-500">{c.title}</p>
                      <div className="flex items-baseline justify-between mt-1">
                        <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{c.val}</p>
                        {c.delta !== null && (
                          <span
                            className={`text-xs font-bold inline-flex items-center gap-0.5 ${
                              c.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {c.delta >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                            {c.delta >= 0 ? `+${c.delta}%` : `${c.delta}%`}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{c.sub}</p>
                    </div>
                  ))}
                </div>

                {/* Trend & Outcome Donut */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-5 sm:p-6 shadow-sm">
                    <h3 className="font-bold text-slate-900 dark:text-white text-base mb-4">
                      Tren Skrining &amp; Pendaftaran ({period} Hari Terakhir · WIB)
                    </h3>
                    <ChartA11yWrapper
                      summaryLabel={
                        isEn
                          ? `Screening and parent registration trend over the last ${period} days: ${data.currentScreenings} screenings and ${data.currentParents} new parents.`
                          : `Tren skrining dan pendaftaran orang tua ${period} hari terakhir: ${data.currentScreenings} skrining dan ${data.currentParents} orang tua baru.`
                      }
                      tableCaption={isEn ? 'Screening & Registration Trend Data' : 'Data Tren Skrining & Pendaftaran'}
                      columns={[
                        { key: 'label', header: isEn ? 'Period' : 'Periode', render: (b) => b.label },
                        { key: 'screenings', header: 'Skrining KPSP', render: (b) => b.screenings, align: 'right' },
                        { key: 'parents', header: isEn ? 'New Parents' : 'Orang Tua Baru', render: (b) => b.parents, align: 'right' },
                      ]}
                      rows={data.buckets}
                      getRowKey={(b, idx) => `${b.label}-${idx}`}
                    >
                      <div className="h-[270px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={data.buckets} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                            <XAxis dataKey="label" minTickGap={24} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                            <Tooltip contentStyle={{ borderRadius: '14px', border: 'none' }} />
                            <Legend />
                            <Area type="monotone" dataKey="screenings" name="Skrining KPSP" stroke="#0F766E" fill="#0F766E" fillOpacity={0.18} strokeWidth={2.5} />
                            <Area type="monotone" dataKey="parents" name="Orang Tua Baru" stroke="#3B82F6" strokeDasharray="5 3" fill="#3B82F6" fillOpacity={0.12} strokeWidth={2} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </ChartA11yWrapper>
                  </div>

                  <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-5 sm:p-6 shadow-sm">
                    <h3 className="font-bold text-slate-900 dark:text-white text-base mb-4">
                      Distribusi Hasil Skrining KPSP
                    </h3>
                    <ChartA11yWrapper
                      summaryLabel={
                        isEn
                          ? `KPSP outcome distribution: ${data.outcomeAppropriate} appropriate, ${data.outcomeDoubtful} doubtful, ${data.outcomeDeviation} deviation.`
                          : `Distribusi hasil skrining KPSP: ${data.outcomeAppropriate} sesuai, ${data.outcomeDoubtful} meragukan, ${data.outcomeDeviation} penyimpangan.`
                      }
                      tableCaption={isEn ? 'KPSP Screening Outcome Distribution' : 'Data Distribusi Hasil Skrining KPSP'}
                      columns={[
                        { key: 'name', header: isEn ? 'Category' : 'Kategori', render: (row) => row.name },
                        { key: 'value', header: isEn ? 'Count' : 'Jumlah', render: (row) => row.value, align: 'right' },
                      ]}
                      rows={outcomePie}
                      getRowKey={(row) => row.name}
                    >
                      <div className="h-[270px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={outcomePie}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={58}
                              outerRadius={92}
                              paddingAngle={3}
                            >
                              {outcomePie.map((_, idx) => (
                                <Cell key={idx} fill={OUTCOME_COLORS[idx % OUTCOME_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </ChartA11yWrapper>
                  </div>
                </div>

                {/* On-demand 16 Age Categories Stacked Bar */}
                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-5 sm:p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-base">
                        Hasil Skrining per Kelompok Usia (16 Kategori KPSP)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Dimuat sesuai permintaan dengan <code>getCountFromServer</code> untuk menghemat kuota baca.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ageBreakdown.loading}
                      onClick={() => ageBreakdown.load(Boolean(ageBreakdown.rows))}
                      className="min-h-11 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {ageBreakdown.loading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                      {ageBreakdown.rows ? 'Muat Ulang Rincian Usia' : 'Muat Rincian 16 Usia'}
                    </button>
                  </div>

                  {ageBreakdown.error && (
                    <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">{ageBreakdown.error}</p>
                  )}

                  {ageBreakdown.rows && (
                    <ChartA11yWrapper
                      summaryLabel={
                        isEn
                          ? `KPSP screening outcomes across ${ageBreakdown.rows.length} age categories.`
                          : `Hasil skrining KPSP pada ${ageBreakdown.rows.length} kelompok usia.`
                      }
                      tableCaption={isEn ? 'KPSP Results by Age Category' : 'Tabel Hasil Skrining per Kelompok Usia'}
                      columns={[
                        { key: 'label', header: isEn ? 'Age' : 'Usia', render: (row) => row.label },
                        { key: 'appropriate', header: isEn ? 'Appropriate' : 'Sesuai', render: (row) => row.appropriate, align: 'right' },
                        { key: 'doubtful', header: isEn ? 'Doubtful' : 'Meragukan', render: (row) => row.doubtful, align: 'right' },
                        { key: 'deviation', header: isEn ? 'Deviation' : 'Penyimpangan', render: (row) => row.deviation, align: 'right' },
                      ]}
                      rows={ageBreakdown.rows}
                      getRowKey={(row) => row.label}
                    >
                      <div className="h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={ageBreakdown.rows} margin={{ top: 10, right: 16, left: -16, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                            <XAxis dataKey="label" minTickGap={16} tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                            <Tooltip contentStyle={{ borderRadius: '14px', border: 'none' }} />
                            <Legend />
                            <Bar dataKey="appropriate" stackId="a" name="Sesuai (9–10)" fill="#10B981" />
                            <Bar dataKey="doubtful" stackId="a" name="Meragukan (7–8)" fill="#F59E0B" />
                            <Bar dataKey="deviation" stackId="a" name="Penyimpangan (<7)" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </ChartA11yWrapper>
                  )}
                </div>

                <DisclaimerNote />
              </>
            )
          )}
        </>
      ) : (
        /* EF-07: Regional Coverage Drill-down */
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Sebaran Orang Tua vs Nakes Terverifikasi per Wilayah (EF-07)
              </h3>
              <p className="text-xs text-slate-500">
                Klik provinsi untuk membuka drill-down Kabupaten/Kota. Wilayah dengan orang tua tetapi tanpa Nakes disorot otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={loadProvincesCounts}
              disabled={loadingRegions}
              className="min-h-11 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingRegions ? 'animate-spin' : ''}`} aria-hidden="true" />
              {t('admin.refresh')}
            </button>
          </div>

          {loadingRegions ? (
            <div className="flex justify-center py-14">
              <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
            </div>
          ) : (
            <ResponsiveTable ariaLabel={isEn ? 'Regional coverage by province' : 'Tabel sebaran cakupan wilayah per provinsi'}>
              <table className="w-full min-w-[540px] text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <th className="py-2.5 px-3">Wilayah</th>
                    <th className="py-2.5 px-3 text-right">Orang Tua</th>
                    <th className="py-2.5 px-3 text-right">Nakes Aktif</th>
                    <th className="py-2.5 px-3 text-right">Rasio Cakupan</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {regionRows
                    .filter((r) => r.parents > 0 || r.nakes > 0)
                    .concat(regionRows.filter((r) => r.parents === 0 && r.nakes === 0).slice(0, 8))
                    .map((prov) => {
                      const gap = prov.parents > 0 && prov.nakes === 0;
                      const expanded = expandedProvCode === prov.code;
                      return (
                        <React.Fragment key={prov.code}>
                          <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="py-1.5 px-2 font-semibold text-slate-900 dark:text-white">
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() => toggleProvinceDrilldown(prov)}
                                className="min-h-11 px-2 py-1.5 rounded-xl flex items-center gap-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {expanded ? <ChevronDown className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />}
                                <span>{prov.name}</span>
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold">{prov.parents}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-[#0F766E] dark:text-teal-400">{prov.nakes}</td>
                            <td className="py-2.5 px-3 text-right text-xs text-slate-500">
                              {prov.nakes > 0 ? `${(prov.parents / prov.nakes).toFixed(1)} : 1` : prov.parents > 0 ? '∞' : '-'}
                            </td>
                            <td className="py-2.5 px-3">
                              {gap ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Tanpa Nakes
                                </span>
                              ) : prov.nakes > 0 ? (
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                  Terjangkau
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">Belum ada pengguna</span>
                              )}
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="bg-slate-50/80 dark:bg-slate-800/30">
                              <td colSpan={5} className="p-3 pl-6 sm:pl-8">
                                {loadingRegencyCode === prov.code ? (
                                  <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat kabupaten/kota...
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    {(regencyRows[prov.code] || [])
                                      .filter((r) => r.parents > 0 || r.nakes > 0)
                                      .map((reg) => (
                                        <div
                                          key={reg.code}
                                          className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900 px-3 py-2.5 rounded-xl border border-slate-100 dark:border-slate-800"
                                        >
                                          <span className="font-semibold text-slate-700 dark:text-slate-200">{reg.name}</span>
                                          <div className="flex flex-wrap items-center gap-3">
                                            <span>Orang Tua: <strong>{reg.parents}</strong></span>
                                            <span>Nakes: <strong className="text-[#0F766E]">{reg.nakes}</strong></span>
                                            {reg.parents > 0 && reg.nakes === 0 && (
                                              <span className="text-rose-600 font-bold">Butuh Nakes</span>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    {(regencyRows[prov.code] || []).every((r) => r.parents === 0 && r.nakes === 0) && (
                                      <p className="text-xs text-slate-500">Belum ada pengguna terdaftar pada kabupaten/kota di provinsi ini.</p>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                </tbody>
              </table>
            </ResponsiveTable>
          )}
        </div>
      )}
    </div>
  );
}
