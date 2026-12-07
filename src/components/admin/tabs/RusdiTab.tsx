import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, CheckCircle2, Database, Loader2, Power, RefreshCw, ThumbsDown, ThumbsUp, AlertTriangle } from 'lucide-react';
import { UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import ChartA11yWrapper from '../../ui/ChartA11yWrapper';
import ResponsiveTable from '../../ui/ResponsiveTable';
import ConfirmModal from '../components/ConfirmModal';
import { ToastTone } from '../components/AdminToast';
import { adminApiFetch, formatDateTimeId, writeAdminLog } from '../lib/adminActions';

interface RusdiStatsPayload {
  enabled: boolean;
  databaseConnected: boolean;
  databaseMessage?: string;
  snapshot: {
    version: string;
    documentCount: number;
    formCount: number;
    totalQuestions: number;
  };
  feedback: {
    total: number;
    helpful: number;
    notHelpful: number;
    helpfulRatePct: number;
    reasons: Record<string, number>;
    weeklyTrend: Array<{ week: string; total: number; helpful: number }>;
  } | null;
  releases: Array<{
    id: string;
    embeddingModel: string;
    embeddingDimensions: number;
    active: boolean;
    publishedAt: string;
    docCount: number;
    chunkCount: number;
  }>;
}

interface RusdiTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
}

export default function RusdiTab({ userProfile, pushToast }: RusdiTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [stats, setStats] = useState<RusdiStatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggleConfirmOpen, setToggleConfirmOpen] = useState(false);
  const [toggling, setToggling] = useState(false);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminApiFetch<RusdiStatsPayload>('/rusdi/stats');
    if (res.ok && res.data) {
      setStats(res.data);
    } else {
      setError(res.error || 'Gagal memuat statistik Kinar.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleToggleRusdi = async (reason: string) => {
    if (!stats) return;
    setToggling(true);
    const nextEnabled = !stats.enabled;
    const res = await adminApiFetch<{ enabled: boolean }>('/rusdi/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled: nextEnabled }),
    });
    if (res.ok) {
      await writeAdminLog({
        action: 'TOGGLE_RUSDI',
        adminProfile: userProfile,
        targetType: 'system',
        details: { enabled: nextEnabled, reason },
      }).catch(() => {});
      pushToast(`Kinar AI ${nextEnabled ? 'diaktifkan' : 'dinonaktifkan'}`, nextEnabled ? 'success' : 'warning');
      setToggleConfirmOpen(false);
      await loadStats();
    } else {
      pushToast('Gagal mengubah status Kinar', 'error', res.error);
    }
    setToggling(false);
  };

  if (loading && !stats) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Runtime Toggle */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.rusdi.title')}</h2>
            <p className="text-xs text-slate-500">
              {isEn
                ? 'Aggregated feedback metrics and knowledge release status (no user chat content is stored or shown).'
                : 'Agregat umpan balik dan rilis pengetahuan aktif (tanpa menampilkan isi percakapan pengguna).'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {stats && (
            <button
              type="button"
              onClick={() => setToggleConfirmOpen(true)}
              className={`min-h-11 px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                stats.enabled
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-800 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300'
              }`}
            >
              <Power className="w-4 h-4" aria-hidden="true" />
              Kinar: {stats.enabled ? 'AKTIF' : 'NONAKTIF'}
            </button>
          )}
          <button
            type="button"
            onClick={loadStats}
            aria-label={isEn ? 'Refresh Kinar stats' : 'Muat ulang statistik Kinar'}
            className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {stats && (
        <>
          {stats.databaseMessage && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{stats.databaseMessage}</span>
            </div>
          )}

          {/* Feedback KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[24px] p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Total Umpan Balik</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {stats.feedback ? stats.feedback.total : '—'}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[24px] p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <ThumbsUp className="w-3.5 h-3.5 text-emerald-500" /> Rasio Membantu
              </p>
              <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {stats.feedback ? `${stats.feedback.helpfulRatePct}%` : '—'}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[24px] p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <ThumbsDown className="w-3.5 h-3.5 text-rose-500" /> Tidak Membantu
              </p>
              <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                {stats.feedback ? stats.feedback.notHelpful : '—'}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[24px] p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <Database className="w-3.5 h-3.5 text-[#0F766E]" /> Snapshot Pengetahuan
              </p>
              <p className="text-sm font-extrabold font-mono text-slate-900 dark:text-white mt-1 truncate">
                {stats.snapshot.version}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {stats.snapshot.documentCount} dok · {stats.snapshot.formCount} form ({stats.snapshot.totalQuestions} soal)
              </p>
            </div>
          </div>

          {stats.feedback && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm">
                <h3 className="font-bold text-slate-900 dark:text-white text-base mb-4">Alasan Umpan Balik Negatif</h3>
                <div className="space-y-2.5">
                  {[
                    ['incorrect', 'Informasi Tidak Tepat (incorrect)'],
                    ['unclear', 'Jawaban Kurang Jelas (unclear)'],
                    ['missing_source', 'Sumber Tidak Tersedia (missing_source)'],
                    ['other', 'Lainnya (other)'],
                  ].map(([k, label]) => (
                    <div key={k} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{label}</span>
                      <span className="font-extrabold text-rose-600 dark:text-rose-400">
                        {stats.feedback!.reasons[k] || 0}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-5 sm:p-6 shadow-sm">
                <h3 className="font-bold text-slate-900 dark:text-white text-base mb-4">Tren Mingguan (8 Minggu Terakhir)</h3>
                <ChartA11yWrapper
                  summaryLabel={
                    isEn
                      ? `Kinar AI feedback trend over the last 8 weeks: ${stats.feedback.total} total feedback, ${stats.feedback.helpfulRatePct}% helpful.`
                      : `Tren umpan balik Kinar AI 8 minggu terakhir: ${stats.feedback.total} total umpan balik, ${stats.feedback.helpfulRatePct}% membantu.`
                  }
                  tableCaption={isEn ? 'Kinar AI Weekly Feedback Trend' : 'Data Tren Mingguan Umpan Balik Kinar AI'}
                  columns={[
                    { key: 'week', header: isEn ? 'Week' : 'Minggu', render: (row) => row.week },
                    { key: 'total', header: 'Total', render: (row) => row.total, align: 'right' },
                    { key: 'helpful', header: isEn ? 'Helpful' : 'Membantu', render: (row) => row.helpful, align: 'right' },
                  ]}
                  rows={stats.feedback.weeklyTrend}
                  getRowKey={(row) => row.week}
                >
                  <div className="h-[220px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.feedback.weeklyTrend}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis dataKey="week" minTickGap={16} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="total" name="Total" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="helpful" name="Membantu" fill="#10B981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartA11yWrapper>
              </div>
            </div>
          )}

          {/* Knowledge Releases Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-5 sm:p-6 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white text-base mb-4">Riwayat Rilis Pengetahuan (PostgreSQL)</h3>
            {stats.releases.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada rilis PostgreSQL yang terbaca. Kinar menggunakan snapshot lokal ({stats.snapshot.version}).</p>
            ) : (
              <ResponsiveTable ariaLabel={isEn ? 'Knowledge base releases history' : 'Tabel riwayat rilis pengetahuan PostgreSQL'}>
                <table className="w-full min-w-[560px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase">
                      <th className="py-2 px-3">Release ID</th>
                      <th className="py-2 px-3">Embedding</th>
                      <th className="py-2 px-3">Dokumen / Chunk</th>
                      <th className="py-2 px-3">Diterbitkan</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {stats.releases.map((rel) => (
                      <tr key={rel.id}>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">{rel.id}</td>
                        <td className="py-2.5 px-3">{rel.embeddingModel} ({rel.embeddingDimensions}d)</td>
                        <td className="py-2.5 px-3">{rel.docCount} / {rel.chunkCount}</td>
                        <td className="py-2.5 px-3 text-slate-500">{formatDateTimeId(rel.publishedAt)}</td>
                        <td className="py-2.5 px-3">
                          {rel.active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Aktif
                            </span>
                          ) : (
                            <span className="text-slate-400">Arsip</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTable>
            )}
          </div>
        </>
      )}

      <ConfirmModal
        open={toggleConfirmOpen}
        title={stats?.enabled ? 'Nonaktifkan Kinar AI?' : 'Aktifkan Kinar AI?'}
        description={
          stats?.enabled
            ? 'Chatbot Kinar akan sementara mengembalikan status tidak tersedia bagi pengguna hingga diaktifkan kembali.'
            : 'Chatbot Kinar akan kembali melayani pertanyaan pengguna.'
        }
        confirmLabel={stats?.enabled ? 'Nonaktifkan' : 'Aktifkan'}
        tone={stats?.enabled ? 'warning' : 'primary'}
        requireReason
        loading={toggling}
        onCancel={() => setToggleConfirmOpen(false)}
        onConfirm={handleToggleRusdi}
      />
    </div>
  );
}
