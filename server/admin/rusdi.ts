import pg from 'pg';
import { snapshot } from '../rusdi/service.ts';
import { isRusdiRuntimeEnabled } from './metrics.ts';

let adminPool: pg.Pool | null = null;

function getAdminRusdiPool(): pg.Pool | null {
  const connectionString =
    process.env.DATABASE_ADMIN_URL ||
    process.env.DATABASE_MIGRATION_URL ||
    process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!adminPool) {
    const isPooledEndpoint = /-pooler\./i.test(connectionString);
    adminPool = new pg.Pool({
      connectionString,
      max: 3,
      connectionTimeoutMillis: 5000,
      query_timeout: 5000,
      ...(isPooledEndpoint ? {} : { statement_timeout: 5000 }),
      idleTimeoutMillis: 10000,
    });
  }
  return adminPool;
}

export async function closeAdminRusdiPool() {
  await adminPool?.end();
  adminPool = null;
}

export async function getRusdiAdminStats() {
  const enabled = isRusdiRuntimeEnabled();
  const snapshotMeta = {
    version: snapshot.version,
    documentCount: snapshot.documents.length,
    formCount: snapshot.forms.length,
    totalQuestions: snapshot.forms.reduce((sum, f) => sum + f.questions.length, 0),
  };

  const pool = getAdminRusdiPool();
  if (!pool) {
    return {
      enabled,
      databaseConnected: false,
      databaseMessage: 'DATABASE_URL belum dikonfigurasi. Menampilkan metadata snapshot lokal.',
      snapshot: snapshotMeta,
      feedback: null,
      releases: [],
    };
  }

  try {
    const releasesRes = await pool.query<{
      id: string;
      embedding_model: string;
      embedding_dimensions: number;
      active: boolean;
      published_at: string;
      doc_count: string;
      chunk_count: string;
    }>(`
      SELECT
        r.id,
        r.embedding_model,
        r.embedding_dimensions,
        r.active,
        r.published_at,
        (SELECT COUNT(*) FROM knowledge_documents d WHERE d.release_id = r.id) AS doc_count,
        (SELECT COUNT(*) FROM knowledge_chunks c WHERE c.release_id = r.id) AS chunk_count
      FROM knowledge_releases r
      ORDER BY r.published_at DESC
      LIMIT 10
    `);

    let feedback: {
      total: number;
      helpful: number;
      notHelpful: number;
      helpfulRatePct: number;
      reasons: Record<string, number>;
      weeklyTrend: Array<{ week: string; total: number; helpful: number }>;
    } | null = null;
    let feedbackNotice: string | undefined;

    try {
      const totalsRes = await pool.query<{
        total: string;
        helpful: string;
        not_helpful: string;
      }>(`
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE helpful = true)::text AS helpful,
          COUNT(*) FILTER (WHERE helpful = false)::text AS not_helpful
        FROM rusdi_feedback
      `);

      const reasonsRes = await pool.query<{ reason: string; count: string }>(`
        SELECT COALESCE(reason, 'unspecified') AS reason, COUNT(*)::text AS count
        FROM rusdi_feedback
        WHERE helpful = false
        GROUP BY reason
      `);

      const trendRes = await pool.query<{ week: string; total: string; helpful: string }>(`
        SELECT
          TO_CHAR(DATE_TRUNC('week', created_at), 'YYYY-MM-DD') AS week,
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE helpful = true)::text AS helpful
        FROM rusdi_feedback
        WHERE created_at >= NOW() - INTERVAL '8 weeks'
        GROUP BY DATE_TRUNC('week', created_at)
        ORDER BY DATE_TRUNC('week', created_at) ASC
      `);

      const total = Number(totalsRes.rows[0]?.total || 0);
      const helpful = Number(totalsRes.rows[0]?.helpful || 0);
      const notHelpful = Number(totalsRes.rows[0]?.not_helpful || 0);
      const reasons: Record<string, number> = {
        incorrect: 0,
        unclear: 0,
        missing_source: 0,
        other: 0,
      };
      for (const row of reasonsRes.rows) {
        reasons[row.reason] = Number(row.count);
      }

      feedback = {
        total,
        helpful,
        notHelpful,
        helpfulRatePct: total > 0 ? Math.round((helpful / total) * 100) : 0,
        reasons,
        weeklyTrend: trendRes.rows.map((r) => ({
          week: r.week,
          total: Number(r.total),
          helpful: Number(r.helpful),
        })),
      };
    } catch (fbErr: any) {
      feedbackNotice =
        fbErr?.code === '42501'
          ? 'Peran database saat ini tidak memiliki izin SELECT pada rusdi_feedback. Atur DATABASE_ADMIN_URL dengan peran read-only.'
          : 'Statistik feedback sementara tidak dapat dibaca dari PostgreSQL.';
    }

    return {
      enabled,
      databaseConnected: true,
      databaseMessage: feedbackNotice,
      snapshot: snapshotMeta,
      feedback,
      releases: releasesRes.rows.map((r) => ({
        id: r.id,
        embeddingModel: r.embedding_model,
        embeddingDimensions: r.embedding_dimensions,
        active: r.active,
        publishedAt: r.published_at,
        docCount: Number(r.doc_count),
        chunkCount: Number(r.chunk_count),
      })),
    };
  } catch {
    return {
      enabled,
      databaseConnected: false,
      databaseMessage: 'Tidak dapat terhubung ke PostgreSQL Kinar saat ini. Menampilkan metadata snapshot lokal.',
      snapshot: snapshotMeta,
      feedback: null,
      releases: [],
    };
  }
}
