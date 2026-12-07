import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import ResponsiveTable from '../../ui/ResponsiveTable';
import { adminApiFetch, formatDateTimeId } from '../lib/adminActions';

interface SystemHealthPayload {
  dayKey: string;
  startedAt: string;
  uptimeSeconds: number;
  services: {
    geminiConfigured: boolean;
    mapsConfigured: boolean;
    rusdiEnabled: boolean;
    postgresStatus: 'ok' | 'unconfigured' | 'unreachable';
    adminSdkConfigured: boolean;
    rateLimitStore?: 'postgres' | 'memory';
  };
  summary: {
    totalAiCalls: number;
    totalAiFallbacks: number;
    overallAiFallbackPct: number;
    total429: number;
    total5xx: number;
  };
  endpoints: Record<
    string,
    {
      calls: number;
      fallback: number;
      fallbackRatePct: number;
      status429: number;
      status5xx: number;
      avgMs: number;
      p95Ms: number;
    }
  >;
  warnings: string[];
}

export default function SystemTab({ userProfile }: { userProfile: UserProfile }) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [health, setHealth] = useState<SystemHealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminApiFetch<SystemHealthPayload>('/system/health');
    if (res.ok && res.data) {
      setHealth(res.data);
    } else {
      setError(res.error || 'Gagal memuat status kesehatan sistem.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const formatUptime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}j ${m}m`;
  };

  return (
    <div className="space-y-6">
      {/* System Health Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-500/10 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.system.title')}</h2>
              <p className="text-xs text-slate-500">
                {health
                  ? `Tanggal WIB: ${health.dayKey} · Uptime: ${formatUptime(health.uptimeSeconds)}`
                  : 'Memeriksa layanan API, AI, dan basis data...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadHealth}
            className="min-h-11 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {t('admin.refresh')}
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading && !health ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
          </div>
        ) : (
          health && (
            <>
              {/* Service Status Pills */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                {[
                  { name: 'Gemini AI', ok: health.services.geminiConfigured, label: health.services.geminiConfigured ? 'Terkonfigurasi' : 'Fallback Lokal' },
                  { name: 'Google Places', ok: health.services.mapsConfigured, label: health.services.mapsConfigured ? 'Aktif' : 'Belum Diatur' },
                  { name: 'Kinar AI', ok: health.services.rusdiEnabled, label: health.services.rusdiEnabled ? 'Aktif' : 'Nonaktif' },
                  {
                    name: 'PostgreSQL',
                    ok: health.services.postgresStatus === 'ok',
                    label: health.services.postgresStatus === 'ok' ? 'Terhubung' : health.services.postgresStatus === 'unconfigured' ? 'Belum Diatur' : 'Tidak Terjangkau',
                  },
                  { name: 'Admin SDK ADC', ok: health.services.adminSdkConfigured, label: health.services.adminSdkConfigured ? 'Aktif' : 'Mode Token' },
                  {
                    name: 'Rate Limiter',
                    ok: health.services.rateLimitStore === 'postgres',
                    label: health.services.rateLimitStore === 'postgres' ? 'PostgreSQL Shared' : 'In-Memory Fallback',
                  },
                ].map((svc) => (
                  <div
                    key={svc.name}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-[11px] font-semibold text-slate-500">{svc.name}</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">{svc.label}</p>
                    </div>
                    {svc.ok ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-amber-500 shrink-0" />
                    )}
                  </div>
                ))}
              </div>

              {/* Warnings */}
              {health.warnings.length > 0 && (
                <div className="space-y-2">
                  {health.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Daily Summary Metrics */}
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-xs text-slate-500">Total Panggilan AI Hari Ini</p>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">{health.summary.totalAiCalls}</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-xs text-slate-500">Rasio Fallback AI</p>
                  <p
                    className={`text-2xl font-extrabold mt-0.5 ${
                      health.summary.overallAiFallbackPct > 20 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {health.summary.overallAiFallbackPct}%
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-xs text-slate-500">Rate Limit (429)</p>
                  <p className="text-2xl font-extrabold text-amber-600 mt-0.5">{health.summary.total429}</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-xs text-slate-500">Galat Server (5xx)</p>
                  <p className="text-2xl font-extrabold text-rose-600 mt-0.5">{health.summary.total5xx}</p>
                </div>
              </div>

              {/* Endpoint Table */}
              <ResponsiveTable ariaLabel={isEn ? 'API endpoint health metrics' : 'Tabel metrik kesehatan endpoint API'}>
                <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase">
                      <th className="py-2.5 px-3">Endpoint</th>
                      <th className="py-2.5 px-3 text-right">Panggilan</th>
                      <th className="py-2.5 px-3 text-right">Fallback</th>
                      <th className="py-2.5 px-3 text-right">429</th>
                      <th className="py-2.5 px-3 text-right">5xx</th>
                      <th className="py-2.5 px-3 text-right">Avg / p95 (ms)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {Object.entries(health.endpoints).map(([name, m]) => (
                      <tr key={name}>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">/api/{name}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{m.calls}</td>
                        <td className="py-2.5 px-3 text-right">
                          {m.fallback} ({m.fallbackRatePct}%)
                        </td>
                        <td className="py-2.5 px-3 text-right text-amber-600 font-semibold">{m.status429}</td>
                        <td className="py-2.5 px-3 text-right text-rose-600 font-semibold">{m.status5xx}</td>
                        <td className="py-2.5 px-3 text-right text-slate-500">
                          {m.avgMs} / {m.p95Ms}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTable>
            </>
          )
        )}
      </div>

      {/* EF-14: Single Admin Security & Recovery */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              {isEn ? 'Single Admin Account Security & Recovery (EF-14)' : 'Pengamanan & Pemulihan Akun Admin Tunggal (EF-14)'}
            </h3>
            <p className="text-xs text-slate-500">
              Sesuai keputusan K-2, aplikasi menggunakan 1 akun administrator tanpa RBAC berjenjang.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 space-y-1.5">
            <p className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
              <Lock className="w-4 h-4" /> Proteksi Aksi Diri Sendiri
            </p>
            <p className="text-emerald-800/80 dark:text-emerald-300/80 leading-relaxed">
              Aktif di server, UI, dan <code>firestore.rules</code>: akun admin tidak bisa menonaktifkan, menghapus, atau menurunkan perannya sendiri. Pendaftaran publik diblokir dari memilih peran <code>admin</code>.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 space-y-1.5">
            <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-[#0F766E]" /> Rekomendasi MFA & Sesi
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed break-words">
              Akun aktif: <strong className="break-all">{userProfile.email}</strong> (Aktif: {formatDateTimeId(userProfile.lastActive || new Date())}). Aktifkan MFA TOTP via Firebase Identity Platform atau gunakan kata sandi unik ≥ 14 karakter dengan email pemulihan aman.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 space-y-1.5">
            <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-amber-500" /> Prosedur Pemulihan Akses
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Bila akses admin hilang: masuk ke <strong>Firebase Console → Authentication</strong> untuk reset kata sandi, atau tetapkan <code>users/&lt;uid&gt;.role = &quot;admin&quot;</code> pada akun pengganti di Firestore Console.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
