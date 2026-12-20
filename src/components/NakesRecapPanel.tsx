import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Baby,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Scale,
  Search,
  Syringe,
  Users,
  X,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useLanguage } from '../contexts/LanguageContext';
import StatusBadge, { getKpspStatusInfo } from './domain/StatusBadge';
import {
  buildNakesRecapDataset,
  downloadRecapCsv,
  downloadRecapExcel,
  downloadRecapPdf,
  filterRecapRows,
  type NakesRecapRow,
  type RecapFilterKey,
  type RecapParentInput,
} from '../lib/nakesRecap';
import type { UserProfile } from '../types';

interface NakesRecapPanelProps {
  nakesProfile: UserProfile;
  parents: RecapParentInput[];
  unreadCountsBySender: Record<string, number>;
  loading: boolean;
  onOpenPatientDetail: (patient: RecapParentInput, childId: string) => void;
}

function pct(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((count / total) * 100);
}

function DistributionRow({
  label,
  count,
  total,
  barClass,
}: {
  label: string;
  count: number;
  total: number;
  barClass: string;
}) {
  const percent = pct(count, total);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{label}</span>
        <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
          {count} <span className="font-normal text-slate-500 dark:text-slate-400">({percent}%)</span>
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-300', barClass)}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function fmtZ(z: number | null): string {
  if (z == null || !Number.isFinite(z)) return '-';
  return `${z > 0 ? '+' : ''}${z.toFixed(2)}`;
}

function toneTextClass(tone: string): string {
  if (tone === 'danger') return 'text-rose-700 dark:text-rose-300';
  if (tone === 'warning') return 'text-amber-700 dark:text-amber-300';
  if (tone === 'info') return 'text-sky-700 dark:text-sky-300';
  return 'text-emerald-700 dark:text-emerald-300';
}

export default function NakesRecapPanel({
  nakesProfile,
  parents,
  unreadCountsBySender,
  loading,
  onOpenPatientDetail,
}: NakesRecapPanelProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [filter, setFilter] = useState<RecapFilterKey>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [exporting, setExporting] = useState<'csv' | 'excel' | 'pdf' | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Pre-warm lazy export modules so clicks stay snappy inside the user-gesture window
  useEffect(() => {
    void import('exceljs').catch(() => {});
    void import('jspdf').catch(() => {});
  }, []);

  const dataset = useMemo(
    () => buildNakesRecapDataset(parents, unreadCountsBySender),
    [parents, unreadCountsBySender],
  );
  const filteredRows = useMemo(
    () => filterRecapRows(dataset.rows, filter, searchTerm),
    [dataset.rows, filter, searchTerm],
  );

  const s = dataset.summary;
  const isFiltered = filter !== 'all' || searchTerm.trim().length > 0;

  const filterChips: Array<{ key: RecapFilterKey; label: string; count: number }> = [
    { key: 'all', label: isEn ? 'All' : 'Semua', count: s.totalChildren },
    { key: 'penyimpangan', label: isEn ? 'Deviation (<7)' : 'Penyimpangan (<7)', count: s.kpspPenyimpangan },
    { key: 'meragukan', label: isEn ? 'Doubtful (7–8)' : 'Meragukan (7–8)', count: s.kpspMeragukan },
    { key: 'sesuai', label: isEn ? 'Appropriate (9–10)' : 'Sesuai (9–10)', count: s.kpspSesuai },
    { key: 'unscreened', label: isEn ? 'Not Screened' : 'Belum Skrining', count: s.kpspUnscreened },
    { key: 'nutrition_risk', label: isEn ? 'WHO Nutrition Risk' : 'Risiko Gizi WHO', count: s.nutritionRiskCount },
    { key: 'imm_overdue', label: isEn ? 'Overdue Vaccines' : 'Imunisasi Terlambat', count: s.immOverdueChildrenCount },
  ];

  const handleExport = async (format: 'csv' | 'excel' | 'pdf') => {
    setFeedback(null);
    setExporting(format);
    try {
      const targetRows = filteredRows;
      if (format === 'csv') {
        downloadRecapCsv(targetRows);
      } else if (format === 'excel') {
        await downloadRecapExcel(dataset, targetRows, nakesProfile);
      } else {
        await downloadRecapPdf(dataset, targetRows, nakesProfile);
      }
      setFeedback({
        tone: 'success',
        text: isEn
          ? `${format.toUpperCase()} recap downloaded (${targetRows.length} ${targetRows.length === 1 ? 'child' : 'children'}).`
          : `Rekapan ${format.toUpperCase()} berhasil diunduh (${targetRows.length} data anak).`,
      });
    } catch (err) {
      console.error('[NakesRecap] export failed:', format, err);
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setFeedback({
        tone: 'error',
        text: isEn
          ? `Failed to generate ${format.toUpperCase()} export${detail}. Please try again.`
          : `Gagal membuat file rekapan ${format.toUpperCase()}${detail}. Silakan coba kembali.`,
      });
    } finally {
      setExporting(null);
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center py-20 gap-2 text-slate-500 bg-white dark:bg-[#111A2B] rounded-3xl border border-slate-200 dark:border-slate-800"
      >
        <Loader2 className="w-8 h-8 animate-spin text-[#0F766E]" aria-hidden="true" />
        <span className="text-sm">
          {isEn ? 'Compiling patient recap…' : 'Menyusun rekapan data pasien…'}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Export Toolbar */}
      <section className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-xl bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                {isEn ? 'Complete Patient Data Recap' : 'Rekapan Lengkap Data Pasien'}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {isEn
                ? 'Combined summary of KPSP screenings, WHO anthropometry Z-scores, immunization coverage, SOAP notes, and unread messages across all assigned patients.'
                : 'Ringkasan terpadu seluruh skrining KPSP, status gizi WHO (Z-score), cakupan imunisasi, catatan SOAP, dan pesan masuk dari semua pasien dampingan.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exporting !== null || filteredRows.length === 0}
              onClick={() => void handleExport('csv')}
              className="min-h-10 px-4 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {exporting === 'csv' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
              )}
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null || filteredRows.length === 0}
              onClick={() => void handleExport('excel')}
              className="min-h-10 px-4 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
            >
              {exporting === 'excel' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null || filteredRows.length === 0}
              onClick={() => void handleExport('pdf')}
              className="min-h-10 px-4 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {exporting === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="w-4 h-4" aria-hidden="true" />
              )}
              <span>PDF</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={cn(
              'px-4 py-2.5 rounded-2xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-2',
              feedback.tone === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200',
            )}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label={isEn ? 'Dismiss notice' : 'Tutup notifikasi'}
              className="p-1 rounded-full hover:bg-black/5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>{isEn ? 'Families / Children' : 'Keluarga / Anak'}</span>
              <Users className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {s.totalParents} <span className="text-slate-400 font-normal">/</span> {s.totalChildren}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {isEn
                ? `${s.maleCount} M • ${s.femaleCount} F • ${s.prematureCount} preterm`
                : `${s.maleCount} L • ${s.femaleCount} P • ${s.prematureCount} prematur`}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>{isEn ? 'KPSP Records' : 'Total Skrining KPSP'}</span>
              <Baby className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {s.totalScreenings}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {isEn
                ? `${s.kpspPenyimpangan + s.kpspMeragukan} priority • ${s.kpspUnscreened} unscreened`
                : `${s.kpspPenyimpangan + s.kpspMeragukan} prioritas • ${s.kpspUnscreened} belum skrining`}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>{isEn ? 'WHO Nutrition Risk' : 'Risiko Gizi WHO'}</span>
              <Scale className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            <div
              className={cn(
                'text-2xl font-bold tabular-nums',
                s.nutritionRiskCount > 0
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-slate-900 dark:text-white',
              )}
            >
              {s.nutritionRiskCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {isEn
                ? `${s.stuntingRiskCount} LHFA • ${s.underweightRiskCount} WFA • ${s.totalGrowthRecords} records`
                : `${s.stuntingRiskCount} TB/U • ${s.underweightRiskCount} BB/U • ${s.totalGrowthRecords} ukur`}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>{isEn ? 'Overdue Vaccines' : 'Imunisasi Terlambat'}</span>
              <Syringe className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            </div>
            <div
              className={cn(
                'text-2xl font-bold tabular-nums',
                s.immOverdueChildrenCount > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white',
              )}
            >
              {s.immOverdueChildrenCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {isEn
                ? `${s.immCompleteForAgeCount} complete • ${s.totalSoapNotes} SOAP • ${s.totalUnreadMessages} unread`
                : `${s.immCompleteForAgeCount} lengkap • ${s.totalSoapNotes} SOAP • ${s.totalUnreadMessages} pesan`}
            </div>
          </div>
        </div>
      </section>

      {/* Visual Distributions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isEn ? 'KPSP Distribution' : 'Distribusi Skrining KPSP'}
          </h3>
          <div className="space-y-2.5">
            <DistributionRow
              label={isEn ? 'Deviation (< 7)' : 'Penyimpangan (< 7)'}
              count={s.kpspPenyimpangan}
              total={s.totalChildren}
              barClass="bg-rose-500"
            />
            <DistributionRow
              label={isEn ? 'Doubtful (7–8)' : 'Meragukan (7–8)'}
              count={s.kpspMeragukan}
              total={s.totalChildren}
              barClass="bg-amber-500"
            />
            <DistributionRow
              label={isEn ? 'Appropriate (9–10)' : 'Sesuai Usia (9–10)'}
              count={s.kpspSesuai}
              total={s.totalChildren}
              barClass="bg-[#0F766E] dark:bg-[#5EEAD4]"
            />
            <DistributionRow
              label={isEn ? 'Not Screened Yet' : 'Belum Skrining'}
              count={s.kpspUnscreened}
              total={s.totalChildren}
              barClass="bg-slate-400"
            />
          </div>
        </section>

        <section className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isEn ? 'WHO Nutrition Overview' : 'Ringkasan Status Gizi WHO'}
          </h3>
          <div className="space-y-2.5">
            <DistributionRow
              label={isEn ? 'Normal on all indicators' : 'Normal di semua indikator'}
              count={Math.max(0, s.totalChildren - s.nutritionRiskCount)}
              total={s.totalChildren}
              barClass="bg-emerald-500"
            />
            <DistributionRow
              label={isEn ? 'Any nutrition risk' : 'Ada indikator risiko gizi'}
              count={s.nutritionRiskCount}
              total={s.totalChildren}
              barClass="bg-amber-500"
            />
            <DistributionRow
              label={isEn ? 'Height-for-age risk (LHFA)' : 'Risiko perawakan (TB/U)'}
              count={s.stuntingRiskCount}
              total={s.totalChildren}
              barClass="bg-rose-500"
            />
            <DistributionRow
              label={isEn ? 'Weight-for-age risk (WFA)' : 'Risiko berat badan (BB/U)'}
              count={s.underweightRiskCount}
              total={s.totalChildren}
              barClass="bg-orange-500"
            />
          </div>
        </section>

        <section className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isEn ? 'Immunization & Follow-Up' : 'Imunisasi & Tindak Lanjut'}
          </h3>
          <div className="space-y-2.5">
            <DistributionRow
              label={isEn ? 'Up to date for age' : 'Lengkap sesuai usia'}
              count={s.immCompleteForAgeCount}
              total={s.totalChildren}
              barClass="bg-[#0F766E] dark:bg-[#5EEAD4]"
            />
            <DistributionRow
              label={isEn ? 'Due now' : 'Jatuh tempo sekarang'}
              count={s.immDueNowChildrenCount}
              total={s.totalChildren}
              barClass="bg-sky-500"
            />
            <DistributionRow
              label={isEn ? 'Overdue doses' : 'Ada vaksin terlambat'}
              count={s.immOverdueChildrenCount}
              total={s.totalChildren}
              barClass="bg-rose-500"
            />
            <div className="pt-1 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
              <span>{isEn ? 'Clinical SOAP Notes' : 'Total Catatan SOAP'}</span>
              <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                {s.totalSoapNotes}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Full Recap Table */}
      <section className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isEn ? 'All Assigned Children Table' : 'Tabel Rekapan Semua Anak Dampingan'}
              <span className="ml-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                ({filteredRows.length}/{s.totalChildren})
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isEn
                ? 'Sorted by clinical priority (lowest KPSP score first). Click any row to open full medical record & SOAP.'
                : 'Diurutkan dari prioritas klinis tertinggi (skor KPSP terendah). Klik baris untuk membuka rekam medis & SOAP lengkap.'}
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isEn ? 'Filter child, parent, area…' : 'Cari anak, orang tua, wilayah…'}
              aria-label={isEn ? 'Search recap table' : 'Cari data rekapan'}
              className="w-full min-h-10 pl-10 pr-9 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#0F766E] rounded-full text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label={isEn ? 'Clear search' : 'Hapus pencarian'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {filterChips.map((chip) => {
            const active = filter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={cn(
                  'min-h-9 px-3.5 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                  active
                    ? 'bg-[#0F766E] border-[#0F766E] text-white'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0F766E]',
                )}
              >
                <span>{chip.label}</span>
                <span
                  className={cn(
                    'tabular-nums px-1.5 py-0.5 rounded-full text-[11px]',
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300',
                  )}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}

          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setSearchTerm('');
              }}
              className="text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4] hover:underline px-2 py-1 cursor-pointer"
            >
              {isEn ? 'Reset filter' : 'Reset filter'}
            </button>
          )}
        </div>

        {/* Responsive Table */}
        {filteredRows.length === 0 ? (
          <div className="py-14 text-center flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30">
            {s.totalChildren === 0 ? (
              <CheckCircle2 className="w-8 h-8 text-slate-400" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-8 h-8 text-slate-400" aria-hidden="true" />
            )}
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {s.totalChildren === 0
                ? isEn
                  ? 'No assigned child data yet'
                  : 'Belum ada data anak dampingan untuk direkap'
                : isEn
                  ? 'No rows match your current filter'
                  : 'Tidak ada data yang cocok dengan filter'}
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSearchTerm('');
                }}
                className="text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:underline cursor-pointer"
              >
                {isEn ? 'Show all patients' : 'Tampilkan semua pasien'}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700/80">
            <table className="w-full min-w-[980px] text-left border-collapse text-xs sm:text-[13px]">
              <thead>
                <tr className="bg-[#E6F4F1]/80 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4] border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">#</th>
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">{isEn ? 'Child & Age' : 'Anak & Usia'}</th>
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">{isEn ? 'Parent & Area' : 'Orang Tua & Wilayah'}</th>
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">{isEn ? 'Anthropometry' : 'Antropometri'}</th>
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">{isEn ? 'WHO Z-Score' : 'Status Gizi WHO'}</th>
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">{isEn ? 'Latest KPSP' : 'KPSP Terakhir'}</th>
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">{isEn ? 'Immunization' : 'Imunisasi'}</th>
                  <th className="py-3 px-3.5 font-bold text-center whitespace-nowrap">SOAP</th>
                  <th className="py-3 px-3.5 font-bold whitespace-nowrap">{isEn ? 'Last Update' : 'Update'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRows.map((row: NakesRecapRow, idx) => {
                  const kpspStatus =
                    row.latestKpspScore != null
                      ? getKpspStatusInfo(row.latestKpspScore, isEn ? 'en' : 'id').status
                      : null;

                  return (
                    <tr
                      key={row.rowKey}
                      onClick={() => onOpenPatientDetail(row.parent, row.childId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenPatientDetail(row.parent, row.childId);
                        }
                      }}
                      tabIndex={0}
                      className="hover:bg-[#F0FDFA]/70 dark:hover:bg-teal-950/25 focus:bg-[#F0FDFA]/70 dark:focus:bg-teal-950/25 focus:outline-none transition-colors cursor-pointer align-top"
                    >
                      <td className="py-3 px-3.5 text-slate-500 dark:text-slate-400 tabular-nums font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">{row.childName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {isEn ? row.ageLabelEn : row.ageLabelId} •{' '}
                          {row.gender === 'Perempuan' ? (isEn ? 'F' : 'P') : isEn ? 'M' : 'L'}
                          {row.isPremature && (
                            <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                              {isEn ? 'Preterm' : 'Prematur'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                          <span>{row.parentName}</span>
                          {row.unreadMessages > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                              {row.unreadMessages}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {row.locationLabel}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 tabular-nums">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {row.weightKg} kg / {row.heightCm} cm
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {row.headCircumferenceCm != null
                            ? `LK ${row.headCircumferenceCm} cm • `
                            : ''}
                          {row.growthRecordCount} {isEn ? 'logs' : 'ukur'}
                        </div>
                      </td>
                      <td className="py-3 px-3.5">
                        <div className={cn('font-semibold', toneTextClass(row.wfaTone))}>
                          BB/U: {row.wfaLabel}{' '}
                          <span className="tabular-nums text-[11px]">({fmtZ(row.wfaZScore)})</span>
                        </div>
                        <div className={cn('text-[11px] mt-0.5', toneTextClass(row.lhfaTone))}>
                          TB/U: {row.lhfaLabel}{' '}
                          <span className="tabular-nums">({fmtZ(row.lhfaZScore)})</span>
                        </div>
                      </td>
                      <td className="py-3 px-3.5">
                        {kpspStatus ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                                {row.latestKpspScore}/10
                              </span>
                              <StatusBadge status={kpspStatus} size="sm" />
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {row.latestKpspDate} • {row.screeningCount}{' '}
                              {isEn ? 'total' : 'riwayat'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {isEn ? 'Not screened' : 'Belum skrining'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 tabular-nums">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {row.immEligibleCompleted}/{row.immEligibleTotal}{' '}
                          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {isEn ? 'done' : 'selesai'}
                          </span>
                        </div>
                        {row.immOverdueCount > 0 ? (
                          <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 mt-0.5">
                            {row.immOverdueCount} {isEn ? 'overdue' : 'terlambat'}
                          </div>
                        ) : row.immDueNowCount > 0 ? (
                          <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 mt-0.5">
                            {row.immDueNowCount} {isEn ? 'due now' : 'jatuh tempo'}
                          </div>
                        ) : (
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                            {isEn ? 'On track' : 'Sesuai jadwal'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-center font-bold tabular-nums text-slate-800 dark:text-slate-100">
                        {row.soapNotesCount}
                      </td>
                      <td className="py-3 px-3.5 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {isEn ? row.lastMonitoredLabelEn : row.lastMonitoredLabelId}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
