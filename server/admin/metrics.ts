import type { RequestHandler } from 'express';
import { getRateLimitStoreMode } from '../http.ts';
import { getPool } from '../rusdi/database.ts';
import { hasAdminSdkCredentials } from './auth.ts';

export type MetricBucketKey =
  | 'analyze-questionnaire'
  | 'translate-analysis'
  | 'nearby-puskesmas'
  | 'rusdi-chat'
  | 'rusdi-live'
  | 'wilayah'
  | 'admin'
  | 'other';

interface EndpointStat {
  calls: number;
  fallback: number;
  status429: number;
  status5xx: number;
  latenciesMs: number[];
}

const MAX_LATENCY_SAMPLES = 200;
let rusdiRuntimeEnabled: boolean | null = null;

function todayKey(): string {
  // WIB (UTC+7) day key
  const nowWib = new Date(Date.now() + 7 * 3600 * 1000);
  return nowWib.toISOString().slice(0, 10);
}

const state = {
  startedAt: new Date().toISOString(),
  dayKey: todayKey(),
  endpoints: new Map<MetricBucketKey, EndpointStat>(),
};

function ensureDay() {
  const current = todayKey();
  if (state.dayKey !== current) {
    state.dayKey = current;
    state.endpoints.clear();
  }
}

function getBucket(path: string): MetricBucketKey {
  if (path.startsWith('/api/analyze-questionnaire')) return 'analyze-questionnaire';
  if (path.startsWith('/api/translate-analysis')) return 'translate-analysis';
  if (path.startsWith('/api/nearby-puskesmas') || path.startsWith('/api/puskesmas')) return 'nearby-puskesmas';
  if (path.startsWith('/api/rusdi/chat')) return 'rusdi-chat';
  if (path.startsWith('/api/rusdi/live')) return 'rusdi-live';
  if (path.startsWith('/api/wilayah')) return 'wilayah';
  if (path.startsWith('/api/admin')) return 'admin';
  return 'other';
}

export function isRusdiRuntimeEnabled(): boolean {
  if (rusdiRuntimeEnabled !== null) return rusdiRuntimeEnabled;
  return process.env.RUSDI_ENABLED !== 'false';
}

export function setRusdiRuntimeEnabled(value: boolean) {
  rusdiRuntimeEnabled = value;
}

export function recordApiCall(
  path: string,
  statusCode: number,
  durationMs: number,
  isFallback = false,
) {
  ensureDay();
  const key = getBucket(path);
  let stat = state.endpoints.get(key);
  if (!stat) {
    stat = { calls: 0, fallback: 0, status429: 0, status5xx: 0, latenciesMs: [] };
    state.endpoints.set(key, stat);
  }
  stat.calls += 1;
  if (isFallback) stat.fallback += 1;
  if (statusCode === 429) stat.status429 += 1;
  if (statusCode >= 500) stat.status5xx += 1;
  stat.latenciesMs.push(durationMs);
  if (stat.latenciesMs.length > MAX_LATENCY_SAMPLES) {
    stat.latenciesMs.shift();
  }
}

export const metricsMiddleware: RequestHandler = (req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();
  const start = performance.now();
  res.on('finish', () => {
    const durationMs = Math.round(performance.now() - start);
    const source = String(res.locals.logSource || '').toLowerCase();
    const isFallback =
      Boolean(res.locals.isFallback) ||
      source.includes('fallback') ||
      source.includes('passthrough');
    recordApiCall(req.path, res.statusCode, durationMs, isFallback);
  });
  next();
};

function summarizeLatencies(samples: number[]) {
  if (samples.length === 0) return { avgMs: 0, p95Ms: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    avgMs: Math.round(sum / sorted.length),
    p95Ms: sorted[p95Idx],
  };
}

export async function getSystemHealthSnapshot() {
  ensureDay();
  let postgresStatus: 'ok' | 'unconfigured' | 'unreachable' = 'unconfigured';
  if (process.env.DATABASE_URL) {
    try {
      await getPool().query('SELECT 1');
      postgresStatus = 'ok';
    } catch {
      postgresStatus = 'unreachable';
    }
  }

  const endpoints: Record<string, {
    calls: number;
    fallback: number;
    fallbackRatePct: number;
    status429: number;
    status5xx: number;
    avgMs: number;
    p95Ms: number;
  }> = {};

  let totalAiCalls = 0;
  let totalAiFallbacks = 0;
  let total429 = 0;
  let total5xx = 0;

  const orderedKeys: MetricBucketKey[] = [
    'analyze-questionnaire',
    'translate-analysis',
    'nearby-puskesmas',
    'rusdi-chat',
    'rusdi-live',
    'wilayah',
    'admin',
  ];

  for (const key of orderedKeys) {
    const stat = state.endpoints.get(key) ?? { calls: 0, fallback: 0, status429: 0, status5xx: 0, latenciesMs: [] };
    const { avgMs, p95Ms } = summarizeLatencies(stat.latenciesMs);
    const fallbackRatePct = stat.calls > 0 ? Math.round((stat.fallback / stat.calls) * 100) : 0;
    endpoints[key] = {
      calls: stat.calls,
      fallback: stat.fallback,
      fallbackRatePct,
      status429: stat.status429,
      status5xx: stat.status5xx,
      avgMs,
      p95Ms,
    };
    if (key === 'analyze-questionnaire' || key === 'translate-analysis') {
      totalAiCalls += stat.calls;
      totalAiFallbacks += stat.fallback;
    }
    total429 += stat.status429;
    total5xx += stat.status5xx;
  }

  const overallAiFallbackPct = totalAiCalls > 0 ? Math.round((totalAiFallbacks / totalAiCalls) * 100) : 0;
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY && (process.env.GEMINI_GENERATION_MODEL || process.env.RUSDI_GENERATION_MODEL)
  );
  const mapsConfigured = Boolean(process.env.GOOGLE_PLACES_SERVER_KEY);
  const adminSdkConfigured = hasAdminSdkCredentials();

  const warnings: string[] = [];
  if (totalAiCalls >= 5 && overallAiFallbackPct > 20) {
    warnings.push(`Rasio fallback AI hari ini tinggi (${overallAiFallbackPct}%). Periksa kuota atau API key Gemini.`);
  }
  if (!geminiConfigured) {
    warnings.push('GEMINI_API_KEY atau model generasi belum dikonfigurasi — analisis menggunakan fallback lokal.');
  }
  if (postgresStatus === 'unreachable') {
    warnings.push('Database PostgreSQL Kinar tidak terjangkau saat ini.');
  }
  if (!adminSdkConfigured) {
    warnings.push('Kredensial akun layanan Firebase Admin SDK belum aktif (suspend Auth & pembuatan Nakes atomik memakai fallback klien).');
  }

  return {
    dayKey: state.dayKey,
    startedAt: state.startedAt,
    uptimeSeconds: Math.round(process.uptime()),
    services: {
      geminiConfigured,
      mapsConfigured,
      rusdiEnabled: isRusdiRuntimeEnabled(),
      postgresStatus,
      adminSdkConfigured,
      rateLimitStore: getRateLimitStoreMode(),
    },
    summary: {
      totalAiCalls,
      totalAiFallbacks,
      overallAiFallbackPct,
      total429,
      total5xx,
    },
    endpoints,
    warnings,
  };
}
