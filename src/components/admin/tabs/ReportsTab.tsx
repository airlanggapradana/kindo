import React, { useState } from 'react';
import { collection, getCountFromServer, getDocs, query, Timestamp, where } from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import { Download, FileSpreadsheet, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { db } from '../../../lib/firebase';
import { UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import DisclaimerNote from '../../domain/DisclaimerNote';
import { ToastTone } from '../components/AdminToast';
import { exportToCsv, writeAdminLog } from '../lib/adminActions';

interface ReportsTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
}

export default function ReportsTab({ userProfile, pushToast }: ReportsTabProps) {
  const { t } = useLanguage();
  const [dateFrom, setDateFrom] = useState(() => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10));
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [anonymized, setAnonymized] = useState(true);
  const [reason, setReason] = useState('');
  const [generating, setGenerating] = useState(false);

  const maskCell = (val: number) => (anonymized && val > 0 && val < 5 ? '< 5 (disamarkan)' : String(val));

  const collectReportData = async () => {
    const start = new Date(`${dateFrom}T00:00:00+07:00`);
    const end = new Date(`${dateTo}T23:59:59+07:00`);

    const usersCol = collection(db, 'users');
    const resultsCol = collection(db, 'questionnaireResults');
    const childrenCol = collection(db, 'childProfiles');

    const [
      totalParents,
      totalChildren,
      verifiedNakes,
      periodScreenings,
      appropriate,
      doubtful,
      deviation,
      nakesDocs,
    ] = await Promise.all([
      getCountFromServer(query(usersCol, where('role', '==', 'orang_tua'))).then((s) => s.data().count),
      getCountFromServer(query(childrenCol)).then((s) => s.data().count),
      getCountFromServer(query(usersCol, where('role', '==', 'nakes'), where('isVerified', '==', true))).then((s) => s.data().count),
      getCountFromServer(query(resultsCol, where('createdAt', '>=', Timestamp.fromDate(start)), where('createdAt', '<=', Timestamp.fromDate(end)))).then((s) => s.data().count),
      getCountFromServer(query(resultsCol, where('totalScore', '>=', 9))).then((s) => s.data().count),
      getCountFromServer(query(resultsCol, where('totalScore', '>=', 7), where('totalScore', '<=', 8))).then((s) => s.data().count),
      getCountFromServer(query(resultsCol, where('totalScore', '<', 7))).then((s) => s.data().count),
      getDocs(query(usersCol, where('role', '==', 'nakes'), where('isVerified', '==', true))),
    ]);

    const nakesWorkload = await Promise.all(
      nakesDocs.docs.map(async (d, idx) => {
        const u = d.data() as UserProfile;
        const cnt = await getCountFromServer(
          query(usersCol, where('role', '==', 'orang_tua'), where('approvedNakesId', '==', d.id)),
        )
          .then((s) => s.data().count)
          .catch(() => 0);
        return {
          label: anonymized ? `Nakes #${idx + 1}` : `${u.name || u.email} (${u.sip || '-'})`,
          regency: u.regency || u.province || '-',
          patients: cnt,
        };
      }),
    );

    return {
      totalParents,
      totalChildren,
      verifiedNakes,
      periodScreenings,
      appropriate,
      doubtful,
      deviation,
      nakesWorkload,
    };
  };

  const handleExport = async (format: 'csv' | 'pdf') => {
    if (!anonymized && !reason.trim()) {
      pushToast('Alasan wajib diisi untuk ekspor mode teridentifikasi (non-anonim)', 'warning');
      return;
    }
    setGenerating(true);
    try {
      const r = await collectReportData();
      const stamp = new Date().toISOString().slice(0, 10);

      if (format === 'csv') {
        const rows: Array<Array<string | number>> = [
          ['Periode Laporan', `${dateFrom} s.d. ${dateTo}`],
          ['Mode Privasi', anonymized ? 'Teranonimkan (k-anonimitas n<5)' : 'Teridentifikasi'],
          ['Total Orang Tua', maskCell(r.totalParents)],
          ['Total Anak Terdaftar', maskCell(r.totalChildren)],
          ['Nakes Terverifikasi', maskCell(r.verifiedNakes)],
          ['Skrining dalam Periode', maskCell(r.periodScreenings)],
          ['Hasil Sesuai (9-10)', maskCell(r.appropriate)],
          ['Hasil Meragukan (7-8)', maskCell(r.doubtful)],
          ['Hasil Penyimpangan (<7)', maskCell(r.deviation)],
          ['', ''],
          ['Beban Nakes', 'Kabupaten/Kota', 'Jumlah Pasien'],
          ...r.nakesWorkload.map((n) => [n.label, n.regency, maskCell(n.patients)]),
        ];
        exportToCsv(`kindo-laporan-${stamp}.csv`, ['Indikator', 'Nilai / Wilayah', 'Keterangan'], rows);
      } else {
        const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
        pdf.setFontSize(16);
        pdf.text('Laporan Periodik Skrining Tumbuh Kembang (KINDO)', 40, 50);
        pdf.setFontSize(10);
        pdf.text(`Periode: ${dateFrom} s.d. ${dateTo} | Mode: ${anonymized ? 'Teranonimkan' : 'Teridentifikasi'}`, 40, 70);
        pdf.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, 40, 86);

        let y = 120;
        const lines = [
          `Total Orang Tua Terdaftar : ${maskCell(r.totalParents)}`,
          `Total Anak Terdaftar      : ${maskCell(r.totalChildren)}`,
          `Nakes Terverifikasi       : ${maskCell(r.verifiedNakes)}`,
          `Skrining KPSP (Periode)   : ${maskCell(r.periodScreenings)}`,
          `Distribusi — Sesuai (9-10): ${maskCell(r.appropriate)}`,
          `Distribusi — Meragukan    : ${maskCell(r.doubtful)}`,
          `Distribusi — Penyimpangan : ${maskCell(r.deviation)}`,
        ];
        pdf.setFontSize(11);
        lines.forEach((line) => {
          pdf.text(line, 40, y);
          y += 20;
        });

        y += 14;
        pdf.setFontSize(12);
        pdf.text('Ringkasan Beban Kerja Tenaga Kesehatan', 40, y);
        y += 20;
        pdf.setFontSize(10);
        r.nakesWorkload.slice(0, 25).forEach((n) => {
          pdf.text(`• ${n.label} (${n.regency}): ${maskCell(n.patients)} pasien`, 48, y);
          y += 16;
        });

        pdf.setFontSize(8);
        pdf.text(
          'Penafian: Data ini adalah agregat skrining awal KPSP, bukan diagnosis klinis.',
          40,
          790,
        );
        pdf.save(`kindo-laporan-${stamp}.pdf`);
      }

      await writeAdminLog({
        action: 'EXPORT_DATA',
        adminProfile: userProfile,
        targetType: 'system',
        details: { format, dateFrom, dateTo, anonymized, reason: reason.trim() || 'Laporan rutin' },
      });

      pushToast(`Laporan ${format.toUpperCase()} berhasil diunduh`, 'success');
    } catch (err: any) {
      pushToast('Gagal menyusun laporan', 'error', err?.message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-5">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.reports.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Menyusun laporan periodik untuk Puskesmas, Dinas Kesehatan, atau evaluasi internal menggunakan <code>getCountFromServer</code>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm dark:text-white"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Sampai Tanggal</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm dark:text-white"
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={anonymized}
              onChange={(e) => setAnonymized(e.target.checked)}
              className="mt-1 accent-[#0F766E]"
            />
            <div className="text-xs">
              <p className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Mode Teranonimkan (Direkomendasikan / Default)
              </p>
              <p className="text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                Tanpa nama/email pribadi, wilayah hanya sampai Kabupaten/Kota, dan angka kecil (n &lt; 5) disamarkan untuk mencegah identifikasi ulang.
              </p>
            </div>
          </label>

          {!anonymized && (
            <div>
              <label className="text-xs font-bold text-rose-700 dark:text-rose-300">
                Alasan Ekspor Teridentifikasi (Wajib — dicatat di Audit Log)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Pelaporan resmi beban Nakes ke Dinas Kesehatan..."
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-xs dark:text-white"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={generating}
            onClick={() => handleExport('csv')}
            className="px-5 py-3 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            {t('admin.export_csv')}
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => handleExport('pdf')}
            className="px-5 py-3 rounded-2xl bg-[#263c32] hover:bg-[#1b2c24] text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            {t('admin.export_pdf')}
          </button>
        </div>
      </div>

      <DisclaimerNote />
    </div>
  );
}
