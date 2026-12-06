import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  DocumentSnapshot,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  UserPlus,
  Activity,
} from 'lucide-react';
import { db } from '../../../lib/firebase';
import { AdminAction, AdminLog, UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import { cn } from '../../../lib/utils';
import { MOBILE_INPUT_CLASS } from '../../ui/FormField';
import { ToastTone } from '../components/AdminToast';
import {
  ACTION_META,
  exportToCsv,
  formatDateTimeId,
  toDateSafe,
  writeAdminLog,
} from '../lib/adminActions';

const LOG_PAGE_SIZE = 30;

interface AuditLogTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
}

export default function AuditLogTab({ userProfile, pushToast }: AuditLogTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [lastDoc, setLastDoc] = useState<DocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [actionFilter, setActionFilter] = useState<'all' | AdminAction>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const fetchLogs = useCallback(
    async (cursor: DocumentSnapshot | null, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const constraints: any[] = [];
        if (actionFilter !== 'all') {
          constraints.push(where('action', '==', actionFilter));
        }
        constraints.push(orderBy('timestamp', 'desc'), limit(LOG_PAGE_SIZE));
        if (cursor) constraints.push(startAfter(cursor));

        const snap = await getDocs(query(collection(db, 'adminLogs'), ...constraints));
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AdminLog);
        setLogs((prev) => (append ? [...prev, ...items] : items));
        setLastDoc(snap.docs[snap.docs.length - 1] || null);
        setHasMore(snap.docs.length === LOG_PAGE_SIZE);
      } catch (err: any) {
        pushToast('Gagal memuat audit log', 'error', err?.message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [actionFilter, pushToast],
  );

  useEffect(() => {
    fetchLogs(null, false);
  }, [fetchLogs]);

  const filteredLogs = logs.filter((log) => {
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const hay = `${log.targetEmail || ''} ${log.adminName || ''} ${log.action} ${JSON.stringify(log.details || {})}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const dt = toDateSafe(log.timestamp);
    if (dateFrom && dt && dt < new Date(dateFrom)) return false;
    if (dateTo && dt && dt > new Date(`${dateTo}T23:59:59`)) return false;
    return true;
  });

  const handleExportCsv = async () => {
    exportToCsv(
      `kindo-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Waktu', 'Aksi', 'Pelaku', 'Target', 'Detail'],
      filteredLogs.map((l) => [
        formatDateTimeId(l.timestamp),
        l.action,
        l.adminName || l.adminId,
        l.targetEmail || l.targetUid || '-',
        l.details ? JSON.stringify(l.details) : '',
      ]),
    );
    await writeAdminLog({
      action: 'EXPORT_DATA',
      adminProfile: userProfile,
      targetType: 'system',
      details: { exportType: 'audit_logs_csv', rowCount: filteredLogs.length },
    }).catch(() => {});
    pushToast(`Audit log diekspor (${filteredLogs.length} baris)`, 'success');
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.logs.title')}</h2>
          <p className="text-xs text-slate-500">
            {isEn
              ? 'Append-only administrative activity log with action mapping, filters, and cursor pagination.'
              : 'Jejak aktivitas admin (append-only) dengan pemetaan aksi, filter, dan paginasi kursor.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" /> {t('admin.export_csv')}
          </button>
          <button
            type="button"
            onClick={() => fetchLogs(null, false)}
            aria-label={isEn ? 'Refresh audit logs' : 'Muat ulang audit log'}
            className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            aria-label={isEn ? 'Search target email or reason' : 'Cari email target atau alasan'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari email target / alasan..."
            className={cn(MOBILE_INPUT_CLASS, 'pl-10')}
          />
        </div>
        <div className="md:col-span-4">
          <select
            aria-label={isEn ? 'Filter by action type' : 'Filter berdasarkan jenis aksi'}
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as any)}
            className={MOBILE_INPUT_CLASS}
          >
            <option value="all">{isEn ? 'All Actions' : 'Semua Jenis Aksi'}</option>
            {Object.entries(ACTION_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {isEn ? meta.labelEn : meta.labelId}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <input
            type="date"
            aria-label={isEn ? 'From date' : 'Dari tanggal'}
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className={MOBILE_INPUT_CLASS}
          />
        </div>
        <div className="md:col-span-2">
          <input
            type="date"
            aria-label={isEn ? 'To date' : 'Sampai tanggal'}
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className={MOBILE_INPUT_CLASS}
          />
        </div>
      </div>

      {/* Log List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">Belum ada riwayat aktivitas yang sesuai filter.</div>
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((log) => {
            const meta = ACTION_META[log.action] || {
              labelId: log.action,
              labelEn: log.action,
              tone: 'slate' as const,
            };
            const toneClass =
              meta.tone === 'emerald'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : meta.tone === 'rose'
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : meta.tone === 'amber'
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : meta.tone === 'purple'
                      ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                      : meta.tone === 'blue'
                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                        : 'bg-slate-500/15 text-slate-600 dark:text-slate-300';

            return (
              <div key={log.id} className="flex items-start gap-3.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                <div className={cn('w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5', toneClass)}>
                  {meta.tone === 'rose' ? (
                    <ShieldAlert className="w-4 h-4" />
                  ) : log.action === 'ADD_NAKES' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : meta.tone === 'emerald' ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Activity className="w-4 h-4" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                      {isEn ? meta.labelEn : meta.labelId}
                      {log.targetEmail ? `: ${log.targetEmail}` : ''}
                    </p>
                    <span className="text-[11px] text-slate-400">{formatDateTimeId(log.timestamp)}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 break-words">
                    Pelaku: <span className="font-semibold text-slate-700 dark:text-slate-300">{log.adminName || log.adminId}</span>
                    {log.action ? ` · [${log.action}]` : ''}
                  </p>
                  {log.details && Object.keys(log.details).length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {Object.entries(log.details).map(([k, v]) => (
                        <span
                          key={k}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 break-all"
                        >
                          <strong className="text-slate-800 dark:text-slate-100">{k}:</strong> {String(v)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => fetchLogs(lastDoc, true)}
            className="min-h-11 px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            {t('admin.users.load_more')}
          </button>
        </div>
      )}
    </div>
  );
}
